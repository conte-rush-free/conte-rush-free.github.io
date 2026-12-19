// Parallel layout probe. It does not change picture detection, mark thresholds, or registration.
// A handwritten mark is evidence inside a column. It does not create a Cut by itself.

import {
  MARK_PARAMETERS,
  darkComponents,
  locateCutColumn,
  selectNumberMark,
} from "./cut-boundary.js";

export function leftNarrowColumn(columns) {
  const sorted = (columns ?? [])
    .filter((column) => Number.isFinite(column?.left) && Number.isFinite(column?.right) && column.right > column.left)
    .sort((left, right) => left.left - right.left);
  if (sorted.length === 0) return null;
  const widest = Math.max(...sorted.map((column) => column.right - column.left));
  return sorted.find((column) => {
    const width = column.right - column.left;
    return width < widest * 0.5 && column.right < 0.2;
  }) ?? null;
}

export function existingMarkRejections(box, parameters = MARK_PARAMETERS) {
  if (!box) return ["no-ink"];
  const reasons = [];
  if (box.width < parameters.markMinWidth) reasons.push("width-below-min");
  if (box.width > parameters.markMaxWidth) reasons.push("width-above-max");
  if (box.height < parameters.markMinHeight) reasons.push("height-below-min");
  if (box.height > parameters.markMaxHeight) reasons.push("height-above-max");
  if (box.fromTop > parameters.markMaxTop) reasons.push("below-top-band");
  if (box.darkCount < parameters.markMinDark) reasons.push("dark-below-min");
  return reasons;
}

export function measureLeftColumnMarks({ imageData, column, rows, parameters = MARK_PARAMETERS } = {}) {
  if (!imageData?.data || !column || !imageData.width || !imageData.height) return [];
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const marks = [];
  for (const [index, row] of (rows ?? []).entries()) {
    if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom) || row.bottom <= row.top) continue;
    const cell = {
      x: column.left * imageData.width,
      right: column.right * imageData.width,
      y: row.top * imageData.height,
      bottom: row.bottom * imageData.height,
    };
    const components = darkComponents(raw, cell, parameters);
    const innerWidth = cell.right - cell.x - parameters.inset * 2;
    const accepted = selectNumberMark(components, innerWidth, parameters);
    const largest = components.reduce((best, item) => (best == null || item.count > best.count ? item : best), null);
    const box = largest
      ? { width: largest.width, height: largest.height, fromTop: largest.fromTop, darkCount: largest.count }
      : null;
    marks.push({
      rowNumber: row.rowNumber ?? index + 1,
      accepted: Boolean(accepted),
      rejections: accepted ? [] : existingMarkRejections(box, parameters),
      box,
    });
  }
  return marks;
}

export function probeCutLayout({ columns, pictureLeft, pictureRight, marks } = {}) {
  const existing = locateCutColumn({ pictureLeft, pictureRight, columns });
  const narrow = leftNarrowColumn(columns);
  const columnMode = existing
    ? "existing-picture"
    : narrow
      ? "left-narrow-without-picture"
      : "absent";
  const rows = marks ?? [];
  return {
    columnMode,
    column: existing ?? narrow,
    acceptedRows: rows.filter((row) => row.accepted).map((row) => row.rowNumber),
    rejectedRows: rows.filter((row) => !row.accepted).map((row) => ({
      rowNumber: row.rowNumber,
      rejections: row.rejections ?? [],
    })),
    cuts: [],
    cutsFromMarks: false,
  };
}
