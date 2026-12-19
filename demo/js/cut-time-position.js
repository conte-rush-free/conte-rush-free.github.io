// Research-only TIME-column mark positions.
// Reuses the existing column and cell geometry. It does not read digits.

import {
  TIME_DARK_THRESHOLD,
  TIME_MAX_EDGE_THICKNESS,
  locateTimeColumn,
  timeCellRect,
} from "./cut-time-region.js";

export const TIME_MARK_MIN_DARK = 120;
export const TIME_MARK_TOP_RATIO = 0.45;

function rowKey(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}:${row.part ?? 0}`;
}

function regionDark(image, x0, x1, y0, y1) {
  if (x1 < x0 || y1 < y0) return 0;
  let dark = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const offset = (y * image.width + x) * 4;
      if (Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < TIME_DARK_THRESHOLD) {
        dark += 1;
      }
    }
  }
  return dark;
}

export function measureTimeCell(imageData, cell) {
  if (!imageData?.data || !cell) return { state: "unreadable", top: null, bottom: null };
  const inset = TIME_MAX_EDGE_THICKNESS + 2;
  const x0 = cell.x0 + inset;
  const x1 = cell.x1 - inset;
  const y0 = cell.y0 + inset;
  const y1 = cell.y1 - inset;
  if (x1 - x0 < 8 || y1 - y0 < 8) return { state: "unreadable", top: null, bottom: null };
  const right = Math.round(x0 + (x1 - x0) * 0.35);
  const split = Math.round(y0 + (y1 - y0) * 0.55);
  const top = regionDark(imageData, right, x1, y0, split - 1);
  const bottom = regionDark(imageData, right, x1, split, y1);
  const marked = bottom >= TIME_MARK_MIN_DARK && top <= bottom * TIME_MARK_TOP_RATIO;
  return { state: marked ? "mark" : "empty", top, bottom };
}

export function measureTimeMarks({ imageData, pictureLeft, pictureRight, columns, rows } = {}) {
  const timeColumn = locateTimeColumn({ pictureLeft, pictureRight, columns });
  return (rows ?? []).map((row) => {
    const base = {
      pageNumber: row.pageNumber,
      rowNumber: row.rowNumber,
      sourceRowNumber: row.sourceRowNumber ?? row.rowNumber,
      part: row.part ?? 0,
    };
    if (!timeColumn) return { ...base, state: "no-column", top: null, bottom: null };
    const cell = timeCellRect(timeColumn, row, imageData?.width, imageData?.height);
    const measured = measureTimeCell(imageData, cell);
    return { ...base, ...measured };
  });
}

function sameRow(left, right) {
  return left?.pageNumber === right?.pageNumber
    && (left?.sourceRowNumber ?? left?.rowNumber) === (right?.sourceRowNumber ?? right?.rowNumber)
    && (left?.part ?? 0) === (right?.part ?? 0);
}

export function classifySpanTimes(memberRows, marks) {
  const byKey = new Map((marks ?? []).map((mark) => [rowKey(mark), mark]));
  const rows = memberRows ?? [];
  const end = rows.at(-1) ?? null;
  const located = rows.map((row) => byKey.get(rowKey(row)) ?? { ...row, state: "unreadable" });
  if (located.some((mark) => mark.state === "no-column" || mark.state === "unreadable")) {
    return {
      kind: "undetermined",
      supportsEnd: false,
      confirmed: false,
      marks: [],
      reason: "TIME欄を切れていない行がある。終了は動かさない",
    };
  }
  const found = located.filter((mark) => mark.state === "mark");
  const onEnd = found.filter((mark) => sameRow(mark, end));
  const earlier = found.filter((mark) => !sameRow(mark, end));
  if (found.length === 0) {
    return {
      kind: "none",
      supportsEnd: false,
      confirmed: false,
      marks: [],
      reason: "再生対象に尺の記入位置が無い。記入が無いことを終了にはしない",
    };
  }
  if (earlier.length > 0) {
    return {
      kind: onEnd.length ? "middle-and-end" : "middle",
      supportsEnd: false,
      confirmed: false,
      marks: found,
      reason: "終了行より前にも記入がある。その行では終了させない",
    };
  }
  return {
    kind: "end",
    supportsEnd: true,
    confirmed: false,
    marks: found,
    reason: "再生対象の終端だけに記入がある。終了の支持であり、確定ではない",
  };
}
