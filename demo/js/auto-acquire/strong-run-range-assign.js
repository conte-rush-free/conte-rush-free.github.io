/**
 * T5 research shadow: ranges and unique Panel assign from T4 independent starts (150.221).
 * Reuses 150.189 assignDraftsByAdoptedRange. Does not product-register.
 */

import { assignDraftsByAdoptedRange } from "../../experiments/cut-range-panel-assignment-150-189/range-panel-assign.js";

export const CUT_START_UNION_T5_GLOBAL = "__CONTE_RUSH_CUT_START_UNION_T5";

export function isCutStartUnionT5Enabled(options = {}) {
  if (options.rangeAssignEnabled === true) return true;
  if (options.rangeAssignEnabled === false) return false;
  try {
    return globalThis[CUT_START_UNION_T5_GLOBAL] === true;
  } catch {
    return false;
  }
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function yPos(item) {
  return {
    page: Number(item.pageNumber ?? 0),
    y: Number(item.top ?? item.y ?? 0),
  };
}

function compareY(left, right) {
  return left.page - right.page || left.y - right.y;
}

function panelBand(panel) {
  const y = Number(panel.y ?? panel.top ?? 0);
  const height = Number(panel.height ?? 0);
  return {
    pageNumber: Number(panel.pageNumber ?? 0),
    y0: y,
    y1: height > 0 ? y + height : y,
  };
}

function panelOverlapsStartRow(panel, start) {
  if (Number(panel.pageNumber) !== Number(start.pageNumber)) return false;
  if (!Number.isFinite(start.top) || !Number.isFinite(start.bottom)) return false;
  const band = panelBand(panel);
  return overlap(band.y0, band.y1 === band.y0 ? band.y0 + 1e-6 : band.y1, start.top, start.bottom) > 0;
}

export function localIndependentStarts(localStarts) {
  return (localStarts ?? [])
    .filter((row) => row.researchCandidate === true || row.startCandidate === true)
    .map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      top: row.top,
      bottom: row.bottom,
      source: "local",
      independentCutStart: true,
    }));
}

export function complementIndependentStarts(complements) {
  return (complements ?? [])
    .filter((row) => row.independentCutStart === true && row.sameCutClass === "C")
    .map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      top: row.top,
      bottom: row.bottom,
      source: "strong-run-complement",
      independentCutStart: true,
      sameCutClass: "C",
    }));
}

export function unknownHeldStarts(complements) {
  return (complements ?? [])
    .filter((row) => row.sameCutClass === "D")
    .map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      top: row.top,
      bottom: row.bottom,
      source: "strong-run-complement",
      independentCutStart: false,
      sameCutClass: "D",
    }));
}

function rankOnPages(starts) {
  const byPage = new Map();
  const ordered = [...starts].sort((left, right) => compareY(yPos(left), yPos(right)) || String(left.key).localeCompare(String(right.key)));
  for (const start of ordered) {
    const page = start.pageNumber;
    const rank = (byPage.get(page) ?? 0) + 1;
    byPage.set(page, rank);
    start.rowNumber = rank;
  }
  return ordered;
}

function ownerForPanel(panel, adopted) {
  const panelPos = { page: Number(panel.pageNumber ?? 0), y: Number(panel.y ?? panel.top ?? 0) };
  let owner = null;
  for (let i = 0; i < adopted.length; i += 1) {
    const start = adopted[i];
    const startPos = yPos(start);
    if (compareY(panelPos, startPos) < 0) break;
    const next = adopted[i + 1];
    const nextPos = next ? yPos(next) : null;
    if (!nextPos || compareY(panelPos, nextPos) < 0) owner = start;
  }
  return owner;
}

function to189Item(start, draftIds) {
  return {
    key: start.key,
    source: start.source,
    start: { pageNumber: start.pageNumber, rowNumber: start.rowNumber },
    end: { pageNumber: start.pageNumber, rowNumber: start.rowNumber },
    draftIds,
  };
}

/**
 * Physical (page, y) order. Cut numbers are not used as sort keys.
 * Class A/B complements are not extra starts. Class D is held, not merged, not adopted.
 */
export function buildUnionRangeShadow({
  complements = [],
  localStarts = [],
  drafts = [],
} = {}) {
  const locals = localIndependentStarts(localStarts);
  const extra = complementIndependentStarts(complements);
  const unknown = unknownHeldStarts(complements);
  const baselineAdopted = rankOnPages(locals.map((row) => ({ ...row })));
  const unionAdopted = rankOnPages([...locals, ...extra].map((row) => ({ ...row })));
  const heldRanked = rankOnPages([...unknown].map((row) => ({ ...row })));

  const panels = (drafts ?? []).map((draft, index) => ({
    id: draft.id ?? `draft-${draft.pageNumber}-${index}`,
    pageNumber: draft.pageNumber,
    y: draft.y,
    height: draft.height,
    width: draft.width,
    x: draft.x,
  }));

  const used = new Set();
  const draftIdsByStart = new Map(unionAdopted.map((start) => [start.key, []]));
  const assignments = [];
  for (const panel of panels) {
    const unknownHit = unknown.find((row) => panelOverlapsStartRow(panel, row));
    const owner = ownerForPanel(panel, unionAdopted);
    if (unknownHit) {
      assignments.push({
        panelId: panel.id,
        cutKey: owner?.key ?? null,
        assigned: false,
        membershipClass: "D",
        autoCount: 0,
        reason: "unknown-start-overlaps-panel",
      });
      continue;
    }
    if (!owner) {
      assignments.push({
        panelId: panel.id,
        cutKey: null,
        assigned: false,
        membershipClass: "B",
        autoCount: 0,
        reason: "before-first-independent-start",
      });
      continue;
    }
    if (used.has(panel.id)) {
      assignments.push({
        panelId: panel.id,
        cutKey: owner.key,
        assigned: false,
        membershipClass: "B",
        autoCount: 0,
        reason: "already-assigned",
      });
      continue;
    }
    used.add(panel.id);
    draftIdsByStart.get(owner.key).push(panel.id);
    assignments.push({
      panelId: panel.id,
      cutKey: owner.key,
      assigned: true,
      membershipClass: "A",
      autoCount: 1,
      reason: "unique-auto-assign",
    });
  }

  const plan = assignDraftsByAdoptedRange({
    registrable: unionAdopted.map((start) => to189Item(start, draftIdsByStart.get(start.key) ?? [])),
    review: [],
    held: heldRanked.map((start) => to189Item(start, [])),
  });

  const byPanel = new Map();
  for (const item of plan.registrable ?? []) {
    for (const id of item.draftIds ?? []) {
      byPanel.set(id, (byPanel.get(id) ?? 0) + 1);
    }
  }
  const duplicateMembership = [...byPanel.values()].filter((count) => count > 1).length;

  const missingAtStart = unionAdopted.filter((start) => !panels.some((panel) => panelOverlapsStartRow(panel, start)))
    .map((start) => ({
      key: start.key,
      pageNumber: start.pageNumber,
      source: start.source,
      membershipClass: "C",
      reason: "no-panel-overlapping-start-row",
    }));

  const emptyRanges = unionAdopted.filter((start) => (draftIdsByStart.get(start.key) ?? []).length === 0)
    .map((start) => start.key);

  const baselineKeys = new Set(baselineAdopted.map((row) => row.key));
  const splits = unionAdopted.filter((row) => row.source === "strong-run-complement" && !baselineKeys.has(row.key));

  const ranges = unionAdopted.map((start, index) => {
    const next = unionAdopted[index + 1] ?? null;
    return {
      startKey: start.key,
      source: start.source,
      startPage: start.pageNumber,
      startY: start.top,
      nextKey: next?.key ?? null,
      nextPage: next?.pageNumber ?? null,
      nextY: next?.top ?? null,
      panelIds: draftIdsByStart.get(start.key) ?? [],
      splitByComplement: start.source === "strong-run-complement",
    };
  });

  const assigned = assignments.filter((row) => row.assigned);
  const unassigned = assignments.filter((row) => !row.assigned);
  return {
    enabled: true,
    productRegister: 0,
    reused189: true,
    independentStarts: unionAdopted.length,
    independentStartKeys: unionAdopted.map((row) => row.key),
    complementIndependentStarts: extra.map((row) => row.key),
    localIndependentStarts: locals.map((row) => row.key),
    unknownHeld: unknown.map((row) => row.key),
    cutRanges: ranges.length,
    ranges,
    baselineRangeCount: baselineAdopted.length,
    splitsFromComplements: splits.map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      reason: "independent-complement-start",
    })),
    panelCandidates: panels.length,
    assigned: assigned.length,
    unassigned: unassigned.length,
    duplicateMembership,
    missingPanelAtStart: missingAtStart,
    missingPanelAtStartCount: missingAtStart.length,
    emptyRanges,
    assignments,
    unassignedPanels: unassigned,
    membership: {
      A: assigned.length,
      B: unassigned.filter((row) => row.membershipClass === "B").length,
      C: missingAtStart.length,
      D: unassigned.filter((row) => row.membershipClass === "D").length,
    },
    manualReuseConstrained: false,
    plan,
  };
}

export function summarizeRangeAssign(shadow) {
  if (!shadow?.enabled) return { enabled: false };
  return {
    enabled: true,
    independentStarts: shadow.independentStarts,
    cutRanges: shadow.cutRanges,
    panelCandidates: shadow.panelCandidates,
    assigned: shadow.assigned,
    unassigned: shadow.unassigned,
    duplicateMembership: shadow.duplicateMembership,
    missingPanelAtStartCount: shadow.missingPanelAtStartCount,
    complementIndependentStarts: shadow.complementIndependentStarts,
    unknownHeld: shadow.unknownHeld,
    splitsFromComplements: shadow.splitsFromComplements,
    membership: shadow.membership,
    productRegister: 0,
  };
}
