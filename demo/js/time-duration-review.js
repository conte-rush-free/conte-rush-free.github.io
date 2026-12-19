// Research-only TIME duration review helpers (PHASE3-TIME-REVIEW-PILOT-087).
// Session-local confirm states only. Does not write Timeline or Project.

import { interpretTimeOcrText } from "./time-duration-ocr-pilot.js";
import { parseDurationInput, FRAMES_PER_SECOND } from "./duration.js";

export const TIME_REVIEW_REVISION = 1;

export const REVIEW_STATUS = Object.freeze({
  UNREVIEWED: "unreviewed",
  CONFIRMED: "confirmed",
  CORRECTED: "corrected",
  HELD: "held",
  EXCLUDED: "excluded",
});

export const REVIEW_BUCKET = Object.freeze({
  OCR_CANDIDATE: "ocr-candidate",
  OCR_UNREAD: "ocr-unread",
  MULTIPLE_MARK: "multiple-mark",
  CANCEL_SUSPECT: "cancel-suspect",
  ORPHAN: "orphan",
  NO_MARK: "no-mark",
  OTHER: "other",
});

const STATUS_LABEL = {
  [REVIEW_STATUS.UNREVIEWED]: "未確認",
  [REVIEW_STATUS.CONFIRMED]: "目視確認済み",
  [REVIEW_STATUS.CORRECTED]: "手動修正済み",
  [REVIEW_STATUS.HELD]: "保留",
  [REVIEW_STATUS.EXCLUDED]: "除外",
};

export function reviewStatusLabel(status) {
  return STATUS_LABEL[status] ?? String(status ?? "");
}

export function isFinalReviewStatus(status) {
  return status === REVIEW_STATUS.CONFIRMED || status === REVIEW_STATUS.CORRECTED;
}

export function isPendingReviewStatus(status) {
  return status === REVIEW_STATUS.UNREVIEWED || status === REVIEW_STATUS.HELD;
}

/**
 * Build a review row from 086 OCR result (+ optional GT metadata).
 * Dual-match alone never marks confirmed.
 */
export function buildTimeReviewCandidate(result, {
  groundTruthRaw = null,
  cancelSuspect = false,
  focus = false,
  knownFalsePositive = false,
} = {}) {
  const dual = result?.dual?.E_G ?? null;
  const eRaw = result?.crops?.E?.raw ?? "";
  const gRaw = result?.crops?.G?.raw ?? "";
  const dualOk = dual?.ok === true;
  const dualCandidate = dualOk ? dual.candidate : null;
  const interpreted = dualCandidate
    ? {
      ok: true,
      raw: eRaw,
      normalized: dualCandidate.normalized,
      seconds: dualCandidate.seconds,
      frames: dualCandidate.frames,
      durationFrames: dualCandidate.durationFrames,
    }
    : interpretTimeOcrText(eRaw);

  let bucket = REVIEW_BUCKET.OCR_CANDIDATE;
  if (cancelSuspect) bucket = REVIEW_BUCKET.CANCEL_SUSPECT;
  else if (!interpreted.ok) bucket = REVIEW_BUCKET.OCR_UNREAD;

  const tag = `cut${result.cutNumber}-p${result.pageNumber}-r${result.rowNumber}`;
  return {
    id: `${result.cutNumber}|${result.pageNumber}|${result.rowNumber}`,
    cutNumber: String(result.cutNumber),
    pageNumber: result.pageNumber,
    rowNumber: result.rowNumber,
    panels: result.panels ?? null,
    markCount: result.markCount ?? null,
    inkOnlyCount: result.inkOnlyCount ?? null,
    recoveredFrom085: result.recoveredFrom085 === true,
    bucket,
    ocrRawE: eRaw,
    ocrRawG: gRaw,
    dualOk,
    dualNormalized: dualCandidate?.normalized ?? null,
    proposedNormalized: interpreted.ok ? interpreted.normalized : null,
    proposedSeconds: interpreted.ok ? interpreted.seconds : null,
    proposedFrames: interpreted.ok ? interpreted.frames : null,
    proposedDurationFrames: interpreted.ok ? interpreted.durationFrames : null,
    cropE: `experiments/time-review-087/crops/E/${tag}.png`,
    cropG: `experiments/time-review-087/crops/G/${tag}.png`,
    cropContext: `experiments/time-review-087/crops/context/${tag}.png`,
    groundTruthRaw: groundTruthRaw ?? null,
    cancelSuspect: cancelSuspect === true,
    focus: focus === true,
    knownFalsePositive: knownFalsePositive === true,
    // Dual match is a hint only — never auto-confirmed.
    status: REVIEW_STATUS.UNREVIEWED,
    confirmedNormalized: null,
    confirmedDurationFrames: null,
    note: null,
  };
}

export function buildNonOcrReviewStub({
  cutNumber,
  pageNumber = null,
  rowNumber = null,
  bucket,
  note = null,
  focus = false,
  cropContext = null,
} = {}) {
  return {
    id: `stub|${cutNumber}|${bucket}`,
    cutNumber: String(cutNumber),
    pageNumber,
    rowNumber,
    panels: null,
    markCount: null,
    inkOnlyCount: null,
    recoveredFrom085: false,
    bucket,
    ocrRawE: "",
    ocrRawG: "",
    dualOk: false,
    dualNormalized: null,
    proposedNormalized: null,
    proposedSeconds: null,
    proposedFrames: null,
    proposedDurationFrames: null,
    cropE: null,
    cropG: null,
    cropContext,
    groundTruthRaw: null,
    cancelSuspect: bucket === REVIEW_BUCKET.CANCEL_SUSPECT || bucket === REVIEW_BUCKET.ORPHAN,
    focus: focus === true,
    knownFalsePositive: false,
    status: REVIEW_STATUS.UNREVIEWED,
    confirmedNormalized: null,
    confirmedDurationFrames: null,
    note,
  };
}

export function createReviewStore(candidates = []) {
  const byId = new Map(candidates.map((c) => [c.id, { ...c }]));
  return {
    list() {
      return [...byId.values()];
    },
    get(id) {
      return byId.get(id) ?? null;
    },
    setStatus(id, status, { normalized = null, note = null } = {}) {
      const row = byId.get(id);
      if (!row) return { ok: false, reason: "missing" };
      if (!Object.values(REVIEW_STATUS).includes(status)) {
        return { ok: false, reason: "bad-status" };
      }
      if (status === REVIEW_STATUS.CONFIRMED) {
        const value = normalized ?? row.proposedNormalized;
        const parsed = interpretTimeOcrText(value);
        if (!parsed.ok) return { ok: false, reason: "invalid-duration" };
        row.status = REVIEW_STATUS.CONFIRMED;
        row.confirmedNormalized = parsed.normalized;
        row.confirmedDurationFrames = parsed.durationFrames;
        row.note = note ?? row.note;
        return { ok: true, row };
      }
      if (status === REVIEW_STATUS.CORRECTED) {
        const parsed = parseDurationInput(normalized);
        if (!parsed.ok) return { ok: false, reason: parsed.message };
        row.status = REVIEW_STATUS.CORRECTED;
        row.confirmedNormalized = `${parsed.seconds}+${parsed.frames}`;
        row.confirmedDurationFrames = parsed.durationFrames;
        row.note = note ?? row.note;
        return { ok: true, row };
      }
      row.status = status;
      row.confirmedNormalized = null;
      row.confirmedDurationFrames = null;
      row.note = note ?? row.note;
      return { ok: true, row };
    },
  };
}

export function filterReviewCandidates(candidates, {
  status = null,
  bucket = null,
  unreviewedOnly = false,
  problemOnly = false,
  query = "",
  focusOnly = false,
} = {}) {
  const q = String(query ?? "").trim();
  return (candidates ?? []).filter((row) => {
    if (focusOnly && !row.focus) return false;
    if (unreviewedOnly && row.status !== REVIEW_STATUS.UNREVIEWED) return false;
    if (status && row.status !== status) return false;
    if (bucket && row.bucket !== bucket) return false;
    if (problemOnly) {
      const problem = row.knownFalsePositive
        || row.bucket === REVIEW_BUCKET.OCR_UNREAD
        || row.cancelSuspect
        || row.bucket === REVIEW_BUCKET.ORPHAN
        || !row.proposedNormalized;
      if (!problem) return false;
    }
    if (q && !String(row.cutNumber).includes(q) && row.id !== q) return false;
    return true;
  });
}

export function summarizeReviewStore(candidates) {
  const list = candidates ?? [];
  const byStatus = Object.fromEntries(Object.values(REVIEW_STATUS).map((s) => [s, 0]));
  const byBucket = Object.fromEntries(Object.values(REVIEW_BUCKET).map((b) => [b, 0]));
  for (const row of list) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    byBucket[row.bucket] = (byBucket[row.bucket] ?? 0) + 1;
  }
  const finalized = list.filter((r) => isFinalReviewStatus(r.status));
  return {
    total: list.length,
    byStatus,
    byBucket,
    finalized: finalized.length,
    uncertain: list.filter((r) => isPendingReviewStatus(r.status)).length,
    fps: FRAMES_PER_SECOND,
  };
}

/**
 * Score a reviewed set against visual GT. Research only — GT is never product truth.
 */
export function scoreReviewAgainstGroundTruth(candidates, gtById = new Map()) {
  let compared = 0;
  let match = 0;
  let mismatch = 0;
  let unresolved = 0;
  const misses = [];
  for (const row of candidates ?? []) {
    const gt = gtById.get(row.id) ?? row.groundTruthRaw;
    if (!gt) continue;
    compared += 1;
    if (!isFinalReviewStatus(row.status) || row.confirmedDurationFrames == null) {
      unresolved += 1;
      misses.push({ id: row.id, cutNumber: row.cutNumber, reason: "unresolved", gt });
      continue;
    }
    const want = interpretTimeOcrText(gt);
    if (!want.ok) continue;
    if (row.confirmedDurationFrames === want.durationFrames) match += 1;
    else {
      mismatch += 1;
      misses.push({
        id: row.id,
        cutNumber: row.cutNumber,
        reason: "mismatch",
        gt,
        got: row.confirmedNormalized,
      });
    }
  }
  return { compared, match, mismatch, unresolved, misses };
}

export function estimateReviewMinutes({
  candidateCount,
  secondsPerConfirm = 4,
  secondsPerCorrect = 12,
  secondsPerUnread = 15,
  correctShare = 0.06,
  unreadShare = 0.02,
} = {}) {
  const n = Math.max(0, candidateCount | 0);
  const corrects = Math.round(n * correctShare);
  const unread = Math.round(n * unreadShare);
  const confirms = Math.max(0, n - corrects - unread);
  const totalSeconds = confirms * secondsPerConfirm + corrects * secondsPerCorrect + unread * secondsPerUnread;
  return {
    candidateCount: n,
    totalSeconds,
    totalMinutes: Math.round((totalSeconds / 60) * 10) / 10,
    assumes: { secondsPerConfirm, secondsPerCorrect, secondsPerUnread, correctShare, unreadShare },
  };
}
