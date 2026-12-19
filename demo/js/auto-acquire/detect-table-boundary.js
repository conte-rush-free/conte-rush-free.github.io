/**
 * EXP-008: find printed table outer boundary from white margin,
 * then re-observe EXP-007 grid evidence in table-relative space.
 *
 * Does not change EXP-007 thresholds. Sheet structure ≠ semantic Panel count.
 */

import { otsuThreshold } from "./detect-frames.js";
import {
  MIN_ROW_SUPPORT_SPAN_FRAC,
  observePageGrid,
} from "./detect-page-grid.js";
import { applyPictureRowFallback } from "./picture-row-fallback.js";

export const MIN_TABLE_WIDTH_FRAC = 0.45;
export const MIN_TABLE_HEIGHT_FRAC = 0.5;
export const EDGE_INK_FRAC = 0.18;
export const EDGE_RUN_FRAC = 0.32;
export const MIN_INTERIOR_RULES = 3;

function toGray(imageData) {
  const { width, height, data } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const o = i * 4;
    gray[i] = Math.round(
      (data[o] * 299 + data[o + 1] * 587 + data[o + 2] * 114) / 1000,
    );
  }
  return gray;
}

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function verticalEdgeAt(gray, width, height, ink, x, y0, y1) {
  const span = Math.max(1, y1 - y0);
  const px = Math.max(0, Math.min(width - 1, x));
  let count = 0;
  let run = 0;
  let longest = 0;
  for (let y = y0; y < y1; y += 1) {
    if (gray[y * width + px] <= ink) {
      count += 1;
      run += 1;
      if (run > longest) {
        longest = run;
      }
    } else {
      run = 0;
    }
  }
  return { frac: count / span, runFrac: longest / span };
}

function horizontalEdgeAt(gray, width, height, ink, y, x0, x1) {
  const span = Math.max(1, x1 - x0);
  const py = Math.max(0, Math.min(height - 1, y));
  const row = py * width;
  let count = 0;
  let run = 0;
  let longest = 0;
  for (let x = x0; x < x1; x += 1) {
    if (gray[row + x] <= ink) {
      count += 1;
      run += 1;
      if (run > longest) {
        longest = run;
      }
    } else {
      run = 0;
    }
  }
  return { frac: count / span, runFrac: longest / span };
}

function isEdge(sample) {
  return sample.frac >= EDGE_INK_FRAC && sample.runFrac >= EDGE_RUN_FRAC;
}

function scanInward(length, sampleAt) {
  for (let i = 0; i < length; i += 1) {
    const sample = sampleAt(i);
    if (isEdge(sample)) {
      return { index: i, ...sample };
    }
  }
  return null;
}

function countInteriorHorizontals(gray, width, height, ink, box) {
  const x0 = box.left + 4;
  const x1 = box.right - 4;
  const y0 = box.top + 4;
  const y1 = box.bottom - 4;
  const span = Math.max(1, x1 - x0);
  const merge = Math.max(2, Math.round(height * 0.004));
  let count = 0;
  let y = y0;
  while (y < y1) {
    const sample = horizontalEdgeAt(gray, width, height, ink, y, x0, x1);
    if (sample.frac >= 0.4) {
      count += 1;
      y += merge + 2;
      continue;
    }
    y += 1;
  }
  return count;
}

function emptyBoundary(pageNumber, reason) {
  return {
    ok: false,
    pageNumber: Number.isInteger(pageNumber) ? pageNumber : null,
    left: null,
    top: null,
    right: null,
    bottom: null,
    width: null,
    height: null,
    confidence: 0,
    rejectionReason: reason,
    evidence: {
      leftEdge: null,
      rightEdge: null,
      topEdge: null,
      bottomEdge: null,
      interiorRuleCount: 0,
    },
  };
}

export function detectTableBoundary(imageData, options = {}) {
  const width = imageData?.width ?? 0;
  const height = imageData?.height ?? 0;
  const pageNumber = options.pageNumber;
  if (!width || !height || !imageData?.data) {
    return emptyBoundary(pageNumber, "empty image");
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const y0 = Math.floor(height * 0.1);
  const y1 = Math.ceil(height * 0.9);
  const x0 = Math.floor(width * 0.1);
  const x1 = Math.ceil(width * 0.9);
  const leftScan = scanInward(Math.floor(width * 0.45), (x) =>
    verticalEdgeAt(gray, width, height, ink, x, y0, y1),
  );
  const rightScan = scanInward(Math.floor(width * 0.45), (i) =>
    verticalEdgeAt(gray, width, height, ink, width - 1 - i, y0, y1),
  );
  const fixedTopPx = Number.isFinite(options.fixedTop)
    ? Math.max(0, Math.min(height - 1, Math.floor(options.fixedTop * height)))
    : null;
  const topScan = fixedTopPx == null
    ? scanInward(Math.floor(height * 0.4), (y) => horizontalEdgeAt(gray, width, height, ink, y, x0, x1))
    : { index: fixedTopPx, frac: 1, runFrac: 1 };
  const fixedBottomPx = Number.isFinite(options.fixedBottom)
    ? Math.max(0, Math.min(height - 1, Math.floor(options.fixedBottom * height)))
    : null;
  const bottomScan = fixedBottomPx == null
    ? scanInward(Math.floor(height * 0.4), (i) =>
      horizontalEdgeAt(gray, width, height, ink, height - 1 - i, x0, x1),
    )
    : { index: height - fixedBottomPx, frac: 1, runFrac: 1 };
  if (!leftScan || !rightScan || !topScan || !bottomScan) {
    return emptyBoundary(pageNumber, "outer table edges are missing.");
  }
  const left = leftScan.index;
  const right = width - rightScan.index;
  const top = topScan.index;
  const bottom = height - bottomScan.index;
  const boxW = right - left;
  const boxH = bottom - top;
  const widthFrac = boxW / width;
  const heightFrac = boxH / height;
  if (widthFrac < MIN_TABLE_WIDTH_FRAC || heightFrac < MIN_TABLE_HEIGHT_FRAC) {
    return emptyBoundary(pageNumber, "outer rectangle is too small for a sheet table.");
  }
  if (boxW <= 16 || boxH <= 16) {
    return emptyBoundary(pageNumber, "outer rectangle is too small for a sheet table.");
  }
  const interiorRuleCount = countInteriorHorizontals(gray, width, height, ink, {
    left,
    top,
    right,
    bottom,
  });
  if (interiorRuleCount < MIN_INTERIOR_RULES) {
    return emptyBoundary(
      pageNumber,
      "outer rectangle lacks printed table structure.",
    );
  }
  const edgeMean =
    (leftScan.runFrac + rightScan.runFrac + topScan.runFrac + bottomScan.runFrac) /
    4;
  return {
    ok: true,
    pageNumber: Number.isInteger(pageNumber) ? pageNumber : null,
    left: round6(left / width),
    top: round6(top / height),
    right: round6(right / width),
    bottom: round6(bottom / height),
    width: round6(widthFrac),
    height: round6(heightFrac),
    confidence: round6(Math.min(1, 0.45 + edgeMean * 0.4 + Math.min(interiorRuleCount, 8) * 0.03)),
    rejectionReason: null,
    evidence: {
      leftEdge: { x: round6(left / width), runFrac: round6(leftScan.runFrac) },
      rightEdge: { x: round6(right / width), runFrac: round6(rightScan.runFrac) },
      topEdge: { y: round6(top / height), runFrac: round6(topScan.runFrac) },
      bottomEdge: {
        y: round6(bottom / height),
        runFrac: round6(bottomScan.runFrac),
      },
      interiorRuleCount,
    },
  };
}

export function cropImageData(imageData, boundary) {
  const width = imageData.width;
  const height = imageData.height;
  const x0 = Math.max(0, Math.floor(boundary.left * width));
  const y0 = Math.max(0, Math.floor(boundary.top * height));
  const x1 = Math.min(width, Math.ceil(boundary.right * width));
  const y1 = Math.min(height, Math.ceil(boundary.bottom * height));
  const cw = Math.max(1, x1 - x0);
  const ch = Math.max(1, y1 - y0);
  const data = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y += 1) {
    const src = ((y0 + y) * width + x0) * 4;
    data.set(imageData.data.subarray(src, src + cw * 4), y * cw * 4);
  }
  return { width: cw, height: ch, data };
}

function mapY(tableY, boundary) {
  if (!Number.isFinite(tableY) || !boundary) {
    return null;
  }
  return round6(boundary.top + tableY * (boundary.bottom - boundary.top));
}

function mapX(tableX, boundary) {
  if (!Number.isFinite(tableX) || !boundary) {
    return null;
  }
  return round6(boundary.left + tableX * (boundary.right - boundary.left));
}

export function analyzeTableGrid(imageData, options = {}) {
  const pageObserved = observePageGrid(imageData, options);
  const boundary = detectTableBoundary(imageData, options);
  if (!boundary.ok) {
    return {
      ok: false,
      pageNumber: options.pageNumber ?? null,
      rejectionReason: boundary.rejectionReason,
      boundary,
      pageRelative: pageObserved,
      tableRelative: null,
      spanThreshold: MIN_ROW_SUPPORT_SPAN_FRAC,
      rowSource: null,
      pictureBounds: null,
      pictureRowFallback: {
        attempted: false,
        adopted: false,
        reason: "table-boundary-missing",
        aRowCount: 0,
        bRowCount: 0,
      },
    };
  }
  const crop = cropImageData(imageData, boundary);
  const tableObserved = observePageGrid(crop, {
    ...options,
    inkThreshold: options.inkThreshold,
  });
  const clusters = (tableObserved.rowEvidence?.clusters ?? []).map((item) => ({
    ...item,
    pageY: mapY(item.y, boundary),
    pageUnionSpan: round6(item.unionXSpan * boundary.width),
    tableUnionSpan: item.unionXSpan,
  }));
  const pageSpanAnalysis = {
    ok: tableObserved.grid?.ok === true,
    pageNumber: options.pageNumber ?? null,
    rejectionReason: tableObserved.grid?.rejectionReason ?? null,
    boundary,
    pageRelative: {
      ok: pageObserved.grid?.ok ?? false,
      rowCount: pageObserved.grid?.rowCount ?? 0,
      columnCount: pageObserved.grid?.columnCount ?? 0,
      rejectionReason: pageObserved.grid?.rejectionReason ?? null,
      clusterTable: pageObserved.rowEvidence?.clusterTable ?? [],
      peakTable: pageObserved.columnEvidence?.peakTable ?? [],
    },
    tableRelative: {
      ok: tableObserved.grid?.ok ?? false,
      rowCount: tableObserved.grid?.rowCount ?? 0,
      columnCount: tableObserved.grid?.columnCount ?? 0,
      rejectionReason: tableObserved.grid?.rejectionReason ?? null,
      rows: (tableObserved.grid?.rows ?? []).map((row) => ({
        top: mapY(row.top, boundary),
        bottom: mapY(row.bottom, boundary),
        height: round6(row.height * boundary.height),
      })),
      columns: (tableObserved.grid?.columns ?? []).map((column) => ({
        left: mapX(column.left, boundary),
        right: mapX(column.right, boundary),
        width: round6(column.width * boundary.width),
      })),
      clusters,
      clusterTable: clusters.map((item) => ({
        y: item.pageY,
        tableY: item.y,
        pageSpan: item.pageUnionSpan,
        tableSpan: item.tableUnionSpan,
        kind: item.spanKind,
        accepted: item.accepted,
        reject: item.rejectionReason,
      })),
      peakTable: (tableObserved.columnEvidence?.peaks ?? []).map((item) => ({
        x: mapX(item.x, boundary),
        tableX: item.x,
        header: item.headerContinuity,
        body: item.bodyContinuity,
        accepted: item.accepted,
        reject: item.rejectionReason,
      })),
    },
    spanThreshold: MIN_ROW_SUPPORT_SPAN_FRAC,
    rowSource: "page-span",
  };

  // 099: keep A; only when A rows=0 try picture-width B (no overwrite of A rows).
  if (options.disablePictureRowFallback === true) {
    return {
      ...pageSpanAnalysis,
      pictureRowFallback: {
        attempted: false,
        adopted: false,
        reason: "disabled",
        aRowCount: pageSpanAnalysis.tableRelative?.rows?.length ?? 0,
        bRowCount: 0,
      },
    };
  }
  return applyPictureRowFallback(pageSpanAnalysis, imageData, options);
}

export function summarizeBoundary(analysis) {
  if (!analysis) {
    return null;
  }
  return {
    pageNumber: analysis.pageNumber,
    ok: analysis.boundary?.ok ?? false,
    left: analysis.boundary?.left ?? null,
    top: analysis.boundary?.top ?? null,
    right: analysis.boundary?.right ?? null,
    bottom: analysis.boundary?.bottom ?? null,
    width: analysis.boundary?.width ?? null,
    height: analysis.boundary?.height ?? null,
    confidence: analysis.boundary?.confidence ?? 0,
    rejectionReason: analysis.boundary?.rejectionReason ?? null,
    evidence: analysis.boundary?.evidence ?? null,
  };
}

export function summarizeGrid(analysis) {
  if (!analysis) {
    return null;
  }
  return {
    pageNumber: analysis.pageNumber,
    ok: analysis.ok,
    rejectionReason: analysis.rejectionReason,
    spanThreshold: analysis.spanThreshold,
    pageRelative: analysis.pageRelative,
    tableRelative: analysis.tableRelative,
    boundary: summarizeBoundary(analysis),
  };
}
