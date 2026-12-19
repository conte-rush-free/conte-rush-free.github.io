/**
 * Research shadow: feed 150.223 UNION drafts into T5 independent starts + 150.189 assign (150.224).
 * Does not change T1–T5, 189, createDraftFrames, or product registration.
 */

import { PANEL_FORMAT_UNION_COVER } from "./panel-format-union.js";
import { buildUnionRangeShadow } from "./strong-run-range-assign.js";

export const PANEL_UNION_RANGE_ASSIGN_GLOBAL = "__CONTE_RUSH_PANEL_UNION_RANGE_ASSIGN";

export function isPanelUnionRangeAssignEnabled(options = {}) {
  if (options.rangeAssignEnabled === true) return true;
  if (options.rangeAssignEnabled === false) return false;
  try {
    return globalThis[PANEL_UNION_RANGE_ASSIGN_GLOBAL] === true;
  } catch {
    return false;
  }
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function draftBand(draft) {
  const y0 = Number(draft.y);
  const y1 = Number.isFinite(draft.height) ? y0 + Number(draft.height) : y0;
  return { y0, y1 };
}

function assignmentMap(shadow) {
  const map = new Map();
  for (const row of shadow?.assignments ?? []) map.set(row.panelId, row);
  return map;
}

export function existingOwnershipDelta(baselineAssign, unionAssign, baselineDrafts = []) {
  const before = assignmentMap(baselineAssign);
  const after = assignmentMap(unionAssign);
  const changes = [];
  const lost = [];
  for (const draft of baselineDrafts) {
    const id = draft.id;
    const left = before.get(id);
    const right = after.get(id);
    if (!right) {
      lost.push(id);
      continue;
    }
    if ((left?.cutKey ?? null) !== (right.cutKey ?? null) || Boolean(left?.assigned) !== Boolean(right.assigned)) {
      const split = (unionAssign?.splitsFromComplements ?? []).some((row) => (
        row.key === right.cutKey || row.key === left?.cutKey
      ));
      changes.push({
        id,
        fromKey: left?.cutKey ?? null,
        toKey: right.cutKey ?? null,
        fromAssigned: Boolean(left?.assigned),
        toAssigned: Boolean(right.assigned),
        splitByComplementStart: split,
        kind: split ? "range-split-by-independent-start" : "unexpected-owner-change",
      });
    }
  }
  return { changes, lost, existingLost: lost.length, ownerChanges: changes.length };
}

/**
 * Physical printed-panel relation. Cover 0.5 is 206/T1/223, not a new detector.
 * Overlap alone does not merge distinct rows. Dual high cover on two rows is spanning.
 */
export function printedPanelRelation(draft, formatRow, formatRowsOnPage = []) {
  if (Number(draft.pageNumber) !== Number(formatRow.pageNumber)) {
    return { class: "D", reason: "different-page" };
  }
  const band = draftBand(draft);
  const draftSpan = band.y1 - band.y0;
  const rowSpan = formatRow.bottom - formatRow.top;
  if (!(draftSpan > 0) || !(rowSpan > 0)) return { class: "D", reason: "degenerate-band" };
  const rowCover = overlap(formatRow.top, formatRow.bottom, band.y0, band.y1) / rowSpan;
  const draftCover = overlap(formatRow.top, formatRow.bottom, band.y0, band.y1) / draftSpan;
  const strongRows = (formatRowsOnPage.length ? formatRowsOnPage : [formatRow])
    .filter((row) => Number(row.pageNumber) === Number(draft.pageNumber))
    .filter((row) => {
      const span = row.bottom - row.top;
      if (!(span > 0)) return false;
      const cover = overlap(row.top, row.bottom, band.y0, band.y1) / span;
      const dCover = overlap(row.top, row.bottom, band.y0, band.y1) / draftSpan;
      return cover >= PANEL_FORMAT_UNION_COVER || dCover >= PANEL_FORMAT_UNION_COVER;
    });
  if (strongRows.length >= 2) {
    return {
      class: "C",
      reason: "draft-spans-multiple-format-rows",
      rowCover,
      draftCover,
    };
  }
  if (rowCover >= PANEL_FORMAT_UNION_COVER || draftCover >= PANEL_FORMAT_UNION_COVER) {
    return { class: "A", reason: "same-printed-panel-partial-or-full", rowCover, draftCover };
  }
  if (rowCover > 0) {
    const mid = (band.y0 + band.y1) / 2;
    if (mid >= formatRow.top && mid <= formatRow.bottom) {
      return { class: "A", reason: "center-inside-format-row-low-cover", rowCover, draftCover };
    }
    return { class: "B", reason: "adjacent-or-edge-overlap", rowCover, draftCover };
  }
  return { class: "D", reason: "no-vertical-overlap", rowCover, draftCover };
}

export function printedDuplicateSuspects({
  complements = [],
  baselineDrafts = [],
  unionAssign,
  formatRows = [],
} = {}) {
  const after = assignmentMap(unionAssign);
  const suspects = [];
  const unknown = [];
  for (const complement of complements) {
    const formatRow = {
      pageNumber: complement.pageNumber,
      top: complement.y,
      bottom: complement.y + complement.height,
    };
    const pageDrafts = baselineDrafts.filter((draft) => Number(draft.pageNumber) === Number(complement.pageNumber));
    const fromAll = formatRows.filter((row) => Number(row.pageNumber) === Number(complement.pageNumber));
    const pageFormat = fromAll.length
      ? fromAll
      : complements
        .filter((row) => Number(row.pageNumber) === Number(complement.pageNumber))
        .map((row) => ({ pageNumber: row.pageNumber, top: row.y, bottom: row.y + row.height, id: row.id }));
    const overlaps = [];
    for (const draft of pageDrafts) {
      const relation = printedPanelRelation(draft, formatRow, pageFormat);
      if (relation.class === "D" && relation.reason === "no-vertical-overlap") continue;
      const draftAssign = after.get(draft.id);
      const compAssign = after.get(complement.id);
      overlaps.push({
        baselineId: draft.id,
        complementId: complement.id,
        relation: relation.class,
        reason: relation.reason,
        rowCover: relation.rowCover,
        draftCover: relation.draftCover,
        baselineCut: draftAssign?.cutKey ?? null,
        complementCut: compAssign?.cutKey ?? null,
        bothAssigned: Boolean(draftAssign?.assigned) && Boolean(compAssign?.assigned),
      });
      if (relation.class === "D") unknown.push({ complementId: complement.id, baselineId: draft.id, reason: relation.reason });
    }
    const samePanelAssigned = overlaps.filter((row) => row.relation === "A" && row.bothAssigned);
    if (samePanelAssigned.length) {
      suspects.push({
        complementId: complement.id,
        pageNumber: complement.pageNumber,
        coverClass: complement.coverClass,
        pairs: samePanelAssigned,
      });
    }
  }
  return {
    suspects,
    unknown,
    printedDuplicateSuspects: suspects.length,
    unknownCount: unknown.length,
  };
}

function newlyAssignedComplements(unionAssign, complements) {
  const after = assignmentMap(unionAssign);
  return (complements ?? []).map((row) => {
    const assign = after.get(row.id);
    return {
      id: row.id,
      pageNumber: row.pageNumber,
      coverClass: row.coverClass,
      assigned: Boolean(assign?.assigned),
      cutKey: assign?.cutKey ?? null,
      reason: assign?.reason ?? null,
    };
  });
}

function focusRange(unionAssign, startKey) {
  return (unionAssign?.ranges ?? []).find((row) => row.startKey === startKey) ?? null;
}

/**
 * OFF: return the 223 UNION object only (no T5/189 connection).
 * ON: same T5 independent start list for baseline drafts and UNION drafts.
 * Does not treat UNION rows as extra Cut starts.
 */
export function comparePanelUnionRangeAssign({
  enabled,
  unionShadow,
  localStarts = [],
  cutComplements = [],
} = {}) {
  const union = unionShadow ?? {
    enabled: false,
    baseline: [],
    complements: [],
    union: [],
    productRegister: 0,
  };
  if (!isPanelUnionRangeAssignEnabled({ rangeAssignEnabled: enabled })) {
    return {
      enabled: false,
      productRegister: 0,
      reused189: false,
      union,
      note: "flag-off-same-as-150-223",
    };
  }

  const baselineAssign = buildUnionRangeShadow({
    localStarts,
    complements: cutComplements,
    drafts: union.baseline ?? [],
  });
  const unionAssign = buildUnionRangeShadow({
    localStarts,
    complements: cutComplements,
    drafts: union.union ?? [],
  });
  const ownership = existingOwnershipDelta(baselineAssign, unionAssign, union.baseline ?? []);
  const complementAssign = newlyAssignedComplements(unionAssign, union.complements ?? []);
  const printed = printedDuplicateSuspects({
    complements: union.complements ?? [],
    baselineDrafts: union.baseline ?? [],
    unionAssign,
  });
  const idDup = (union.union ?? []).reduce((map, row) => {
    map.set(row.id, (map.get(row.id) ?? 0) + 1);
    return map;
  }, new Map());
  const idDuplicates = [...idDup.entries()].filter(([, count]) => count > 1).map(([id, count]) => ({ id, count }));

  return {
    enabled: true,
    productRegister: 0,
    reused189: true,
    usedFakeUnionStarts: false,
    union,
    independentStarts: unionAssign.independentStarts,
    independentStartKeys: unionAssign.independentStartKeys,
    startKeysUnchanged: JSON.stringify(baselineAssign.independentStartKeys)
      === JSON.stringify(unionAssign.independentStartKeys),
    cutRanges: unionAssign.cutRanges,
    baselineDrafts: (union.baseline ?? []).length,
    complementDrafts: (union.complements ?? []).length,
    unionDrafts: (union.union ?? []).length,
    baselineAssigned: baselineAssign.assigned,
    unionAssigned: unionAssign.assigned,
    newlyAssignedComplements: complementAssign.filter((row) => row.assigned).length,
    unassignedComplements: complementAssign.filter((row) => !row.assigned).length,
    baselineUnassigned: baselineAssign.unassigned,
    unionUnassigned: unionAssign.unassigned,
    existingOwnerChanges: ownership.ownerChanges,
    existingLost: ownership.existingLost,
    ownershipChanges: ownership.changes,
    lostIds: ownership.lost,
    duplicateMembershipBaseline: baselineAssign.duplicateMembership,
    duplicateMembershipUnion: unionAssign.duplicateMembership,
    idDuplicates: idDuplicates.length,
    idDuplicateIds: idDuplicates,
    printed,
    missingPanelAtStartBaseline: baselineAssign.missingPanelAtStart,
    missingPanelAtStartUnion: unionAssign.missingPanelAtStart,
    complementAssign,
    baselineAssign,
    unionAssign,
    manualReuseConstrained: false,
    persist: false,
  };
}

export function focusPageAssignReport({ compare, pageNumber, startKey, cut } = {}) {
  const unionAssign = compare?.unionAssign;
  const range = focusRange(unionAssign, startKey);
  const drafts = compare?.union?.union ?? [];
  const pageDrafts = drafts.filter((row) => Number(row.pageNumber) === Number(pageNumber));
  const after = assignmentMap(unionAssign);
  const rangeIds = new Set(range?.panelIds ?? []);
  const pageAssigned = pageDrafts.map((draft) => {
    const assign = after.get(draft.id);
    return {
      id: draft.id,
      unionRole: draft.unionRole,
      y: draft.y,
      height: draft.height,
      source: draft.source,
      assigned: Boolean(assign?.assigned),
      cutKey: assign?.cutKey ?? null,
      reason: assign?.reason ?? null,
      inFocusRange: rangeIds.has(draft.id),
    };
  });
  return {
    pageNumber,
    startKey,
    cut,
    range: range
      ? {
        startKey: range.startKey,
        nextKey: range.nextKey,
        startPage: range.startPage,
        startY: range.startY,
        nextPage: range.nextPage,
        nextY: range.nextY,
        panelN: range.panelIds.length,
        splitByComplement: range.splitByComplement,
      }
      : null,
    pageDrafts: pageAssigned,
    complementsOnPage: pageAssigned.filter((row) => row.unionRole === "complement"),
    baselineOnPage: pageAssigned.filter((row) => row.unionRole === "baseline"),
    assignedInFocusRange: pageAssigned.filter((row) => row.inFocusRange && row.assigned),
    unassignedOnPage: pageAssigned.filter((row) => !row.assigned),
    missingAtStart: (compare?.missingPanelAtStartUnion ?? []).filter((row) => row.key === startKey),
    duplicateMembership: compare?.duplicateMembershipUnion ?? 0,
  };
}

export { focusRange };
