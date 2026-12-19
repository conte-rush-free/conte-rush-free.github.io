/**
 * 150.465: complement TIME presence with saved Paddle C form/strike.
 * Does not replace presence=mark. Does not trim. applyRangeRules still trims.
 */

export function classifyPaddleCSlot(sl, { multiFormPositions = new Set() } = {}) {
  if (!sl) {
    return { kind: "absent", valid: false, hold: false, reasons: ["no-slot"], form: null, keepN: 0 };
  }
  const keepN = sl.formKeepN?.C ?? 0;
  const strikeIds = sl.strikeLeaves?.C ?? [];
  const formLeaves = (sl.leaves ?? []).filter((lf) => lf.form && !lf.C);
  const rels = formLeaves.map((lf) => lf.rel);
  const reasons = [];
  if (keepN === 0) {
    return { kind: "absent", valid: false, hold: false, reasons: ["no-C-formKeep"], form: null, keepN };
  }
  if (keepN > 1) reasons.push("multi-formKeepC");
  if ((sl.adopt?.C?.n ?? 0) > 1) reasons.push("adopt-n-gt-1");
  if (strikeIds.length) reasons.push("slot-has-C-strike");
  for (const rel of rels) {
    if (rel !== "in-TIME") reasons.push(`form-rel:${rel}`);
  }
  if (multiFormPositions.has(sl.userPosition) && keepN === 1) {
    reasons.push("multi-form-catalog");
  }
  const hold = reasons.length > 0;
  return {
    kind: hold ? "hold" : "present-ocr",
    valid: keepN >= 1 && !hold,
    hold,
    reasons,
    form: sl.adopt?.C?.value ?? null,
    keepN,
  };
}

/**
 * @param {object[]} timeSlots
 * @param {Map<string,{valid:boolean}> | Record<string,{valid:boolean}> | null} byPosition
 */
export function complementTimePresence(timeSlots = [], byPosition = null) {
  if (!byPosition) return timeSlots;
  const get = (pos) => (
    typeof byPosition.get === "function" ? byPosition.get(pos) : byPosition[pos]
  );
  return timeSlots.map((slot) => {
    const state = slot?.presence?.state;
    if (state === "mark") return slot;
    const info = get(slot?.userPosition);
    if (!info?.valid) return slot;
    return {
      ...slot,
      presence: { ...(slot.presence ?? {}), state: "mark" },
      presenceComplemented: true,
    };
  });
}
