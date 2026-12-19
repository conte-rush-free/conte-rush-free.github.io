import { isPdfPanel } from "./panel-store.js?v=m10-1";
import { IMAGE_PURPOSE } from "./panel-image-provider.js?v=p11-0";

export const PANEL_EXPORT_PNG = "png";
export const PANEL_EXPORT_JPEG = "jpeg";
export const PANEL_EXPORT_PNG_MIME = "image/png";
export const PANEL_EXPORT_JPEG_MIME = "image/jpeg";
export const PANEL_EXPORT_JPEG_QUALITY = 0.92;
export const PANEL_FILE_SCALE = 1;

export function normalizePanelExportFormat(format) {
  const value = String(format ?? "").toLowerCase();
  if (value === PANEL_EXPORT_JPEG || value === "jpg" || value === PANEL_EXPORT_JPEG_MIME) {
    return PANEL_EXPORT_JPEG;
  }
  return PANEL_EXPORT_PNG;
}

export function panelExportExtension(format) {
  return normalizePanelExportFormat(format) === PANEL_EXPORT_JPEG ? "jpg" : "png";
}

export function panelExportMime(format) {
  return normalizePanelExportFormat(format) === PANEL_EXPORT_JPEG
    ? PANEL_EXPORT_JPEG_MIME
    : PANEL_EXPORT_PNG_MIME;
}

export function sanitizeFilePart(raw) {
  return String(raw ?? "")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

export function panelFallbackFileStem(panelId) {
  const raw = String(panelId ?? "").trim();
  const withoutPrefix = raw.replace(/^panel-/i, "");
  if (/^\d+$/.test(withoutPrefix)) {
    return `panel-${withoutPrefix.slice(-6).padStart(6, "0")}`;
  }
  const hex = raw.replace(/[^0-9a-fA-F]/g, "");
  if (hex.length >= 6) {
    return `panel-${hex.slice(-6).toLowerCase()}`;
  }
  const safe = sanitizeFilePart(raw)
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `panel-${safe || "unknown"}`;
}

function cutFileToken(cutNumber) {
  const cut = sanitizeFilePart(cutNumber).replace(/\s+/g, "");
  if (!cut) {
    return null;
  }
  if (/^\d+$/.test(cut)) {
    return `C${cut.slice(-6).padStart(3, "0")}`;
  }
  return `C${cut}`;
}

function panelFileToken(panelNumber) {
  const number = Number(panelNumber);
  if (!Number.isInteger(number) || number < 1) {
    return null;
  }
  return `P${String(number).padStart(2, "0")}`;
}

export function panelExportFileName({
  cutNumber = null,
  panelNumber = null,
  panelId = "",
  format = PANEL_EXPORT_PNG,
} = {}) {
  const extension = panelExportExtension(format);
  const cut = cutFileToken(cutNumber);
  const panel = panelFileToken(panelNumber);
  if (cut && panel) {
    return `${cut}_${panel}.${extension}`;
  }
  return `${panelFallbackFileStem(panelId)}.${extension}`;
}

export function createPanelExportBusy() {
  const busy = new Set();
  return {
    tryBegin(panelId) {
      if (!panelId || busy.has(panelId)) {
        return false;
      }
      busy.add(panelId);
      return true;
    },
    end(panelId) {
      busy.delete(panelId);
    },
    has(panelId) {
      return busy.has(panelId);
    },
  };
}

function defaultCreateCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
}

export function compositeCanvasOntoWhite(source, createCanvas = defaultCreateCanvas) {
  const width = Math.max(1, source?.width || source?.naturalWidth || 0);
  const height = Math.max(1, source?.height || source?.naturalHeight || 0);
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("画像を書き出せませんでした。");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0);
  return canvas;
}

export function renderableToExportCanvas(renderable, createCanvas = defaultCreateCanvas) {
  const source = renderable?.canvas ?? renderable?.image;
  if (!source) {
    throw new Error("Panel画像を準備できませんでした。");
  }
  const width = Math.max(
    0,
    renderable.width || source.width || source.naturalWidth || 0,
  );
  const height = Math.max(
    0,
    renderable.height || source.height || source.naturalHeight || 0,
  );
  if (width < 1 || height < 1) {
    throw new Error("Panel画像を準備できませんでした。");
  }
  const alreadyCanvas =
    (typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement) ||
    (typeof source?.getContext === "function" && Number.isFinite(source.width));
  if (alreadyCanvas && source.width === width && source.height === height) {
    return source;
  }
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("画像を書き出せませんでした。");
  }
  context.drawImage(source, 0, 0);
  return canvas;
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    if (typeof canvas?.toBlob !== "function") {
      reject(new Error("画像を書き出せませんでした。"));
      return;
    }
    const finish = (blob) => {
      if (!blob || blob.size < 1) {
        reject(new Error("画像を書き出せませんでした。"));
        return;
      }
      resolve(blob);
    };
    try {
      if (mimeType === PANEL_EXPORT_JPEG_MIME) {
        canvas.toBlob(finish, mimeType, quality);
      } else {
        canvas.toBlob(finish, mimeType);
      }
    } catch (error) {
      reject(error);
    }
  });
}

export async function encodePanelExportBlob(sourceCanvas, format, options = {}) {
  const normalized = normalizePanelExportFormat(format);
  const mimeType = panelExportMime(normalized);
  const quality = normalized === PANEL_EXPORT_JPEG ? PANEL_EXPORT_JPEG_QUALITY : null;
  const createCanvas = options.createCanvas ?? defaultCreateCanvas;
  const toBlob = options.toBlob ?? canvasToBlob;
  let canvas = sourceCanvas;
  let composed = false;
  if (normalized === PANEL_EXPORT_JPEG) {
    canvas = compositeCanvasOntoWhite(sourceCanvas, createCanvas);
    composed = true;
  }
  const blob = await toBlob(canvas, mimeType, quality ?? undefined);
  if (!blob || blob.size < 1) {
    throw new Error("画像を書き出せませんでした。");
  }
  if (blob.type && blob.type !== mimeType) {
    throw new Error("画像を書き出せませんでした。");
  }
  return {
    blob,
    mimeType,
    quality,
    composedWhite: composed,
    width: sourceCanvas.width,
    height: sourceCanvas.height,
  };
}

export async function preparePanelExport({
  panel,
  format = PANEL_EXPORT_PNG,
  cutNumber = null,
  panelNumber = null,
  pdfDocument = null,
  getRenderable,
  enqueueCrop = (work) => work(),
  encode = encodePanelExportBlob,
  createCanvas,
} = {}) {
  if (!panel?.id) {
    throw new Error("この Panel はありません。");
  }
  if (typeof getRenderable !== "function") {
    throw new Error("Panel画像を準備できませんでした。");
  }
  const normalized = normalizePanelExportFormat(format);
  const isPdf = isPdfPanel(panel);
  if (isPdf && !pdfDocument) {
    throw new Error("PDFが読み込まれていません。");
  }
  const renderable = await enqueueCrop(() =>
    getRenderable(panel, {
      purpose: IMAGE_PURPOSE.FILE,
      scale: isPdf ? PANEL_FILE_SCALE : undefined,
      pdfDocument,
    }),
  );
  const canvas = renderableToExportCanvas(renderable, createCanvas);
  const encoded = await encode(canvas, normalized, { createCanvas });
  return {
    ...encoded,
    fileName: panelExportFileName({
      cutNumber,
      panelNumber,
      panelId: panel.id,
      format: normalized,
    }),
    format: normalized,
    panelId: panel.id,
  };
}

export function panelExportErrorMessage(error) {
  const message = String(error?.message ?? "").trim();
  if (message) {
    return message;
  }
  return "画像の書き出しに失敗しました。";
}
