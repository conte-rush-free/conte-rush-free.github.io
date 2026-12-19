import { cropPanelImage } from "./panel-image.js";
import { isPdfPanel } from "./panel-store.js";
import { RUSH_SCALE } from "./rush-image-cache.js";

export const PANEL_SNAPSHOT_JPEG_QUALITY = 0.92;
export const PANEL_SNAPSHOT_SCALE = RUSH_SCALE;

export function panelSnapshotGeometry(panel) {
  return [
    panel?.pageNumber,
    panel?.x,
    panel?.y,
    panel?.width,
    panel?.height,
  ].join(":");
}

export function snapshotWriteIsCurrent({ record, panel, pdfIdentity, epoch, expectedEpoch } = {}) {
  if (!record?.panelId || !panel || !record.geometry) return false;
  if (String(record.pdfIdentity ?? "") !== String(pdfIdentity ?? "")) return false;
  if (panelSnapshotGeometry(panel) !== record.geometry) return false;
  return Number(epoch) === Number(expectedEpoch);
}

function jpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    if (typeof canvas?.toBlob !== "function") {
      reject(new Error("JPEGを作れませんでした。"));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("JPEGを作れませんでした。"));
        return;
      }
      resolve(blob);
    }, "image/jpeg", quality);
  });
}

export function createPanelSnapshotPilot() {
  const items = new Map();
  let pdfIdentity = "";
  let enabled = true;
  let snapshotHits = 0;
  let pdfRenders = 0;
  let failures = 0;

  function bindPdf(identity) {
    const next = String(identity ?? "");
    if (next === pdfIdentity) return;
    pdfIdentity = next;
    items.clear();
    failures = 0;
    snapshotHits = 0;
    pdfRenders = 0;
  }

  function remember(panel, record) {
    if (!panel?.id || !record?.blob) return;
    items.set(panel.id, {
      panelId: panel.id,
      pdfIdentity,
      geometry: panelSnapshotGeometry(panel),
      blob: record.blob,
      width: record.width,
      height: record.height,
    });
  }

  function match(panel) {
    if (!enabled || !panel?.id) return null;
    const found = items.get(panel.id);
    if (!found) return null;
    if (found.pdfIdentity !== pdfIdentity || found.geometry !== panelSnapshotGeometry(panel)) {
      items.delete(panel.id);
      return null;
    }
    return found;
  }

  function remove(panelId) {
    items.delete(panelId);
  }

  function dropIfGeometry(panelId, geometry) {
    const found = items.get(panelId);
    if (!found || found.geometry !== geometry) return false;
    items.delete(panelId);
    return true;
  }

  function clear() {
    items.clear();
  }

  function loadStored(records) {
    for (const record of records ?? []) {
      if (!record?.panelId || !record.blob || !record.geometry) continue;
      if (record.pdfIdentity !== pdfIdentity) continue;
      items.set(record.panelId, {
        panelId: record.panelId,
        pdfIdentity: record.pdfIdentity,
        geometry: record.geometry,
        blob: record.blob,
        width: record.width,
        height: record.height,
      });
    }
  }

  function byteSize() {
    let total = 0;
    for (const item of items.values()) total += item.blob?.size ?? 0;
    return total;
  }

  return {
    bindPdf,
    remember,
    match,
    remove,
    dropIfGeometry,
    clear,
    loadStored,
    byteSize,
    noteHit() {
      snapshotHits += 1;
    },
    notePdfRender() {
      pdfRenders += 1;
    },
    noteFailure() {
      failures += 1;
    },
    setEnabled(value) {
      enabled = value !== false;
    },
    enabled() {
      return enabled;
    },
    pdfIdentity() {
      return pdfIdentity;
    },
    stats() {
      return {
        enabled,
        pdfIdentity,
        stored: items.size,
        bytes: byteSize(),
        snapshotHits,
        pdfRenders,
        failures,
      };
    },
  };
}

export async function generatePanelSnapshots({
  pilot,
  panels,
  pdfDocument,
  pdfIdentity,
  pageSurface,
  scale = PANEL_SNAPSHOT_SCALE,
  quality = PANEL_SNAPSHOT_JPEG_QUALITY,
  encode = jpegBlob,
  crop = cropPanelImage,
  onProgress,
  onPage,
  shouldContinue = () => true,
} = {}) {
  if (!pilot || !pdfDocument) {
    throw new Error("固定JPEGの材料がありません。");
  }
  pilot.bindPdf(pdfIdentity);
  const groups = new Map();
  for (const panel of panels ?? []) {
    if (!isPdfPanel(panel)) continue;
    const list = groups.get(panel.pageNumber) ?? [];
    list.push(panel);
    groups.set(panel.pageNumber, list);
  }
  const orderedPages = [...groups.keys()].sort((left, right) => left - right);
  const total = [...groups.values()].reduce((sum, list) => sum + list.length, 0);
  let done = 0;
  let failed = 0;
  const failedPanelIds = [];
  const rendersBefore = pageSurface?.stats?.().renders ?? 0;
  let stopped = false;
  for (let pageIndex = 0; pageIndex < orderedPages.length; pageIndex += 1) {
    const pageNumber = orderedPages[pageIndex];
    const group = groups.get(pageNumber) ?? [];
    if (!shouldContinue()) {
      stopped = true;
      break;
    }
    const pageRecords = [];
    for (const panel of group) {
      if (!shouldContinue()) {
        stopped = true;
        break;
      }
      try {
        const canvas = await crop(pdfDocument, panel, {
          scale,
          ...(pageSurface ? { pageSurface } : {}),
        });
        const blob = await encode(canvas, quality);
        const width = canvas.width;
        const height = canvas.height;
        canvas.width = 0;
        canvas.height = 0;
        const geometry = panelSnapshotGeometry(panel);
        pilot.remember(panel, { blob, width, height });
        pageRecords.push({
          panelId: panel.id,
          blob,
          width,
          height,
          pdfIdentity,
          geometry,
          scale,
          quality,
        });
      } catch (error) {
        failed += 1;
        failedPanelIds.push(panel.id);
        pilot.noteFailure();
        console.error(error);
      }
      done += 1;
      onProgress?.({ done, total, failed, pageNumber, pagesDone: pageIndex + 1, pageCount: orderedPages.length });
    }
    if (pageRecords.length > 0) {
      await onPage?.({ pageNumber, records: pageRecords });
    }
    if (stopped) break;
  }
  pageSurface?.clear?.();
  const renders = (pageSurface?.stats?.().renders ?? rendersBefore) - rendersBefore;
  return {
    done,
    total,
    failed,
    bytes: pilot.byteSize(),
    stored: pilot.stats().stored,
    pageRenders: Math.max(0, renders),
    failedPanelIds,
    stopped,
  };
}
