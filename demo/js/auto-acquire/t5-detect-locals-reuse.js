/**
 * 150.250: keep compact T5 locals from detect-pass annotateResearchPage.
 * Does not change T5/189 formulas, complement rasters, BANK, or persist.
 * Default OFF. Explicit false always uses the previous withPage locals path.
 */

import { annotateResearchPage } from "../cut-range-registration.js";
import { localsFromAnnotatedRows } from "./strong-run-mark-dedup.js";
import { noteRasterPerf249 } from "./pdf-raster-perf-249.js";
import { isPicIntrusionHoldEnabled, rowPicIntrusion } from "./cut-pic-intrusion-hold.js";

export const CUT_T5_DETECT_LOCALS_REUSE_GLOBAL = "__CONTE_RUSH_T5_DETECT_LOCALS_REUSE";

export function isT5DetectLocalsReuseEnabled(options = {}) {
  if (options.reuseDetectLocals === false) return false;
  if (options.reuseDetectLocals === true) return true;
  try {
    if (globalThis[CUT_T5_DETECT_LOCALS_REUSE_GLOBAL] === false) return false;
    if (globalThis[CUT_T5_DETECT_LOCALS_REUSE_GLOBAL] === true) return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Same pack shape as compactLocalsFromDetectRaster, from an annotation
 * already produced on the detect raster (captureRegistrationPageFacts).
 * Does not re-annotate or keep pixels.
 */
export function packFromDetectAnnotation({
  pageNumber,
  annotation,
  imageData,
  picIntrusionHold,
} = {}) {
  if (!Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const rows = annotation?.rows;
  if (!Array.isArray(rows)) return null;
  const height = imageData?.height;
  const width = imageData?.width;
  const hold = isPicIntrusionHoldEnabled({ picIntrusionHold });
  const locals = localsFromAnnotatedRows(pageNumber, rows).map((row, index) => ({
    ...row,
    mark: rows[index]?.cell?.mark ?? row.mark,
    researchCandidate: rows[index]?.researchCandidate === true,
    origin: rows[index]?.researchOrigin ?? row.origin,
    officialCandidate: rows[index]?.officialCandidate === true,
    evidence: rows[index]?.evidence ?? [],
    sameCutClass: rows[index]?.sameCutClass,
    pageWidth: width,
    pageHeight: height,
    ...(hold ? { picIntrusion: rowPicIntrusion(rows[index], imageData) } : {}),
  }));
  return {
    pageNumber,
    pageWidth: width,
    pageHeight: height,
    locals,
  };
}

export function compactLocalsFromDetectRaster({
  imageData,
  pageNumber,
  detailed,
  grid,
  picIntrusionHold,
} = {}) {
  if (!imageData?.data || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  if (!grid) return null;
  const annotated = annotateResearchPage({
    imageData,
    pageNumber,
    detailed,
    grid,
  });
  return packFromDetectAnnotation({
    pageNumber,
    annotation: annotated,
    imageData,
    picIntrusionHold,
  });
}

export function seedLocalsFromDetectPacks(packs = []) {
  const capturedLocals = [];
  const pageHeights = new Map();
  const detectLocalPageNumbers = new Set();
  for (const pack of packs ?? []) {
    if (!Number.isInteger(pack?.pageNumber) || pack.pageNumber < 1) continue;
    if (!Array.isArray(pack.locals)) continue;
    detectLocalPageNumbers.add(pack.pageNumber);
    if (Number.isFinite(pack.pageHeight) && pack.pageHeight > 0) {
      pageHeights.set(pack.pageNumber, pack.pageHeight);
    }
    capturedLocals.push(...pack.locals);
  }
  return { capturedLocals, pageHeights, detectLocalPageNumbers };
}

export function noteT5RasterDecision({ pageNumber, kind, reused = false } = {}) {
  noteRasterPerf249({
    kind,
    pageNumber,
    purpose: kind,
    cache: reused ? "hit" : "miss",
    extra: { reused: reused === true },
  });
}
