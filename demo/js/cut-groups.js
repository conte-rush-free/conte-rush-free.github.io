// In-memory Cut membership for provisional Frames.
// P1 does not read CUT/TIME text and does not join neighbors by guess.
// P2 adds number prediction and duration fallback without writing stores.
// P2-R1 keeps unresolved boundaries and adds a separate playback fallback.

import { parseDurationInput } from "./duration.js?v=fw-1";

export const UNRESOLVED_REASON = "境界・番号・尺は未取得";
export const FALLBACK_DURATION_FRAMES = 72;

const POSITIVE_INTEGER = /^\d+$/;

function draftId(draft) {
  const id = String(draft?.id ?? "").trim();
  return id || null;
}

export function draftsInDocumentOrder(drafts) {
  return [...(drafts ?? [])]
    .filter((draft) => draftId(draft))
    .sort((left, right) => {
      const page = (left.pageNumber ?? 0) - (right.pageNumber ?? 0);
      if (page !== 0) return page;
      const y = (left.y ?? 0) - (right.y ?? 0);
      if (y !== 0) return y;
      return String(left.id).localeCompare(String(right.id));
    });
}

function draftRecord(draft, order) {
  return {
    id: draft.id,
    pageNumber: draft.pageNumber,
    order,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
    source: draft.source ?? null,
  };
}

function makeGroup(drafts, spec) {
  const pageNumbers = [];
  for (const draft of drafts) {
    if (!pageNumbers.includes(draft.pageNumber)) pageNumbers.push(draft.pageNumber);
  }
  const boundary = spec?.boundary === "estimated" || spec?.boundary === "user"
    ? spec.boundary
    : "unresolved";
  const group = {
    id: "",
    pageNumbers,
    draftIds: drafts.map((draft) => draft.id),
    documentOrder: drafts[0]?.order ?? 0,
    boundary,
    number: spec?.number ?? null,
    duration: spec?.duration ?? null,
    durations: Array.isArray(spec?.durations) ? spec.durations.slice() : null,
    startEvidence: spec?.startEvidence ?? null,
    reason: boundary === "unresolved" ? (spec?.reason || UNRESOLVED_REASON) : (spec?.reason ?? null),
    drafts,
  };
  if (spec && Object.prototype.hasOwnProperty.call(spec, "rangeState")) {
    group.rangeState = spec.rangeState;
  }
  if (spec && Object.prototype.hasOwnProperty.call(spec, "autoCandidate")) {
    group.autoCandidate = spec.autoCandidate === true;
  }
  if (spec && Object.prototype.hasOwnProperty.call(spec, "endEvidence")) {
    group.endEvidence = spec.endEvidence;
  }
  if (spec && Object.prototype.hasOwnProperty.call(spec, "contentRowCount")) {
    group.contentRowCount = spec.contentRowCount;
  }
  if (spec && Object.prototype.hasOwnProperty.call(spec, "rawGap")) {
    group.rawGap = spec.rawGap;
  }
  return group;
}

function playbackIsProvisional(group) {
  if (group?.startEvidence === "recognized-start") return false;
  if (group?.startEvidence) return true;
  return group?.boundary !== "estimated" && group?.boundary !== "user";
}

export function buildCutGroups(drafts, boundaryAssignments = null) {
  const ordered = draftsInDocumentOrder(drafts);
  const byId = new Map();
  ordered.forEach((draft, order) => {
    if (!byId.has(draft.id)) byId.set(draft.id, draftRecord(draft, order));
  });
  const used = new Set();
  const ignoredDuplicateDraftIds = [];
  const pending = [];

  for (const spec of boundaryAssignments ?? []) {
    const members = [];
    for (const rawId of spec?.draftIds ?? []) {
      const id = String(rawId ?? "").trim();
      if (!id || !byId.has(id)) continue;
      if (used.has(id)) {
        ignoredDuplicateDraftIds.push(id);
        continue;
      }
      used.add(id);
      members.push(byId.get(id));
    }
    if (members.length === 0) continue;
    members.sort((left, right) => left.order - right.order);
    pending.push(makeGroup(members, spec));
  }

  for (const draft of ordered) {
    if (used.has(draft.id)) continue;
    used.add(draft.id);
    pending.push(makeGroup([byId.get(draft.id)], { boundary: "unresolved" }));
  }

  pending.sort((left, right) => left.documentOrder - right.documentOrder || left.draftIds[0].localeCompare(right.draftIds[0]));
  const groups = assignCutGroupValues(
    pending.map((group, index) => ({ ...group, id: `group-${index + 1}` })),
  );
  return {
    groups,
    playbackCuts: buildPlaybackCuts(groups),
    draftCount: ordered.length,
    ignoredDuplicateDraftIds,
  };
}

function recognizedNumberText(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}

function positiveInteger(text) {
  if (!POSITIVE_INTEGER.test(text ?? "")) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 1) return null;
  return value;
}

function panelCount(group) {
  const count = group.draftIds?.length || group.drafts?.length || 0;
  return count > 0 ? count : 1;
}

function durationCandidateList(group) {
  if (Array.isArray(group.durations)) return group.durations.map((item) => String(item));
  if (Array.isArray(group.duration)) return group.duration.map((item) => String(item));
  if (group.duration == null || String(group.duration).trim() === "") return [];
  return [String(group.duration)];
}

function assignDuration(group) {
  const candidates = durationCandidateList(group);
  const count = panelCount(group);
  const fallbackDurationFrames = Math.max(FALLBACK_DURATION_FRAMES, count);
  let recognizedDurationText = null;
  let recognizedDurationFrames = null;
  let durationState = "fallback";
  let durationReason = null;

  if (candidates.length > 1) {
    durationReason = "尺候補が複数ある";
  } else if (candidates.length === 1) {
    const parsed = parseDurationInput(candidates[0]);
    if (!parsed.ok) {
      durationReason = "尺の形式が不正";
    } else if (parsed.durationFrames < count) {
      durationReason = "尺がPanel数より短い";
    } else {
      recognizedDurationText = candidates[0];
      recognizedDurationFrames = parsed.durationFrames;
      durationState = "recognized";
    }
  }

  return {
    durationCandidates: candidates,
    recognizedDurationText,
    recognizedDurationFrames,
    fallbackDurationFrames,
    playbackDurationFrames: durationState === "recognized"
      ? recognizedDurationFrames
      : fallbackDurationFrames,
    durationState,
    durationReason,
  };
}

function prepareNumberSlots(groups) {
  const seen = new Set();
  return groups.map((group) => {
    const resolved = group.boundary === "estimated" || group.boundary === "user";
    const recognizedNumber = recognizedNumberText(group.number);
    const integerValue = positiveInteger(recognizedNumber);
    let role = "open";
    if (!resolved) role = "unresolved";
    else if (integerValue == null && recognizedNumber) role = "branch";
    else if (integerValue != null && seen.has(integerValue)) role = "duplicate";
    else if (integerValue != null) {
      role = "anchor";
      seen.add(integerValue);
    }
    return {
      ...group,
      recognizedNumber,
      integerValue,
      role,
      predicted: null,
      playback: null,
      numberState: role === "unresolved" ? "unresolved" : role === "anchor" ? "recognized" : role,
      numberReason: role === "unresolved" ? "境界が未確定のため連番予測しない" : null,
      numberConflict: role === "duplicate",
    };
  });
}

function openIndexes(slots, start, end) {
  const indexes = [];
  for (let index = start; index < end; index += 1) {
    if (slots[index].role === "open") indexes.push(index);
  }
  return indexes;
}

function intervalIsOpenOnly(slots, start, end) {
  for (let index = start; index < end; index += 1) {
    if (slots[index].role !== "open") return false;
  }
  return true;
}

function assignPredictions(slots) {
  const anchors = [];
  slots.forEach((slot, index) => {
    if (slot.role === "anchor") anchors.push(index);
  });
  if (anchors.length === 0) {
    for (const slot of slots) {
      if (slot.role === "open") {
        slot.numberState = "none";
        slot.numberReason = "認識番号が無い";
      } else if (slot.role === "branch") {
        slot.numberReason = "枝番は連番の足し引きに使わない";
      } else if (slot.role === "duplicate") {
        slot.numberReason = "番号が重複している";
      }
    }
    return;
  }

  fillBackward(slots, 0, anchors[0]);
  for (let pair = 0; pair < anchors.length - 1; pair += 1) {
    fillBetween(slots, anchors[pair], anchors[pair + 1]);
  }
  fillForward(slots, anchors[anchors.length - 1], slots.length);
  for (const slot of slots) {
    if (slot.role === "branch") slot.numberReason = "枝番は連番の足し引きに使わない";
    if (slot.role === "duplicate") slot.numberReason = "番号が重複している";
  }
}

function fillBackward(slots, start, anchorIndex) {
  const anchor = slots[anchorIndex];
  if (!anchor) return;
  const opens = openIndexes(slots, start, anchorIndex);
  let value = anchor.integerValue - 1;
  for (let cursor = opens.length - 1; cursor >= 0; cursor -= 1) {
    const slot = slots[opens[cursor]];
    if (value < 1) {
      slot.numberState = "next";
      slot.numberReason = "後方の番号以下には予測できない";
      continue;
    }
    slot.predicted = value;
    slot.numberState = "next";
    slot.numberReason = "後方の番号から予測";
    value -= 1;
  }
}

function fillForward(slots, anchorIndex, end) {
  const anchor = slots[anchorIndex];
  let value = anchor.integerValue + 1;
  for (const index of openIndexes(slots, anchorIndex + 1, end)) {
    const slot = slots[index];
    slot.predicted = value;
    slot.numberState = "previous";
    slot.numberReason = "前方の番号から予測";
    value += 1;
  }
}

function fillBetween(slots, leftIndex, rightIndex) {
  const left = slots[leftIndex];
  const right = slots[rightIndex];
  const expected = right.integerValue - left.integerValue - 1;
  const opens = openIndexes(slots, leftIndex + 1, rightIndex);
  const clean = expected >= 0
    && opens.length === expected
    && intervalIsOpenOnly(slots, leftIndex + 1, rightIndex);
  if (!clean) {
    for (const index of opens) {
      slots[index].numberState = "gap-mismatch";
      slots[index].numberReason = "欠番または個数が一致しない";
    }
    return;
  }
  let value = left.integerValue + 1;
  for (const index of opens) {
    slots[index].predicted = value;
    slots[index].numberState = "both";
    slots[index].numberReason = "前後の番号から一意に予測";
    value += 1;
  }
}

function reservedIntegers(values) {
  const used = new Set();
  for (const value of values ?? []) {
    const integerValue = positiveInteger(recognizedNumberText(value));
    if (integerValue != null) used.add(integerValue);
  }
  return used;
}

function assignPlayback(slots, reserved) {
  const used = reservedIntegers(reserved);
  let last = 0;
  for (const slot of slots) {
    if (slot.role === "unresolved") continue;
    const preferred = slot.numberState === "recognized" || slot.numberState === "both"
      ? (slot.numberState === "recognized" ? slot.integerValue : slot.predicted)
      : null;
    let natural = last + 1;
    while (used.has(natural)) natural += 1;
    let chosen = natural;
    if (preferred != null && preferred > last && !used.has(preferred)) chosen = preferred;
    if (slot.role === "duplicate") slot.numberConflict = true;
    if (preferred != null && chosen !== preferred) slot.numberConflict = true;
    if (preferred == null && chosen !== last + 1) slot.numberConflict = true;
    slot.playback = String(chosen);
    used.add(chosen);
    last = chosen;
  }
}

export function assignCutGroupValues(groups, { reservedCutNumbers = [] } = {}) {
  const slots = prepareNumberSlots(groups ?? []);
  assignPredictions(slots);
  assignPlayback(slots, reservedCutNumbers);
  return slots.map((slot) => {
    const duration = assignDuration(slot);
    const {
      role: _role,
      integerValue: _integerValue,
      ...group
    } = slot;
    return { ...group, ...duration };
  });
}

export function buildPlaybackCuts(groups, { reservedCutNumbers = [] } = {}) {
  const usedNumbers = reservedIntegers(reservedCutNumbers);
  const usedDrafts = new Set();
  const cuts = [];
  let last = 0;

  for (const group of groups ?? []) {
    const draftIds = [];
    for (const rawId of group?.draftIds ?? []) {
      const id = String(rawId ?? "").trim();
      if (!id || usedDrafts.has(id)) continue;
      usedDrafts.add(id);
      draftIds.push(id);
    }
    if (draftIds.length === 0) continue;

    const preferred = positiveInteger(group.playback);
    let natural = last + 1;
    while (usedNumbers.has(natural)) natural += 1;
    let chosen = natural;
    let numberOrigin = "provisional";
    if (preferred != null && preferred > last && !usedNumbers.has(preferred)) {
      chosen = preferred;
      numberOrigin = "analysis";
    }
    usedNumbers.add(chosen);
    last = chosen;

    const count = draftIds.length;
    const durationFrames = Number.isInteger(group.playbackDurationFrames) && group.playbackDurationFrames >= count
      ? group.playbackDurationFrames
      : Math.max(FALLBACK_DURATION_FRAMES, count);
    cuts.push({
      id: `playback-${cuts.length + 1}`,
      groupId: group.id ?? null,
      draftIds,
      documentOrder: group.documentOrder ?? cuts.length,
      boundary: group.boundary ?? "unresolved",
      provisional: playbackIsProvisional(group),
      playbackNumber: String(chosen),
      numberOrigin,
      durationFrames,
      durationOrigin: group.durationState === "recognized" ? "recognized" : "fallback",
    });
  }

  return cuts;
}

export function formatCutGroupSummary(result) {
  const groups = result?.groups ?? [];
  const unresolved = groups.filter((group) => group.boundary === "unresolved").length;
  const duplicates = result?.ignoredDuplicateDraftIds?.length ?? 0;
  return `開発用 Cutグループ ${groups.length}件 / 未解決 ${unresolved} / 重複 ${duplicates}`;
}

export function formatCutGroupLines(result) {
  return (result?.groups ?? []).map((group) => {
    const members = group.drafts
      .map((draft) => `${draft.order} ${draft.id} p${draft.pageNumber}`)
      .join(" / ");
    const evidence = group.startEvidence ? ` ${group.startEvidence}` : "";
    return `${group.id} ${group.boundary}${evidence} ${members}`;
  });
}

export function createCutGroupSession() {
  let assignments = null;
  let current = buildCutGroups([]);
  return {
    current() {
      return current;
    },
    replaceDrafts(drafts, { keepAssignments = false } = {}) {
      if (!keepAssignments) assignments = null;
      current = buildCutGroups(drafts, assignments);
      return current;
    },
    setBoundaryAssignments(drafts, nextAssignments) {
      assignments = Array.isArray(nextAssignments) ? nextAssignments : null;
      current = buildCutGroups(drafts, assignments);
      return current;
    },
  };
}
