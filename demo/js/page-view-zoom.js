export const VIEW_ZOOM_MIN = 0.5;
export const VIEW_ZOOM_MAX = 3;
export const VIEW_ZOOM_STEP = 0.25;
export const VIEW_ZOOM_FIT = 1;

export function clampViewZoom(value) {
  const zoom = Number(value);
  if (!Number.isFinite(zoom)) {
    return VIEW_ZOOM_FIT;
  }
  return Math.min(VIEW_ZOOM_MAX, Math.max(VIEW_ZOOM_MIN, zoom));
}

export function snapViewZoom(value) {
  const zoom = clampViewZoom(value);
  const steps = Math.round(zoom / VIEW_ZOOM_STEP);
  return clampViewZoom(steps * VIEW_ZOOM_STEP);
}

export function stepViewZoom(current, direction) {
  const delta = direction < 0 ? -VIEW_ZOOM_STEP : VIEW_ZOOM_STEP;
  return snapViewZoom(clampViewZoom(current) + delta);
}

export function formatViewZoomLabel(zoom) {
  return `${Math.round(clampViewZoom(zoom) * 100)}%`;
}

export function zoomedBoxSize(unscaledWidth, unscaledHeight, zoom) {
  const next = clampViewZoom(zoom);
  return {
    width: Math.max(1, Math.round(Number(unscaledWidth) || 0) * next),
    height: Math.max(1, Math.round(Number(unscaledHeight) || 0) * next),
  };
}

export function clientToNormalized(bounds, clientX, clientY) {
  const width = Math.max(Number(bounds?.width) || 0, 1);
  const height = Math.max(Number(bounds?.height) || 0, 1);
  const left = Number(bounds?.left) || 0;
  const top = Number(bounds?.top) || 0;
  const x = (Number(clientX) - left) / width;
  const y = (Number(clientY) - top) / height;
  return {
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
  };
}

export function scrollExtent({
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
} = {}) {
  return {
    maxScrollLeft: Math.max(
      0,
      (Number(contentWidth) || 0) - (Number(viewportWidth) || 0),
    ),
    maxScrollTop: Math.max(
      0,
      (Number(contentHeight) || 0) - (Number(viewportHeight) || 0),
    ),
  };
}

export function pdfAnchorFromClientGeometry({
  viewportCenterX = 0,
  viewportCenterY = 0,
  pageLeft = 0,
  pageTop = 0,
  pageWidth = 0,
  pageHeight = 0,
} = {}) {
  const width = Math.max(Number(pageWidth) || 0, 1);
  const height = Math.max(Number(pageHeight) || 0, 1);
  return {
    x: (Number(viewportCenterX) - Number(pageLeft)) / width,
    y: (Number(viewportCenterY) - Number(pageTop)) / height,
  };
}

export function pdfPointAtViewportCenter({
  viewportLeft = 0,
  viewportTop = 0,
  viewportWidth = 0,
  viewportHeight = 0,
  stageLeft = 0,
  stageTop = 0,
  stageWidth = 0,
  stageHeight = 0,
} = {}) {
  return pdfAnchorFromClientGeometry({
    viewportCenterX: Number(viewportLeft) + Number(viewportWidth) / 2,
    viewportCenterY: Number(viewportTop) + Number(viewportHeight) / 2,
    pageLeft: stageLeft,
    pageTop: stageTop,
    pageWidth: stageWidth,
    pageHeight: stageHeight,
  });
}

export function axisOverflow({ contentSize = 0, viewportSize = 0 } = {}) {
  return Math.max(0, (Number(contentSize) || 0) - (Number(viewportSize) || 0)) > 0;
}

export function classifyAnchorAxis({
  before,
  after,
  maxScroll = 0,
  desiredScroll,
  tolerance = 1e-3,
} = {}) {
  const delta = Math.abs(Number(after) - Number(before));
  if (delta <= (Number(tolerance) || 0)) {
    return "preserved";
  }
  const max = Number(maxScroll) || 0;
  const desired = Number(desiredScroll);
  const atBound =
    max <= 0 ||
    (Number.isFinite(desired) && (desired <= 0 || desired >= max));
  return atBound ? "unavoidable-clamp" : "anchor-error";
}

export function scrollToKeepPdfPointCentered({
  viewportWidth = 0,
  viewportHeight = 0,
  scrollWidth = 0,
  scrollHeight = 0,
  stageOffsetLeft = 0,
  stageOffsetTop = 0,
  stageWidth = 0,
  stageHeight = 0,
  pdfX = 0.5,
  pdfY = 0.5,
} = {}) {
  const viewW = Math.max(Number(viewportWidth) || 0, 0);
  const viewH = Math.max(Number(viewportHeight) || 0, 0);
  const extent = scrollExtent({
    contentWidth: Math.max(Number(scrollWidth) || 0, viewW),
    contentHeight: Math.max(Number(scrollHeight) || 0, viewH),
    viewportWidth: viewW,
    viewportHeight: viewH,
  });
  const targetX = Number(stageOffsetLeft) + Number(pdfX) * Number(stageWidth);
  const targetY = Number(stageOffsetTop) + Number(pdfY) * Number(stageHeight);
  return {
    scrollLeft: Math.min(extent.maxScrollLeft, Math.max(0, targetX - viewW / 2)),
    scrollTop: Math.min(extent.maxScrollTop, Math.max(0, targetY - viewH / 2)),
  };
}

export function measureZoomViewport(viewerEl, stageEl) {
  if (!viewerEl || !stageEl || typeof viewerEl.getBoundingClientRect !== "function") {
    return null;
  }
  const viewerRect = viewerEl.getBoundingClientRect();
  const stageRect = stageEl.getBoundingClientRect();
  const viewportLeft = viewerRect.left + (Number(viewerEl.clientLeft) || 0);
  const viewportTop = viewerRect.top + (Number(viewerEl.clientTop) || 0);
  return {
    viewportLeft,
    viewportTop,
    viewportWidth: Number(viewerEl.clientWidth) || 0,
    viewportHeight: Number(viewerEl.clientHeight) || 0,
    stageLeft: stageRect.left,
    stageTop: stageRect.top,
    stageWidth: stageRect.width,
    stageHeight: stageRect.height,
  };
}

export function measureZoomScrollMetrics(viewerEl, stageEl) {
  const viewport = measureZoomViewport(viewerEl, stageEl);
  if (!viewport) {
    return null;
  }
  return {
    viewportWidth: viewport.viewportWidth,
    viewportHeight: viewport.viewportHeight,
    scrollWidth: Number(viewerEl.scrollWidth) || 0,
    scrollHeight: Number(viewerEl.scrollHeight) || 0,
    stageOffsetLeft:
      viewport.stageLeft - viewport.viewportLeft + (Number(viewerEl.scrollLeft) || 0),
    stageOffsetTop:
      viewport.stageTop - viewport.viewportTop + (Number(viewerEl.scrollTop) || 0),
    stageWidth: viewport.stageWidth,
    stageHeight: viewport.stageHeight,
  };
}

export function applyViewZoom({
  stageEl,
  boxEl,
  viewerEl,
  canvasEl,
  zoom,
} = {}) {
  const next = clampViewZoom(zoom);
  if (stageEl) {
    stageEl.style.setProperty("--view-zoom", String(next));
    stageEl.style.transform = next === VIEW_ZOOM_FIT ? "" : `scale(${next})`;
    stageEl.style.transformOrigin = "top left";
  }
  const unscaledWidth = canvasEl?.offsetWidth || stageEl?.offsetWidth || 0;
  const unscaledHeight = canvasEl?.offsetHeight || stageEl?.offsetHeight || 0;
  const size = zoomedBoxSize(unscaledWidth, unscaledHeight, next);
  if (boxEl) {
    boxEl.style.width = unscaledWidth ? `${size.width}px` : "";
    boxEl.style.height = unscaledHeight ? `${size.height}px` : "";
    boxEl.classList.toggle("is-zoomed", next !== VIEW_ZOOM_FIT);
  }
  if (viewerEl) {
    viewerEl.classList.toggle("is-zoomed", next !== VIEW_ZOOM_FIT);
  }
  return next;
}

let zoomRestoreGeneration = 0;

export function applyCenteredViewZoom({
  stageEl,
  boxEl,
  viewerEl,
  canvasEl,
  zoom,
  preserveCenter = true,
} = {}) {
  const generation = ++zoomRestoreGeneration;
  const before =
    preserveCenter && viewerEl && stageEl
      ? measureZoomViewport(viewerEl, stageEl)
      : null;
  const anchor = before ? pdfPointAtViewportCenter(before) : null;
  const next = applyViewZoom({ stageEl, boxEl, viewerEl, canvasEl, zoom });
  if (generation !== zoomRestoreGeneration) {
    return { zoom: next, anchor, generation };
  }
  if (anchor && viewerEl && stageEl) {
    const metrics = measureZoomScrollMetrics(viewerEl, stageEl);
    if (metrics && generation === zoomRestoreGeneration) {
      const scroll = scrollToKeepPdfPointCentered({
        ...metrics,
        pdfX: anchor.x,
        pdfY: anchor.y,
      });
      viewerEl.scrollLeft = scroll.scrollLeft;
      viewerEl.scrollTop = scroll.scrollTop;
    }
  } else if (!preserveCenter && viewerEl) {
    viewerEl.scrollLeft = 0;
    viewerEl.scrollTop = 0;
  }
  return { zoom: next, anchor, generation };
}
