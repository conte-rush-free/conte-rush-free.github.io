/**
 * Research shadow 150.231: Plan C eligible as provisional starts, plus BANK vs number hints.
 * Does not change T1–T5, 189, UNION, dividedInterior, persist, or product register.
 * GT is not a generation input. Candidates are not deleted.
 */

import { diagnosePlanCSlots, isCutStartPlanCEnabled } from "./cut-start-plan-c-shadow.js";

export const CUT_PROVISIONAL_START_BANK_GLOBAL = "__CONTE_RUSH_CUT_PROVISIONAL_START_BANK";

export function isProvisionalStartBankEnabled(options = {}) {
  if (options.provisionalEnabled === true) return true;
  if (options.provisionalEnabled === false) return false;
  try {
    return globalThis[CUT_PROVISIONAL_START_BANK_GLOBAL] === true;
  } catch {
    return false;
  }
}

function markWidth(mark) {
  if (!mark) return 0;
  if (Number.isFinite(mark.width) && mark.width > 0) return mark.width;
  if (Number.isFinite(mark.right) && Number.isFinite(mark.x)) return mark.right - mark.x;
  return 0;
}

function holeXGapRatio(holes, width) {
  if (!holes?.length || !(width > 0)) return null;
  const xs = holes.map((hole) => hole.cx).filter(Number.isFinite).sort((a, b) => a - b);
  if (xs.length < 2) return 0;
  let maxGap = 0;
  for (let i = 0; i < xs.length - 1; i += 1) maxGap = Math.max(maxGap, xs[i + 1] - xs[i]);
  return maxGap / width;
}

function angularBins(holes, mark) {
  if (!holes?.length || !mark) return 0;
  const right = Number.isFinite(mark.right) ? mark.right : mark.x + (mark.width ?? 0);
  const bottom = Number.isFinite(mark.bottom) ? mark.bottom : mark.y + (mark.height ?? 0);
  const mx = (mark.x + right) / 2;
  const my = (mark.y + bottom) / 2;
  const bins = new Set(holes.map((hole) => {
    const ang = Math.atan2(hole.cy - my, hole.cx - mx);
    return Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 6) % 6;
  }));
  return bins.size;
}

/**
 * Research hint only. Page identity is not an input.
 * A number-evidence / B bank-evidence / C unknown.
 */
export function classifyBankVsNumber({ inspect, mark } = {}) {
  const holes = inspect?.largeHolesDetail ?? [];
  const width = markWidth(mark);
  const xGap = holeXGapRatio(holes, width);
  const bins = angularBins(holes, mark);
  const features = {
    largeHoles: holes.length,
    xGap,
    bins,
  };
  if (holes.length >= 5 && bins >= 5) {
    return { class: "B", reason: "five-plus-holes-angular-spread", features };
  }
  if (xGap != null && xGap >= 0.28 && holes.length >= 2 && bins <= 3) {
    return { class: "A", reason: "hole-x-gap-digit-columns", features };
  }
  return { class: "C", reason: "unresolved-number-vs-bank", features };
}

export function buildProvisionalStarts({
  independentStarts = [],
  planCEligible = [],
} = {}) {
  const confirmed = (independentStarts ?? []).map((row) => ({
    ...row,
    startKind: "confirmed-t5",
    sameCutClass: row.sameCutClass ?? "C",
    independentCutStart: true,
  }));
  const seen = new Set(confirmed.map((row) => row.localKey ?? row.key).filter(Boolean));
  const provisional = [];
  for (const row of planCEligible ?? []) {
    const localKey = row.localKey ?? row.slot?.localKey ?? null;
    if (localKey && seen.has(localKey)) continue;
    if (localKey) seen.add(localKey);
    const pageNumber = row.pageNumber ?? row.slot?.pageNumber;
    const index = row.formatIndex ?? row.index ?? row.slot?.index;
    provisional.push({
      key: `prov-${pageNumber}-r${index}`,
      pageNumber,
      top: row.slot?.top ?? row.top,
      bottom: row.slot?.bottom ?? row.bottom,
      localKey,
      origin: row.origin ?? row.slot?.origin ?? "divided-mark",
      startKind: "provisional-plan-c",
      sameCutClass: "C",
      independentCutStart: true,
      source: "plan-c-provisional",
      reason: row.reason ?? "divided-mark-on-uncovered-format-row",
    });
  }
  return { confirmed, provisional, merged: [...confirmed, ...provisional] };
}

function yOrder(left, right) {
  return (Number(left.pageNumber) - Number(right.pageNumber))
    || (Number(left.top) - Number(right.top))
    || String(left.key).localeCompare(String(right.key));
}

export function tagProvisionalRanges(starts = [], bankKeys = new Set()) {
  const ordered = [...starts].sort(yOrder);
  return ordered.map((start, index) => {
    const next = ordered[index + 1] ?? null;
    const bankSuspect = bankKeys.has(start.key) || bankKeys.has(start.localKey);
    const confirmed = start.startKind === "confirmed-t5" && !bankSuspect;
    return {
      startKey: start.key,
      startKind: start.startKind,
      startPage: start.pageNumber,
      startY: start.top,
      nextKey: next?.key ?? null,
      nextPage: next?.pageNumber ?? null,
      nextY: next?.top ?? null,
      rangeKind: confirmed ? "confirmed" : "provisional",
      bankSuspect,
      previousEndChanged: start.startKind === "provisional-plan-c",
    };
  });
}

export function previousEndChanges(baselineStarts = [], mergedStarts = []) {
  const base = [...baselineStarts].sort(yOrder);
  const merged = [...mergedStarts].sort(yOrder);
  const changes = [];
  for (let i = 0; i < base.length; i += 1) {
    const start = base[i];
    const oldNext = base[i + 1] ?? null;
    const at = merged.findIndex((row) => row.key === start.key);
    const newNext = at >= 0 ? (merged[at + 1] ?? null) : null;
    if ((oldNext?.key ?? null) !== (newNext?.key ?? null)) {
      changes.push({
        startKey: start.key,
        beforeNext: oldNext?.key ?? null,
        afterNext: newNext?.key ?? null,
        reason: "provisional-start-inserted-or-reordered",
      });
    }
  }
  return changes;
}

export function diagnoseProvisionalStartBank(slots = [], options = {}) {
  if (!isProvisionalStartBankEnabled(options) && !isCutStartPlanCEnabled(options) && options.provisionalEnabled !== true) {
    return { enabled: false, productRegister: 0, provisional: [], confirmed: [] };
  }
  const planC = diagnosePlanCSlots(slots, { ...options, planCEnabled: true });
  const inspectOf = options.inspectOf ?? (() => null);
  const bankClasses = planC.eligible.map((row) => ({
    page: row.pageNumber,
    index: row.formatIndex,
    localKey: row.localKey,
    bank: classifyBankVsNumber({ inspect: inspectOf(row), mark: row.slot?.mark }),
  }));
  return {
    enabled: true,
    productRegister: 0,
    eligible: planC.eligible,
    bankClasses,
  };
}
