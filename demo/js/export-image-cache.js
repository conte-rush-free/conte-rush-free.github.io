import { baseViewportSize } from "./frame-renderer.js";
import { cropPanelImage } from "./panel-image.js?v=p11-0";
import { isPdfPanel } from "./panel-store.js?v=m10-0";

export const EXPORT_WIDTH = 1280;
export const EXPORT_HEIGHT = 720;
export const EXPORT_PDF_SCALE_CAP = 8;
export const EXPORT_CACHE_MAX_ITEMS = 8;
export const EXPORT_LOOKAHEAD_FRAMES = 24;
export const EXPORT_RENDER_CANVAS_COUNT = 1;

function revoke(entry) {
  if (entry?.url) {
    URL.revokeObjectURL(entry.url);
  }
  const canvas = entry?.canvas;
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function motionMaxScaleForPanel(motions, panelId) {
  let maxScale = 1;
  if (!motions) {
    return maxScale;
  }
  for (const set of motions) {
    const panelMotion = set.motions.find((item) => item.panelId === panelId);
    if (panelMotion) {
      maxScale = Math.max(maxScale, panelMotion.from.scale, panelMotion.to.scale, 1);
      continue;
    }
    const cutMotion = set.motions.find((item) => item && !item.panelId);
    if (!cutMotion) {
      continue;
    }
    maxScale = Math.max(maxScale, cutMotion.from.scale, cutMotion.to.scale, 1);
  }
  return maxScale;
}

export async function computeExportPdfScale(pdfDocument, panel, motionMaxScale) {
  const page = await pdfDocument.getPage(panel.pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const panelWidth = Math.max(1, panel.width * viewport.width);
  const panelHeight = Math.max(1, panel.height * viewport.height);
  const base = baseViewportSize(panelWidth, panelHeight);
  const needed =
    (EXPORT_WIDTH * Math.max(1, motionMaxScale)) / Math.max(base.width, 1);
  return Math.min(EXPORT_PDF_SCALE_CAP, Math.max(1, needed));
}

function canvasFromRenderable(rendered) {
  if (rendered?.canvas) {
    return rendered.canvas;
  }
  const image = rendered?.image;
  if (
    typeof HTMLCanvasElement !== "undefined" &&
    image instanceof HTMLCanvasElement
  ) {
    return image;
  }
  if (!image) {
    throw new Error("書き出し画像を作れませんでした。");
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, rendered.width || image.width || image.naturalWidth || 1);
  canvas.height = Math.max(1, rendered.height || image.height || image.naturalHeight || 1);
  canvas.getContext("2d").drawImage(image, 0, 0);
  return canvas;
}

async function rasterizePanel(pdfDocument, panel, scale, getRenderable) {
  if (getRenderable) {
    const rendered = await getRenderable(panel, {
      purpose: "export",
      scale,
      pdfDocument,
    });
    return canvasFromRenderable(rendered);
  }
  return cropPanelImage(pdfDocument, panel, { scale });
}

export function createExportImageCache({
  getRenderable,
  maxItems = EXPORT_CACHE_MAX_ITEMS,
} = {}) {
  const items = new Map();
  const inflight = new Map();
  const limit = Math.max(1, Number(maxItems) || EXPORT_CACHE_MAX_ITEMS);
  let prepareCount = 0;
  let evictCount = 0;
  let closed = false;
  const revokedUrls = [];

  function touch(panelId) {
    const entry = items.get(panelId);
    if (!entry) {
      return null;
    }
    items.delete(panelId);
    items.set(panelId, entry);
    return entry;
  }

  function evictIfNeeded(keepId) {
    while (items.size > limit) {
      const oldest = items.keys().next().value;
      if (oldest == null || oldest === keepId) {
        break;
      }
      const entry = items.get(oldest);
      if (entry?.url) {
        revokedUrls.push(entry.url);
      }
      revoke(entry);
      items.delete(oldest);
      evictCount += 1;
    }
  }

  function get(panelId) {
    return touch(panelId);
  }

  function has(panelId) {
    return items.has(panelId);
  }

  async function prepare(pdfDocument, panel, motionMaxScale) {
    if (closed) {
      throw new Error("export cache closed");
    }
    const previous = items.get(panel.id);
    if (previous) {
      return touch(panel.id);
    }
    const pending = inflight.get(panel.id);
    if (pending) {
      return pending;
    }
    const work = (async () => {
      let scale = null;
      let canvas;
      if (isPdfPanel(panel)) {
        scale = await computeExportPdfScale(pdfDocument, panel, motionMaxScale);
        canvas = await rasterizePanel(pdfDocument, panel, scale, getRenderable);
      } else {
        canvas = await rasterizePanel(pdfDocument, panel, undefined, getRenderable);
      }
      prepareCount += 1;
      const entry = { canvas, image: canvas, scale };
      if (closed) {
        revoke(entry);
        return entry;
      }
      if (items.has(panel.id)) {
        revoke(items.get(panel.id));
        items.delete(panel.id);
      }
      items.set(panel.id, entry);
      evictIfNeeded(panel.id);
      return entry;
    })();
    inflight.set(panel.id, work);
    try {
      return await work;
    } finally {
      inflight.delete(panel.id);
    }
  }

  function clear() {
    closed = true;
    for (const entry of items.values()) {
      if (entry?.url) {
        revokedUrls.push(entry.url);
      }
      revoke(entry);
    }
    items.clear();
    inflight.clear();
  }

  return {
    get,
    has,
    prepare,
    clear,
    size() {
      return items.size;
    },
    keys() {
      return [...items.keys()];
    },
    maxItems: limit,
    stats() {
      return {
        size: items.size,
        maxItems: limit,
        prepareCount,
        evictCount,
        keys: [...items.keys()],
        revokedUrls: [...revokedUrls],
      };
    },
  };
}
