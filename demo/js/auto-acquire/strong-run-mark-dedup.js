/**
 * T3 same-mark suppression for T2 inside-row complements (150.219 / 150.211).
 * Diagnostic only. Does not delete locals or register Cuts/Panels.
 * IoU 0.80 is the 211 research reference, not a claimed global optimum.
 */

export const CUT_START_UNION_T3_GLOBAL = "__CONTE_RUSH_CUT_START_UNION_T3";
/** 150.211 shadow reference after observing a 0 vs 0.91 gap. Not a new detector threshold. */
export const CUT_START_UNION_T3_IOU_REF = 0.80;

export function isCutStartUnionT3Enabled(options = {}) {
  if (options.dedupEnabled === true) return true;
  if (options.dedupEnabled === false) return false;
  try {
    return globalThis[CUT_START_UNION_T3_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function markBoxIoU(a, b) {
  if (!a || !b) return null;
  if (![a.x, a.y, a.right, a.bottom, b.x, b.y, b.right, b.bottom].every(Number.isFinite)) {
    return null;
  }
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.right, b.right);
  const y1 = Math.min(a.bottom, b.bottom);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const areaA = Math.max(0, a.right - a.x) * Math.max(0, a.bottom - a.y);
  const areaB = Math.max(0, b.right - b.x) * Math.max(0, b.bottom - b.y);
  const un = areaA + areaB - inter;
  return un > 0 ? inter / un : 0;
}

function localKey(pageNumber, row, index) {
  const rowNumber = row.rowNumber ?? row.sourceRowNumber ?? index + 1;
  return `${pageNumber}:${rowNumber}`;
}

export function localsFromAnnotatedRows(pageNumber, rows) {
  const list = [];
  for (const [index, row] of (rows ?? []).entries()) {
    const mark = row.cell?.mark ?? row.variantD?.mark ?? null;
    list.push({
      key: localKey(pageNumber, row, index),
      pageNumber,
      source: "local",
      rowNumber: row.rowNumber ?? index + 1,
      top: row.top,
      bottom: row.bottom,
      origin: row.researchOrigin ?? row.origin ?? "unread",
      researchCandidate: row.researchCandidate === true,
      marginGrowth: row.marginGrowth ?? null,
      mark: mark && Number.isFinite(mark.x)
        ? {
          x: mark.x,
          y: mark.y,
          right: mark.right,
          bottom: mark.bottom,
          width: mark.width,
          height: mark.height,
        }
        : null,
    });
  }
  return list;
}

/**
 * Same-page complement vs local mark IoU. Does not compare local-to-local.
 * Does not use row numbers, GT bands, or cut numbers as the match rule.
 */
export function assessSameMarkDuplicate(complement, localMarks, {
  minIou = CUT_START_UNION_T3_IOU_REF,
} = {}) {
  if (complement?.source !== "strong-run-complement") {
    return { applied: false, duplicateSuppressed: false, reason: "not-complement" };
  }
  if (complement.registerEquivalentT2 !== true) {
    return { applied: false, duplicateSuppressed: false, reason: "not-t2-inside-row" };
  }
  if (!complement.mark) {
    return {
      applied: true,
      duplicateSuppressed: false,
      markIoU: null,
      matchedLocalKey: null,
      duplicateReason: "no-mark-not-duplicate",
      reason: "no-mark-not-duplicate",
    };
  }
  const samePage = (localMarks ?? []).filter((local) => local.pageNumber === complement.pageNumber);
  let best = null;
  for (const local of samePage) {
    const iou = markBoxIoU(complement.mark, local.mark);
    if (iou == null || iou <= 0) continue;
    if (!best || iou > best.iou) best = { local, iou };
  }
  const markIoU = best?.iou ?? 0;
  const matchedLocalKey = best?.local?.key ?? null;
  const duplicateSuppressed = markIoU >= minIou;
  return {
    applied: true,
    duplicateSuppressed,
    markIoU,
    matchedLocalKey,
    matchedLocalOrigin: best?.local?.origin ?? null,
    duplicateReason: duplicateSuppressed
      ? "same-mark-iou"
      : (best && markIoU > 0 ? "positive-iou-below-ref" : "no-overlapping-local-mark"),
    reason: duplicateSuppressed ? "same-mark-iou" : "distinct-mark",
    minIou,
  };
}

export function attachSameMarkDedup(candidate, assessment) {
  const registerEquivalentT3 = candidate.registerEquivalentT2 === true
    && assessment.applied
    && assessment.duplicateSuppressed !== true;
  return {
    ...candidate,
    t2RegisterEquivalent: candidate.registerEquivalentT2,
    markDedup: assessment,
    matchedLocalKey: assessment.matchedLocalKey ?? null,
    markIoU: assessment.markIoU ?? null,
    duplicateReason: assessment.duplicateReason ?? assessment.reason ?? null,
    duplicateSuppressed: assessment.duplicateSuppressed === true,
    registerEquivalentT3,
  };
}

export function summarizeMarkDedup(candidates) {
  const list = candidates ?? [];
  const applied = list.filter((row) => row.markDedup?.applied === true);
  return {
    enabled: true,
    iouRef: CUT_START_UNION_T3_IOU_REF,
    applied: applied.length,
    duplicateSuppressed: list.filter((row) => row.duplicateSuppressed === true).length,
    registerEquivalentT2: list.filter((row) => row.registerEquivalentT2 === true).length,
    registerEquivalentT3: list.filter((row) => row.registerEquivalentT3 === true).length,
    productRegister: 0,
  };
}
