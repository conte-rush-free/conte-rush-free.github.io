/**
 * PHASE3-PICTURE-STRUCTURE-HANDOFF-100
 * PHASE3-CUT-COLUMN-STRUCTURE-101 (column complement on B path only)
 *
 * When 099 picture-width fallback (B) adopts rows, expose its page-normalized
 * picture L/R to downstream measureCutPage / TIME locate callers.
 *
 * Does not change 099 A/B row fallback conditions.
 * Does not override a valid product structure picture.
 * Cut-column complement runs only when B adopted and locateCutColumn fails.
 */

import { resolveColumnsForMeasure } from "./cut-column-candidate.js";

export const PAGE_NORMALIZED_COORDINATE_SPACE = "page-normalized";

function finitePair(left, right) {
  return (
    Number.isFinite(left) &&
    Number.isFinite(right) &&
    right > left
  );
}

/**
 * Bounds recorded on analyzeTableGrid when B rows were adopted.
 * Coordinates: page-normalized [0,1], origin top-left (same as tableRelative).
 */
export function pictureBoundsFromFallback(tableAnalysis) {
  const fb = tableAnalysis?.pictureRowFallback;
  if (
    tableAnalysis?.rowSource !== "picture-width-fallback" ||
    fb?.adopted !== true ||
    !finitePair(fb.pictureLeft, fb.pictureRight)
  ) {
    return null;
  }
  return {
    left: fb.pictureLeft,
    right: fb.pictureRight,
    widthFrac: fb.widthFrac ?? fb.pictureRight - fb.pictureLeft,
    coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
    source: "picture-width-fallback",
    pageNumber: tableAnalysis.pageNumber ?? null,
  };
}

/**
 * Printed rows already adopted from rulings inside the picture column.
 * Page-span rows stay on their own path: this returns null unless the
 * picture-column fallback was adopted. Row count is whatever was measured.
 */
export function adoptedPictureColumnRows(tableAnalysis) {
  const bounds = pictureBoundsFromFallback(tableAnalysis);
  if (!bounds) return null;
  const rows = [];
  let previous = -Infinity;
  for (const row of tableAnalysis?.tableRelative?.rows ?? []) {
    const top = Number(row?.top);
    const bottom = Number(row?.bottom);
    if (!Number.isFinite(top) || !Number.isFinite(bottom) || !(bottom > top) || top < previous) {
      return null;
    }
    rows.push({ top, bottom });
    previous = bottom;
  }
  if (rows.length < 2) return null;
  return {
    pictureLeft: bounds.left,
    pictureRight: bounds.right,
    rows,
    reason: "picture-column-rules",
    pageSpanRowCount: tableAnalysis.pictureRowFallback?.aRowCount ?? 0,
  };
}

/**
 * Resolve picture L/R for measure / TIME.
 *
 * Priority:
 * 1. Product structure picture (A-path / detectPageFramesDetailed) when valid
 * 2. Else B fallback bounds from the same page's tableAnalysis
 *
 * Never uses bounds from another page. Does not synthesize Cut columns.
 */
export function resolvePictureBounds({ structure, tableAnalysis } = {}) {
  const structureLeft = structure?.pictureLeft;
  const structureRight = structure?.pictureRight;
  if (finitePair(structureLeft, structureRight)) {
    return {
      pictureLeft: structureLeft,
      pictureRight: structureRight,
      coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
      source: "product-structure",
      usedFallback: false,
      pageNumber: tableAnalysis?.pageNumber ?? null,
    };
  }

  const fallback = pictureBoundsFromFallback(tableAnalysis);
  if (!fallback) {
    return {
      pictureLeft: null,
      pictureRight: null,
      coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
      source: null,
      usedFallback: false,
      pageNumber: tableAnalysis?.pageNumber ?? null,
      reason: "picture-bounds-unavailable",
    };
  }

  return {
    pictureLeft: fallback.left,
    pictureRight: fallback.right,
    coordinateSpace: fallback.coordinateSpace,
    source: fallback.source,
    usedFallback: true,
    pageNumber: fallback.pageNumber,
  };
}

/**
 * PHASE3-PICTURE-BOUNDS-DRAFT-HANDOFF-114
 * Page view for inferSharedStoryboardFormat only. When the detector found no
 * picture column, the same page's B fallback L/R counts as an independent
 * PICTURE column. The returned page must not reach start annotation or
 * per-page shared resolution; those keep the detector structure.
 */
export function sharedFormatPageView(page, tableAnalysis) {
  if (!page || !tableAnalysis || tableAnalysis.pageNumber !== page.pageNumber) return page;
  const structure = page.structure ?? {};
  const bounds = resolvePictureBounds({ structure, tableAnalysis });
  if (!bounds.usedFallback) return page;
  return {
    ...page,
    structure: {
      ...structure,
      pictureFound: true,
      pictureLeft: bounds.pictureLeft,
      pictureRight: bounds.pictureRight,
    },
  };
}

/**
 * Inputs for measureCutPage / locateTimeColumn from the same page snapshot.
 * Optional imageData enables 101 Cut-column complement on B path only.
 */
export function resolveMeasurePictureInputs({
  structure,
  tableAnalysis,
  imageData = null,
} = {}) {
  const bounds = resolvePictureBounds({ structure, tableAnalysis });
  const gridColumns = tableAnalysis?.tableRelative?.columns ?? null;
  const columnResolution = resolveColumnsForMeasure({
    columns: gridColumns,
    pictureLeft: bounds.pictureLeft,
    pictureRight: bounds.pictureRight,
    tableAnalysis,
    imageData,
  });
  return {
    ...bounds,
    columns: columnResolution.columns ?? gridColumns,
    rows: tableAnalysis?.tableRelative?.rows ?? structure?.rows ?? null,
    cutColumnSource: columnResolution.cutColumnSource ?? null,
    cutComplement: columnResolution.cutComplement ?? null,
  };
}
