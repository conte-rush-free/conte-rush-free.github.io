/**
 * T2 in-row ownership for T1 strong-run complements (150.218 / 150.208).
 * Diagnostic only. Does not delete candidates or register Cuts/Panels.
 * CUT-column outside is recorded separately and is not an auto-exclude.
 */

export const CUT_START_UNION_T2_GLOBAL = "__CONTE_RUSH_CUT_START_UNION_T2";

export function isCutStartUnionT2Enabled(options = {}) {
  if (options.ownershipEnabled === true) return true;
  if (options.ownershipEnabled === false) return false;
  try {
    return globalThis[CUT_START_UNION_T2_GLOBAL] === true;
  } catch {
    return false;
  }
}

function mid(a, b) {
  return (a + b) / 2;
}

export function cutColumnFromAnalysis(analysis) {
  const col = analysis?.tableRelative?.columns?.[0];
  if (!col || !Number.isFinite(col.left) || !Number.isFinite(col.right) || !(col.right > col.left)) {
    return null;
  }
  return { left: col.left, right: col.right, source: "tableRelative.columns[0]" };
}

/**
 * 208 in-row rule, with CUT X as a separate diagnostic (214: do not drop true starts for CUT-outside).
 * Applies only to strong-run complements that are researchCandidate.
 */
export function assessComplementRowOwnership(candidate, {
  pageWidth,
  pageHeight,
  cutCol,
} = {}) {
  if (candidate?.source !== "strong-run-complement") {
    return {
      applied: false,
      rowClass: "not-applicable",
      cutClass: "not-applicable",
      ownershipRejected: false,
      reason: "not-complement",
    };
  }
  if (candidate.researchCandidate !== true) {
    return {
      applied: false,
      rowClass: "not-applicable",
      cutClass: "not-applicable",
      ownershipRejected: false,
      reason: "not-research-candidate",
    };
  }

  const mark = candidate.mark;
  const width = pageWidth ?? candidate.pageWidth;
  const height = pageHeight ?? candidate.pageHeight;
  const rowTop = candidate.top;
  const rowBottom = candidate.bottom;
  const cut = cutCol ?? candidate.cutCol ?? null;

  if (!mark || !Number.isFinite(mark.y) || !Number.isFinite(mark.bottom) || !Number.isFinite(height) || !(height > 0)) {
    return {
      applied: true,
      rowClass: "unknown",
      cutClass: "unknown",
      ownershipRejected: false,
      reason: "no-mark-not-assumed-outside",
      cx: null,
      cy: null,
      inY: null,
      inX: null,
      rowTop,
      rowBottom,
      cutCol: cut,
      t1: {
        startCandidate: candidate.startCandidate,
        registerEquivalent: candidate.registerEquivalent,
      },
    };
  }

  const cy = mid(mark.y, mark.bottom) / height;
  const cx = Number.isFinite(mark.x) && Number.isFinite(mark.right) && Number.isFinite(width) && width > 0
    ? mid(mark.x, mark.right) / width
    : null;
  const inY = Number.isFinite(rowTop) && Number.isFinite(rowBottom)
    ? cy >= rowTop && cy <= rowBottom
    : null;
  const inX = cut && Number.isFinite(cx)
    ? cx >= cut.left && cx <= cut.right
    : null;

  const rowClass = inY === true ? "inside-row" : inY === false ? "outside-row" : "unknown";
  const cutClass = inX === true ? "inside-cut" : inX === false ? "outside-cut" : (cut ? "unknown" : "no-cut-column");
  const ownershipRejected = rowClass === "outside-row";
  let reason = "inside-row";
  if (rowClass === "outside-row") reason = "mark-center-outside-row-y";
  else if (rowClass === "inside-row" && cutClass === "outside-cut") reason = "inside-row-cut-outside-not-excluded";
  else if (rowClass === "inside-row" && cutClass === "inside-cut") reason = "inside-row-and-cut";
  else if (rowClass === "inside-row") reason = "inside-row";

  return {
    applied: true,
    rowClass,
    cutClass,
    ownershipRejected,
    reason,
    cx,
    cy,
    inY,
    inX,
    rowTop,
    rowBottom,
    cutCol: cut,
    t1: {
      startCandidate: candidate.startCandidate,
      registerEquivalent: candidate.registerEquivalent,
    },
  };
}

export function attachRowOwnership(candidate, ownership) {
  const registerEquivalentT2 = candidate.researchCandidate === true
    && ownership.applied
    && ownership.rowClass === "inside-row";
  return {
    ...candidate,
    t1RegisterEquivalent: candidate.registerEquivalent,
    rowOwnership: ownership,
    registerEquivalentT2,
    ownershipRejected: ownership.ownershipRejected === true,
  };
}

export function summarizeRowOwnership(candidates) {
  const list = candidates ?? [];
  const applied = list.filter((row) => row.rowOwnership?.applied === true);
  return {
    complementAnnotated: list.length,
    startCandidatesT1: list.filter((row) => row.startCandidate === true).length,
    insideRow: applied.filter((row) => row.rowOwnership.rowClass === "inside-row").length,
    outsideRow: applied.filter((row) => row.rowOwnership.rowClass === "outside-row").length,
    unknownRow: applied.filter((row) => row.rowOwnership.rowClass === "unknown").length,
    notApplicable: list.filter((row) => row.rowOwnership?.applied === false).length,
    registerEquivalentT1: list.filter((row) => row.t1RegisterEquivalent === true || (row.registerEquivalent === true && row.t1RegisterEquivalent == null)).length,
    registerEquivalentT2: list.filter((row) => row.registerEquivalentT2 === true).length,
    ownershipRejected: list.filter((row) => row.ownershipRejected === true).length,
    productRegister: 0,
  };
}
