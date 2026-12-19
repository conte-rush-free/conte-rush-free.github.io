/**
 * PHASE3-CUT-COLUMN-STRUCTURE-101
 *
 * When B-path picture bounds are adopted but locateCutColumn finds no column
 * left of picture, estimate a Cut-number column from vertical ink to the left
 * of pictureLeft. Validity-gated (method C). Does not alter A-path pages or
 * overwrite an already-valid Cut column.
 */

import { otsuThreshold } from "./detect-frames.js";
import { locateCutColumn } from "../cut-boundary.js";

export const CUT_COLUMN_MIN_WIDTH_FRAC = 0.028;
export const CUT_COLUMN_MAX_WIDTH_FRAC = 0.12;
export const CUT_COLUMN_TARGET_WIDTH_FRAC = 0.05;
export const CUT_COLUMN_SEARCH_LEFT_FRAC = 0.14;
export const CUT_COLUMN_SEARCH_RIGHT_GAP_FRAC = 0.015;
export const CUT_COLUMN_LEFT_INK_FRAC = 0.18;
export const CUT_COLUMN_PROJ_INK_FRAC = 0.22;

function round6(value) {
  if (!Number.isFinite(value)) return null;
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
  if (!bands.length) return [];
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
    } else {
      merged.push({ ...next });
    }
  }
  return merged;
}

function projectVertical(gray, width, height, ink, y0, y1) {
  const ys = Math.max(0, Math.floor(y0));
  const ye = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, ye - ys);
  const proj = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    let count = 0;
    for (let y = ys; y < ye; y += 1) {
      if (gray[y * width + x] <= ink) count += 1;
    }
    proj[x] = count / span;
  }
  return proj;
}

function inkAlongX(gray, width, height, ink, x, y0, y1) {
  const xx = Math.max(0, Math.min(width - 1, Math.round(x)));
  const ys = Math.max(0, Math.floor(y0));
  const ye = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, ye - ys);
  let count = 0;
  for (let y = ys; y < ye; y += 1) {
    if (gray[y * width + xx] <= ink) count += 1;
  }
  return count / span;
}

function collectLeftXs(peaks, boundary, pictureLeft, imageData) {
  const xs = [];
  for (const p of peaks ?? []) {
    if (Number.isFinite(p?.x) && p.x < pictureLeft - 0.01) xs.push(p.x);
  }
  if (Number.isFinite(boundary?.left) && boundary.left < pictureLeft - 0.01) {
    xs.push(boundary.left);
  }
  if (!imageData?.data || !Number.isFinite(pictureLeft)) {
    return xs;
  }
  const { width, height } = imageData;
  const gray = toGray(imageData);
  const ink = otsuThreshold(gray);
  const mergePx = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  const proj = projectVertical(gray, width, height, ink, height * 0.05, height * 0.9);
  const bands = mergeCloseBands(
    findBands(proj, CUT_COLUMN_PROJ_INK_FRAC),
    mergePx,
  );
  const x0 = (pictureLeft - CUT_COLUMN_SEARCH_LEFT_FRAC) * width;
  const x1 = (pictureLeft - CUT_COLUMN_SEARCH_RIGHT_GAP_FRAC) * width;
  for (const band of bands) {
    if (band.pos >= x0 && band.pos <= x1) xs.push(band.pos / width);
  }
  return xs;
}

/**
 * Estimate Cut column [left, pictureLeft] from structure (method C).
 */
export function estimateCutColumnCandidate({
  imageData,
  pictureLeft,
  pictureRight,
  boundary,
  peaks,
  options = {},
} = {}) {
  const empty = {
    ok: false,
    reason: "unavailable",
    cut: null,
    width: null,
    validity: null,
  };
  if (!Number.isFinite(pictureLeft) || !Number.isFinite(pictureRight) || pictureRight <= pictureLeft) {
    return { ...empty, reason: "picture-bounds-missing" };
  }

  const minW = options.minWidthFrac ?? CUT_COLUMN_MIN_WIDTH_FRAC;
  const maxW = options.maxWidthFrac ?? CUT_COLUMN_MAX_WIDTH_FRAC;
  const targetW = options.targetWidthFrac ?? CUT_COLUMN_TARGET_WIDTH_FRAC;
  const leftInkMin = options.leftInkFrac ?? CUT_COLUMN_LEFT_INK_FRAC;

  const xs = collectLeftXs(peaks, boundary, pictureLeft, imageData);
  if (!xs.length) {
    return { ...empty, reason: "no-left-vertical" };
  }

  const ranked = [...new Set(xs.map((x) => round6(x)))]
    .map((left) => ({ left, width: pictureLeft - left }))
    .filter((c) => c.width >= 0.015 && c.width <= 0.18)
    .sort((a, b) => Math.abs(a.width - targetW) - Math.abs(b.width - targetW));
  const best = ranked[0];
  if (!best) {
    return { ...empty, reason: "no-width-eligible" };
  }

  const cut = { left: best.left, right: round6(pictureLeft) };
  const width = round6(best.width);
  const checks = {
    widthOk: width >= minW && width <= maxW,
    orderOk: cut.right > cut.left,
    leftOfPicture: cut.right <= pictureLeft + 0.015,
    notTooWideVsPicture: width < (pictureRight - pictureLeft) * 0.5,
    inPage: cut.left >= -0.01 && cut.right <= 1.01,
  };

  let leftInk = null;
  if (imageData?.data) {
    const gray = toGray(imageData);
    const ink = otsuThreshold(gray);
    leftInk = inkAlongX(
      gray,
      imageData.width,
      imageData.height,
      ink,
      cut.left * imageData.width,
      imageData.height * 0.12,
      imageData.height * 0.88,
    );
    checks.leftContinuityOk = leftInk >= leftInkMin;
  } else {
    checks.leftContinuityOk = false;
  }

  const ok = Object.values(checks).every(Boolean);
  return {
    ok,
    reason: ok ? null : "validity-failed",
    cut: ok ? cut : null,
    width,
    validity: {
      checks,
      leftInk: round6(leftInk),
      candidates: ranked.slice(0, 5),
    },
    raw: cut,
  };
}

function injectCutColumn(columns, cut) {
  const cols = Array.isArray(columns) ? [...columns] : [];
  const exists = cols.some(
    (c) =>
      Number.isFinite(c?.left) &&
      Number.isFinite(c?.right) &&
      Math.abs(c.left - cut.left) < 0.005 &&
      Math.abs(c.right - cut.right) < 0.005,
  );
  if (!exists) {
    cols.unshift({
      left: cut.left,
      right: cut.right,
      width: round6(cut.right - cut.left),
    });
  }
  return cols;
}

/**
 * Resolve columns for measureCutPage.
 * Complements only when:
 * - same-page B picture-width fallback adopted
 * - existing locateCutColumn fails
 * - candidate passes validity
 */
export function resolveColumnsForMeasure({
  columns,
  pictureLeft,
  pictureRight,
  tableAnalysis,
  imageData,
  options = {},
} = {}) {
  const base = {
    columns: columns ?? null,
    cutColumnSource: "grid",
    cutComplement: null,
  };

  const bAdopted =
    tableAnalysis?.rowSource === "picture-width-fallback" &&
    tableAnalysis?.pictureRowFallback?.adopted === true;

  if (!bAdopted) {
    return { ...base, cutColumnSource: "grid-or-absent", skipped: "not-b-path" };
  }

  const existing = locateCutColumn({ pictureLeft, pictureRight, columns });
  if (existing) {
    return {
      ...base,
      cutColumnSource: "existing-locate",
      skipped: "cut-already-present",
      cut: existing,
    };
  }

  const peaks = tableAnalysis?.tableRelative?.peakTable ?? [];
  const estimated = estimateCutColumnCandidate({
    imageData,
    pictureLeft,
    pictureRight,
    boundary: tableAnalysis?.boundary,
    peaks,
    options,
  });

  if (!estimated.ok || !estimated.cut) {
    return {
      ...base,
      cutColumnSource: "missing",
      cutComplement: {
        attempted: true,
        adopted: false,
        reason: estimated.reason,
        validity: estimated.validity,
      },
    };
  }

  // Confirm locate succeeds after inject
  const nextColumns = injectCutColumn(columns, estimated.cut);
  const located = locateCutColumn({
    pictureLeft,
    pictureRight,
    columns: nextColumns,
  });
  if (!located) {
    return {
      ...base,
      cutColumnSource: "missing",
      cutComplement: {
        attempted: true,
        adopted: false,
        reason: "locate-still-fails-after-inject",
        candidate: estimated.cut,
        validity: estimated.validity,
      },
    };
  }

  return {
    columns: nextColumns,
    cutColumnSource: "picture-left-adjacent-candidate",
    cut: located,
    cutComplement: {
      attempted: true,
      adopted: true,
      reason: null,
      candidate: estimated.cut,
      validity: estimated.validity,
    },
  };
}
