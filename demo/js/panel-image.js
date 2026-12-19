export const PREVIEW_SCALE = 1.5;
/** Cut/Panel list thumbs. CSS is ~2.625rem×24px; 2× retina is about 84×48. */
export const THUMBNAIL_SCALE = 0.25;
export const ONION_TARGET_SIZE = 1280;
export const ONION_PDF_SCALE_CAP = 3;
export const PANEL_CROP_TIMEOUT_MS = 20_000;
/** Matches Rush crop scale so confirmed rasters stay sharp in playback. */
export const INDEPENDENT_PANEL_SCALE = 2;
export const INDEPENDENT_PANEL_MAX_EDGE = 2048;

export function clampIndependentPanelSize(width, height, maxEdge = INDEPENDENT_PANEL_MAX_EDGE) {
  const w = Math.max(1, Math.round(Number(width) || 1));
  const h = Math.max(1, Math.round(Number(height) || 1));
  const longest = Math.max(w, h);
  if (longest <= maxEdge) {
    return { width: w, height: h };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

export async function computeOnionPdfScale(pdfDocument, panel) {
  const page = await pdfDocument.getPage(panel.pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const panelWidth = Math.max(1, panel.width * viewport.width);
  const panelHeight = Math.max(1, panel.height * viewport.height);
  const longest = Math.max(panelWidth, panelHeight);
  const needed = ONION_TARGET_SIZE / longest;
  return Math.min(ONION_PDF_SCALE_CAP, Math.max(1, needed));
}

export function panelCropPixels(x, y, width, height, canvasWidth, canvasHeight) {
  let sx = Math.floor(x * canvasWidth);
  let sy = Math.floor(y * canvasHeight);
  let sw = Math.ceil(width * canvasWidth);
  let sh = Math.ceil(height * canvasHeight);

  if (sx < 0) {
    sw += sx;
    sx = 0;
  }
  if (sy < 0) {
    sh += sy;
    sy = 0;
  }

  sw = Math.min(sw, canvasWidth - sx);
  sh = Math.min(sh, canvasHeight - sy);
  sw = Math.max(1, sw);
  sh = Math.max(1, sh);

  if (sx + sw > canvasWidth) {
    sx = Math.max(0, canvasWidth - sw);
  }
  if (sy + sh > canvasHeight) {
    sy = Math.max(0, canvasHeight - sh);
  }

  return { sx, sy, sw, sh };
}

export async function cropPanelImage(pdfDocument, panel, options = {}) {
  const scale = options.scale ?? PREVIEW_SCALE;
  let timeoutId;
  let renderTask;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      try {
        renderTask?.cancel();
      } catch {
        // cancel is best-effort
      }
      reject(new Error("Panel画像の生成がタイムアウトしました。"));
    }, PANEL_CROP_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      (async () => {
        const page = await pdfDocument.getPage(panel.pageNumber);
        const viewport = page.getViewport({ scale });

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = Math.max(1, Math.floor(viewport.width));
        pageCanvas.height = Math.max(1, Math.floor(viewport.height));
        const pageContext = pageCanvas.getContext("2d");

        renderTask = page.render({
          canvasContext: pageContext,
          viewport,
        });
        await renderTask.promise;

        const { sx, sy, sw, sh } = panelCropPixels(
          panel.x,
          panel.y,
          panel.width,
          panel.height,
          pageCanvas.width,
          pageCanvas.height,
        );

        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = sw;
        cropCanvas.height = sh;
        cropCanvas.getContext("2d").drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

        pageCanvas.width = 0;
        pageCanvas.height = 0;

        return cropCanvas;
      })(),
      timeout,
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function cropPanelImageToIndependentPng(pdfDocument, panel, options = {}) {
  const scale = options.scale ?? INDEPENDENT_PANEL_SCALE;
  const canvas = await cropPanelImage(pdfDocument, panel, { scale });
  let scaled = null;
  try {
    const size = clampIndependentPanelSize(canvas.width, canvas.height);
    let exportCanvas = canvas;
    if (size.width !== canvas.width || size.height !== canvas.height) {
      scaled = document.createElement("canvas");
      scaled.width = size.width;
      scaled.height = size.height;
      scaled.getContext("2d").drawImage(canvas, 0, 0, size.width, size.height);
      exportCanvas = scaled;
    }
    const blob = await new Promise((resolve, reject) => {
      exportCanvas.toBlob((next) => {
        if (!next) {
          reject(new Error("確定Panelの画像を保存できませんでした。"));
          return;
        }
        resolve(next);
      }, "image/png");
    });
    return {
      blob,
      mimeType: "image/png",
      width: size.width,
      height: size.height,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (scaled) {
      scaled.width = 0;
      scaled.height = 0;
    }
  }
}

export function canvasToObjectUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("プレビュー画像を作れませんでした。"));
        return;
      }
      resolve(URL.createObjectURL(blob));
    }, "image/png");
  });
}

export async function renderableToObjectUrl(renderable) {
  const source = renderable?.canvas ?? renderable?.image;
  if (source instanceof HTMLCanvasElement) {
    return canvasToObjectUrl(source);
  }
  if (!source) {
    throw new Error("プレビュー画像を作れませんでした。");
  }
  const width = Math.max(
    1,
    renderable.width || source.width || source.naturalWidth || 1,
  );
  const height = Math.max(
    1,
    renderable.height || source.height || source.naturalHeight || 1,
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(source, 0, 0);
  try {
    return await canvasToObjectUrl(canvas);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
