/**
 * PHASE3-PANEL-STRUCTURE-FALLBACK-099
 *
 * Limited fallback: when page-width row detection (A) yields zero rows,
 * try picture-column-width row detection (B) from research 098.
 *
 * Does not relax A's page-wide span threshold. Does not replace A when
 * A already produced rows. Cut OCR / TIME / membership rules are untouched.
 */

import { otsuThreshold } from "./detect-frames.js";
import {
  detectRowsInPictureColumn,
  inspectSharedPictureEdges,
} from "./detect-picture-frames.js";
import {
  PAGE_NORMALIZED_COORDINATE_SPACE,
  pictureBoundsFromFallback,
} from "./picture-bounds-handoff.js";

/** Prefer gaps at least this wide (page fraction). From 098. */
export const FALLBACK_MIN_PICTURE_WIDTH_FRAC = 0.18;
/** Hard reject narrower than this. From 098. */
export const FALLBACK_HARD_MIN_PICTURE_WIDTH_FRAC = 0.12;
/** Reject near-full-page "picture" (likely wrong bounds). */
export const FALLBACK_MAX_PICTURE_WIDTH_FRAC = 0.78;
/** Vertical ink continuity for picture L/R (product edge helper default). */
export const FALLBACK_EDGE_VERTICAL_INK_FRAC = 0.42;
/**
 * Vertical projection peak threshold inside table body.
 * 0.28 (098 draft) admitted drawing strokes as false verticals on some pages;
 * 0.42 matches product shared-edge continuity and keeps printed column rules.
 */
export const FALLBACK_VERTICAL_INK_FRAC = 0.42;
export const FALLBACK_MIN_ROWS = 1;
export const FALLBACK_MAX_ROWS = 12;
export const FALLBACK_MIN_ROW_HEIGHT_FRAC = 0.045;
export const FALLBACK_MAX_ROW_HEIGHT_FRAC = 0.5;

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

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

function findBands(proj, minValue) {
  const bands = [];
  let i = 0;
  while (i < proj.length) {
    if (proj[i] < minValue) {
      i += 1;
      continue;
    }
    let j = i;
    let weighted = 0;
    let weight = 0;
    let peak = 0;
    while (j < proj.length && proj[j] >= minValue) {
      weighted += j * proj[j];
      weight += proj[j];
      peak = Math.max(peak, proj[j]);
      j += 1;
    }
    bands.push({
      start: i,
      end: j - 1,
      pos: weight > 0 ? weighted / weight : (i + j - 1) / 2,
      strength: peak,
    });
    i = j;
  }
  return bands;
}

function mergeCloseBands(bands, mergePx) {
  if (!bands.length) {
    return [];
  }
  const merged = [{ ...bands[0] }];
  for (let i = 1; i < bands.length; i += 1) {
    const prev = merged[merged.length - 1];
    const next = bands[i];
    if (next.start - prev.end <= mergePx) {
      const weight = prev.strength + next.strength;
      prev.end = next.end;
      prev.pos =
        weight > 0
          ? (prev.pos * prev.strength + next.pos * next.strength) / weight
          : (prev.pos + next.pos) / 2;
      prev.strength = Math.max(prev.strength, next.strength);
      continue;
    }
    merged.push({ ...next });
  }
  return merged;
}

function projectVerticalInk(gray, width, height, ink, y0, y1) {
  const ys = Math.max(0, Math.floor(y0));
  const ye = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, ye - ys);
  const proj = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    let count = 0;
    for (let y = ys; y < ye; y += 1) {
      if (gray[y * width + x] <= ink) {
        count += 1;
      }
    }
    proj[x] = count / span;
  }
  return proj;
}

/**
 * Clear A failure only: zero accepted page-width rows.
 * Partial / ambiguous A is not a switch trigger (recorded separately).
 */
export function shouldAttemptPictureRowFallback(analysis) {
  if (!analysis?.boundary?.ok) {
    return false;
  }
  const rows = analysis.tableRelative?.rows;
  if (!Array.isArray(rows)) {
    return true;
  }
  return rows.length === 0;
}

/**
 * Picture L/R from vertical ruling gaps inside the table boundary.
 * Widest eligible interior gap (098 research). No fixed coordinates.
 */
export function detectPictureBoundsForFallback(imageData, boundary, options = {}) {
  const width = imageData?.width ?? 0;
  const height = imageData?.height ?? 0;
  const empty = {
    ok: false,
    reason: "empty-image",
    pictureLeft: null,
    pictureRight: null,
    widthFrac: null,
    dominance: null,
    verticals: [],
    candidates: [],
  };
  if (!width || !height || !imageData?.data) {
    return empty;
  }
  if (!boundary?.ok) {
    return { ...empty, reason: "table-boundary-missing" };
  }

  const gray = options.gray ?? toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const y0 = Math.floor((boundary.top ?? 0.08) * height);
  const y1 = Math.ceil((boundary.bottom ?? 0.92) * height);
  const x0 = Math.floor((boundary.left ?? 0.04) * width);
  const x1 = Math.ceil((boundary.right ?? 0.96) * width);
  const mergePx = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  const vMin = options.verticalInkFrac ?? FALLBACK_VERTICAL_INK_FRAC;

  const vProj = projectVerticalInk(gray, width, height, ink, y0, y1);
  for (let x = 0; x < width; x += 1) {
    if (x < x0 || x > x1) {
      vProj[x] = 0;
    }
  }

  const verticals = mergeCloseBands(findBands(vProj, vMin), mergePx)
    .filter((b) => b.pos >= x0 && b.pos <= x1)
    .sort((a, b) => a.pos - b.pos);

  if (verticals.length < 2) {
    return {
      ...empty,
      reason: "fewer-than-2-verticals",
      verticals: verticals.map((v) => round6(v.pos / width)),
    };
  }

  const gaps = [];
  for (let i = 0; i < verticals.length - 1; i += 1) {
    const left = verticals[i].pos;
    const right = verticals[i + 1].pos;
    gaps.push({
      i,
      left: left / width,
      right: right / width,
      widthFrac: (right - left) / width,
      isOuterLeft: i === 0,
      isOuterRight: i === verticals.length - 2,
    });
  }

  const interior = gaps.filter((g) => !g.isOuterLeft && !g.isOuterRight);
  const pool = interior.length ? interior : gaps;
  const minPrefer = options.minPictureWidthFrac ?? FALLBACK_MIN_PICTURE_WIDTH_FRAC;
  const hardMin = options.hardMinPictureWidthFrac ?? FALLBACK_HARD_MIN_PICTURE_WIDTH_FRAC;
  const maxW = options.maxPictureWidthFrac ?? FALLBACK_MAX_PICTURE_WIDTH_FRAC;
  const eligible = pool.filter(
    (g) => g.widthFrac >= minPrefer && g.widthFrac <= maxW,
  );
  const widthPool = eligible.length ? eligible : pool.filter((g) => g.widthFrac <= maxW);
  const ranked = [...(widthPool.length ? widthPool : pool)].sort(
    (a, b) => b.widthFrac - a.widthFrac,
  );

  // Prefer candidates whose L/R both show printed-rule continuity (not drawing ink alone).
  const edgeMin =
    options.edgeVerticalInkFrac ?? FALLBACK_EDGE_VERTICAL_INK_FRAC;
  const withEdges = [];
  for (const gap of ranked) {
    const edge = inspectSharedPictureEdges(imageData, gap.left, gap.right, {
      inkThreshold: ink,
      edgeVerticalInkFrac: edgeMin,
    });
    withEdges.push({ gap, edge });
  }
  const edgeOk = withEdges.filter((item) => item.edge.ok);
  const chosen = (edgeOk.length ? edgeOk : withEdges)[0] ?? null;
  const best = chosen?.gap ?? null;
  if (!best || best.widthFrac < hardMin) {
    return {
      ...empty,
      reason: "no-wide-gap",
      verticals: verticals.map((v) => round6(v.pos / width)),
      candidates: gaps.map((g) => ({
        left: round6(g.left),
        right: round6(g.right),
        widthFrac: round6(g.widthFrac),
      })),
    };
  }

  const second = ranked[1]?.widthFrac ?? 0;
  const dominance = second > 0 ? best.widthFrac / second : null;

  return {
    ok: true,
    reason: null,
    pictureLeft: round6(best.left),
    pictureRight: round6(best.right),
    widthFrac: round6(best.widthFrac),
    dominance: Number.isFinite(dominance) ? round6(dominance) : null,
    edgeAtChoice: chosen?.edge
      ? {
          ok: chosen.edge.ok,
          leftInkFrac: round6(chosen.edge.leftInkFrac),
          rightInkFrac: round6(chosen.edge.rightInkFrac),
        }
      : null,
    verticals: verticals.map((v) => round6(v.pos / width)),
    candidates: gaps.map((g) => ({
      left: round6(g.left),
      right: round6(g.right),
      widthFrac: round6(g.widthFrac),
      isOuterLeft: g.isOuterLeft,
      isOuterRight: g.isOuterRight,
    })),
    usedInteriorPool: interior.length > 0,
    usedEdgePreferred: edgeOk.length > 0,
  };
}

/**
 * Validate picture bounds + B rows before adopting into tableRelative.
 */
export function validatePictureFallbackStructure({
  imageData,
  boundary,
  picture,
  rows,
  options = {},
}) {
  const checks = {
    pictureOk: false,
    orderOk: false,
    widthOk: false,
    edgesOk: false,
    rowsPresent: false,
    orderRowsOk: false,
    heightOk: false,
    inBoundsOk: false,
    noDupNarrowOk: false,
    rowCountOk: false,
  };
  const detail = {
    rejectionReason: null,
    edge: null,
    widthFrac: null,
  };

  if (!picture?.ok) {
    detail.rejectionReason = picture?.reason ?? "picture-bounds-missing";
    return { ok: false, checks, detail };
  }
  checks.pictureOk = true;

  const left = picture.pictureLeft;
  const right = picture.pictureRight;
  if (!(Number.isFinite(left) && Number.isFinite(right) && right > left)) {
    detail.rejectionReason = "picture-order-invalid";
    return { ok: false, checks, detail };
  }
  checks.orderOk = true;

  const widthFrac = right - left;
  detail.widthFrac = round6(widthFrac);
  const hardMin = options.hardMinPictureWidthFrac ?? FALLBACK_HARD_MIN_PICTURE_WIDTH_FRAC;
  const maxW = options.maxPictureWidthFrac ?? FALLBACK_MAX_PICTURE_WIDTH_FRAC;
  if (widthFrac < hardMin || widthFrac > maxW) {
    detail.rejectionReason =
      widthFrac < hardMin ? "picture-width-too-narrow" : "picture-width-too-wide";
    return { ok: false, checks, detail };
  }
  checks.widthOk = true;

  const edge = inspectSharedPictureEdges(imageData, left, right, {
    inkThreshold: options.inkThreshold,
    edgeVerticalInkFrac:
      options.edgeVerticalInkFrac ?? FALLBACK_EDGE_VERTICAL_INK_FRAC,
  });
  detail.edge = {
    ok: edge.ok,
    leftInkFrac: round6(edge.leftInkFrac),
    rightInkFrac: round6(edge.rightInkFrac),
    minFrac: edge.minFrac,
  };
  if (!edge.ok) {
    detail.rejectionReason = "picture-edges-weak";
    return { ok: false, checks, detail };
  }
  checks.edgesOk = true;

  if (!Array.isArray(rows) || rows.length === 0) {
    detail.rejectionReason = "fallback-rows-empty";
    return { ok: false, checks, detail };
  }
  checks.rowsPresent = true;

  const minRows = options.minRows ?? FALLBACK_MIN_ROWS;
  const maxRows = options.maxRows ?? FALLBACK_MAX_ROWS;
  if (rows.length < minRows || rows.length > maxRows) {
    detail.rejectionReason =
      rows.length > maxRows ? "fallback-too-many-rows" : "fallback-too-few-rows";
    return { ok: false, checks, detail };
  }
  checks.rowCountOk = true;

  const minH = options.minRowHeightFrac ?? FALLBACK_MIN_ROW_HEIGHT_FRAC;
  const maxH = options.maxRowHeightFrac ?? FALLBACK_MAX_ROW_HEIGHT_FRAC;
  const pageTop = boundary?.top ?? 0;
  const pageBottom = boundary?.bottom ?? 1;
  let prevBottom = -Infinity;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const top = row.top;
    const bottom = row.bottom;
    const height = Number.isFinite(row.height) ? row.height : bottom - top;
    if (!(Number.isFinite(top) && Number.isFinite(bottom) && bottom > top)) {
      detail.rejectionReason = "row-order-invalid";
      return { ok: false, checks, detail };
    }
    if (top < prevBottom - 1e-6) {
      detail.rejectionReason = "row-overlap-or-unsorted";
      return { ok: false, checks, detail };
    }
    if (height < minH || height > maxH) {
      detail.rejectionReason = "row-height-extreme";
      return { ok: false, checks, detail };
    }
    if (top < pageTop - 0.02 || bottom > pageBottom + 0.02 || top < -0.01 || bottom > 1.01) {
      detail.rejectionReason = "row-out-of-page";
      return { ok: false, checks, detail };
    }
    // Extreme narrow duplicate: near-zero height already caught; adjacent micro-gap
    if (i > 0 && bottom - top < minH) {
      detail.rejectionReason = "row-narrow-duplicate";
      return { ok: false, checks, detail };
    }
    prevBottom = bottom;
  }
  checks.orderRowsOk = true;
  checks.heightOk = true;
  checks.inBoundsOk = true;
  checks.noDupNarrowOk = true;

  return { ok: true, checks, detail };
}

/**
 * Run B only. Does not mutate analysis.
 */
export function detectPictureWidthRows(imageData, analysis, options = {}) {
  const started = Date.now();
  const base = {
    attempted: true,
    adopted: false,
    reason: null,
    aRowCount: analysis?.tableRelative?.rows?.length ?? 0,
    bRowCount: 0,
    pictureLeft: null,
    pictureRight: null,
    widthFrac: null,
    rows: [],
    validity: null,
    elapsedMs: 0,
  };

  if (!shouldAttemptPictureRowFallback(analysis)) {
    return {
      ...base,
      attempted: false,
      reason: "a-rows-present",
      elapsedMs: Date.now() - started,
    };
  }

  if (!analysis?.boundary?.ok) {
    return {
      ...base,
      reason: "table-boundary-missing",
      elapsedMs: Date.now() - started,
    };
  }

  const picture = detectPictureBoundsForFallback(imageData, analysis.boundary, options);
  base.pictureLeft = picture.pictureLeft;
  base.pictureRight = picture.pictureRight;
  base.widthFrac = picture.widthFrac;

  if (!picture.ok) {
    return {
      ...base,
      reason: picture.reason ?? "picture-bounds-failed",
      picture,
      elapsedMs: Date.now() - started,
    };
  }

  const rowDetect = detectRowsInPictureColumn(
    imageData,
    picture.pictureLeft,
    picture.pictureRight,
    {
      inkThreshold: options.inkThreshold,
      pictureRowInkFrac: options.pictureRowInkFrac,
      pictureRowOuterFrac: options.pictureRowOuterFrac,
      minPictureRowHeightFrac: options.minPictureRowHeightFrac,
      maxPictureRowHeightFrac: options.maxPictureRowHeightFrac,
      maxPictureRows: options.maxRows ?? FALLBACK_MAX_ROWS,
    },
  );

  const rows = (rowDetect.rowsNormalized ?? []).map((row) => ({
    top: round6(row.top),
    bottom: round6(row.bottom),
    height: round6(row.bottom - row.top),
  }));
  base.bRowCount = rows.length;
  base.rows = rows;

  const validity = validatePictureFallbackStructure({
    imageData,
    boundary: analysis.boundary,
    picture,
    rows,
    options,
  });
  base.validity = validity;
  base.picture = picture;
  base.rowDetectOk = rowDetect.ok;
  base.rowDetectReason = rowDetect.rejectionReason;

  if (!rowDetect.ok || !validity.ok) {
    return {
      ...base,
      reason: validity.detail?.rejectionReason ?? rowDetect.rejectionReason ?? "fallback-invalid",
      elapsedMs: Date.now() - started,
    };
  }

  return {
    ...base,
    adopted: true,
    reason: null,
    elapsedMs: Date.now() - started,
  };
}

/**
 * Apply B into a copy of analysis when A rows are empty and B validates.
 * A result fields are preserved when not adopting.
 */
export function applyPictureRowFallback(analysis, imageData, options = {}) {
  const aRowCount = analysis?.tableRelative?.rows?.length ?? 0;

  // Ambiguous partial A: do not switch; record only.
  if (aRowCount > 0) {
    return {
      ...analysis,
      rowSource: analysis.rowSource ?? "page-span",
      pictureBounds: null,
      pictureRowFallback: {
        attempted: false,
        adopted: false,
        reason: "a-rows-present",
        aRowCount,
        bRowCount: 0,
        note: null,
      },
    };
  }

  // Clear failure path
  if (!shouldAttemptPictureRowFallback(analysis)) {
    return {
      ...analysis,
      rowSource: analysis.rowSource ?? (analysis.boundary?.ok ? "page-span" : null),
      pictureBounds: null,
      pictureRowFallback: {
        attempted: false,
        adopted: false,
        reason: "not-eligible",
        aRowCount,
        bRowCount: 0,
      },
    };
  }

  const detected = detectPictureWidthRows(imageData, analysis, options);
  if (!detected.adopted) {
    return {
      ...analysis,
      rowSource: "page-span",
      pictureBounds: null,
      pictureRowFallback: {
        attempted: detected.attempted,
        adopted: false,
        reason: detected.reason,
        aRowCount: detected.aRowCount,
        bRowCount: detected.bRowCount,
        pictureLeft: detected.pictureLeft,
        pictureRight: detected.pictureRight,
        widthFrac: detected.widthFrac,
        validity: detected.validity,
        elapsedMs: detected.elapsedMs,
      },
    };
  }

  const tableRelative = analysis.tableRelative
    ? {
        ...analysis.tableRelative,
        ok: true,
        rowCount: detected.rows.length,
        rejectionReason: null,
        rows: detected.rows,
      }
    : {
        ok: true,
        rowCount: detected.rows.length,
        columnCount: 0,
        rejectionReason: null,
        rows: detected.rows,
        columns: [],
        clusters: [],
        clusterTable: [],
        peakTable: [],
      };

  const withFallback = {
    ...analysis,
    ok: true,
    rejectionReason: null,
    tableRelative,
    rowSource: "picture-width-fallback",
    pictureRowFallback: {
      attempted: true,
      adopted: true,
      reason: null,
      aRowCount: detected.aRowCount,
      bRowCount: detected.bRowCount,
      pictureLeft: detected.pictureLeft,
      pictureRight: detected.pictureRight,
      widthFrac: detected.widthFrac,
      validity: detected.validity,
      elapsedMs: detected.elapsedMs,
      coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
    },
  };
  return {
    ...withFallback,
    // Explicit handoff handle for downstream (100). Same page-normalized space as rows.
    pictureBounds: pictureBoundsFromFallback(withFallback),
  };
}
