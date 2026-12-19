/**
 * T4 same-cut relation and auto Panel uniqueness (150.220).
 * Diagnostic only. Does not register Cuts/Panels or change 189 / persist.
 * Same printed Y is not enough to confirm the same Cut.
 */

import { CUT_START_UNION_T3_IOU_REF, markBoxIoU } from "./strong-run-mark-dedup.js";

export const CUT_START_UNION_T4_GLOBAL = "__CONTE_RUSH_CUT_START_UNION_T4";

export function isCutStartUnionT4Enabled(options = {}) {
  if (options.sameCutEnabled === true) return true;
  if (options.sameCutEnabled === false) return false;
  try {
    return globalThis[CUT_START_UNION_T4_GLOBAL] === true;
  } catch {
    return false;
  }
}

function mid(a, b) {
  return (a + b) / 2;
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function markCenterNorm(mark, pageWidth, pageHeight) {
  if (!mark || !Number.isFinite(mark.y) || !Number.isFinite(mark.bottom) || !(pageHeight > 0)) {
    return { cx: null, cy: null };
  }
  const cy = mid(mark.y, mark.bottom) / pageHeight;
  const cx = Number.isFinite(mark.x) && Number.isFinite(mark.right) && pageWidth > 0
    ? mid(mark.x, mark.right) / pageWidth
    : null;
  return { cx, cy };
}

export function markInCutColumn(mark, cutCol, pageWidth) {
  const { cx } = markCenterNorm(mark, pageWidth, 1);
  if (cx == null || !cutCol) return null;
  return cx >= cutCol.left && cx <= cutCol.right;
}

function localStartRows(locals) {
  return (locals ?? []).filter((row) => row.researchCandidate === true || row.startCandidate === true);
}

/**
 * A same-mark / B same-cut distinct marks / C different cut / D unknown.
 * Does not use GT bands or Cut numbers. Close Y alone is not class B.
 */
export function assessSameCutRelation(complement, localMarks) {
  if (complement?.source !== "strong-run-complement") {
    return { applied: false, sameCutClass: "not-applicable", reason: "not-complement" };
  }
  if (complement.registerEquivalentT2 !== true) {
    return { applied: false, sameCutClass: "not-applicable", reason: "not-t2-inside-row" };
  }

  const pageNumber = complement.pageNumber;
  const cutCol = complement.cutCol;
  const pageWidth = complement.pageWidth;
  const pageHeight = complement.pageHeight;
  const samePage = localStartRows(localMarks).filter((row) => row.pageNumber === pageNumber);
  const { cy: complementCy } = markCenterNorm(complement.mark, pageWidth, pageHeight);
  const complementInX = markInCutColumn(complement.mark, cutCol, pageWidth);

  if (complement.duplicateSuppressed === true || (Number.isFinite(complement.markIoU) && complement.markIoU >= CUT_START_UNION_T3_IOU_REF)) {
    return {
      applied: true,
      sameCutClass: "A",
      relatedLocalKey: complement.matchedLocalKey ?? null,
      markIoU: complement.markIoU ?? null,
      independentCutStart: false,
      reason: "same-mark-already-t3",
    };
  }

  const scored = [];
  for (const local of samePage) {
    const iou = markBoxIoU(complement.mark, local.mark);
    const { cy: localCy } = markCenterNorm(local.mark, pageWidth ?? local.pageWidth, pageHeight ?? local.pageHeight);
    const localInX = markInCutColumn(local.mark, cutCol ?? local.cutCol, pageWidth ?? local.pageWidth);
    const rowOverlap = Number.isFinite(complement.top) && Number.isFinite(local.top)
      ? overlap(complement.top, complement.bottom, local.top, local.bottom)
      : 0;
    const localMarkInComplementRow = Number.isFinite(localCy)
      && Number.isFinite(complement.top)
      && Number.isFinite(complement.bottom)
      && localCy >= complement.top
      && localCy <= complement.bottom;
    const xorCut = complementInX === true && localInX === false
      || complementInX === false && localInX === true;
    scored.push({
      local,
      iou: iou ?? 0,
      localCy,
      localInX,
      rowOverlap,
      localMarkInComplementRow,
      xorCut,
    });
  }

  const sameMark = scored.find((item) => item.iou >= CUT_START_UNION_T3_IOU_REF);
  if (sameMark) {
    return {
      applied: true,
      sameCutClass: "A",
      relatedLocalKey: sameMark.local.key,
      markIoU: sameMark.iou,
      independentCutStart: false,
      reason: "same-mark-iou",
      complementInX,
      localInX: sameMark.localInX,
    };
  }

  const inSlot = scored.filter((item) => item.localMarkInComplementRow === true);
  const classB = inSlot.find((item) => item.xorCut === true && (item.iou ?? 0) < CUT_START_UNION_T3_IOU_REF);
  if (classB) {
    return {
      applied: true,
      sameCutClass: "B",
      relatedLocalKey: classB.local.key,
      relatedLocalTop: classB.local.top ?? null,
      relatedLocalBottom: classB.local.bottom ?? null,
      markIoU: classB.iou,
      independentCutStart: false,
      reason: "same-slot-distinct-marks-cut-vs-not",
      complementInX,
      localInX: classB.localInX,
      localCy: classB.localCy,
      complementCy,
      rowOverlap: classB.rowOverlap,
    };
  }

  const unknown = inSlot.find((item) => item.xorCut !== true);
  if (unknown) {
    return {
      applied: true,
      sameCutClass: "D",
      relatedLocalKey: unknown.local.key,
      markIoU: unknown.iou,
      independentCutStart: false,
      reason: "same-slot-without-column-role-split",
      complementInX,
      localInX: unknown.localInX,
      rowOverlap: unknown.rowOverlap,
    };
  }

  return {
    applied: true,
    sameCutClass: "C",
    relatedLocalKey: null,
    markIoU: 0,
    independentCutStart: complement.registerEquivalentT3 === true,
    reason: samePage.length ? "no-local-start-mark-in-complement-row" : "no-same-page-local-start",
    complementInX,
    complementCy,
  };
}

export function attachSameCutRelation(candidate, assessment) {
  const registerEquivalentT4 = candidate.registerEquivalentT3 === true
    && assessment.applied
    && assessment.independentCutStart === true
    && assessment.sameCutClass === "C";
  return {
    ...candidate,
    t3RegisterEquivalent: candidate.registerEquivalentT3,
    sameCut: assessment,
    sameCutClass: assessment.sameCutClass ?? "not-applicable",
    relatedLocalKey: assessment.relatedLocalKey ?? null,
    relatedLocalTop: assessment.relatedLocalTop ?? null,
    independentCutStart: assessment.independentCutStart === true,
    registerEquivalentT4,
  };
}

function pos(item) {
  return {
    page: Number(item.pageNumber ?? 0),
    y: Number(item.top ?? item.y ?? 0),
  };
}

function comparePos(left, right) {
  return left.page - right.page || left.y - right.y;
}

/**
 * Shadow ranges from independent starts only. Candidates stay recorded.
 * Does not call product registration or 189.
 */
export function overlappingRowStartPairs(starts) {
  const list = [...(starts ?? [])].filter((row) => row.independentCutStart === true);
  const pairs = [];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (a.pageNumber !== b.pageNumber) continue;
      if (!Number.isFinite(a.top) || !Number.isFinite(b.top)) continue;
      const shared = overlap(a.top, a.bottom, b.top, b.bottom);
      if (shared > 0) {
        pairs.push({ a: a.key, b: b.key, pageNumber: a.pageNumber, overlap: shared });
      }
    }
  }
  return pairs;
}

export function shadowCutRanges(starts) {
  const adopted = [...(starts ?? [])]
    .filter((row) => row.independentCutStart === true)
    .sort((left, right) => comparePos(pos(left), pos(right)) || String(left.key).localeCompare(String(right.key)));
  return adopted.map((start, index) => {
    const next = adopted[index + 1] ?? null;
    return {
      startKey: start.key,
      startPage: start.pageNumber,
      startY: start.top ?? start.y,
      nextKey: next?.key ?? null,
      nextPage: next?.pageNumber ?? null,
      nextY: next?.top ?? next?.y ?? null,
    };
  });
}

/**
 * Each panel candidate is assigned to at most one independent start.
 * Unassigned panels are kept, not dropped. Need/unused is not judged.
 */
export function shadowAssignPanels({ starts, panels } = {}) {
  const ranges = shadowCutRanges(starts);
  const used = new Set();
  const assignments = [];
  const duplicateAttempts = [];
  const orderedPanels = [...(panels ?? [])].sort((left, right) =>
    comparePos(
      { page: Number(left.pageNumber ?? 0), y: Number(left.y ?? left.top ?? 0) },
      { page: Number(right.pageNumber ?? 0), y: Number(right.y ?? right.top ?? 0) },
    ) || String(left.id).localeCompare(String(right.id)));

  for (const panel of orderedPanels) {
    const panelPos = { page: Number(panel.pageNumber ?? 0), y: Number(panel.y ?? panel.top ?? 0) };
    let owner = null;
    for (const range of ranges) {
      const startPos = { page: Number(range.startPage ?? 0), y: Number(range.startY ?? 0) };
      if (comparePos(panelPos, startPos) < 0) break;
      const nextPos = range.nextKey
        ? { page: Number(range.nextPage ?? 0), y: Number(range.nextY ?? 0) }
        : null;
      if (!nextPos || comparePos(panelPos, nextPos) < 0) owner = range;
    }
    const id = panel.id;
    if (!owner) {
      assignments.push({
        panelId: id,
        cutKey: null,
        assigned: false,
        reason: "before-first-independent-start",
      });
      continue;
    }
    if (used.has(id)) {
      duplicateAttempts.push({ panelId: id, cutKey: owner.startKey });
      assignments.push({
        panelId: id,
        cutKey: owner.startKey,
        assigned: false,
        reason: "already-assigned",
      });
      continue;
    }
    used.add(id);
    assignments.push({
      panelId: id,
      cutKey: owner.startKey,
      assigned: true,
      reason: "unique-auto-assign",
    });
  }

  const assigned = assignments.filter((row) => row.assigned);
  const unassigned = assignments.filter((row) => !row.assigned);
  const byPanel = new Map();
  for (const row of assigned) {
    byPanel.set(row.panelId, (byPanel.get(row.panelId) ?? 0) + 1);
  }
  const multi = [...byPanel.entries()].filter(([, count]) => count > 1);
  return {
    panelCandidates: orderedPanels.length,
    assigned: assigned.length,
    unassigned: unassigned.length,
    duplicateMembership: multi.length,
    duplicateAttempts: duplicateAttempts.length,
    assignments,
    unassignedPanels: unassigned,
    productRegister: 0,
    manualReuseConstrained: false,
  };
}

export function summarizeSameCut(candidates, panelShadow = null) {
  const list = candidates ?? [];
  const applied = list.filter((row) => row.sameCut?.applied === true);
  return {
    enabled: true,
    applied: applied.length,
    classA: applied.filter((row) => row.sameCutClass === "A").length,
    classB: applied.filter((row) => row.sameCutClass === "B").length,
    classC: applied.filter((row) => row.sameCutClass === "C").length,
    classD: applied.filter((row) => row.sameCutClass === "D").length,
    independentCutStarts: list.filter((row) => row.independentCutStart === true).length,
    registerEquivalentT3: list.filter((row) => row.registerEquivalentT3 === true).length,
    registerEquivalentT4: list.filter((row) => row.registerEquivalentT4 === true).length,
    pairs: applied.filter((row) => row.sameCutClass === "A" || row.sameCutClass === "B").map((row) => ({
      complement: row.key,
      local: row.relatedLocalKey,
      class: row.sameCutClass,
    })),
    unknownKeys: applied.filter((row) => row.sameCutClass === "D").map((row) => row.key),
    productRegister: 0,
    panels: panelShadow,
  };
}
