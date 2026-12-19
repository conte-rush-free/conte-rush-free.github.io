/**
 * 150.195 picture-column intrusion predicate, used by the dev row-lock hold.
 * Thresholds stay leftN > 0.40 and rightGap <= 8. applySFragPic is not called.
 * The hold is off unless the localhost devHandsOn query sets picIntrusion=1.
 */
export const PIC_INTRUSION_HOLD_GLOBAL = "__CONTE_RUSH_CUT_PIC_INTRUSION_HOLD";
export const PIC_RIGHT_GAP = 8;
export const PIC_MIN_LEFT_FRAC = 0.40;

export function markCellMetrics(cell, mark) {
  if (!cell || !mark) return null;
  const cw = cell.right - cell.x;
  const ch = cell.bottom - cell.y;
  if (!(cw > 0) || !(ch > 0)) return null;
  return {
    leftN: (mark.x - cell.x) / cw,
    rightGap: cell.right - mark.right,
    cxn: ((mark.x + mark.right) / 2 - cell.x) / cw,
    cyn: ((mark.y + mark.bottom) / 2 - cell.y) / ch,
    aspect: mark.height ? mark.width / mark.height : null,
  };
}

export function isPicRightIntrusion(cell, mark, options = {}) {
  const metrics = markCellMetrics(cell, mark);
  if (!metrics) return false;
  const rightGapMax = options.rightGapMax ?? PIC_RIGHT_GAP;
  const minLeftFrac = options.minLeftFrac ?? PIC_MIN_LEFT_FRAC;
  return metrics.rightGap <= rightGapMax && metrics.leftN > minLeftFrac;
}

export function isPicIntrusionHoldEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.picIntrusionHold === false) return false;
  if (options.picIntrusionHold === true) return true;
  try {
    return globalThis[PIC_INTRUSION_HOLD_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function rowPicIntrusion(row, image) {
  const chosen = (row?.observations ?? []).find((item) => item.candidate) ?? null;
  const column = chosen?.column ?? row?.cell?.column ?? null;
  const mark = row?.cell?.mark ?? chosen?.mark ?? null;
  if (!column || !mark || !image?.width || !image?.height) return false;
  const cell = {
    x: column.left * image.width,
    right: column.right * image.width,
    y: row.top * image.height,
    bottom: row.bottom * image.height,
  };
  return isPicRightIntrusion(cell, mark) === true;
}

/** Drop intrusion start keys from the boundary list. The candidate list stays intact. */
export function boundaryStartsWithoutPicIntrusion(starts, locals, enabled) {
  if (!enabled) return { boundary: starts ?? [], withheld: [] };
  const intrusionKeys = new Set(
    (locals ?? []).filter((row) => row?.picIntrusion === true).map((row) => row.key),
  );
  const withheld = [];
  const boundary = [];
  for (const start of starts ?? []) {
    if (intrusionKeys.has(start.key)) withheld.push(start);
    else boundary.push(start);
  }
  return { boundary, withheld };
}
