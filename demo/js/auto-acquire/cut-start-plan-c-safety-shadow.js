/**
 * Plan C safety staging (150.230). Research shadow only.
 * Stages independent / held / non-start. Does not change Plan C eligibility,
 * dividedInterior, T1–T5, 189, UNION, or product register.
 * Does not use GT, page numbers, or candidate IDs as decision input.
 */

import { diagnosePlanCSlots, isCutStartPlanCEnabled } from "./cut-start-plan-c-shadow.js";

export const CUT_START_PLAN_C_SAFETY_GLOBAL = "__CONTE_RUSH_CUT_START_PLAN_C_SAFETY";

export function isCutStartPlanCSafetyEnabled(options = {}) {
  if (options.planCSafetyEnabled === true) return true;
  if (options.planCSafetyEnabled === false) return false;
  try {
    return globalThis[CUT_START_PLAN_C_SAFETY_GLOBAL] === true;
  } catch {
    return false;
  }
}

/**
 * Generic CUT-column BANK star vs numbered circle, using already-extracted
 * interior holes from inspectDividedInterior. Not OCR. Not a new raster detector.
 * Page identity is not an input.
 */
export function assessBankStarShape({ inspect, mark } = {}) {
  const holes = inspect?.largeHolesDetail ?? [];
  if (holes.length < 5) {
    return { ok: false, reason: "fewer-than-5-large-holes", largeHoles: holes.length };
  }
  if (!mark || !Number.isFinite(mark.x) || !Number.isFinite(mark.y)) {
    return { ok: false, reason: "no-mark-box" };
  }
  const right = Number.isFinite(mark.right) ? mark.right : mark.x + (mark.width ?? 0);
  const bottom = Number.isFinite(mark.bottom) ? mark.bottom : mark.y + (mark.height ?? 0);
  const mw = right - mark.x;
  const mh = bottom - mark.y;
  if (!(mw > 0 && mh > 0)) return { ok: false, reason: "empty-mark" };
  const aspect = mw / mh;
  if (!(aspect >= 0.72 && aspect <= 1.42)) {
    return { ok: false, reason: "mark-aspect-not-disk-like", aspect, largeHoles: holes.length };
  }
  const mx = (mark.x + right) / 2;
  const my = (mark.y + bottom) / 2;
  const markR = Math.hypot(mw, mh) / 2;
  const radii = holes.map((hole) => Math.hypot(hole.cx - mx, hole.cy - my));
  const ring = radii.filter((radius) => radius >= markR * 0.12);
  if (ring.length < 4) {
    return { ok: false, reason: "not-enough-off-center-holes", ring: ring.length, largeHoles: holes.length };
  }
  const mean = ring.reduce((sum, radius) => sum + radius, 0) / ring.length;
  const variance = ring.reduce((sum, radius) => sum + (radius - mean) ** 2, 0) / ring.length;
  const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
  const bins = new Set(holes.map((hole) => {
    const ang = Math.atan2(hole.cy - my, hole.cx - mx);
    return Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 6) % 6;
  }));
  if (cv <= 0.42 && bins.size >= 4) {
    return {
      ok: true,
      reason: "ring-of-interior-holes",
      cv,
      bins: bins.size,
      aspect,
      largeHoles: holes.length,
    };
  }
  return {
    ok: false,
    reason: "holes-not-ring-like",
    cv,
    bins: bins.size,
    aspect,
    largeHoles: holes.length,
  };
}

export function stagePlanCRow(planCRow = {}, inspect = null) {
  if (planCRow.status === "eligible") {
    const bank = assessBankStarShape({ inspect, mark: planCRow.slot?.mark });
    return {
      stage: "held",
      reason: "divided-mark-unresolved-number-vs-bank",
      bank,
      planC: planCRow,
    };
  }
  if (planCRow.status === "held" || planCRow.status === "unknown") {
    return { stage: planCRow.status === "unknown" ? "held" : "held", reason: planCRow.reason, planC: planCRow };
  }
  return { stage: "out-of-scope", reason: planCRow.reason, planC: planCRow };
}

export function diagnosePlanCSafety(slots = [], options = {}) {
  if (!isCutStartPlanCEnabled(options) && !isCutStartPlanCSafetyEnabled(options) && options.planCEnabled !== true) {
    return {
      enabled: false,
      productRegister: 0,
      independent: [],
      held: [],
      nonStart: [],
      outOfScope: [],
      rows: [],
    };
  }
  const planC = diagnosePlanCSlots(slots, { ...options, planCEnabled: true });
  const inspectOf = options.inspectOf ?? (() => null);
  const rows = planC.rows.map((row) => stagePlanCRow(row, inspectOf(row)));
  return {
    enabled: true,
    productRegister: 0,
    rows,
    independent: rows.filter((row) => row.stage === "independent"),
    held: rows.filter((row) => row.stage === "held"),
    nonStart: rows.filter((row) => row.stage === "non-start"),
    outOfScope: rows.filter((row) => row.stage === "out-of-scope"),
  };
}

export function planCIndependentStarts(diagnosis) {
  return (diagnosis?.independent ?? []).map((row) => ({
    key: `plan-c-${row.planC.pageNumber}-r${row.planC.formatIndex}`,
    pageNumber: row.planC.pageNumber,
    top: row.planC.slot?.top,
    bottom: row.planC.slot?.bottom,
    sameCutClass: "C",
    independentCutStart: true,
    source: "plan-c-safety-independent",
    localKey: row.planC.localKey,
  }));
}
