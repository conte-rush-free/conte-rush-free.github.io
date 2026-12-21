/**
 * 150.412 Cut-range assembly from pre-analysis.
 * Does not raster the PDF. Selects among already collected slots.
 */
import { basicRegistration } from "../../experiments/shared-format-basic-register-150-350/basic.mjs";
import { limitStartTops } from "../../experiments/cut-start-limit-150-359/limit.mjs";
import {
  assembleRangeBoundaries,
  adoptedBoundaries,
  rangeStrikeSummary,
} from "./shared-format-range-handoff.js";
import { selectEndDurationRegion } from "./shared-format-time-candidates.js";
import { applyRangeRules } from "./shared-format-range-rules-150-414.js";
import { complementTimePresence } from "./complement-time-presence-150-465.js";

export function durationMarksFromEnd({ panelIds = [], timeSlots = [], excludedDraftIds = [] } = {}) {
  const excluded = new Set(excludedDraftIds);
  const byId = new Map((timeSlots ?? []).map((slot) => [slot.draftId, slot]));
  const marks = [];
  for (let index = panelIds.length - 1; index >= 0; index -= 1) {
    const id = panelIds[index];
    const slot = byId.get(id);
    if (!slot) {
      marks.push({ at: id, state: "empty", reason: "no-time-slot" });
      continue;
    }
    if (excluded.has(id)) {
      marks.push({ at: id, state: "empty", reason: "strike-excluded" });
      continue;
    }
    if (!slot.rect) {
      marks.push({ at: id, state: "empty", reason: "no-time-rect" });
      continue;
    }
    marks.push({ at: id, state: "mark", slot });
  }
  return marks;
}

/** Plan C: last valid row in the cut. Strike-excluded end rows are skipped. */
export function assignDurationTargets({ cuts = [], timeSlots = [], excludedDraftIds = [] } = {}) {
  return (cuts ?? []).map((cut) => {
    const marksFromEnd = durationMarksFromEnd({
      panelIds: cut.panelIds ?? [],
      timeSlots,
      excludedDraftIds,
    });
    const region = selectEndDurationRegion(marksFromEnd);
    const slot = region.outcome === "selected"
      ? (timeSlots ?? []).find((item) => item.draftId === region.at) ?? null
      : null;
    return {
      startKey: cut.startKey,
      userPosition: cut.userPosition ?? null,
      outcome: region.outcome,
      targetDraftId: region.at,
      targetPosition: slot?.userPosition ?? null,
      timeRect: slot?.rect ?? null,
      durationRead: slot?.durationRead ?? { origin: "unread", frames: null },
    };
  });
}

/** Adopted starts after PIC withhold and top limit. Cut 1 filter is later. */
export function resolveAdoptedStarts(pre = {}) {
  const assembled = assembleRangeBoundaries({
    baselineStarts: pre.inspectStarts ?? [],
    fallbackStarts: pre.fallbackStarts ?? [],
    observations: pre.observations ?? [],
    rowsByPage: pre.rowsByPage ?? new Map(),
  });
  const intrusion = adoptedBoundaries(assembled.boundaries, pre.intrusionKeys ?? []);
  const slotRows = (pre.panels ?? []).map((panel) => ({
    pageNumber: panel.pageNumber,
    slot: panel.slot,
    y: panel.y,
    bottom: panel.bottom,
    height: panel.height,
  }));
  const limited = limitStartTops(intrusion.adopted, slotRows);
  const starts = limited.starts.map((start) => ({
    ...start,
    userPosition: start.userPosition ?? (
      start.pageNumber != null && start.slot != null ? `p${start.pageNumber}:r${start.slot}` : null
    ),
  }));
  return { assembled, intrusion, limited, starts };
}

export function assembleCutsFromPreanalysis(pre, extras = {}) {
  const {
    template,
    sharedFormat = null,
    panels,
    rowsByPage,
    observations,
    inspectStarts,
    fallbackStarts,
    intrusionKeys,
    traces,
    strikeSpans,
    unmeasuredPages,
    timeSlots = [],
    numberReads = [],
    ocr = null,
  } = pre;
  const { assembled, intrusion, limited, starts: resolvedStarts } = resolveAdoptedStarts(pre);
  const starts = resolvedStarts.map((start) => ({
    ...start,
    userPosition: start.userPosition ?? (
      start.pageNumber != null && start.slot != null ? `p${start.pageNumber}:r${start.slot}` : null
    ),
    rangeKind: start.supply === "pre-join-seed" ? "provisional" : "confirmed",
    startKind: start.startKind ?? (start.supply === "pre-join-seed" ? "pre-join-seed" : "confirmed-t5"),
    bankIdentity: start.bankIdentity ?? "not-plan-c",
    numberOrigin: "unresolved",
    officialCandidate: start.supply !== "pre-join-seed",
  }));
  const held = [
    ...intrusion.held,
    ...assembled.held,
  ].map((row) => ({
    ...row,
    userPosition: row.userPosition ?? (
      row.pageNumber != null && row.slot != null ? `p${row.pageNumber}:r${row.slot}` : null
    ),
    withheldReason: row.withheldReason ?? (intrusionKeys.includes(row.key) ? "pic-right-intrusion" : "not-adopted"),
  }));
  const plan = basicRegistration({ panels, starts });
  const strike = rangeStrikeSummary(plan, strikeSpans, unmeasuredPages);
  const excluded = new Set(strike.excludedDraftIds ?? []);
  const baseAssignments = plan.panelPlans.map((row) => {
    const struck = excluded.has(row.id);
    return {
      panelId: row.id,
      cutKey: struck ? null : row.cutKey,
      assigned: row.assigned === true && !struck,
      membershipClass: row.assigned === true && !struck ? "range" : "unassigned",
      userPosition: row.userPosition ?? null,
      strikeExcluded: struck,
    };
  });
  const timeSlotsForRules = complementTimePresence(timeSlots, extras.complementByPosition);
  const ruled = applyRangeRules({
    cuts: plan.cuts,
    starts,
    assignments: baseAssignments,
    timeSlots: timeSlotsForRules,
    excludedDraftIds: strike.excludedDraftIds ?? [],
    numberReads,
  });
  const assignments = ruled.assignments;
  const durationTargets = assignDurationTargets({
    cuts: ruled.cuts,
    timeSlots: timeSlotsForRules,
    excludedDraftIds: strike.excludedDraftIds ?? [],
  });
  const unassignedDraftIds = assignments.filter((row) => !row.assigned).map((row) => row.panelId);
  const assignedN = assignments.filter((row) => row.assigned).length;
  const merged = ruled.cuts.map((cut, documentOrder) => {
    const start = starts.find((row) => row.key === cut.startKey);
    const duration = durationTargets.find((row) => row.startKey === cut.startKey);
    const number = numberReads.find((row) => row.userPosition === start?.userPosition);
    const recognized = Number.isInteger(number?.integer) && number.integer > 0 ? number.integer : null;
    return {
      ...start,
      key: cut.startKey,
      documentOrder,
      numberOrigin: recognized != null ? "recognized" : "unread",
      recognizedNumber: recognized,
      integer: recognized,
      raw: number?.raw ?? null,
      cutNumberRead: recognized,
      durationTarget: duration ?? null,
      trace: traces.find((row) => row.userPosition === start?.userPosition) ?? {
        supply: start?.supply ?? null,
        origin: start?.origin ?? null,
      },
    };
  });
  const heldBeforeCutOne = (ruled.withheldBeforeCutOne ?? []).map((row) => ({
    ...row,
    withheldReason: "before-cut-1",
    keptCandidate: true,
  }));
  const connected = extras.connected;
  const detached = extras.detached;
  const report = {
    enabled: true,
    productRegister: 0,
    persist: false,
    simpleSharedFormat: true,
    recomposed: true,
    separated: true,
    preanalysis: {
      observations: observations.length,
      inspectStarts: inspectStarts.length,
      timeSlots: timeSlots.length,
      numberReads: numberReads.length,
      strikeSpans: strikeSpans.length,
      rasterPasses: 1,
      ocr,
    },
    connected,
    detached,
    template: {
      applicable: true,
      columnCount: (template.columns ?? []).length,
      bodyRows: (template.bodyRows ?? []).length,
      picture: template.picture ?? null,
    },
    sharedPicture: {
      pictureLeft: sharedFormat?.pictureLeft ?? null,
      pictureRight: sharedFormat?.pictureRight ?? null,
    },
    heldStarts: [...held, ...heldBeforeCutOne],
    heldN: held.length + heldBeforeCutOne.length,
    confirmed: merged.filter((row) => row.rangeKind === "confirmed"),
    provisional: merged.filter((row) => row.rangeKind === "provisional"),
    merged,
    confirmedN: merged.filter((row) => row.rangeKind === "confirmed").length,
    provisionalN: merged.filter((row) => row.rangeKind === "provisional").length,
    assigned: assignedN,
    unassigned: unassignedDraftIds.length,
    unassignedDraftIds,
    unionN: panels.length,
    union: { union: panels, baseline: [], complements: [] },
    printedFormat: { drafts: panels },
    provisionalAssign: {
      assignments,
      assigned: assignedN,
      unassigned: unassignedDraftIds.length,
    },
    rowLockShadow: {
      assignments,
      assigned: assignedN,
      unassigned: unassignedDraftIds.length,
      simple: true,
      marginKept: [],
      sameRowHeld: [],
      picIntrusionWithheld: intrusion.held.map((row) => row.key),
      localKeyMismatches: [],
    },
    reach: { A: true, B: false, C: false, D: false, E: false },
    stopAt: "shared-format-assemble-150-414",
    stopReasons: ["基本範囲のあと、有効尺の最終行で終端する。Cut 1判定では開始もPanel所属も外さない。"],
    existingLost: 0,
    ownerChangedN: 0,
    splitByProvisionalN: 0,
    splitByIndependentN: 0,
    suspectOwnerN: 0,
    printedDuplicateSuspects: 0,
    phase3RegistrableN: merged.length,
    baselineN: 0,
    complementN: assembled.addedSeeds?.length ?? 0,
    duplicateAuto: 0,
    provisionalRangeN: merged.filter((row) => row.rangeKind === "provisional").length,
    confirmedRangeN: merged.filter((row) => row.rangeKind === "confirmed").length,
    bankNote: "BANK未使用。表示番号はPDF順の仮番号。OCR整数はrecognizedNumber。連番推測はOCRにしない。",
    strike,
    durationTargets,
    numberReads,
    durationTrims: ruled.durationTrims,
    cutOne: ruled.cutOne,
    sharedFormatRange: {
      applied: true,
      simple: true,
      recomposed: true,
      separated: true,
      oldFrameMembership: false,
      provisionalPanels: panels.length,
      boundaries: merged.length,
      held: held.length,
      addedSeeds: assembled.addedSeeds?.length ?? 0,
      ranges: plan.cutRanges,
      assigned: assignedN,
      unassigned: unassignedDraftIds.length,
      pdfOrder: plan.pdfOrder === true,
      picIntrusionWithheld: intrusion.held,
      strikeExcluded: strike.excludedDraftIds?.length ?? 0,
      durationTargets: durationTargets.length,
      durationTrimmed: ruled.durationTrims.filter((row) => row.changed).length,
      cutOne: ruled.cutOne,
    },
    usedRejectedBankClassifier: false,
    pageSpecificBankExclusion: false,
    limitCorrections: limited.corrections ?? [],
  };
  return { applied: true, reason: null, report, drafts: panels };
}
