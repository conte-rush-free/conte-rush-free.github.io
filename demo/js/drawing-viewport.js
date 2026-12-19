export const DRAWING_VIEWPORT_MAX_ZOOM = 4;
export const DRAWING_VIEWPORT_LINE_PX = 16;
export const DRAWING_VIEWPORT_PAGE_PX = 400;
export const DRAWING_VIEWPORT_PIXEL_ZOOM_DIVISOR = 300;
/** Same wheel math as trackpad; used by − / ＋ buttons. */
export const DRAWING_VIEWPORT_BUTTON_WHEEL_PX = 100;
export const DRAWING_VIEWPORT_FIT_CONTAIN = "contain";
export const DRAWING_VIEWPORT_FIT_WIDTH = "width";

function finiteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function positiveNumber(value, fallback = 1) {
  const n = finiteNumber(value, fallback);
  return n > 0 ? n : fallback;
}

export function clampZoom(zoom, minZoom, maxZoom) {
  const lo = finiteNumber(minZoom, 0);
  const hi = finiteNumber(maxZoom, lo);
  const top = hi < lo ? lo : hi;
  const n = Number(zoom);
  if (n === Infinity) {
    return top;
  }
  if (!Number.isFinite(n)) {
    return lo;
  }
  return Math.min(top, Math.max(lo, n));
}

export function fitZoom({
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  mode = DRAWING_VIEWPORT_FIT_CONTAIN,
  maxFit = Infinity,
} = {}) {
  const cw = positiveNumber(contentWidth, 0);
  const ch = positiveNumber(contentHeight, 0);
  const vw = finiteNumber(viewportWidth);
  const vh = finiteNumber(viewportHeight);
  const cap = finiteNumber(maxFit, Infinity);
  if (cw <= 0 || vw <= 0) {
    return 1;
  }
  let next =
    mode === DRAWING_VIEWPORT_FIT_WIDTH || ch <= 0 || vh <= 0
      ? vw / cw
      : Math.min(vw / cw, vh / ch);
  if (!Number.isFinite(next) || next <= 0) {
    next = 1;
  }
  if (Number.isFinite(cap) && cap > 0) {
    next = Math.min(next, cap);
  }
  return next;
}

export function nextZoomFromWheel({
  zoom,
  deltaY,
  deltaMode = 0,
  minZoom = 0,
  maxZoom = DRAWING_VIEWPORT_MAX_ZOOM,
} = {}) {
  let pixels = finiteNumber(deltaY);
  const mode = finiteNumber(deltaMode, 0);
  if (mode === 1) {
    pixels *= DRAWING_VIEWPORT_LINE_PX;
  } else if (mode === 2) {
    pixels *= DRAWING_VIEWPORT_PAGE_PX;
  }
  const current = positiveNumber(zoom, 1);
  const factor = 2 ** (-pixels / DRAWING_VIEWPORT_PIXEL_ZOOM_DIVISOR);
  return clampZoom(current * factor, minZoom, maxZoom);
}

function scaledSize(content, zoom) {
  return finiteNumber(content) * positiveNumber(zoom, 1);
}

function axisOriginRange(scaled, viewport) {
  const size = Math.max(0, finiteNumber(scaled));
  const view = finiteNumber(viewport);
  // Intersection, not containment: the sheet stays reachable if
  // [origin, origin + size] meets [0, view]. That interval is
  // origin ∈ [-size, view] and is continuous through origin = 0
  // whether or not size exceeds view.
  return { min: -size, max: view };
}

export function clampScroll({
  scrollLeft,
  scrollTop,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  const overflow = originToOverflow({
    originX: -finiteNumber(scrollLeft),
    originY: -finiteNumber(scrollTop),
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom,
  });
  return {
    scrollLeft: overflow.scrollLeft,
    scrollTop: overflow.scrollTop,
  };
}

export function clampOrigin({
  originX,
  originY,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  const z = positiveNumber(zoom, 1);
  const x = axisOriginRange(scaledSize(contentWidth, z), viewportWidth);
  const y = axisOriginRange(scaledSize(contentHeight, z), viewportHeight);
  return {
    originX: Math.min(x.max, Math.max(x.min, finiteNumber(originX))),
    originY: Math.min(y.max, Math.max(y.min, finiteNumber(originY))),
  };
}

export function fitOrigin({
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  const z = positiveNumber(zoom, 1);
  return clampOrigin({
    originX: (finiteNumber(viewportWidth) - scaledSize(contentWidth, z)) / 2,
    originY: (finiteNumber(viewportHeight) - scaledSize(contentHeight, z)) / 2,
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom: z,
  });
}

export function originToLayout({
  originX,
  originY,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  const clamped = clampOrigin({
    originX,
    originY,
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom,
  });
  return {
    originX: clamped.originX,
    originY: clamped.originY,
    left: clamped.originX,
    top: clamped.originY,
  };
}

export function originToOverflow({
  originX,
  originY,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  const z = positiveNumber(zoom, 1);
  const laidOut = originToLayout({
    originX,
    originY,
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom: z,
  });
  const scaledW = scaledSize(contentWidth, z);
  const scaledH = scaledSize(contentHeight, z);
  const vw = finiteNumber(viewportWidth);
  const vh = finiteNumber(viewportHeight);
  return {
    originX: laidOut.originX,
    originY: laidOut.originY,
    left: laidOut.left,
    top: laidOut.top,
    marginLeft: scaledW <= vw ? laidOut.originX : 0,
    marginTop: scaledH <= vh ? laidOut.originY : 0,
    scrollLeft: scaledW <= vw ? 0 : Math.max(0, -laidOut.originX),
    scrollTop: scaledH <= vh ? 0 : Math.max(0, -laidOut.originY),
  };
}

export function originAfterZoom({
  originX,
  originY,
  pointerX,
  pointerY,
  oldZoom,
  newZoom,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
} = {}) {
  const previous = positiveNumber(oldZoom, 1);
  const next = positiveNumber(newZoom, previous);
  const px = finiteNumber(pointerX);
  const py = finiteNumber(pointerY);
  const contentX = (px - finiteNumber(originX)) / previous;
  const contentY = (py - finiteNumber(originY)) / previous;
  return clampOrigin({
    originX: px - contentX * next,
    originY: py - contentY * next,
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom: next,
  });
}

export function scrollAfterZoom({
  scrollLeft,
  scrollTop,
  pointerX,
  pointerY,
  oldZoom,
  newZoom,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
} = {}) {
  const next = positiveNumber(newZoom, positiveNumber(oldZoom, 1));
  return originToOverflow({
    ...originAfterZoom({
      originX: -finiteNumber(scrollLeft),
      originY: -finiteNumber(scrollTop),
      pointerX,
      pointerY,
      oldZoom,
      newZoom,
      contentWidth,
      contentHeight,
      viewportWidth,
      viewportHeight,
    }),
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom: next,
  });
}

export function originByPan({
  originX,
  originY,
  dx,
  dy,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  return clampOrigin({
    originX: finiteNumber(originX) + finiteNumber(dx),
    originY: finiteNumber(originY) + finiteNumber(dy),
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom,
  });
}

export function scrollByPan({
  scrollLeft,
  scrollTop,
  dx,
  dy,
  contentWidth,
  contentHeight,
  viewportWidth,
  viewportHeight,
  zoom = 1,
} = {}) {
  return originToOverflow({
    ...originByPan({
      originX: -finiteNumber(scrollLeft),
      originY: -finiteNumber(scrollTop),
      dx,
      dy,
      contentWidth,
      contentHeight,
      viewportWidth,
      viewportHeight,
      zoom,
    }),
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    zoom,
  });
}
