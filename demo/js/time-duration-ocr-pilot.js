// Research-only TIME duration OCR pilot helpers (PHASE3-TIME-OCR-PILOT-085).
// Does not write Timeline, Cuts, or project persistence.
// Cut-number OCR worker and model stay untouched.

import { asciiDigits } from "./ascii-digits.js";
import { parseDurationInput } from "./duration.js";

export const TIME_OCR_PILOT_REVISION = 1;
export const TIME_MARK_SLASH_TIP_MAX_BOTTOM = 140;

function finiteInt(value) {
  return Number.isInteger(value) ? value : null;
}

export function normalizeTimeOcrRaw(raw) {
  let text = asciiDigits(String(raw ?? "").trim());
  text = text.replace(/＋/g, "+");
  text = text.replace(/\s+/g, "");
  const wrapped = /^[（(](.+)[）)]$/.exec(text);
  if (wrapped) text = wrapped[1];
  return text;
}

export function interpretTimeOcrText(raw) {
  const normalized = normalizeTimeOcrRaw(raw);
  if (!normalized) {
    return {
      ok: false,
      raw: String(raw ?? ""),
      normalized: "",
      seconds: null,
      frames: null,
      durationFrames: null,
      form: "empty",
      reason: "空文字",
    };
  }
  const parsed = parseDurationInput(normalized);
  if (!parsed.ok) {
    return {
      ok: false,
      raw: String(raw ?? ""),
      normalized,
      seconds: null,
      frames: null,
      durationFrames: null,
      form: "invalid",
      reason: parsed.message || "形式不正",
    };
  }
  return {
    ok: true,
    raw: String(raw ?? ""),
    normalized,
    seconds: parsed.seconds,
    frames: parsed.frames,
    durationFrames: parsed.durationFrames,
    form: "sec-frame",
    reason: null,
  };
}

export function decideDualTimeReads(cellRaw, ruleRaw) {
  const cell = interpretTimeOcrText(cellRaw);
  const rule = interpretTimeOcrText(ruleRaw);
  if (!cell.ok || !rule.ok) {
    return {
      ok: false,
      candidate: null,
      cell,
      rule,
      reason: !cell.ok && !rule.ok
        ? "両方とも形式不正"
        : (!cell.ok ? "セルが形式不正" : "罫線帯が形式不正"),
    };
  }
  if (cell.durationFrames !== rule.durationFrames) {
    return {
      ok: false,
      candidate: null,
      cell,
      rule,
      reason: "二重読み不一致",
    };
  }
  return {
    ok: true,
    candidate: {
      normalized: cell.normalized,
      seconds: cell.seconds,
      frames: cell.frames,
      durationFrames: cell.durationFrames,
    },
    cell,
    rule,
    reason: null,
  };
}

export function isSlashTipSuspect(mark) {
  const bottom = mark?.markBottom ?? mark?.bottom ?? null;
  const top = mark?.markTop ?? mark?.top ?? null;
  if (!Number.isFinite(bottom)) return false;
  return bottom > 0 && bottom <= TIME_MARK_SLASH_TIP_MAX_BOTTOM && (top ?? 0) === 0;
}

export function classifyTimePilotEligibility({
  cutState = null,
  markCount = 0,
  inkOnlyCount = 0,
  mark = null,
  orphan = false,
} = {}) {
  if (orphan) {
    return { eligible: false, reason: "orphan-mark" };
  }
  if (cutState && cutState !== "registrable") {
    return { eligible: false, reason: "not-registrable" };
  }
  if (markCount < 1) {
    return { eligible: false, reason: "no-mark" };
  }
  if (markCount > 1) {
    return { eligible: false, reason: "multiple-mark" };
  }
  if (inkOnlyCount > 0) {
    return { eligible: false, reason: "cancel-ink-suspect" };
  }
  if (!mark) {
    return { eligible: false, reason: "missing-mark" };
  }
  if (!mark.timeColumn && !mark.cell) {
    return { eligible: false, reason: "no-column" };
  }
  if (!mark.cell || !Number.isInteger(mark.cell.x0)) {
    return { eligible: false, reason: "no-cell" };
  }
  if (isSlashTipSuspect(mark)) {
    return { eligible: false, reason: "slash-tip-suspect" };
  }
  return { eligible: true, reason: null };
}

export function buildTimePilotRecord({
  cutNumber = null,
  pageNumber = null,
  rowNumber = null,
  cell = null,
  eligibility = null,
  cellRaw = null,
  ruleRaw = null,
  dual = null,
  holdReason = null,
  groundTruth = null,
} = {}) {
  const interpreted = dual?.candidate
    ? {
      ok: true,
      ...dual.candidate,
      form: "sec-frame",
      reason: null,
      raw: cellRaw,
    }
    : interpretTimeOcrText(cellRaw);
  return {
    revision: TIME_OCR_PILOT_REVISION,
    cutNumber: cutNumber == null ? null : String(cutNumber),
    pageNumber: finiteInt(pageNumber),
    rowNumber: finiteInt(rowNumber),
    cell: cell && Number.isInteger(cell.x0) ? {
      x0: cell.x0,
      y0: cell.y0,
      x1: cell.x1,
      y1: cell.y1,
      nx0: cell.nx0 ?? null,
      ny0: cell.ny0 ?? null,
      nx1: cell.nx1 ?? null,
      ny1: cell.ny1 ?? null,
    } : null,
    eligible: Boolean(eligibility?.eligible),
    eligibilityReason: eligibility?.reason ?? null,
    cellRaw: cellRaw == null ? null : String(cellRaw),
    ruleRaw: ruleRaw == null ? null : String(ruleRaw),
    normalized: interpreted.normalized || null,
    seconds: interpreted.seconds ?? null,
    frames: interpreted.frames ?? null,
    durationFrames: interpreted.durationFrames ?? null,
    form: interpreted.form ?? null,
    holdReason: holdReason
      ?? (eligibility?.eligible ? (dual?.ok ? null : (dual?.reason || interpreted.reason)) : eligibility?.reason),
    dualOk: dual?.ok ?? false,
    groundTruth: groundTruth ?? null,
  };
}
