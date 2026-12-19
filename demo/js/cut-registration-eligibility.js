// Registration gate in front of planPlaybackRegistration.
//
// R7-D strict range, mapped onto product groups without the research script:
// a range is recognized only when the group already carries a closed single-row
// decision. This module does not detect marks, measure the 40px gap, or read OCR.
// A read number never confirms the range. Sequence numbers and the 72-frame
// fallback stay estimated and are not registration cuts.

import { sourceDraftIdOf } from "./panel-store.js?v=panel-link-002";

const START_EVIDENCE = new Set(["visual-start-candidate", "recognized-start"]);
const CLOSED_ENDS = new Set(["next-start", "next-start-same-page", "next-page-starts"]);
const ESTIMATED_NUMBER_STATES = new Set(["both", "previous", "next"]);

function draftIdsOf(group) {
  const ids = [];
  for (const rawId of group?.draftIds ?? []) {
    const id = String(rawId ?? "").trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function positiveInteger(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return null;
  const integer = Number(text);
  if (!Number.isSafeInteger(integer) || integer < 1) return null;
  if (String(integer) !== text) return null;
  return integer;
}

function classifyRange(group, draftIds) {
  if (group?.rangeState === "contradiction") {
    return { origin: "unresolved", reason: "矛盾があるため登録しない" };
  }
  if (draftIds.length === 0) {
    return { origin: "unresolved", reason: "PanelのないCutは登録しない" };
  }
  if (Number.isInteger(group?.contentRowCount) && group.contentRowCount > 1) {
    return { origin: "unresolved", reason: "複数行のため範囲を確定しない" };
  }
  if (draftIds.length > 1) {
    return {
      origin: "unresolved",
      reason: group?.contentRowCount === 1 ? "仮Frameの対応が曖昧" : "複数行のため範囲を確定しない",
    };
  }
  const closed = group?.rangeState === "confirmed"
    && group?.autoCandidate === true
    && CLOSED_ENDS.has(group?.endEvidence)
    && START_EVIDENCE.has(group?.startEvidence);
  if (closed) return { origin: "recognized", reason: null };
  if (group?.rangeState === "confirmed" && group?.autoCandidate === false && draftIds.length === 1) {
    return { origin: "unresolved", reason: "余白前の差が40px以上のため自動Panelにしない" };
  }
  if (group?.endEvidence === "page-end") {
    return { origin: "unresolved", reason: "ページ末尾だけでは終了にしない" };
  }
  if (group?.boundary === "estimated" || group?.boundary === "user" || START_EVIDENCE.has(group?.startEvidence)) {
    return { origin: "estimated", reason: "終了が次の開始で閉じていない" };
  }
  return { origin: "unresolved", reason: "範囲が未確定" };
}

function classifyNumber(group) {
  const explicit = group?.numberOrigin === "recognized" || group?.numberState === "recognized";
  const raw = group?.recognizedNumber ?? group?.number ?? (explicit ? group?.playbackNumber : null);
  if (explicit) {
    const integer = positiveInteger(raw);
    if (integer == null) return { origin: "unresolved", text: null, reason: "番号が整数として読めない" };
    return { origin: "recognized", text: String(integer), reason: null };
  }
  if (ESTIMATED_NUMBER_STATES.has(group?.numberState) || group?.numberOrigin === "provisional" || group?.numberOrigin === "analysis") {
    return { origin: "estimated", text: null, reason: "連番予測は登録しない" };
  }
  return { origin: "unresolved", text: null, reason: "番号が未確定" };
}

function classifyDuration(group, count) {
  const recognized = group?.durationState === "recognized" || group?.durationOrigin === "recognized";
  const frames = Number.isInteger(group?.recognizedDurationFrames)
    ? group.recognizedDurationFrames
    : (recognized && Number.isInteger(group?.durationFrames) ? group.durationFrames : null);
  if (recognized && frames != null && frames >= Math.max(1, count || 1)) {
    return { origin: "recognized", frames, reason: null };
  }
  if (group?.durationState === "fallback" || group?.durationOrigin === "fallback") {
    return { origin: "estimated", frames: null, reason: "仮尺は登録しない" };
  }
  return { origin: "unresolved", frames: null, reason: "尺が未確定" };
}

export function classifyRegistration(group) {
  const draftIds = draftIdsOf(group);
  const range = classifyRange(group, draftIds);
  const number = classifyNumber(group);
  const duration = classifyDuration(group, draftIds.length);
  const link = draftIds.length === 1 ? sourceDraftIdOf(draftIds[0]) : null;
  const reasons = [range, number, duration]
    .map((item) => (item.origin === "recognized" ? null : item.reason))
    .filter(Boolean);
  if (range.origin === "recognized" && number.origin === "recognized" && duration.origin === "recognized" && !link) {
    reasons.push("仮FrameのIDを登録先に残せない");
  }
  const registrable = reasons.length === 0;
  return {
    draftIds,
    range,
    number,
    duration,
    registrable,
    reasons,
  };
}

export function selectRegistrableCuts(groups) {
  const assessed = (groups ?? []).map((group) => classifyRegistration(group));
  const seen = new Set();
  for (const item of assessed) {
    if (!item.registrable) continue;
    if (item.draftIds.some((id) => seen.has(id))) {
      item.registrable = false;
      item.reasons.push("同じ仮Frameが複数のCutに入っています。");
      continue;
    }
    item.draftIds.forEach((id) => seen.add(id));
  }
  const registrable = assessed.filter((item) => item.registrable).map((item) => ({
    playbackNumber: item.number.text,
    draftIds: item.draftIds.slice(),
    durationFrames: item.duration.frames,
    provisional: false,
    numberOrigin: "recognized",
    durationOrigin: "recognized",
  }));
  return { assessed, registrable };
}

export function prepareEligibleRegistration(groups) {
  const decision = selectRegistrableCuts(groups);
  if (decision.registrable.length === 0) {
    return {
      ok: false,
      empty: true,
      registrable: [],
      assessed: decision.assessed,
      message: "登録できるCutがありません。",
    };
  }
  return {
    ok: true,
    empty: false,
    registrable: decision.registrable,
    assessed: decision.assessed,
    message: null,
  };
}
