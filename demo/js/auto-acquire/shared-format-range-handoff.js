/**
 * 150.360 localhost path.
 * Shared-format panels belong to a cut by row range.
 * Method C seeds become boundaries. Shared-column additions stay held.
 * Limited top correction runs before registration.
 * Old frame membership is not read.
 */
import { applySharedFormatRows, sharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";
import { labelColumnsByOrder } from "../../experiments/shared-format-isolate-150-694/isolate.mjs";
import { combineFallbackStarts, sharedCutColumnFallback } from "../../experiments/shared-format-cut-fallback-150-348/fallback.mjs";
import { assignFormatSlot } from "../../experiments/cut-start-accuracy-150-352/match.mjs";
import { combineSupplies, sameDetection } from "../../experiments/cut-start-supply-150-355/combine.mjs";
import { basicRegistration } from "../../experiments/shared-format-basic-register-150-350/basic.mjs";
import { limitStartTops } from "../../experiments/cut-start-limit-150-359/limit.mjs";
import { inspectSharedFormatPage } from "./shared-format-slot-supply.js";
import { pageStrike, spanRowKeys } from "./cut-strike-exclude.js";
import { DRAFT_SOURCE_SHARED_GRID } from "../auto-acquire-panels.js";

function round(value) {
  return Number.isFinite(value) ? Number(value.toFixed(4)) : null;
}

function localPicture(page) {
  const structure = page?.structure;
  if (structure?.pictureLeft == null) return null;
  return {
    left: structure.pictureLeft,
    right: structure.pictureRight,
    top: structure.pictureTop,
    bottom: structure.pictureBottom,
  };
}

export function sharedFormatPanelDrafts(pages = [], tableAnalyses = [], template) {
  const panels = [];
  const rowsByPage = new Map();
  for (const page of pages) {
    const grid = tableAnalyses.find((item) => item.pageNumber === page.pageNumber);
    const placed = applySharedFormatRows(grid, template, null);
    const named = labelColumnsByOrder(placed.columns ?? template.columns ?? []);
    const picturePlaced = applySharedFormatRows(grid, template, localPicture(page));
    const picture = named.picture ?? picturePlaced.picture ?? localPicture(page) ?? placed.picture;
    const rows = [];
    (placed.bodyRows ?? []).forEach((row, index) => {
      const height = row.bottom - row.top;
      const slot = index + 1;
      if (height > 0) rows.push({ slot, top: row.top, bottom: row.bottom });
      if (!(height > 0) || !(picture?.right > picture?.left)) return;
      panels.push({
        id: `fmt-${page.pageNumber}-r${slot}`,
        pageNumber: page.pageNumber,
        userPosition: `p${page.pageNumber}:r${slot}`,
        slot,
        x: picture.left,
        y: row.top,
        width: picture.right - picture.left,
        height,
        bottom: row.bottom,
        source: DRAFT_SOURCE_SHARED_GRID,
      });
    });
    rowsByPage.set(page.pageNumber, rows);
  }
  return { panels, rowsByPage };
}

function position(candidate) {
  return candidate?.slot == null ? null : `${candidate.pageNumber}:${candidate.slot}`;
}

function seedSortKey(seed) {
  const fromTop = Number(seed?.mark?.fromTop ?? seed?.mark?.y ?? 0);
  const count = Number(seed?.mark?.darkCount ?? seed?.mark?.count ?? 0);
  return [fromTop, -count, String(seed?.key ?? "")];
}

function sameCellSameDetection(left, right) {
  if (!left || !right) return false;
  if (left.supply !== "pre-join-seed" || right.supply !== "pre-join-seed") return false;
  if (position(left) == null || position(left) !== position(right)) return false;
  return sameDetection(left.mark, right.mark) === true || sameDetection(right.mark, left.mark) === true;
}

/** Keep every seed candidate. Adopt one boundary per sameDetection cluster in a CUT cell. */
export function selectBoundariesWithoutSameCellSeedDuplicates(candidates = []) {
  const seeds = candidates.filter((candidate) => candidate?.supply === "pre-join-seed");
  const ordered = [...seeds].sort((left, right) => {
    const leftKey = seedSortKey(left);
    const rightKey = seedSortKey(right);
    for (let index = 0; index < leftKey.length; index += 1) {
      if (leftKey[index] < rightKey[index]) return -1;
      if (leftKey[index] > rightKey[index]) return 1;
    }
    return 0;
  });
  const kept = [];
  const heldDuplicates = [];
  for (const seed of ordered) {
    const original = kept.find((item) => sameCellSameDetection(seed, item));
    if (original) {
      heldDuplicates.push({
        ...seed,
        withheldReason: "same-detection-pre-join-seed",
        duplicateOf: original.key,
      });
    } else {
      kept.push(seed);
    }
  }
  const heldKeys = new Set(heldDuplicates.map((seed) => seed.key));
  return {
    boundaries: candidates.filter((candidate) => !heldKeys.has(candidate.key)),
    heldDuplicates,
  };
}

export function assembleRangeBoundaries({
  baselineStarts = [],
  fallbackStarts = [],
  observations = [],
  rowsByPage = new Map(),
} = {}) {
  const combined = combineFallbackStarts(baselineStarts, fallbackStarts);
  const baseline = combined.starts.map((start) => {
    const placed = assignFormatSlot(start, rowsByPage.get(Number(start.pageNumber)) ?? []);
    return {
      ...start,
      key: start.key ?? null,
      pageNumber: Number(start.pageNumber),
      slot: placed.slot,
      unmappedReason: placed.reason,
      top: round(Number(start.top)),
      bottom: round(Number(start.bottom)),
      startKind: start.startKind ?? null,
      origin: start.origin ?? null,
      source: start.source ?? start.startKind ?? null,
      supply: "baseline",
    };
  });
  const shared = [];
  const seeds = [];
  for (const observation of observations) {
    const userPosition = `p${observation.pageNumber}:r${observation.slot}`;
    if (observation.inspectCandidate) {
      shared.push({
        key: `shared-inspect-${userPosition}`,
        pageNumber: observation.pageNumber,
        slot: observation.slot,
        userPosition,
        origin: observation.inspectOrigin,
        boundaryOk: observation.boundaryOk,
        mark: observation.inspectMark,
        supply: "shared-cut-column",
      });
    }
    if (observation.joinedShaped === true) continue;
    (observation.passingSeeds ?? []).forEach((seed, index) => {
      const pageHeight = Number(observation.pageHeight);
      seeds.push({
        key: `seed-${userPosition}-${index + 1}`,
        pageNumber: observation.pageNumber,
        slot: observation.slot,
        userPosition,
        origin: "pre-join-seed",
        startKind: "pre-join-seed",
        source: "pre-join-seed",
        joinedFailed: observation.joinedFailed,
        seedIndex: index + 1,
        passingSeedCount: observation.passingSeeds.length,
        mark: seed,
        top: pageHeight > 0 ? seed.y / pageHeight : null,
        bottom: pageHeight > 0 ? seed.bottom / pageHeight : null,
        supply: "pre-join-seed",
      });
    });
  }
  const supplies = combineSupplies({ baseline, shared, seeds });
  const selected = selectBoundariesWithoutSameCellSeedDuplicates(supplies.c);
  const boundarySlots = new Set(selected.boundaries.map(position).filter(Boolean));
  const held = [
    ...supplies.bAdded.filter((candidate) => !boundarySlots.has(position(candidate))),
    ...selected.heldDuplicates,
  ];
  const boundaries = selected.boundaries.map((candidate) => ({
    ...candidate,
    top: round(Number(candidate.top)),
    bottom: round(Number(candidate.bottom)),
  }));
  return {
    boundaries,
    held,
    addedSeeds: supplies.cAdded,
    fallbackAdded: combined.added,
  };
}

/** 150.367. Reuse the 150.280 span keys. Do not add a picture-column requirement. */
export function adoptedBoundaries(boundaries = [], withheldKeys = []) {
  const withheld = new Set(withheldKeys ?? []);
  const adopted = [];
  const held = [];
  for (const start of boundaries) {
    if (start?.key && withheld.has(start.key)) held.push(start);
    else adopted.push(start);
  }
  return { adopted, held };
}

export function rangeStrikeSummary(plan, spans = [], unmeasuredPages = []) {
  const excludedDraftIds = spanRowKeys(spans);
  const excluded = new Set(excludedDraftIds);
  const byCut = new Map();
  let leaving = 0;
  for (const row of plan?.panelPlans ?? []) {
    if (row?.assigned !== true || !row.cutKey) continue;
    const bucket = byCut.get(row.cutKey) ?? { all: 0, hit: 0, positions: [] };
    bucket.all += 1;
    if (excluded.has(row.id)) {
      bucket.hit += 1;
      leaving += 1;
      bucket.positions.push(row.userPosition ?? row.id);
    }
    byCut.set(row.cutKey, bucket);
  }
  const emptiedByStrike = [];
  for (const [startKey, bucket] of byCut) {
    if (bucket.all > 0 && bucket.hit === bucket.all) {
      emptiedByStrike.push({ startKey, positions: bucket.positions });
    }
  }
  return {
    enabled: true,
    excludedDraftIds,
    spans,
    unmeasuredPages,
    leavingAssigned: leaving,
    assignedAfterStrike: (plan?.assignedPanels ?? 0) - leaving,
    unassignedAfterStrike: (plan?.unassignedPanels ?? 0) + leaving,
    emptiedByStrike,
  };
}

export function shapeRangeReport(report, panels, plan, limited, assembled, strike = null, intrusion = null) {
  const assignments = plan.panelPlans.map((row) => ({
    panelId: row.id,
    cutKey: row.cutKey,
    assigned: row.assigned === true,
    membershipClass: row.assigned === true ? "range" : "unassigned",
    userPosition: row.userPosition ?? null,
  }));
  const unassignedDraftIds = assignments.filter((row) => !row.assigned).map((row) => row.panelId);
  const zeroPanelRanges = plan.cuts.filter((range) => range.panelCount === 0);
  const rangesWithPanels = plan.cuts.filter((range) => range.panelCount > 0).length;
  return {
    ...report,
    productRegister: 0,
    persist: false,
    merged: limited.starts,
    union: { ...(report.union ?? {}), union: panels },
    printedFormat: { ...(report.printedFormat ?? {}), drafts: panels },
    provisionalAssign: {
      assignments,
      assigned: plan.assignedPanels,
      unassigned: plan.unassignedPanels,
    },
    unassignedDraftIds,
    assigned: plan.assignedPanels,
    unassigned: plan.unassignedPanels,
    unionN: panels.length,
    duplicateAuto: plan.duplicatePanels,
    sharedFormatRange: {
      applied: true,
      oldFrameMembership: false,
      provisionalPanels: panels.length,
      boundaries: limited.starts.length,
      held: assembled.held.length,
      heldKeys: assembled.held.map((candidate) => candidate.key),
      addedSeeds: assembled.addedSeeds.length,
      ranges: plan.cutRanges,
      rangesWithPanels,
      rangesWithoutPanels: plan.cutsWithoutPanel,
      assigned: plan.assignedPanels,
      unassigned: plan.unassignedPanels,
      duplicates: plan.duplicatePanels,
      corrections: limited.corrections.length,
      zeroPanelKeys: zeroPanelRanges.map((range) => range.startKey),
      pdfOrder: plan.pdfOrder === true,
      candidateBoundaries: intrusion?.candidateBoundaries ?? limited.starts.length,
      picIntrusionWithheld: intrusion?.held ?? [],
      ...(strike?.enabled ? {
        strikeExcluded: strike.excludedDraftIds.length,
        assignedBeforeStrike: plan.assignedPanels,
        assignedAfterStrike: strike.assignedAfterStrike,
        unassignedAfterStrike: strike.unassignedAfterStrike,
        emptiedByStrike: strike.emptiedByStrike,
      } : {}),
    },
    ...(strike ? { strike } : {}),
  };
}

export async function applySharedFormatRangeHandoff(report, {
  enabled = false,
  pages = [],
  tableAnalyses = [],
  withPage,
  strikeExclude = true,
} = {}) {
  if (enabled !== true) return { applied: false, reason: "flag-off", report };
  const template = sharedFormatRows(tableAnalyses);
  if (!template?.applicable) {
    return {
      applied: false,
      reason: template?.reason ?? "shared-format-inapplicable",
      report,
    };
  }
  if (typeof withPage !== "function") {
    return { applied: false, reason: "page-render-missing", report };
  }
  const { panels, rowsByPage } = sharedFormatPanelDrafts(pages, tableAnalyses, template);
  const observations = [];
  const fallbackStarts = [];
  const strikeSpans = [];
  const unmeasuredPages = [];
  for (const page of pages) {
    const grid = tableAnalyses.find((item) => item.pageNumber === page.pageNumber);
    const rows = panels
      .filter((panel) => panel.pageNumber === page.pageNumber)
      .map((panel) => ({
        top: panel.y,
        bottom: panel.bottom,
        pageNumber: panel.pageNumber,
        index: panel.slot,
        draftId: panel.id,
      }));
    await withPage(page.pageNumber, ({ imageData, detailed }) => {
      const inspected = inspectSharedFormatPage({
        imageData,
        grid,
        template,
        pageNumber: page.pageNumber,
        pictureLocated: page?.structure?.pictureLeft != null,
      });
      observations.push(...(inspected.observations ?? []));
      if (grid?.boundary?.ok !== true) {
        fallbackStarts.push(...(sharedCutColumnFallback({
          grid,
          template,
          imageData,
          pageNumber: page.pageNumber,
          pictureLocated: page?.structure?.pictureLeft != null,
        }).starts ?? []));
      }
      if (strikeExclude === false) return;
      const measured = pageStrike({
        image: imageData,
        analysis: grid,
        detailed,
        rows,
      });
      if (measured.unmeasured) {
        unmeasuredPages.push({
          pageNumber: page.pageNumber,
          reason: "picture-bounds-unavailable",
          panelIds: rows.map((row) => row.draftId),
        });
        return;
      }
      strikeSpans.push(...(measured.spans ?? []).map((span) => ({
        pageNumber: page.pageNumber,
        ...span,
      })));
    });
  }
  const assembled = assembleRangeBoundaries({
    baselineStarts: report?.merged ?? [],
    fallbackStarts,
    observations,
    rowsByPage,
  });
  const intrusion = adoptedBoundaries(
    assembled.boundaries,
    report?.rowLockShadow?.picIntrusionWithheld ?? [],
  );
  const limited = limitStartTops(intrusion.adopted, panels);
  const plan = basicRegistration({ panels, starts: limited.starts });
  const strike = strikeExclude === false
    ? { enabled: false, excludedDraftIds: [], spans: [], unmeasuredPages: [] }
    : rangeStrikeSummary(plan, strikeSpans, unmeasuredPages);
  const intrusionRecord = {
    candidateBoundaries: assembled.boundaries.length,
    held: intrusion.held.map((start) => ({
      key: start.key,
      pageNumber: start.pageNumber ?? null,
      slot: start.slot ?? null,
      userPosition: start.userPosition ?? (
        start.pageNumber != null && start.slot != null
          ? `p${start.pageNumber}:r${start.slot}`
          : null
      ),
    })),
  };
  const next = shapeRangeReport(
    report,
    panels,
    plan,
    limited,
    assembled,
    strike.enabled ? strike : null,
    intrusionRecord,
  );
  if (!strike.enabled) next.strike = strike;
  return { applied: true, reason: null, report: next, drafts: panels };
}
