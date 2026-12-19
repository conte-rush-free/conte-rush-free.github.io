import { PANEL_CROP_TIMEOUT_MS } from "./panel-image.js?v=c4-cold-start-150-138";

export const PDF_PAGE_SURFACE_LIMIT = 2;

function releaseCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

export function createPdfPageSurfaceCache({
  maxEntries = PDF_PAGE_SURFACE_LIMIT,
  timeoutMs = PANEL_CROP_TIMEOUT_MS,
  createCanvas = () => document.createElement("canvas"),
} = {}) {
  const entries = new Map();
  const inflight = new Map();
  const pageChain = new Map();
  let documentRef = null;
  let token = 0;
  let renders = 0;
  let hits = 0;

  function clear() {
    token += 1;
    for (const entry of entries.values()) releaseCanvas(entry.canvas);
    entries.clear();
    inflight.clear();
    pageChain.clear();
  }

  function bind(pdfDocument) {
    if (pdfDocument === documentRef) return;
    documentRef = pdfDocument;
    clear();
  }

  function touch(id) {
    const entry = entries.get(id);
    if (!entry) return;
    entries.delete(id);
    entries.set(id, entry);
  }

  function evict(keepId) {
    for (const [id, entry] of [...entries]) {
      if (entries.size <= maxEntries) break;
      if (id === keepId || entry.refs > 0) continue;
      releaseCanvas(entry.canvas);
      entries.delete(id);
    }
  }

  function lockPage(pageNumber, work) {
    const previous = pageChain.get(pageNumber) ?? Promise.resolve();
    const run = previous.then(work, work);
    pageChain.set(
      pageNumber,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }

  async function draw(pdfDocument, pageNumber, scale, localToken) {
    const page = await pdfDocument.getPage(pageNumber);
    if (localToken !== token) {
      throw new Error("PDFが切り替わりました。");
    }
    const viewport = page.getViewport({ scale });
    const pageCanvas = createCanvas();
    pageCanvas.width = Math.max(1, Math.floor(viewport.width));
    pageCanvas.height = Math.max(1, Math.floor(viewport.height));
    const context = pageCanvas.getContext("2d");
    let renderTask = null;
    let timer = 0;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        try {
          renderTask?.cancel();
        } catch {
          // cancel is best-effort
        }
        reject(new Error("Panel画像の生成がタイムアウトしました。"));
      }, timeoutMs);
    });
    const painted = (async () => {
      renderTask = page.render({ canvasContext: context, viewport });
      await renderTask.promise;
      return pageCanvas;
    })();
    try {
      return await Promise.race([painted, timeout]);
    } catch (error) {
      releaseCanvas(pageCanvas);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function render(pdfDocument, pageNumber, scale, localToken) {
    try {
      return await draw(pdfDocument, pageNumber, scale, localToken);
    } catch (error) {
      if (error?.name !== "RenderingCancelledException" || localToken !== token) throw error;
      return draw(pdfDocument, pageNumber, scale, localToken);
    }
  }

  async function acquire(pdfDocument, pageNumber, scale) {
    bind(pdfDocument);
    const localToken = token;
    const id = `${localToken}:${pageNumber}:${scale}`;
    const cached = entries.get(id);
    if (cached?.canvas) {
      cached.refs += 1;
      hits += 1;
      touch(id);
      return cached.canvas;
    }
    const pending = inflight.get(id);
    if (pending) {
      const canvas = await pending;
      if (localToken !== token) throw new Error("PDFが切り替わりました。");
      const entry = entries.get(id);
      if (!entry) throw new Error("ページ画像を保持できませんでした。");
      entry.refs += 1;
      hits += 1;
      return canvas;
    }
    renders += 1;
    const promise = lockPage(pageNumber, () => render(pdfDocument, pageNumber, scale, localToken))
      .then((canvas) => {
        inflight.delete(id);
        if (localToken !== token) {
          releaseCanvas(canvas);
          throw new Error("PDFが切り替わりました。");
        }
        entries.set(id, { canvas, refs: 1, pageNumber, scale });
        evict(id);
        return canvas;
      })
      .catch((error) => {
        inflight.delete(id);
        throw error;
      });
    inflight.set(id, promise);
    return promise;
  }

  function release(pdfDocument, pageNumber, scale) {
    const id = `${token}:${pageNumber}:${scale}`;
    const entry = entries.get(id);
    if (!entry) return;
    entry.refs = Math.max(0, entry.refs - 1);
    evict();
  }

  return {
    acquire,
    release,
    clear,
    stats() {
      let bytes = 0;
      for (const entry of entries.values()) {
        bytes += (entry.canvas?.width ?? 0) * (entry.canvas?.height ?? 0) * 4;
      }
      return {
        renders,
        hits,
        entries: entries.size,
        bytes,
      };
    },
  };
}
