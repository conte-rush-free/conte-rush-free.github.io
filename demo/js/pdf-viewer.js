import { noteRasterPerf249 } from "./auto-acquire/pdf-raster-perf-249.js";

export const ACQUIRE_VIEWER_FREEZE_GLOBAL = "__CONTE_RUSH_ACQUIRE_VIEWER_FREEZE";

export function isAcquireViewerFreezeEnabled() {
  try {
    return globalThis[ACQUIRE_VIEWER_FREEZE_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function createPdfViewer(canvas, container) {
  let renderTask = null;
  let renderToken = 0;
  let lastRenderedPage = null;
  let acquireFrozen = false;
  const stats = {
    renderStartN: 0,
    renderOkN: 0,
    cancelN: 0,
    skipN: 0,
  };

  function noteViewer(kind, extra = {}) {
    noteRasterPerf249({
      kind,
      purpose: "viewer",
      pageNumber: extra.pageNumber ?? null,
      ms: extra.ms ?? null,
      extra: {
        frozen: acquireFrozen,
        skipped: extra.skipped === true,
        cancelled: extra.cancelled === true,
      },
    });
  }

  function cancelRender() {
    if (!renderTask) {
      return false;
    }
    renderTask.cancel();
    renderTask = null;
    stats.cancelN += 1;
    noteViewer("viewer-cancel");
    return true;
  }

  function clearCanvas() {
    const context = canvas.getContext("2d");
    if (context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
    canvas.width = 0;
    canvas.height = 0;
    canvas.style.width = "";
    canvas.style.height = "";
  }

  function fitViewport(page) {
    const baseViewport = page.getViewport({ scale: 1 });
    const styles = window.getComputedStyle(container);
    const padX =
      Number.parseFloat(styles.paddingLeft) +
      Number.parseFloat(styles.paddingRight);
    const padY =
      Number.parseFloat(styles.paddingTop) +
      Number.parseFloat(styles.paddingBottom);
    const maxWidth = Math.max(container.clientWidth - padX, 1);
    const maxHeight = Math.max(container.clientHeight - padY, 1);
    const scale = Math.min(
      maxWidth / baseViewport.width,
      maxHeight / baseViewport.height,
    );
    return page.getViewport({ scale });
  }

  async function renderPage(pdfDocument, pageNumber) {
    if (acquireFrozen) {
      stats.skipN += 1;
      noteViewer("viewer-skip", { pageNumber, skipped: true });
      return { ok: true, skipped: true, frozen: true, pageNumber };
    }

    const token = ++renderToken;
    cancelRender();
    stats.renderStartN += 1;
    const started = typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
    noteViewer("viewer-render-start", { pageNumber });

    const page = await pdfDocument.getPage(pageNumber);
    if (token !== renderToken) {
      return { ok: false, cancelled: true, pageNumber };
    }

    const viewport = fitViewport(page);
    const outputScale = window.devicePixelRatio || 1;
    const context = canvas.getContext("2d");

    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const transform =
      outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0];

    const task = page.render({
      canvasContext: context,
      viewport,
      transform,
    });
    renderTask = task;

    try {
      await task.promise;
    } catch (error) {
      if (error?.name === "RenderingCancelledException") {
        noteViewer("viewer-render-cancelled", { pageNumber, cancelled: true });
        return { ok: false, cancelled: true, pageNumber };
      }
      throw error;
    } finally {
      if (renderTask === task) {
        renderTask = null;
      }
    }
    if (token !== renderToken) {
      return { ok: false, cancelled: true, pageNumber };
    }
    lastRenderedPage = pageNumber;
    stats.renderOkN += 1;
    const ended = typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
    noteViewer("viewer-render-ok", { pageNumber, ms: ended - started });
    return { ok: true, pageNumber };
  }

  function clear() {
    renderToken += 1;
    lastRenderedPage = null;
    cancelRender();
    clearCanvas();
  }

  function setAcquireFreeze(next) {
    acquireFrozen = next === true;
    noteViewer(acquireFrozen ? "viewer-freeze-on" : "viewer-freeze-off");
    return acquireFrozen;
  }

  return {
    renderPage,
    clear,
    setAcquireFreeze,
    isAcquireFrozen() {
      return acquireFrozen;
    },
    getAcquireFreezeStats() {
      return { ...stats, frozen: acquireFrozen };
    },
    getLastRenderedPage() {
      return lastRenderedPage;
    },
  };
}
