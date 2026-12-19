// Research-only TIME review display crops (PHASE3-TIME-REVIEW-CROP-089).
// Display geometry only — does not change OCR strings or recognition rules.

import { timeCellRect } from "./cut-time-region.js";
import {
  TIME_OCR_E_BOTTOM_PAD_PX,
  TIME_OCR_E_LEFT_PAD_PX,
  TIME_OCR_E_RIGHT_PAD_PX,
  timeOcrCropE,
  timeOcrCropG,
} from "./time-duration-ocr-accuracy.js";

export const TIME_REVIEW_CROP_REVISION = 1;

/** Surround pads for human review (wider than OCR E). Display only. */
export const TIME_REVIEW_SURROUND_LEFT = 40;
export const TIME_REVIEW_SURROUND_RIGHT = 36;
export const TIME_REVIEW_SURROUND_Y = 10;
export const TIME_REVIEW_FOCUS_MARGIN = 14;
export const TIME_REVIEW_FOCUS_MIN_H = 72;
export const TIME_REVIEW_INK_THRESHOLD = 160;

function clampRect(rect, width, height) {
  if (!rect) return null;
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(rect.x0)));
  const y0 = Math.max(0, Math.min(height - 1, Math.floor(rect.y0)));
  const x1 = Math.max(x0, Math.min(width - 1, Math.floor(rect.x1)));
  const y1 = Math.max(y0, Math.min(height - 1, Math.floor(rect.y1)));
  if (x1 < x0 || y1 < y0) return null;
  return { x0, y0, x1, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export function cropRgbaFromImageData(imageData, rect) {
  const box = clampRect(rect, imageData?.width ?? 0, imageData?.height ?? 0);
  if (!imageData?.data || !box) return null;
  const { width, height, x0, y0 } = box;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const s = ((y0 + y) * imageData.width + (x0 + x)) * 4;
      const d = (y * width + x) * 4;
      data[d] = imageData.data[s];
      data[d + 1] = imageData.data[s + 1];
      data[d + 2] = imageData.data[s + 2];
      data[d + 3] = imageData.data[s + 3];
    }
  }
  return { width, height, data, rect: box };
}

export function inkBoundsInRect(imageData, rect, threshold = TIME_REVIEW_INK_THRESHOLD) {
  const box = clampRect(rect, imageData?.width ?? 0, imageData?.height ?? 0);
  if (!imageData?.data || !box) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = box.y0; y <= box.y1; y += 1) {
    for (let x = box.x0; x <= box.x1; x += 1) {
      const o = (y * imageData.width + x) * 4;
      if (Math.min(imageData.data[o], imageData.data[o + 1], imageData.data[o + 2]) < threshold) {
        count += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (count < 8) return null;
  return { x0: minX, y0: minY, x1: maxX, y1: maxY, count };
}

/** A: OCR E crop (same geometry as 086 recognition crop). */
export function timeReviewCropNormal(cell, width, height) {
  return timeOcrCropE(cell, width, height);
}

/** G-style bottom band kept for quick glance (may clip upper corrections). */
export function timeReviewCropBottomBand(cell, width, height) {
  return timeOcrCropG(cell, width, height);
}

/**
 * B: Surround for corrections / overflow — wider than OCR E, includes neighbor rows.
 * Display only; OCR strings stay tied to E.
 */
export function timeReviewCropSurround({
  cell,
  timeColumn,
  rows,
  rowIndex,
  width,
  height,
  leftPad = TIME_REVIEW_SURROUND_LEFT,
  rightPad = TIME_REVIEW_SURROUND_RIGHT,
  yPad = TIME_REVIEW_SURROUND_Y,
} = {}) {
  if (!cell || !timeColumn || !Array.isArray(rows) || rows.length === 0) return null;
  const idx = Number.isInteger(rowIndex) ? rowIndex : 0;
  const prev = rows[Math.max(0, idx - 1)];
  const next = rows[Math.min(rows.length - 1, idx + 1)];
  const cellPrev = timeCellRect(timeColumn, prev, width, height) ?? cell;
  const cellNext = timeCellRect(timeColumn, next, width, height) ?? cell;
  return clampRect({
    x0: Math.min(cell.x0, cellPrev.x0, cellNext.x0) - leftPad,
    y0: Math.min(cell.y0, cellPrev.y0) - yPad,
    x1: Math.max(cell.x1, cellPrev.x1, cellNext.x1) + rightPad,
    y1: Math.max(cell.y1, cellNext.y1) + yPad,
  }, width, height);
}

/**
 * Display focus: lower band of OCR-E, expanded upward only when correction ink sits above.
 * Avoids full-cell empty space that made confirmation hard, without changing OCR geometry.
 */
export function timeReviewCropFocus(imageData, cell, width, height) {
  const normal = timeReviewCropNormal(cell, width, height);
  if (!normal) return null;
  const keep = Math.max(TIME_REVIEW_FOCUS_MIN_H, Math.round(normal.height * 0.58));
  let band = clampRect({
    x0: normal.x0,
    y0: normal.y1 - keep + 1,
    x1: normal.x1,
    y1: normal.y1,
  }, width, height);
  if (!band || !cell) return band;

  // Look only just above the band for stacked corrections — not the whole empty upper cell
  // (vertical rules / mid-dashes would otherwise expand focus back to full height).
  const upperSearch = clampRect({
    x0: cell.x0 - 10,
    y0: Math.max(cell.y0 + 8, band.y0 - Math.round(normal.height * 0.35)),
    x1: Math.max(cell.x0 + 8, cell.x1 - 6),
    y1: band.y0 - 1,
  }, width, height);
  const upperInk = inkBoundsInRect(imageData, upperSearch);
  if (upperInk && upperInk.count >= 40) {
    const grown = clampRect({
      x0: normal.x0,
      y0: Math.max(normal.y0, upperInk.y0 - TIME_REVIEW_FOCUS_MARGIN),
      x1: normal.x1,
      y1: band.y1,
    }, width, height);
    // Cap growth so confirmation stays readable.
    if (grown && grown.height <= Math.round(normal.height * 0.82)) {
      band = grown;
    }
  }
  return band;
}

export function describeCropAlignment({ cell, normal, focus, surround, ink } = {}) {
  const notes = [];
  if (!cell || !normal) {
    return { ok: false, notes: ["セル矩形なし"], inkOutsideNormal: null };
  }
  let inkOutsideNormal = null;
  if (ink) {
    inkOutsideNormal = ink.x0 < normal.x0
      || ink.x1 > normal.x1
      || ink.y0 < normal.y0
      || ink.y1 > normal.y1;
    if (inkOutsideNormal) notes.push("記入インクがE切り出しの外にはみ出す");
    if (ink.x0 < cell.x0) notes.push("左へはみ出す記入（列左罫の外）");
    if (ink.x1 > cell.x1) notes.push("右へはみ出す記入");
  } else {
    notes.push("セル内の濃いインクが少ない／罫線のみ");
  }
  if (focus && normal && focus.height < normal.height * 0.9) {
    notes.push("表示は記入付近に寄せている（OCR用Eとは別）");
  }
  if (surround) notes.push("周辺表示で隣接行・余白を確認可能");
  return { ok: true, notes, inkOutsideNormal };
}

/** Draw cell / E / focus / surround on an existing canvas context (research diag). */
export function drawTimeCropDiagnostics(ctx, {
  cell = null,
  normal = null,
  focus = null,
  surround = null,
  ink = null,
} = {}) {
  if (!ctx) return;
  const stroke = (rect, color, lineWidth = 2) => {
    if (!rect) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(rect.x0 + 0.5, rect.y0 + 0.5, rect.x1 - rect.x0, rect.y1 - rect.y0);
    ctx.restore();
  };
  stroke(surround, "#5b8def", 2);
  stroke(cell, "#3d9a6a", 2);
  stroke(normal, "#d97706", 3);
  stroke(focus, "#00c2c7", 2);
  stroke(ink, "#c45c5c", 2);
}

export function buildTimeReviewGeometry({
  imageData,
  cell,
  timeColumn,
  rows,
  rowIndex,
  width,
  height,
} = {}) {
  const normal = timeReviewCropNormal(cell, width, height);
  const bottom = timeReviewCropBottomBand(cell, width, height);
  const surround = timeReviewCropSurround({
    cell,
    timeColumn,
    rows,
    rowIndex,
    width,
    height,
  });
  const focus = timeReviewCropFocus(imageData, cell, width, height);
  // Interior ink only (exclude thick TIME rules) for alignment diagnostics.
  const inkSearch = cell && clampRect({
    x0: cell.x0 - 10,
    y0: cell.y0 + 6,
    x1: Math.max(cell.x0 + 8, cell.x1 - 6),
    y1: cell.y1 - 2,
  }, width, height);
  const ink = inkBoundsInRect(imageData, inkSearch);
  const alignment = describeCropAlignment({ cell, normal, focus, surround, ink });
  return {
    cell,
    normal,
    bottom,
    surround,
    focus,
    ink,
    alignment,
    pads: {
      eLeft: TIME_OCR_E_LEFT_PAD_PX,
      eRight: TIME_OCR_E_RIGHT_PAD_PX,
      eBottom: TIME_OCR_E_BOTTOM_PAD_PX,
      surroundLeft: TIME_REVIEW_SURROUND_LEFT,
      surroundRight: TIME_REVIEW_SURROUND_RIGHT,
    },
  };
}
