// Read-only copy of recovered cut-faint-cell for 150.293 cell measurement.
// Not imported by the product. MARK_PARAMETERS.markMinDark is not lowered.

import {
  DARK_THRESHOLD,
  INK_CORE,
  MARK_PARAMETERS,
  darkComponents,
  inspectNumberMark,
} from "../cut-boundary.js";
import { otsuThreshold } from "./detect-frames.js";

const NEAR_LIMIT = 1.15;
const SPLIT_WIDTH = 0.7;
const ENCLOSED_FILL = { min: 0.1, max: 0.35 };

export function cellBounds(imageData, cell, inset = 0) {
  const x0 = Math.max(0, Math.ceil((cell?.x ?? 0) + inset));
  const x1 = Math.min(imageData.width - 1, Math.floor((cell?.right ?? 0) - inset));
  const y0 = Math.max(0, Math.ceil((cell?.y ?? 0) + inset));
  const y1 = Math.min(imageData.height - 1, Math.floor((cell?.bottom ?? 0) - inset));
  return { x0, x1, y0, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export function copyCellRect(imageData, cell) {
  const { x0, x1, y0, y1, width, height } = cellBounds(imageData, cell);
  if (width <= 0 || height <= 0) return null;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = y0; y <= y1; y += 1) {
    const src = ((y * imageData.width) + x0) * 4;
    data.set(imageData.data.subarray(src, src + width * 4), (y - y0) * width * 4);
  }
  return { x0, y0, width, height, data };
}

export function restoreCellRect(imageData, saved) {
  if (!saved) return;
  for (let y = 0; y < saved.height; y += 1) {
    const dest = (((saved.y0 + y) * imageData.width) + saved.x0) * 4;
    imageData.data.set(saved.data.subarray(y * saved.width * 4, (y + 1) * saved.width * 4), dest);
  }
}

function luminance(data, offset) {
  return Math.min(data[offset], data[offset + 1], data[offset + 2]);
}

function setGray(data, offset, value) {
  const v = value < 0 ? 0 : value > 255 ? 255 : value;
  data[offset] = v;
  data[offset + 1] = v;
  data[offset + 2] = v;
}

function cellStats(imageData, cell, inset) {
  const { x0, x1, y0, y1, width, height } = cellBounds(imageData, cell, inset);
  if (width <= 0 || height <= 0) return null;
  const values = [];
  let core = 0;
  let gray = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const min = luminance(imageData.data, (y * imageData.width + x) * 4);
      values.push(min);
      if (min < INK_CORE) core += 1;
      else if (min < DARK_THRESHOLD) gray += 1;
    }
  }
  values.sort((a, b) => a - b);
  const at = (p) => values[Math.min(values.length - 1, Math.max(0, Math.floor((values.length - 1) * p)))];
  return {
    count: values.length,
    core,
    gray,
    p02: at(0.02),
    p05: at(0.05),
    p15: at(0.15),
    p50: at(0.5),
    p95: at(0.95),
    p98: at(0.98),
  };
}

/** A: stretch CUT-cell luminance when the cell has little core ink. */
export function applyLocalContrast(imageData, cell, parameters = MARK_PARAMETERS) {
  const stats = cellStats(imageData, cell, parameters.inset);
  if (!stats) return { applied: false, reason: "empty-cell" };
  if (stats.core >= parameters.minComponent) return { applied: false, reason: "has-core-ink", stats };
  const span = stats.p95 - stats.p05;
  if (span < 12) return { applied: false, reason: "flat-paper", stats };
  const { x0, x1, y0, y1 } = cellBounds(imageData, cell, parameters.inset);
  const lo = stats.p05;
  const hi = Math.max(lo + 1, stats.p95);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const offset = (y * imageData.width + x) * 4;
      const min = luminance(imageData.data, offset);
      setGray(imageData.data, offset, Math.round(((min - lo) / (hi - lo)) * 255));
    }
  }
  return { applied: true, reason: "contrast-stretch", stats };
}

/** B: map local Otsu ink when the cell threshold is still paper-gray. */
export function applyLocalOtsuInk(imageData, cell, parameters = MARK_PARAMETERS) {
  const { x0, x1, y0, y1, width, height } = cellBounds(imageData, cell, parameters.inset);
  if (width <= 0 || height <= 0) return { applied: false, reason: "empty-cell" };
  const gray = new Uint8Array(width * height);
  let i = 0;
  let core = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const min = luminance(imageData.data, (y * imageData.width + x) * 4);
      gray[i] = min;
      if (min < INK_CORE) core += 1;
      i += 1;
    }
  }
  if (core >= parameters.minComponent) return { applied: false, reason: "has-core-ink", otsu: null, core };
  const otsu = otsuThreshold(gray);
  if (otsu <= DARK_THRESHOLD) return { applied: false, reason: "otsu-already-dark", otsu, core };
  let inked = 0;
  i = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (gray[i] <= otsu) {
        setGray(imageData.data, (y * imageData.width + x) * 4, INK_CORE - 1);
        inked += 1;
      }
      i += 1;
    }
  }
  return { applied: true, reason: "otsu-ink", otsu, inked, core };
}

function enclosed(mark) {
  if (!mark?.width || !mark?.height) return false;
  const fill = mark.darkCount / (mark.width * mark.height);
  return fill >= ENCLOSED_FILL.min && fill <= ENCLOSED_FILL.max;
}

function nearOfficialShape(mark, parameters) {
  if (!mark) return false;
  return mark.fromTop <= parameters.markMaxTop
    && mark.width >= parameters.markMinWidth * SPLIT_WIDTH
    && mark.width <= parameters.markMaxWidth * NEAR_LIMIT
    && mark.height >= parameters.markMinHeight * SPLIT_WIDTH
    && mark.height <= parameters.markMaxHeight * NEAR_LIMIT;
}

export function inspectCutCell(imageData, cell, parameters = MARK_PARAMETERS) {
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const innerWidth = cell.right - cell.x - parameters.inset * 2;
  const components = darkComponents(raw, cell, parameters);
  const inspected = inspectNumberMark(components, innerWidth, parameters);
  const shapeOk = enclosed(inspected.mark) && nearOfficialShape(inspected.mark, parameters);
  return {
    shaped: inspected.shaped === true,
    shapeOk,
    mark: inspected.mark,
    failDark: inspected.mark && inspected.mark.darkCount < parameters.markMinDark,
  };
}

export function decideFaintCandidate(inspected, { allowShapeWithoutDark = false } = {}) {
  if (inspected.shaped) return { candidate: true, origin: "cut-column-mark" };
  if (allowShapeWithoutDark && inspected.shapeOk) return { candidate: true, origin: "faint-shape" };
  return { candidate: false, origin: "unread" };
}

export function inspectVariant(imageData, cell, parameters, variant) {
  const saved = copyCellRect(imageData, cell);
  try {
    if (variant === "A" || variant === "D") applyLocalContrast(imageData, cell, parameters);
    if (variant === "B") applyLocalOtsuInk(imageData, cell, parameters);
    if (variant === "D") {
      const afterA = inspectCutCell(imageData, cell, parameters);
      if (afterA.shaped) return { ...decideFaintCandidate(afterA), assist: "A", inspected: afterA };
      restoreCellRect(imageData, saved);
      applyLocalOtsuInk(imageData, cell, parameters);
      const afterB = inspectCutCell(imageData, cell, parameters);
      if (afterB.shaped) return { ...decideFaintCandidate(afterB), assist: "B", inspected: afterB };
      return { ...decideFaintCandidate(afterB, { allowShapeWithoutDark: true }), assist: "C", inspected: afterB };
    }
    const inspected = inspectCutCell(imageData, cell, parameters);
    if (variant === "C") {
      return { ...decideFaintCandidate(inspected, { allowShapeWithoutDark: true }), assist: "C", inspected };
    }
    return { ...decideFaintCandidate(inspected), assist: variant, inspected };
  } finally {
    restoreCellRect(imageData, saved);
  }
}
