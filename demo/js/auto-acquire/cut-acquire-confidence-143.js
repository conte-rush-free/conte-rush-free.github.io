// Read-only copy of the 143 runtime acquire measurement for 150.293 diagnosis.
// Not imported by the product. Does not register candidates.
// D168 stages 1–3: keep maximize-D starts, score confidence, demote auto-success.
// Does not drop candidates. markMinDark is not lowered.

import { parametersForRaster } from "../cut-boundary.js";
import { cellBounds, inspectCutCell, inspectVariant } from "./cut-faint-cell-143.js";

export const CONFIDENCE_REVIEW_REASON = "開始の確度が自動確定に足りない";
export const RESIDUAL_ORIGIN = "residual-interior";
export const RESIDUAL_INK_TONE = 210;
export const RESIDUAL_MIN_COMPONENT = 16;

function luminance(data, offset) {
  return Math.min(data[offset], data[offset + 1], data[offset + 2]);
}

/** Interior ink after dropping print-like cell edges. Does not drop D starts. */
export function residualInteriorInk(imageData, cell, parameters, { tone = RESIDUAL_INK_TONE, minCount = RESIDUAL_MIN_COMPONENT } = {}) {
  const { x0, x1, y0, y1, width, height } = cellBounds(imageData, cell, parameters.inset);
  if (width <= 2 || height <= 2) return { hit: false, reason: "empty-cell", ink: 0, maxComponent: 0 };
  const mask = new Uint8Array(width * height);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (luminance(imageData.data, (y * imageData.width + x) * 4) <= tone) {
        mask[(y - y0) * width + (x - x0)] = 1;
      }
    }
  }
  const edge = Math.min(4, Math.floor(Math.min(width, height) / 8));
  const rowFrac = (y) => {
    let n = 0;
    for (let x = 0; x < width; x += 1) n += mask[y * width + x];
    return n / width;
  };
  const colFrac = (x) => {
    let n = 0;
    for (let y = 0; y < height; y += 1) n += mask[y * width + x];
    return n / height;
  };
  for (let step = 0; step < edge; step += 1) {
    if (rowFrac(step) >= 0.55) {
      for (let x = 0; x < width; x += 1) mask[step * width + x] = 0;
    }
    const bottom = height - 1 - step;
    if (rowFrac(bottom) >= 0.55) {
      for (let x = 0; x < width; x += 1) mask[bottom * width + x] = 0;
    }
    if (colFrac(step) >= 0.55) {
      for (let y = 0; y < height; y += 1) mask[y * width + step] = 0;
    }
    const right = width - 1 - step;
    if (colFrac(right) >= 0.55) {
      for (let y = 0; y < height; y += 1) mask[y * width + right] = 0;
    }
  }
  const seen = new Uint8Array(mask.length);
  let ink = 0;
  let maxComponent = 0;
  const stack = [];
  for (let i = 0; i < mask.length; i += 1) ink += mask[i];
  for (let seed = 0; seed < mask.length; seed += 1) {
    if (!mask[seed] || seen[seed]) continue;
    let count = 0;
    stack.push(seed);
    seen[seed] = 1;
    while (stack.length) {
      const point = stack.pop();
      count += 1;
      const x = point % width;
      const y = Math.floor(point / width);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (!mask[next] || seen[next]) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count > maxComponent) maxComponent = count;
  }
  return {
    hit: maxComponent >= minCount,
    reason: maxComponent >= minCount ? "interior-ink" : "no-interior-ink",
    ink,
    maxComponent,
    width,
    height,
  };
}

export function detectorBits(evidence = {}) {
  return {
    visual: evidence.visual === true,
    contrast: evidence.contrast === true,
    otsu: evidence.otsu === true,
    failDarkShape: evidence.failDarkShape === true,
    shaped: evidence.shaped === true,
    shapeOk: evidence.shapeOk === true,
  };
}

export function residualOnly(evidence = {}) {
  return evidence.residual === true
    && evidence.visual !== true
    && evidence.variantD !== true
    && evidence.failDarkShape !== true;
}

export function confidenceBand(evidence, numberOrigin) {
  if (residualOnly(evidence)) return "low";
  const bits = detectorBits(evidence);
  const detectors = [bits.visual, bits.contrast, bits.otsu, bits.failDarkShape].filter(Boolean).length;
  const independentAgree = detectors >= 2 || (bits.visual && bits.shaped);
  const ocrOrigin = numberOrigin === "ocr";
  if (bits.visual && bits.shaped && ocrOrigin) return "high";
  if (independentAgree && bits.shaped && ocrOrigin) return "high";
  if (independentAgree || (bits.visual && bits.shapeOk)) return "medium";
  if (detectors >= 1 || bits.shapeOk) return "low";
  return "unknown";
}

function cellOf(column, row, imageData) {
  if (!column || !imageData || !Number.isFinite(row?.top) || !Number.isFinite(row?.bottom)) return null;
  return {
    x: column.left * imageData.width,
    right: column.right * imageData.width,
    y: row.top * imageData.height,
    bottom: row.bottom * imageData.height,
  };
}

export function inspectAcquireEvidence(imageData, row, column, parameters) {
  const cell = cellOf(column, row, imageData);
  const visual = row?.researchCandidate === true;
  if (!cell) {
    return {
      visual,
      contrast: false,
      otsu: false,
      variantD: false,
      failDarkShape: false,
      shaped: false,
      shapeOk: false,
      failDark: false,
      residual: false,
      residualMax: 0,
    };
  }
  const inspected = inspectCutCell(imageData, cell, parameters);
  const variants = { A: false, B: false, D: false };
  for (const name of ["A", "B", "D"]) {
    variants[name] = inspectVariant(imageData, cell, parameters, name).candidate === true;
  }
  const failDarkShape = inspected.shapeOk === true && inspected.failDark === true && inspected.shaped !== true;
  const residual = residualInteriorInk(imageData, cell, parameters);
  return {
    visual,
    contrast: variants.A === true,
    otsu: variants.B === true,
    variantD: variants.D === true,
    failDarkShape,
    shaped: inspected.shaped === true,
    shapeOk: inspected.shapeOk === true,
    failDark: inspected.failDark === true,
    residual: residual.hit === true,
    residualMax: residual.maxComponent ?? 0,
  };
}

/** Add 150.29 D extras, then 150.44 residual interiors. Does not remove existing starts. */
export function applyMaximizeDStarts({ imageData, rows, column } = {}) {
  if (!imageData?.data || !column || !Array.isArray(rows)) return rows ?? [];
  const parameters = parametersForRaster(imageData.width);
  return rows.map((row) => {
    const evidence = inspectAcquireEvidence(imageData, row, column, parameters);
    const next = { ...row, acquireEvidence: evidence };
    if ((row.part ?? 0) !== 0) return next;
    if (row.researchCandidate === true) return next;
    if (evidence.variantD === true || evidence.failDarkShape === true) {
      return {
        ...next,
        researchCandidate: true,
        researchOrigin: "maximize-d",
        acquireEvidence: { ...evidence, visual: false },
      };
    }
    if (evidence.residual === true) {
      return {
        ...next,
        researchCandidate: true,
        researchOrigin: RESIDUAL_ORIGIN,
        acquireEvidence: { ...evidence, visual: false },
      };
    }
    return next;
  });
}

export function applyConfidenceReview(automatic = [], review = []) {
  const still = [];
  const extra = [];
  for (const item of automatic) {
    const evidence = item?.acquireEvidence;
    if (!evidence) {
      still.push(item);
      continue;
    }
    const band = item.researchOrigin === RESIDUAL_ORIGIN || residualOnly(evidence)
      ? "low"
      : confidenceBand(evidence, item.numberOrigin);
    const tagged = { ...item, confidenceBand: band };
    if (band === "high") {
      still.push(tagged);
      continue;
    }
    extra.push({
      ...tagged,
      state: "review",
      reviewReasons: [...(item.reviewReasons ?? []), CONFIDENCE_REVIEW_REASON],
    });
  }
  const reviewed = [
    ...review.map((item) => {
      if (!item?.acquireEvidence) return item;
      const band = item.researchOrigin === RESIDUAL_ORIGIN || residualOnly(item.acquireEvidence)
        ? "low"
        : confidenceBand(item.acquireEvidence, item.numberOrigin);
      return { ...item, confidenceBand: band };
    }),
    ...extra,
  ].sort((left, right) => (left.candidateId ?? 0) - (right.candidateId ?? 0));
  return { registrable: still, review: reviewed, demoted: extra.length };
}
