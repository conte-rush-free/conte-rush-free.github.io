// Research-only bridge from the open Project to TIME review (088).
// Read-only against Cut / Timeline / Project persistence.
// Dual-match or research pixel cache never auto-confirms.

import { detectPageFramesDetailed } from "./auto-acquire/detect-picture-frames.js";
import { analyzeTableGrid } from "./auto-acquire/detect-table-boundary.js";
import { resolveMeasurePictureInputs } from "./auto-acquire/picture-bounds-handoff.js";
import { measureCutPage } from "./cut-boundary.js";
import { locateTimeColumn, timeCellRect } from "./cut-time-region.js";
import { measureTimeMarks } from "./cut-time-position.js";
import {
  classifyTimeOcrEligibility,
} from "./time-duration-ocr-accuracy.js";
import { decideDualTimeReads, interpretTimeOcrText, isSlashTipSuspect } from "./time-duration-ocr-pilot.js";
import {
  REVIEW_BUCKET,
  REVIEW_STATUS,
  buildNonOcrReviewStub,
  reviewStatusLabel,
} from "./time-duration-review.js";
import {
  buildTimeReviewGeometry,
  cropRgbaFromImageData,
  drawTimeCropDiagnostics,
} from "./time-review-crop.js";
import { isPdfPanel } from "./panel-store.js";

export const TIME_REVIEW_PROJECT_REVISION = 2;
export const TIME_REVIEW_LAB_PDF_SHA256 =
  "7a18e1abdd8d3b4794ef8f4df09c913f8fd86414503956f6ade391bbadc7078b";

export function timeReviewSessionKey({ projectId, pdfHash } = {}) {
  return `conte-rush-time-review-088:${String(projectId ?? "")}:${String(pdfHash ?? "")}`;
}

export function canOpenTimeReview({ hasPdf = false, cutCount = 0, projectId = null } = {}) {
  if (!hasPdf) return { ok: false, reason: "PDFが読み込まれていません" };
  if (!projectId) return { ok: false, reason: "現在Projectを参照できません" };
  if (!(cutCount > 0)) return { ok: false, reason: "登録済みCutがありません" };
  return { ok: true, reason: null };
}

function cmpPos(pageA, rowA, pageB, rowB) {
  if (pageA !== pageB) return pageA - pageB;
  return rowA - rowB;
}

function inRange(page, row, start, end) {
  if (!start || !end) return false;
  if (cmpPos(page, row, start.page, start.row) < 0) return false;
  if (cmpPos(page, row, end.page, end.row) > 0) return false;
  return true;
}

function rowIndexOfPanel(panel, rows) {
  if (!panel || !Array.isArray(rows) || rows.length === 0) return null;
  const cy = Number(panel.y) + Number(panel.height || 0) / 2;
  if (!Number.isFinite(cy)) return null;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const top = Number(row.top);
    const bottom = Number(row.bottom);
    if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) continue;
    const mid = (top + bottom) / 2;
    const dist = Math.abs(mid - cy);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/**
 * Map each Project cut to a page/row span using its panels (not research cut lists).
 */
export function mapCutsToRowSpans({ cuts = [], panels = [], rowsByPage = new Map() } = {}) {
  const panelById = new Map((panels ?? []).map((p) => [p.id, p]));
  return (cuts ?? []).map((cut) => {
    const owned = (cut.panelIds ?? [])
      .map((id) => panelById.get(id))
      .filter((p) => p && isPdfPanel(p));
    const anchors = [];
    for (const panel of owned) {
      const rows = rowsByPage.get(panel.pageNumber) ?? [];
      const idx = rowIndexOfPanel(panel, rows);
      if (idx == null) continue;
      anchors.push({
        page: panel.pageNumber,
        row: idx + 1,
        panelId: panel.id,
      });
    }
    anchors.sort((a, b) => cmpPos(a.page, a.row, b.page, b.row));
    const start = anchors[0] ?? null;
    const end = anchors.at(-1) ?? null;
    return {
      cutId: cut.id,
      cutNumber: String(cut.cutNumber ?? ""),
      panelCount: owned.length,
      start,
      end,
      anchors,
    };
  });
}

async function rgbaToBlobUrl(rgba) {
  if (!rgba) return null;
  const canvas = document.createElement("canvas");
  canvas.width = rgba.width;
  canvas.height = rgba.height;
  const ctx = canvas.getContext("2d");
  ctx.putImageData(new ImageData(rgba.data, rgba.width, rgba.height), 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

async function rectToBlobUrl(imageData, rect) {
  const rgba = cropRgbaFromImageData(imageData, rect);
  return rgbaToBlobUrl(rgba);
}

async function diagOverlayBlobUrl(imageData, geometry) {
  if (!imageData || !geometry?.surround) return null;
  const src = geometry.surround;
  const rgba = cropRgbaFromImageData(imageData, src);
  if (!rgba) return null;
  const canvas = document.createElement("canvas");
  canvas.width = rgba.width;
  canvas.height = rgba.height;
  const ctx = canvas.getContext("2d");
  ctx.putImageData(new ImageData(rgba.data, rgba.width, rgba.height), 0, 0);
  const shift = (rect) => (rect ? {
    x0: rect.x0 - src.x0,
    y0: rect.y0 - src.y0,
    x1: rect.x1 - src.x0,
    y1: rect.y1 - src.y0,
  } : null);
  drawTimeCropDiagnostics(ctx, {
    surround: shift(geometry.surround),
    cell: shift(geometry.cell),
    normal: shift(geometry.normal),
    focus: shift(geometry.focus),
    ink: shift(geometry.ink),
  });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? URL.createObjectURL(blob) : null;
}

function yieldToUi() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Optional research Vision cache keyed by page|row (never by cut number, never GT).
 * Used only when PDF sha256 matches the lab fingerprint.
 */
export function lookupResearchPixelOcr(cache, pageNumber, rowNumber) {
  if (!cache || typeof cache !== "object") return null;
  const hit = cache[`${pageNumber}|${rowNumber}`];
  if (!hit || typeof hit !== "object") return null;
  return {
    rawE: String(hit.rawE ?? ""),
    rawG: String(hit.rawG ?? ""),
    source: "research-pixel-cache",
  };
}

export function buildProjectReviewCandidate({
  cutId,
  cutNumber,
  pageNumber,
  rowNumber,
  panelCount = null,
  markCount = 1,
  inkOnlyCount = 0,
  eligibility = null,
  rawE = "",
  rawG = "",
  ocrSource = "none",
  cropE = null,
  cropG = null,
  cropFocus = null,
  cropSurround = null,
  cropDiag = null,
  cropContext = null,
  geometry = null,
  alignmentNotes = [],
  note = null,
} = {}) {
  const dual = decideDualTimeReads(rawE, rawG);
  const interpreted = dual.ok
    ? {
      ok: true,
      normalized: dual.candidate.normalized,
      seconds: dual.candidate.seconds,
      frames: dual.candidate.frames,
      durationFrames: dual.candidate.durationFrames,
    }
    : interpretTimeOcrText(rawE);

  let bucket = REVIEW_BUCKET.OCR_CANDIDATE;
  if (eligibility?.reason === "cancel-ink-suspect" || eligibility?.recoveredFrom085InkFilter) {
    // sibling inkOnly recovered for OCR — flag, do not exclude from queue
    if (eligibility?.recoveredFrom085InkFilter) {
      /* keep candidate */
    }
  }
  if (markCount > 1) bucket = REVIEW_BUCKET.MULTIPLE_MARK;
  else if (!interpreted.ok) bucket = REVIEW_BUCKET.OCR_UNREAD;

  return {
    id: `${cutId}|${pageNumber}|${rowNumber}`,
    cutId: String(cutId),
    cutNumber: String(cutNumber),
    pageNumber,
    rowNumber,
    panels: panelCount,
    markCount,
    inkOnlyCount,
    recoveredFrom085: eligibility?.recoveredFrom085InkFilter === true,
    bucket,
    ocrRawE: rawE,
    ocrRawG: rawG,
    ocrSource,
    dualOk: dual.ok === true,
    dualNormalized: dual.ok ? dual.candidate.normalized : null,
    proposedNormalized: interpreted.ok ? interpreted.normalized : null,
    proposedSeconds: interpreted.ok ? interpreted.seconds : null,
    proposedFrames: interpreted.ok ? interpreted.frames : null,
    proposedDurationFrames: interpreted.ok ? interpreted.durationFrames : null,
    cropE,
    cropG,
    cropFocus,
    cropSurround,
    cropDiag,
    cropContext,
    geometry,
    alignmentNotes: [...(alignmentNotes ?? [])],
    groundTruthRaw: null,
    cancelSuspect: false,
    focus: false,
    knownFalsePositive: false,
    status: REVIEW_STATUS.UNREVIEWED,
    confirmedNormalized: null,
    confirmedDurationFrames: null,
    note,
  };
}

/**
 * Collect TIME review candidates from the open PDF + Project cuts.
 * Does not mutate stores. Yields between pages for UI responsiveness.
 */
export async function collectProjectTimeReviewCandidates({
  pdfDocument = null,
  cuts = [],
  panels = [],
  projectId = null,
  pdfHash = null,
  renderPage = null,
  researchOcrCache = null,
  cutLimit = null,
  onProgress = null,
  signal = null,
} = {}) {
  const t0 = performance.now();
  const timing = { pages: 0, marks: 0, crops: 0, yieldMs: 0, ocrCacheHits: 0 };
  if (!pdfDocument || typeof renderPage !== "function") {
    return {
      ok: false,
      reason: "PDFページ画像を取得できません",
      candidates: [],
      stubs: [],
      timing,
      meta: { projectId, pdfHash },
    };
  }

  const limitedCuts = Number.isInteger(cutLimit) && cutLimit > 0
    ? cuts.slice(0, cutLimit)
    : cuts;
  const neededPages = new Set();
  for (const cut of limitedCuts) {
    for (const panel of panels) {
      if (cut.panelIds?.includes(panel.id) && isPdfPanel(panel)) {
        neededPages.add(panel.pageNumber);
      }
    }
  }
  const pageList = [...neededPages].sort((a, b) => a - b);
  const rowsByPage = new Map();
  const pagePack = new Map();
  const useResearchCache = pdfHash === TIME_REVIEW_LAB_PDF_SHA256 && researchOcrCache;

  for (let i = 0; i < pageList.length; i += 1) {
    if (signal?.aborted) {
      return { ok: false, reason: "中断されました", candidates: [], stubs: [], timing, meta: { projectId, pdfHash } };
    }
    const pageNumber = pageList[i];
    const yield0 = performance.now();
    await onProgress?.({
      phase: "page",
      pageNumber,
      done: i,
      total: pageList.length,
      message: `TIME欄を収集中 ${i + 1}/${pageList.length}ページ`,
    });
    await yieldToUi();
    timing.yieldMs += Math.round(performance.now() - yield0);

    const rendered = await renderPage(pageNumber);
    const imageData = rendered?.imageData;
    if (!imageData) continue;
    const width = imageData.width;
    const height = imageData.height;
    const detailed = detectPageFramesDetailed(imageData, pageNumber);
    const grid = analyzeTableGrid(imageData, { pageNumber });
    const structure = Array.isArray(detailed) ? null : detailed?.structure;
    const pictureInputs = resolveMeasurePictureInputs({
      structure,
      tableAnalysis: grid,
      imageData,
    });
    const measured = measureCutPage({
      imageData,
      pageNumber,
      pictureLeft: pictureInputs.pictureLeft,
      pictureRight: pictureInputs.pictureRight,
      columns: pictureInputs.columns,
      rows: pictureInputs.rows,
    });
    const rows = (measured?.rows ?? []).map((row, index) => ({
      ...row,
      pageNumber,
      rowNumber: index + 1,
      sourceRowNumber: index + 1,
    }));
    const timeColumn = locateTimeColumn({
      pictureLeft: pictureInputs.pictureLeft,
      pictureRight: pictureInputs.pictureRight,
      columns: pictureInputs.columns,
    });
    const marks = measureTimeMarks({
      imageData,
      pictureLeft: pictureInputs.pictureLeft,
      pictureRight: pictureInputs.pictureRight,
      columns: pictureInputs.columns,
      rows,
    });
    rowsByPage.set(pageNumber, rows);
    pagePack.set(pageNumber, { imageData, width, height, rows, marks, timeColumn });
    timing.pages += 1;
    // Release canvas if provided
    if (rendered?.canvas) {
      rendered.canvas.width = 0;
      rendered.canvas.height = 0;
    }
  }

  const spans = mapCutsToRowSpans({ cuts: limitedCuts, panels, rowsByPage });
  const candidates = [];
  const stubs = [];
  const claimed = new Set();

  for (const span of spans) {
    if (!span.start || !span.end) {
      stubs.push(buildNonOcrReviewStub({
        cutNumber: span.cutNumber,
        bucket: REVIEW_BUCKET.NO_MARK,
        note: `Cut内部ID ${span.cutId}：Panel行を特定できない`,
      }));
      Object.assign(stubs.at(-1), { cutId: span.cutId, ocrSource: "none" });
      continue;
    }

    const ownedMarks = [];
    const ownedInk = [];
    for (const [pageNumber, pack] of pagePack) {
      for (let i = 0; i < pack.marks.length; i += 1) {
        const mark = pack.marks[i];
        const rowNumber = i + 1;
        if (!inRange(pageNumber, rowNumber, span.start, span.end)) continue;
        if (mark.state === "mark") {
          ownedMarks.push({
            pageNumber,
            rowNumber,
            mark,
            cell: timeCellRect(pack.timeColumn, pack.rows[i], pack.width, pack.height),
            pack,
          });
        } else if (mark.state === "empty" && ((mark.top ?? 0) + (mark.bottom ?? 0) >= 120)) {
          ownedInk.push({ pageNumber, rowNumber });
        }
      }
    }

    if (ownedMarks.length === 0) {
      stubs.push(buildNonOcrReviewStub({
        cutNumber: span.cutNumber,
        pageNumber: span.end.page,
        rowNumber: span.end.row,
        bucket: REVIEW_BUCKET.NO_MARK,
        note: `Cut内部ID ${span.cutId}：範囲内にTIME markなし`,
      }));
      Object.assign(stubs.at(-1), { cutId: span.cutId, ocrSource: "none" });
      continue;
    }

    if (ownedMarks.length > 1) {
      stubs.push(buildNonOcrReviewStub({
        cutNumber: span.cutNumber,
        pageNumber: ownedMarks[0].pageNumber,
        rowNumber: ownedMarks[0].rowNumber,
        bucket: REVIEW_BUCKET.MULTIPLE_MARK,
        note: `Cut内部ID ${span.cutId}：TIME mark ${ownedMarks.length}件`,
      }));
      Object.assign(stubs.at(-1), { cutId: span.cutId, ocrSource: "none", markCount: ownedMarks.length });
      continue;
    }

    const sole = ownedMarks[0];
    const markForElig = {
      cell: sole.cell,
      markTop: sole.mark.top,
      markBottom: sole.mark.bottom,
    };
    if (isSlashTipSuspect(markForElig)) {
      stubs.push(buildNonOcrReviewStub({
        cutNumber: span.cutNumber,
        pageNumber: sole.pageNumber,
        rowNumber: sole.rowNumber,
        bucket: REVIEW_BUCKET.OTHER,
        note: `Cut内部ID ${span.cutId}：斜線先端疑い`,
      }));
      Object.assign(stubs.at(-1), { cutId: span.cutId, ocrSource: "none" });
      continue;
    }

    const eligibility = classifyTimeOcrEligibility({
      cutState: "registrable",
      markCount: 1,
      mark: markForElig,
      siblingInkOnlyCount: ownedInk.length,
    });
    if (!eligibility.eligible) {
      stubs.push(buildNonOcrReviewStub({
        cutNumber: span.cutNumber,
        pageNumber: sole.pageNumber,
        rowNumber: sole.rowNumber,
        bucket: REVIEW_BUCKET.OTHER,
        note: `Cut内部ID ${span.cutId}：${eligibility.reason}`,
      }));
      Object.assign(stubs.at(-1), { cutId: span.cutId, ocrSource: "none" });
      continue;
    }

    const { pack } = sole;
    const idx = sole.rowNumber - 1;
    const geometry = buildTimeReviewGeometry({
      imageData: pack.imageData,
      cell: sole.cell,
      timeColumn: pack.timeColumn,
      rows: pack.rows,
      rowIndex: idx,
      width: pack.width,
      height: pack.height,
    });

    // Eager: focus (default view) + E (OCR geometry). Surround/diag lazy via ensureCrop.
    const cropFocus = await rectToBlobUrl(pack.imageData, geometry.focus);
    const cropE = await rectToBlobUrl(pack.imageData, geometry.normal);
    const cropG = await rectToBlobUrl(pack.imageData, geometry.bottom);
    timing.crops += 3;
    timing.blobBytesApprox = (timing.blobBytesApprox ?? 0)
      + (geometry.focus?.width ?? 0) * (geometry.focus?.height ?? 0) * 4
      + (geometry.normal?.width ?? 0) * (geometry.normal?.height ?? 0) * 4
      + (geometry.bottom?.width ?? 0) * (geometry.bottom?.height ?? 0) * 4;

    let rawE = "";
    let rawG = "";
    let ocrSource = "none-web";
    if (useResearchCache) {
      const hit = lookupResearchPixelOcr(researchOcrCache, sole.pageNumber, sole.rowNumber);
      if (hit) {
        rawE = hit.rawE;
        rawG = hit.rawG;
        ocrSource = hit.source;
        timing.ocrCacheHits += 1;
      }
    }

    const alignNotes = geometry.alignment?.notes ?? [];
    const candidate = buildProjectReviewCandidate({
      cutId: span.cutId,
      cutNumber: span.cutNumber,
      pageNumber: sole.pageNumber,
      rowNumber: sole.rowNumber,
      panelCount: span.panelCount,
      markCount: 1,
      inkOnlyCount: ownedInk.length,
      eligibility,
      rawE,
      rawG,
      ocrSource,
      cropE,
      cropG,
      cropFocus,
      cropSurround: null,
      cropDiag: null,
      cropContext: null,
      geometry: {
        pageNumber: sole.pageNumber,
        rowNumber: sole.rowNumber,
        pageWidth: pack.width,
        pageHeight: pack.height,
        cell: geometry.cell,
        normal: geometry.normal,
        focus: geometry.focus,
        bottom: geometry.bottom,
        surround: geometry.surround,
        inkOutsideNormal: geometry.alignment?.inkOutsideNormal ?? null,
      },
      alignmentNotes: alignNotes,
      note: [
        ocrSource === "research-pixel-cache"
          ? "OCR文字列は同一PDF指紋の研究キャッシュ（page|row）。正解GTではない。"
          : "Webには尺認識器がない。画像を見て手入力または確認のみ。",
        alignNotes[0] ?? null,
      ].filter(Boolean).join(" / "),
    });
    candidates.push(candidate);
    claimed.add(`${sole.pageNumber}|${sole.rowNumber}`);
    timing.marks += 1;

    const yield1 = performance.now();
    await yieldToUi();
    timing.yieldMs += Math.round(performance.now() - yield1);
  }

  // Orphan marks: on collected pages but outside all limited cut spans
  for (const [pageNumber, pack] of pagePack) {
    for (let i = 0; i < pack.marks.length; i += 1) {
      const mark = pack.marks[i];
      if (mark.state !== "mark") continue;
      const rowNumber = i + 1;
      const key = `${pageNumber}|${rowNumber}`;
      if (claimed.has(key)) continue;
      const insideAny = spans.some((span) => span.start && span.end && inRange(pageNumber, rowNumber, span.start, span.end));
      if (insideAny) continue;
      stubs.push(buildNonOcrReviewStub({
        cutNumber: `orphan-${pageNumber}-${rowNumber}`,
        pageNumber,
        rowNumber,
        bucket: REVIEW_BUCKET.ORPHAN,
        note: "いずれのCut範囲にも属さないTIME mark",
      }));
      Object.assign(stubs.at(-1), { cutId: null, ocrSource: "none" });
    }
  }

  timing.collectMs = Math.round(performance.now() - t0);
  await onProgress?.({
    phase: "done",
    message: `収集完了 候補${candidates.length} / スタブ${stubs.length}`,
    done: pageList.length,
    total: pageList.length,
  });

  return {
    ok: true,
    reason: null,
    candidates,
    stubs,
    timing,
    meta: {
      projectId,
      pdfHash,
      cutCount: limitedCuts.length,
      pageCount: pageList.length,
      researchCacheEnabled: Boolean(useResearchCache),
      revision: TIME_REVIEW_PROJECT_REVISION,
    },
  };
}

/**
 * Lazily build surround + diagnostic overlay for one candidate by re-rendering its page.
 * Does not alter OCR fields. Caller must revoke previous blob URLs if replacing.
 */
export async function ensureTimeReviewExtraCrops({
  candidate = null,
  renderPage = null,
} = {}) {
  if (!candidate?.geometry?.cell || typeof renderPage !== "function") {
    return { ok: false, reason: "geometry不足", cropSurround: null, cropDiag: null };
  }
  if (candidate.cropSurround && candidate.cropDiag) {
    return {
      ok: true,
      reason: null,
      cropSurround: candidate.cropSurround,
      cropDiag: candidate.cropDiag,
      cached: true,
    };
  }
  const pageNumber = candidate.geometry.pageNumber ?? candidate.pageNumber;
  const rendered = await renderPage(pageNumber);
  const imageData = rendered?.imageData;
  if (!imageData) {
    return { ok: false, reason: "ページ再描画失敗", cropSurround: null, cropDiag: null };
  }
  const width = imageData.width;
  const height = imageData.height;
  const detailed = detectPageFramesDetailed(imageData, pageNumber);
  const grid = analyzeTableGrid(imageData, { pageNumber });
  const structure = Array.isArray(detailed) ? null : detailed?.structure;
  const pictureInputs = resolveMeasurePictureInputs({
    structure,
    tableAnalysis: grid,
    imageData,
  });
  const measured = measureCutPage({
    imageData,
    pageNumber,
    pictureLeft: pictureInputs.pictureLeft,
    pictureRight: pictureInputs.pictureRight,
    columns: pictureInputs.columns,
    rows: pictureInputs.rows,
  });
  const rows = (measured?.rows ?? []).map((row, index) => ({
    ...row,
    pageNumber,
    rowNumber: index + 1,
  }));
  const timeColumn = locateTimeColumn({
    pictureLeft: pictureInputs.pictureLeft,
    pictureRight: pictureInputs.pictureRight,
    columns: pictureInputs.columns,
  });
  const rowIndex = (candidate.rowNumber ?? 1) - 1;
  const cell = timeCellRect(timeColumn, rows[rowIndex], width, height) ?? candidate.geometry.cell;
  const geometry = buildTimeReviewGeometry({
    imageData,
    cell,
    timeColumn,
    rows,
    rowIndex,
    width,
    height,
  });
  const cropSurround = await rectToBlobUrl(imageData, geometry.surround);
  const cropDiag = await diagOverlayBlobUrl(imageData, geometry);
  if (rendered?.canvas) {
    rendered.canvas.width = 0;
    rendered.canvas.height = 0;
  }
  return {
    ok: true,
    reason: null,
    cropSurround,
    cropDiag,
    cached: false,
    alignmentNotes: geometry.alignment?.notes ?? [],
    inkOutsideNormal: geometry.alignment?.inkOutsideNormal ?? null,
  };
}

export function loadReviewStatusMap(storage, key) {
  try {
    const raw = storage?.getItem?.(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveReviewStatusMap(storage, key, map) {
  storage?.setItem?.(key, JSON.stringify(map ?? {}));
}

export function applyStatusMap(candidates, statusMap) {
  return (candidates ?? []).map((row) => {
    const patch = statusMap?.[row.id];
    if (!patch?.status) return { ...row };
    return {
      ...row,
      status: patch.status,
      confirmedNormalized: patch.confirmedNormalized ?? null,
      confirmedDurationFrames: patch.confirmedDurationFrames ?? null,
      note: patch.note ?? row.note,
    };
  });
}

export { REVIEW_STATUS, REVIEW_BUCKET, reviewStatusLabel };
