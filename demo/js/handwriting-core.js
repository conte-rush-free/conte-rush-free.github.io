export const HANDWRITING_PARTIAL_ERASE_EPS = 1e-9;
export const HANDWRITING_PARTIAL_ERASE_POINT_EPS = 1e-7;

export function clampUnit(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

export function unitPoint(point) {
  const x = Number(point?.x);
  const y = Number(point?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x: clampUnit(x), y: clampUnit(y) };
}

export function pointsEqual(left, right) {
  return (
    Math.abs(left.x - right.x) <= HANDWRITING_PARTIAL_ERASE_POINT_EPS &&
    Math.abs(left.y - right.y) <= HANDWRITING_PARTIAL_ERASE_POINT_EPS
  );
}

export function lerpPoint(start, end, t) {
  return {
    x: clampUnit(start.x + (end.x - start.x) * t),
    y: clampUnit(start.y + (end.y - start.y) * t),
  };
}

export function collapsePoints(points) {
  const next = [];
  for (const raw of points ?? []) {
    const point = unitPoint(raw);
    if (!point) {
      continue;
    }
    const last = next[next.length - 1];
    if (!last || !pointsEqual(last, point)) {
      next.push(point);
    }
  }
  return next;
}

export function sanitizeEraserPath(path) {
  return collapsePoints(Array.isArray(path) ? path : []);
}

export function clientToNormalizedPoint(clientX, clientY, rect) {
  const width = Math.max(1, Number(rect?.width) || 0);
  const height = Math.max(1, Number(rect?.height) || 0);
  const x = (Number(clientX) - Number(rect?.left || 0)) / width;
  const y = (Number(clientY) - Number(rect?.top || 0)) / height;
  return {
    x,
    y,
    inside: x >= 0 && x <= 1 && y >= 0 && y <= 1,
  };
}

export function clientToSurfacePoint(clientX, clientY, rect, surface = {}) {
  const normalized = clientToNormalizedPoint(clientX, clientY, rect);
  const width = Number(surface.width);
  const height = Number(surface.height);
  const sx = Number.isFinite(width) && width > 0 ? width : 1;
  const sy = Number.isFinite(height) && height > 0 ? height : 1;
  return {
    x: normalized.x * sx,
    y: normalized.y * sy,
    inside: normalized.inside,
  };
}

export function clonePolylineStroke(stroke, options = {}) {
  const defaultWidth = Number(options.defaultWidth);
  return {
    tool: options.defaultTool ?? stroke?.tool ?? "pen",
    width: Number(stroke?.width) || (Number.isFinite(defaultWidth) ? defaultWidth : 0),
    points: (stroke?.points ?? []).map((point) => ({
      x: Number(point.x),
      y: Number(point.y),
    })),
  };
}

export function clonePolylineStrokes(strokes, options = {}) {
  return (strokes ?? []).map((stroke) => clonePolylineStroke(stroke, options));
}

export function handwritingEraseHitRadius(strokeWidth, options = {}) {
  const width = Number(strokeWidth);
  const fallbackHalf = Number(options.defaultHalfWidth);
  const halfWidth =
    Number.isFinite(width) && width > 0
      ? width / 2
      : Number.isFinite(fallbackHalf) && fallbackHalf > 0
        ? fallbackHalf
        : 0;
  const extra = Number(options.extraRadius);
  const explicit = Number(options.eraserRadius);
  const fallback = Number(options.baseRadius);
  const eraserRadius = Number.isFinite(explicit)
    ? explicit
    : Number.isFinite(fallback)
      ? fallback
      : 0;
  return eraserRadius + halfWidth + (Number.isFinite(extra) ? extra : 0);
}

export function pointToSegmentDistance(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length2 = dx * dx + dy * dy;
  if (length2 === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }
  let t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / length2;
  t = Math.min(1, Math.max(0, t));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

export function polylineStrokeHitsPoint(stroke, point, extraRadius = 0, options = {}) {
  const points = stroke?.points ?? [];
  if (!point || points.length === 0) {
    return false;
  }
  const defaultWidth = Number(options.defaultWidth);
  const minRadius = Number(options.minRadius);
  const radius =
    Math.max(
      Number(stroke.width) || (Number.isFinite(defaultWidth) ? defaultWidth : 0),
      Number.isFinite(minRadius) ? minRadius : 0,
    ) + extraRadius;
  if (points.length === 1) {
    return Math.hypot(point.x - points[0].x, point.y - points[0].y) <= radius;
  }
  for (let index = 1; index < points.length; index += 1) {
    if (pointToSegmentDistance(point, points[index - 1], points[index]) <= radius) {
      return true;
    }
  }
  return false;
}

export function appendUniquePathPoint(path, point, options = {}) {
  const sample = { x: point.x, y: point.y };
  if (!path) {
    return [sample];
  }
  const last = path[path.length - 1];
  if (last && last.x === sample.x && last.y === sample.y) {
    return path;
  }
  const maxPoints = Number(options.maxPoints);
  if (Number.isFinite(maxPoints) && path.length >= maxPoints) {
    path[path.length - 1] = sample;
    return path;
  }
  path.push(sample);
  return path;
}

function mergeIntervals(intervals) {
  const sorted = (intervals ?? [])
    .map(([left, right]) => [
      Math.min(left, right),
      Math.max(left, right),
    ])
    .filter(
      ([left, right]) =>
        Number.isFinite(left) &&
        Number.isFinite(right) &&
        right - left >= 0,
    )
    .sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  const merged = [];
  for (const [left, right] of sorted) {
    const last = merged[merged.length - 1];
    if (!last || left > last[1] + HANDWRITING_PARTIAL_ERASE_EPS) {
      merged.push([left, right]);
    } else {
      last[1] = Math.max(last[1], right);
    }
  }
  return merged;
}

function clipIntervals01(intervals) {
  const clipped = [];
  for (const [left, right] of intervals ?? []) {
    const lo = Math.max(0, left);
    const hi = Math.min(1, right);
    if (
      Number.isFinite(lo) &&
      Number.isFinite(hi) &&
      hi - lo > HANDWRITING_PARTIAL_ERASE_EPS
    ) {
      clipped.push([lo, hi]);
    }
  }
  return mergeIntervals(clipped);
}

function complementIntervals01(erased) {
  const kept = [];
  let cursor = 0;
  for (const [left, right] of mergeIntervals(clipIntervals01(erased))) {
    if (left > cursor + HANDWRITING_PARTIAL_ERASE_EPS) {
      kept.push([cursor, left]);
    }
    cursor = Math.max(cursor, right);
  }
  if (1 > cursor + HANDWRITING_PARTIAL_ERASE_EPS) {
    kept.push([cursor, 1]);
  }
  return kept;
}

function intersectIntervalLists(leftList, rightList) {
  const next = [];
  for (const [a0, a1] of leftList ?? []) {
    for (const [b0, b1] of rightList ?? []) {
      const lo = Math.max(a0, b0);
      const hi = Math.min(a1, b1);
      if (hi - lo > HANDWRITING_PARTIAL_ERASE_EPS) {
        next.push([lo, hi]);
      }
    }
  }
  return next;
}

function quadraticLeqZero(a, b, c) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return [];
  }
  if (Math.abs(a) <= HANDWRITING_PARTIAL_ERASE_EPS) {
    if (Math.abs(b) <= HANDWRITING_PARTIAL_ERASE_EPS) {
      return c <= HANDWRITING_PARTIAL_ERASE_EPS
        ? [[Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]]
        : [];
    }
    const root = -c / b;
    return b > 0
      ? [[Number.NEGATIVE_INFINITY, root]]
      : [[root, Number.POSITIVE_INFINITY]];
  }
  const disc = b * b - 4 * a * c;
  if (disc < -HANDWRITING_PARTIAL_ERASE_EPS) {
    return a > 0 ? [] : [[Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]];
  }
  const root = Math.sqrt(Math.max(0, disc));
  let r1 = (-b - root) / (2 * a);
  let r2 = (-b + root) / (2 * a);
  if (r1 > r2) {
    [r1, r2] = [r2, r1];
  }
  if (a > 0) {
    return [[r1, r2]];
  }
  return [
    [Number.NEGATIVE_INFINITY, r1],
    [r2, Number.POSITIVE_INFINITY],
  ];
}

function diskIntervalsOnSegment(start, end, center, radius) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length2 = dx * dx + dy * dy;
  const vx = start.x - center.x;
  const vy = start.y - center.y;
  if (length2 <= HANDWRITING_PARTIAL_ERASE_EPS) {
    return vx * vx + vy * vy <= radius * radius + HANDWRITING_PARTIAL_ERASE_EPS
      ? [[0, 1]]
      : [];
  }
  return clipIntervals01(
    quadraticLeqZero(
      length2,
      2 * (dx * vx + dy * vy),
      vx * vx + vy * vy - radius * radius,
    ),
  );
}

function capsuleMiddleIntervalsOnSegment(start, end, capStart, capEnd, radius) {
  const ex = capEnd.x - capStart.x;
  const ey = capEnd.y - capStart.y;
  const e2 = ex * ex + ey * ey;
  if (e2 <= HANDWRITING_PARTIAL_ERASE_EPS) {
    return [];
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const wx = start.x - capStart.x;
  const wy = start.y - capStart.y;
  const alpha = wx * ex + wy * ey;
  const beta = dx * ex + dy * ey;
  let projLo;
  let projHi;
  if (Math.abs(beta) <= HANDWRITING_PARTIAL_ERASE_EPS) {
    if (alpha < -HANDWRITING_PARTIAL_ERASE_EPS || alpha > e2 + HANDWRITING_PARTIAL_ERASE_EPS) {
      return [];
    }
    projLo = Number.NEGATIVE_INFINITY;
    projHi = Number.POSITIVE_INFINITY;
  } else if (beta > 0) {
    projLo = -alpha / beta;
    projHi = (e2 - alpha) / beta;
  } else {
    projLo = (e2 - alpha) / beta;
    projHi = -alpha / beta;
  }
  const qa = dx * dx + dy * dy - (beta * beta) / e2;
  const qb = 2 * (wx * dx + wy * dy) - (2 * alpha * beta) / e2;
  const qc = wx * wx + wy * wy - (alpha * alpha) / e2 - radius * radius;
  return clipIntervals01(
    intersectIntervalLists(quadraticLeqZero(qa, qb, qc), [[projLo, projHi]]),
  );
}

function erasedIntervalsOnSegment(start, end, eraser, radius) {
  const intervals = [];
  for (const sample of eraser) {
    intervals.push(...diskIntervalsOnSegment(start, end, sample, radius));
  }
  for (let index = 1; index < eraser.length; index += 1) {
    const capStart = eraser[index - 1];
    const capEnd = eraser[index];
    intervals.push(...diskIntervalsOnSegment(start, end, capStart, radius));
    intervals.push(...diskIntervalsOnSegment(start, end, capEnd, radius));
    intervals.push(
      ...capsuleMiddleIntervalsOnSegment(start, end, capStart, capEnd, radius),
    );
  }
  return mergeIntervals(clipIntervals01(intervals));
}

function pointHitsEraserPath(point, eraser, radius) {
  for (const sample of eraser) {
    if (
      Math.hypot(point.x - sample.x, point.y - sample.y) <=
      radius + HANDWRITING_PARTIAL_ERASE_EPS
    ) {
      return true;
    }
  }
  for (let index = 1; index < eraser.length; index += 1) {
    if (
      pointToSegmentDistance(point, eraser[index - 1], eraser[index]) <=
      radius + HANDWRITING_PARTIAL_ERASE_EPS
    ) {
      return true;
    }
  }
  return false;
}

function fragmentFromPoints(tool, width, points) {
  const cleaned = collapsePoints(points);
  if (cleaned.length === 0) {
    return null;
  }
  return {
    tool,
    width,
    points: cleaned,
  };
}

export function erasePolylineStroke(stroke, eraser, options = {}) {
  const defaultWidth = Number(options.defaultWidth);
  const defaultTool = options.defaultTool ?? "pen";
  const width = Number(stroke?.width);
  const penWidth =
    Number.isFinite(width) && width > 0
      ? width
      : Number.isFinite(defaultWidth)
        ? defaultWidth
        : 0;
  const radius =
    typeof options.hitRadius === "function"
      ? options.hitRadius(penWidth, options)
      : handwritingEraseHitRadius(penWidth, options);
  const toMetric =
    typeof options.toMetricPoint === "function"
      ? options.toMetricPoint
      : (point) => point;
  const points = collapsePoints(stroke?.points);
  if (points.length === 0) {
    return { changed: false, strokes: [] };
  }
  const metricEraser = eraser.map(toMetric);
  if (points.length === 1) {
    if (pointHitsEraserPath(toMetric(points[0]), metricEraser, radius)) {
      return { changed: true, strokes: [] };
    }
    return {
      changed: false,
      strokes: [{ tool: defaultTool, width: penWidth, points }],
    };
  }
  const metricPoints = points.map(toMetric);
  const fragments = [];
  let current = [];
  const flush = () => {
    const fragment = fragmentFromPoints(defaultTool, penWidth, current);
    if (fragment) {
      fragments.push(fragment);
    }
    current = [];
  };
  const addPoint = (point) => {
    const last = current[current.length - 1];
    if (!last || !pointsEqual(last, point)) {
      current.push(point);
    }
  };
  let changed = false;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const kept = complementIntervals01(
      erasedIntervalsOnSegment(
        metricPoints[index],
        metricPoints[index + 1],
        metricEraser,
        radius,
      ),
    );
    if (kept.length === 0) {
      changed = true;
      flush();
      continue;
    }
    if (
      kept.length !== 1 ||
      kept[0][0] > HANDWRITING_PARTIAL_ERASE_EPS ||
      kept[0][1] < 1 - HANDWRITING_PARTIAL_ERASE_EPS
    ) {
      changed = true;
    }
    for (const [t0, t1] of kept) {
      const from = lerpPoint(start, end, t0);
      const to = lerpPoint(start, end, t1);
      if (
        !(
          current.length &&
          t0 <= HANDWRITING_PARTIAL_ERASE_EPS &&
          pointsEqual(current[current.length - 1], from)
        )
      ) {
        flush();
      }
      addPoint(from);
      addPoint(to);
      if (t1 < 1 - HANDWRITING_PARTIAL_ERASE_EPS) {
        flush();
      }
    }
  }
  flush();
  if (!changed && fragments.length === 1) {
    return { changed: false, strokes: fragments };
  }
  return { changed: true, strokes: fragments };
}

export function applyPartialErase(strokes, eraserPath, options = {}) {
  const input = Array.isArray(strokes) ? strokes : [];
  const eraser = sanitizeEraserPath(eraserPath);
  const cloneOptions = {
    defaultTool: options.defaultTool,
    defaultWidth: options.defaultWidth,
  };
  if (eraser.length === 0) {
    return { changed: false, strokes: clonePolylineStrokes(input, cloneOptions) };
  }
  const eraseStroke =
    typeof options.eraseStroke === "function"
      ? options.eraseStroke
      : (stroke) => erasePolylineStroke(stroke, eraser, options);
  const next = [];
  let changed = false;
  for (const stroke of input) {
    const erased = eraseStroke(stroke, eraser, options);
    if (erased.changed) {
      changed = true;
    }
    next.push(...erased.strokes);
  }
  return {
    changed,
    strokes: changed ? next : clonePolylineStrokes(input, cloneOptions),
  };
}

export function strokeSurfacePolyline(ctx, points, options = {}) {
  if (!ctx) {
    return;
  }
  const list = Array.isArray(points) ? points : [];
  if (list.length === 0) {
    return;
  }
  ctx.save?.();
  if (options.compositeOperation) {
    ctx.globalCompositeOperation = options.compositeOperation;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = options.color;
  ctx.fillStyle = options.color;
  ctx.lineWidth = options.lineWidth;
  if (list.length === 1) {
    ctx.beginPath();
    ctx.arc(list[0].x, list[0].y, Number(options.lineWidth) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(list[0].x, list[0].y);
    for (let index = 1; index < list.length; index += 1) {
      ctx.lineTo(list[index].x, list[index].y);
    }
    ctx.stroke();
  }
  ctx.restore?.();
}

export function renderPolylineStrokes(ctx, strokes, width, height, options = {}) {
  if (!ctx) {
    return;
  }
  const color = options.color;
  const defaultWidth = Number(options.defaultWidth);
  const w = Math.max(1, Number(width) || 0);
  const h = Math.max(1, Number(height) || 0);
  for (const stroke of strokes ?? []) {
    const points = stroke?.points ?? [];
    if (points.length === 0) {
      continue;
    }
    const lineWidth = Math.max(
      1,
      (Number(stroke.width) || (Number.isFinite(defaultWidth) ? defaultWidth : 0)) * w,
    );
    strokeSurfacePolyline(
      ctx,
      points.map((point) => ({
        x: point.x * w,
        y: point.y * h,
      })),
      { color, lineWidth },
    );
  }
}
