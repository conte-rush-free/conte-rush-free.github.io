/**
 * Plan C research diagnostic (150.229).
 * Identifies uncovered format rows whose kept divided-mark may be an independent Cut start.
 * Does not change dividedInterior, T1–T5, 189, UNION, persist, or product register.
 */

export const CUT_START_PLAN_C_GLOBAL = "__CONTE_RUSH_CUT_START_PLAN_C";

export function isCutStartPlanCEnabled(options = {}) {
  if (options.planCEnabled === true) return true;
  if (options.planCEnabled === false) return false;
  try {
    return globalThis[CUT_START_PLAN_C_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function markCenterY(mark) {
  if (!mark) return null;
  if (Number.isFinite(mark.centerY)) return mark.centerY;
  if (Number.isFinite(mark.cy)) return mark.cy;
  if (Number.isFinite(mark.y) && Number.isFinite(mark.bottom)) return (mark.y + mark.bottom) / 2;
  if (Number.isFinite(mark.y) && Number.isFinite(mark.height)) return mark.y + mark.height / 2;
  return null;
}

/**
 * Mark center must sit in the format-row Y span. Pixel Y needs imageHeight when the row is relative.
 * Being inside the row is not proof of a correct Cut number.
 */
export function markBelongsToFormatRow(slot = {}, options = {}) {
  const cy = markCenterY(slot.mark);
  if (!Number.isFinite(cy)) return { ok: false, unknown: true, reason: "mark-center-unknown", yRel: null };
  const top = Number(slot.top);
  const bottom = Number(slot.bottom);
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || !(bottom > top)) {
    return { ok: false, unknown: true, reason: "row-range-unknown", yRel: null };
  }
  const imageHeight = Number(options.imageHeight ?? slot.imageHeight ?? 0);
  let yRel = cy;
  if (cy > 1 && top <= 1) {
    if (!(imageHeight > 0)) return { ok: false, unknown: true, reason: "image-height-needed", yRel: null };
    yRel = cy / imageHeight;
  }
  if (yRel >= top && yRel < bottom) {
    return { ok: true, unknown: false, reason: "mark-center-in-format-row", yRel };
  }
  return { ok: false, unknown: false, reason: "mark-outside-row", yRel };
}

export function planCEligibleSlot(slot = {}, options = {}) {
  if (slot.class !== "B") return { ok: false, reason: "not-uncovered-format-row" };
  if (slot.origin !== "divided-mark") return { ok: false, reason: "not-kept-divided-mark" };
  if (!slot.mark) return { ok: false, reason: "no-mark-box" };
  const t4 = slot.sameCutClass;
  if (t4 === "A" || t4 === "B") return { ok: false, reason: "t4-same-cut-not-independent" };
  if (t4 === "D") return { ok: false, reason: "t4-unknown-same-cut" };
  const inRow = markBelongsToFormatRow(slot, options);
  if (inRow.unknown) return { ok: false, reason: inRow.reason, inRow };
  if (!inRow.ok) return { ok: false, reason: "mark-outside-row", inRow };
  return { ok: true, reason: "divided-mark-on-uncovered-format-row", inRow };
}

function slotIdentity(slot) {
  if (slot.localKey) return String(slot.localKey);
  return null;
}

function neighborNote(slot) {
  const prev = slot.prevIndependentKey ?? null;
  const next = slot.nextIndependentKey ?? null;
  return { prevIndependentKey: prev, nextIndependentKey: next };
}

/**
 * Document-order diagnosis. Unique localKey: the first in-row divided-mark keeps eligible.
 * Later copies are held, not independent starts. Does not use GT or Cut numbers.
 */
export function diagnosePlanCSlots(slots = [], options = {}) {
  if (!isCutStartPlanCEnabled(options)) {
    return {
      enabled: false,
      productRegister: 0,
      rows: [],
      eligible: [],
      held: [],
      unknown: [],
      outOfScope: [],
    };
  }

  const seenKeys = new Set();
  const rows = [];
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    const imageHeight = options.imageHeightOf?.(slot) ?? slot.imageHeight;
    const base = planCEligibleSlot(slot, { imageHeight });
    const neighbors = neighborNote(slot);
    if (!base.ok) {
      const unknownReason = base.reason === "t4-unknown-same-cut"
        || base.reason === "mark-center-unknown"
        || base.reason === "row-range-unknown"
        || base.reason === "image-height-needed";
      const heldReason = base.reason === "mark-outside-row"
        || base.reason === "t4-same-cut-not-independent";
      const status = unknownReason ? "unknown" : (heldReason ? "held" : "out-of-scope");
      rows.push({
        index,
        status,
        reason: base.reason,
        localKey: slot.localKey ?? null,
        pageNumber: slot.pageNumber,
        formatIndex: slot.index,
        inRow: base.inRow ?? null,
        neighbors,
        slot,
      });
      continue;
    }
    const key = slotIdentity(slot);
    if (!key) {
      rows.push({
        index,
        status: "unknown",
        reason: "no-local-key",
        localKey: null,
        pageNumber: slot.pageNumber,
        formatIndex: slot.index,
        inRow: base.inRow,
        neighbors,
        slot,
      });
      continue;
    }
    if (seenKeys.has(key)) {
      rows.push({
        index,
        status: "held",
        reason: "duplicate-local-key",
        localKey: key,
        pageNumber: slot.pageNumber,
        formatIndex: slot.index,
        inRow: base.inRow,
        neighbors,
        slot,
      });
      continue;
    }
    seenKeys.add(key);
    rows.push({
      index,
      status: "eligible",
      reason: base.reason,
      localKey: key,
      pageNumber: slot.pageNumber,
      formatIndex: slot.index,
      inRow: base.inRow,
      neighbors,
      slot,
    });
  }

  return {
    enabled: true,
    productRegister: 0,
    rows,
    eligible: rows.filter((row) => row.status === "eligible"),
    held: rows.filter((row) => row.status === "held"),
    unknown: rows.filter((row) => row.status === "unknown"),
    outOfScope: rows.filter((row) => row.status === "out-of-scope"),
  };
}

/** Research-only hypothetical T5 starts. Caller must not pass these into product register. */
export function planCHypotheticalStarts(diagnosis) {
  return (diagnosis?.eligible ?? []).map((row) => ({
    key: `plan-c-${row.pageNumber}-r${row.formatIndex}`,
    pageNumber: row.pageNumber,
    top: row.slot?.top,
    bottom: row.slot?.bottom,
    sameCutClass: "C",
    independentCutStart: true,
    source: "plan-c-shadow",
    localKey: row.localKey,
  }));
}
