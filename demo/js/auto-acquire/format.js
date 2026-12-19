/**
 * EXP-004 known-format assumption.
 *
 * KONTE_SHEET_V1: one common 絵コンテ sheet with five structural columns
 * left-to-right: CUT | PICTURE | ACTION | DIALOGUE | TIME.
 *
 * Detection uses page-spanning ruling lines only. It does not OCR labels
 * and does not decide that pixels "look like a drawing".
 */

export const FORMAT_KONTE_SHEET_V1 = "KONTE_SHEET_V1";
export const MIN_PICTURE_WIDTH_FRAC = 0.18;
export const MIN_PICTURE_DOMINANCE = 1.15;

export function columnsFromVerticals(verticals, pageWidth) {
  const lines = [...(verticals ?? [])].sort((a, b) => a.pos - b.pos);
  const columns = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const left = lines[i];
    const right = lines[i + 1];
    const innerLeft = Number.isFinite(left.end) ? left.end + 1 : left.pos;
    const innerRight = Number.isFinite(right.start) ? right.start : right.pos;
    const width = innerRight - innerLeft;
    if (width <= 0) {
      continue;
    }
    columns.push({
      index: columns.length,
      left: innerLeft,
      right: innerRight,
      width,
      widthFrac: width / pageWidth,
      leftLine: left.pos,
      rightLine: right.pos,
    });
  }
  return columns;
}

function reportColumns(columns, pageWidth) {
  const items = columns ?? [];
  const lastIndex = items.length - 1;
  const norm = (value) =>
    Number.isFinite(pageWidth) && pageWidth > 0 ? value / pageWidth : value;
  return items.map((column, index) => ({
    index: column.index ?? index,
    left: norm(column.left),
    right: norm(column.right),
    width: norm(column.width),
    widthFrac: column.widthFrac,
    interior: index > 0 && index < lastIndex,
  }));
}

/**
 * PICTURE is the widest interior column (not first, not last).
 * CUT and TIME are expected to be the outer columns.
 *
 * Acceptance:
 * - at least 3 structural columns
 * - widest interior widthFrac >= minPictureWidthFrac (default 0.18)
 * - that column is at least minPictureDominance (default 1.15) times
 *   the next-widest interior column
 *
 * This function reports why a candidate is rejected. It does not change
 * those predicates.
 */
export function identifyPictureColumn(columns, options = {}) {
  const items = columns ?? [];
  const minFrac = options.minPictureWidthFrac ?? MIN_PICTURE_WIDTH_FRAC;
  const minDominance = options.minPictureDominance ?? MIN_PICTURE_DOMINANCE;
  const columnReports = reportColumns(items, options.pageWidth);
  const base = {
    columns: columnReports,
    widestInteriorIndex: null,
    widestInteriorWidthFrac: null,
    secondInteriorWidthFrac: null,
    dominance: null,
    minPictureWidthFrac: minFrac,
    minPictureDominance: minDominance,
    minimumWidthPassed: false,
    dominancePassed: false,
    rejectionReason: null,
  };

  if (items.length < 3) {
    return {
      ...base,
      ok: false,
      message: "need at least 3 structural columns.",
      rejectionReason: "need at least 3 structural columns.",
    };
  }
  const interior = items.slice(1, -1);
  let best = interior[0];
  for (const column of interior) {
    if (column.width > best.width) {
      best = column;
    }
  }
  const others = interior.filter((column) => column !== best);
  const next = others.reduce((max, column) => Math.max(max, column.width), 0);
  const dominance = next > 0 ? best.width / next : 10;
  const minimumWidthPassed = best.widthFrac >= minFrac;
  const dominancePassed = dominance >= minDominance;
  const classification = {
    ...base,
    widestInteriorIndex: best.index,
    widestInteriorWidthFrac: best.widthFrac,
    secondInteriorWidthFrac: (() => {
      const impliedPageWidth =
        Number.isFinite(options.pageWidth) && options.pageWidth > 0
          ? options.pageWidth
          : best.widthFrac > 0
            ? best.width / best.widthFrac
            : 0;
      return next > 0 && impliedPageWidth > 0 ? next / impliedPageWidth : 0;
    })(),
    dominance,
    minimumWidthPassed,
    dominancePassed,
  };
  if (!minimumWidthPassed) {
    return {
      ...classification,
      ok: false,
      message: "widest interior column is too narrow.",
      rejectionReason: "widest interior column is too narrow.",
    };
  }
  if (!dominancePassed) {
    return {
      ...classification,
      ok: false,
      message: "no dominant interior PICTURE column.",
      rejectionReason: "no dominant interior PICTURE column.",
    };
  }
  return {
    ...classification,
    ok: true,
    message: undefined,
    rejectionReason: null,
    column: best,
    pictureLeft: best.left,
    pictureRight: best.right,
    confidence: Math.min(
      1,
      Math.round((best.widthFrac + Math.min(dominance, 3) / 10) * 1000) / 1000,
    ),
  };
}

export const DEFAULT_ROW_HEIGHT_MIN_FRAC = 0.08;

export function rowsFromHorizontals(horizontals, pageHeight, options = {}) {
  const lines = [...(horizontals ?? [])].sort((a, b) => a.pos - b.pos);
  const minFrac = options.minRowHeightFrac ?? DEFAULT_ROW_HEIGHT_MIN_FRAC;
  const maxFrac = options.maxRowHeightFrac ?? 0.42;
  const rows = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const top = lines[i];
    const bottom = lines[i + 1];
    const innerTop = Number.isFinite(top.end) ? top.end + 1 : top.pos;
    const innerBottom = Number.isFinite(bottom.start) ? bottom.start : bottom.pos;
    const height = innerBottom - innerTop;
    const heightFrac = height / pageHeight;
    if (heightFrac < minFrac || heightFrac > maxFrac) {
      continue;
    }
    rows.push({
      index: rows.length,
      top: innerTop,
      bottom: innerBottom,
      height,
      heightFrac,
    });
  }
  return rows;
}

export function pictureRectsFromStructure({
  pageNumber,
  pageWidth,
  pageHeight,
  pictureLeft,
  pictureRight,
  rows,
  confidence,
}) {
  const frames = [];
  for (const row of rows ?? []) {
    const width = pictureRight - pictureLeft;
    const height = row.bottom - row.top;
    if (width <= 0 || height <= 0) {
      continue;
    }
    frames.push({
      pageNumber,
      x: pictureLeft / pageWidth,
      y: row.top / pageHeight,
      width: width / pageWidth,
      height: height / pageHeight,
      confidence,
    });
  }
  return frames;
}
