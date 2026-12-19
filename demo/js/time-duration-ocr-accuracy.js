// Research-only TIME OCR crop and eligibility helpers (PHASE3-TIME-OCR-ACCURACY-086).
// Independent from Cut-end TIME mark hypotheses. Does not write Timeline.

import {
  classifyTimePilotEligibility,
  decideDualTimeReads,
  interpretTimeOcrText,
  isSlashTipSuspect,
} from "./time-duration-ocr-pilot.js";

export const TIME_OCR_ACCURACY_REVISION = 2;
export const TIME_OCR_RIGHT_PAD_PX = 16;
export const TIME_OCR_LEFT_PAD_PX = 2;
export const TIME_OCR_BOTTOM_PAD_PX = 4;
export const TIME_OCR_RULE_EXTRA_PX = 4;
/** Wider left+right pad: leading digits often sit on / past the TIME column left rule. */
export const TIME_OCR_E_LEFT_PAD_PX = 12;
export const TIME_OCR_E_RIGHT_PAD_PX = 24;
export const TIME_OCR_E_BOTTOM_PAD_PX = 6;

function clampRect(rect, width, height) {
  if (!rect) return null;
  const x0 = Math.max(0, Math.min(width - 1, rect.x0));
  const y0 = Math.max(0, Math.min(height - 1, rect.y0));
  const x1 = Math.max(x0, Math.min(width - 1, rect.x1));
  const y1 = Math.max(y0, Math.min(height - 1, rect.y1));
  if (x1 < x0 || y1 < y0) return null;
  return {
    x0,
    y0,
    x1,
    y1,
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
  };
}

/** A: unchanged cell rectangle from locateTimeColumn + row. */
export function timeOcrCropA(cell, width, height) {
  return clampRect(cell, width, height);
}

/** B: pad right (and slight left/bottom) to reduce right-edge clipping. */
export function timeOcrCropB(cell, width, height, {
  rightPad = TIME_OCR_RIGHT_PAD_PX,
  leftPad = TIME_OCR_LEFT_PAD_PX,
  bottomPad = TIME_OCR_BOTTOM_PAD_PX,
} = {}) {
  if (!cell) return null;
  return clampRect({
    x0: cell.x0 - leftPad,
    y0: cell.y0,
    x1: cell.x1 + rightPad,
    y1: cell.y1 + bottomPad,
  }, width, height);
}

/** C: crop B plus extra vertical padding for rule-band style reading. */
export function timeOcrCropC(cell, width, height, {
  rightPad = TIME_OCR_RIGHT_PAD_PX,
  leftPad = TIME_OCR_LEFT_PAD_PX,
  bottomPad = TIME_OCR_BOTTOM_PAD_PX,
  extra = TIME_OCR_RULE_EXTRA_PX,
} = {}) {
  if (!cell) return null;
  return clampRect({
    x0: cell.x0 - leftPad - extra,
    y0: cell.y0 - extra,
    x1: cell.x1 + rightPad + extra,
    y1: cell.y1 + bottomPad + extra,
  }, width, height);
}

/**
 * D: bottom-focused window (lower portion of the cell) with right pad.
 * Writing usually sits near the bottom of the TIME cell.
 */
export function timeOcrCropD(cell, width, height, {
  rightPad = TIME_OCR_RIGHT_PAD_PX,
  leftPad = TIME_OCR_LEFT_PAD_PX,
  bottomPad = TIME_OCR_BOTTOM_PAD_PX,
  keepRatio = 0.45,
} = {}) {
  if (!cell) return null;
  const full = timeOcrCropB(cell, width, height, { rightPad, leftPad, bottomPad });
  if (!full) return null;
  const keep = Math.max(24, Math.round(full.height * keepRatio));
  return clampRect({
    x0: full.x0,
    y0: full.y1 - keep + 1,
    x1: full.x1,
    y1: full.y1,
  }, width, height);
}

/**
 * E: wider left+right pad. Recovers leading seconds clipped by the TIME left rule
 * (Cut316/318/322). Still raw pixels — no ink removal.
 */
export function timeOcrCropE(cell, width, height, {
  rightPad = TIME_OCR_E_RIGHT_PAD_PX,
  leftPad = TIME_OCR_E_LEFT_PAD_PX,
  bottomPad = TIME_OCR_E_BOTTOM_PAD_PX,
} = {}) {
  return timeOcrCropB(cell, width, height, { rightPad, leftPad, bottomPad });
}

/**
 * G: bottom-focused window built on E pads (keep lower ~40%).
 */
export function timeOcrCropG(cell, width, height, {
  rightPad = TIME_OCR_E_RIGHT_PAD_PX,
  leftPad = TIME_OCR_E_LEFT_PAD_PX,
  bottomPad = TIME_OCR_E_BOTTOM_PAD_PX,
  keepRatio = 0.4,
} = {}) {
  return timeOcrCropD(cell, width, height, { rightPad, leftPad, bottomPad, keepRatio });
}

export const TIME_OCR_CROP_VARIANTS = {
  A: timeOcrCropA,
  B: timeOcrCropB,
  C: timeOcrCropC,
  D: timeOcrCropD,
  E: timeOcrCropE,
  G: timeOcrCropG,
};

/**
 * Duration-OCR eligibility. Independent from Cut-end mark filters.
 * Allows sibling-row inkOnly so Cut318-style cases stay readable.
 * Does not add every inkOnly row as an OCR target.
 */
export function classifyTimeOcrEligibility({
  cutState = null,
  markCount = 0,
  mark = null,
  orphan = false,
  siblingInkOnlyCount = 0,
} = {}) {
  if (orphan) return { eligible: false, reason: "orphan-mark" };
  if (cutState && cutState !== "registrable") {
    return { eligible: false, reason: "not-registrable" };
  }
  if (markCount < 1) return { eligible: false, reason: "no-mark" };
  if (markCount > 1) return { eligible: false, reason: "multiple-mark" };
  if (!mark?.cell || !Number.isInteger(mark.cell.x0)) {
    return { eligible: false, reason: "no-cell" };
  }
  if (isSlashTipSuspect(mark)) {
    return { eligible: false, reason: "slash-tip-suspect" };
  }
  // Sibling inkOnly is noted but does not block OCR of the single mark row.
  return {
    eligible: true,
    reason: null,
    siblingInkOnlyCount: siblingInkOnlyCount || 0,
    recoveredFrom085InkFilter: siblingInkOnlyCount > 0,
  };
}

export function comparePilotAndOcrEligibility(pilotInput, ocrInput) {
  const pilot = classifyTimePilotEligibility(pilotInput);
  const ocr = classifyTimeOcrEligibility(ocrInput);
  return {
    pilot,
    ocr,
    recovered: !pilot.eligible && ocr.eligible && pilot.reason === "cancel-ink-suspect",
  };
}

export function assessAutoAdoptSafety({
  dual = null,
  groundTruthFrames = null,
  eligibility = null,
  cropVariant = null,
} = {}) {
  if (!eligibility?.eligible) {
    return { adopt: false, reason: "not-eligible" };
  }
  if (!dual?.ok || !dual.candidate) {
    return { adopt: false, reason: "no-dual-match" };
  }
  if (groundTruthFrames == null) {
    return { adopt: false, reason: "no-visual-ground-truth" };
  }
  if (dual.candidate.durationFrames !== groundTruthFrames) {
    return { adopt: false, reason: "ground-truth-mismatch" };
  }
  if (cropVariant && !["B", "D", "E", "G"].includes(cropVariant)) {
    // Prefer padded crops; A alone is not enough for auto-adopt research.
    return { adopt: false, reason: "crop-not-preferred" };
  }
  return { adopt: true, reason: null };
}

export function scoreDualAgainstGroundTruth(dual, groundTruthRaw) {
  const gt = interpretTimeOcrText(groundTruthRaw);
  if (!gt.ok) {
    return { status: "gt-invalid", match: false, valueMismatch: false, unread: true, gt };
  }
  if (!dual?.ok) {
    return { status: "unread", match: false, valueMismatch: false, unread: true, gt };
  }
  if (dual.candidate.durationFrames === gt.durationFrames) {
    return { status: "match", match: true, valueMismatch: false, unread: false, gt };
  }
  return { status: "value-mismatch", match: false, valueMismatch: true, unread: false, gt };
}

export { decideDualTimeReads, interpretTimeOcrText };
