// Research playback selection. This does not relax official registration.
// OCR values and manual duration supplements stay labeled apart.

import { compareCutNumbers } from "./cut-order.js";
import { commitPlaybackRegistration, planPlaybackRegistration } from "./playback-registration.js?v=step1b-3";

export const WEB_DURATION_NOTE = "Webには尺の認識器がない";

function keyOf(pageNumber, rowNumber) {
  return `${pageNumber}:${rowNumber}`;
}

function groupedReads(reads) {
  const groups = new Map();
  for (const read of reads ?? []) {
    const key = keyOf(read?.pageNumber, read?.rowNumber);
    const list = groups.get(key) ?? [];
    list.push(read);
    groups.set(key, list);
  }
  return groups;
}

function numberOf(groups, pageNumber, rowNumber) {
  const matches = groups.get(keyOf(pageNumber, rowNumber)) ?? [];
  if (matches.length === 0) {
    return { raw: null, integer: null, kind: "unread", status: "未読", confidence: null };
  }
  if (matches.length > 1) {
    return { raw: null, integer: null, kind: "failed", status: "番号が複数", confidence: null };
  }
  return matches[0];
}

function durationOcrOf(groups, pageNumber, rowNumber) {
  const matches = groups.get(keyOf(pageNumber, rowNumber)) ?? [];
  if (matches.length !== 1) {
    return { raw: null, frames: null, origin: "unread", note: WEB_DURATION_NOTE };
  }
  const match = matches[0];
  if (match?.origin === "ocr" && Number.isInteger(match.frames) && match.frames >= 1) {
    return { raw: match.raw ?? null, frames: match.frames, origin: "ocr", note: null };
  }
  return { raw: match?.raw ?? null, frames: null, origin: "unread", note: match?.note ?? WEB_DURATION_NOTE };
}

function usedDuration(ocr, manualFrames) {
  if (ocr.origin === "ocr") return ocr;
  if (Number.isInteger(manualFrames) && manualFrames >= 1) {
    return { raw: null, frames: manualFrames, origin: "manual", note: "研究用の手動補完" };
  }
  return { raw: ocr.raw, frames: null, origin: "unread", note: ocr.note };
}

export function buildResearchReview({ rows, numberReads, durationReads, manualFrames } = {}) {
  const numbers = groupedReads(numberReads);
  const durations = groupedReads(durationReads);
  const review = [];
  for (const row of rows ?? []) {
    const number = numberOf(numbers, row.pageNumber, row.rowNumber);
    const ocrDuration = durationOcrOf(durations, row.pageNumber, row.rowNumber);
    const duration = usedDuration(ocrDuration, manualFrames);
    const holds = [];
    if (!row.rangeCandidate || !row.draftId) holds.push("範囲確定候補ではない");
    if (number.status === "番号が複数") holds.push("番号が複数");
    else if (number.kind !== "integer" || number.integer == null) holds.push(number.status === "ok" ? "番号が整数ではない" : `番号${number.status}`);
    if (duration.origin === "unread") holds.push("尺が未読");
    review.push({
      pageNumber: row.pageNumber,
      rowNumber: row.rowNumber,
      draftId: row.draftId ?? null,
      rangeCandidate: row.rangeCandidate === true,
      numberRaw: number.raw ?? null,
      numberInteger: number.kind === "integer" ? number.integer : null,
      numberStatus: number.status,
      numberConfidence: number.confidence ?? null,
      durationRaw: ocrDuration.raw,
      durationOrigin: duration.origin,
      durationFrames: duration.frames,
      durationNote: duration.note,
      selected: holds.length === 0,
      holds,
    });
  }
  const ready = review.filter((item) => item.selected);
  const duplicates = new Set();
  const counts = new Map();
  for (const item of ready) {
    const cutNumber = String(item.numberInteger);
    counts.set(cutNumber, (counts.get(cutNumber) ?? 0) + 1);
  }
  for (const [cutNumber, count] of counts) {
    if (count > 1) duplicates.add(cutNumber);
  }
  const held = review.filter((item) => !item.selected).map((item) => ({ ...item, hold: item.holds.join(" / ") }));
  const ordered = [];
  let previous = null;
  for (const item of ready) {
    const cutNumber = String(item.numberInteger);
    if (duplicates.has(cutNumber)) {
      held.push({ ...item, selected: false, hold: "Cut番号が重複" });
      continue;
    }
    if (previous != null && compareCutNumbers(cutNumber, previous) <= 0) {
      held.push({ ...item, selected: false, hold: "番号順が文書順と一致しない" });
      continue;
    }
    ordered.push({
      ...item,
      cutNumber,
      numberOrigin: "ocr",
    });
    previous = cutNumber;
  }
  return {
    rows: review,
    playable: ordered,
    held,
  };
}

export function formatResearchPreviewLines(review) {
  const heldByKey = new Map((review?.held ?? []).map((item) => [keyOf(item.pageNumber, item.rowNumber), item.hold]));
  return (review?.rows ?? []).map((row) => {
    const number = row.numberRaw == null ? `番号${row.numberStatus}` : `番号OCR「${row.numberRaw}」`;
    const integer = row.numberInteger == null ? "整数なし" : `整数${row.numberInteger}`;
    const duration = row.durationOrigin === "ocr"
      ? `尺OCR${row.durationFrames}`
      : row.durationOrigin === "manual"
        ? `尺OCR未読 / 補完${row.durationFrames}（手動）`
        : "尺OCR未読 / 補完なし";
    const play = heldByKey.get(keyOf(row.pageNumber, row.rowNumber));
    const decision = play ? `再生しない: ${play}` : "研究用再生";
    return `p${row.pageNumber} r${row.rowNumber} ${row.draftId ?? "draftなし"} ${number} ${integer} ${duration} ${decision}`;
  });
}

export function sanitizeResearchTrace(trace) {
  if (!Array.isArray(trace)) return [];
  const rows = [];
  for (const item of trace) {
    if (!item || typeof item.cutId !== "string" || !item.cutId) continue;
    if (!Number.isInteger(item.pageNumber) || item.pageNumber < 1) continue;
    if (!Number.isInteger(item.rowNumber) || item.rowNumber < 1) continue;
    if (!Number.isInteger(item.durationFrames) || item.durationFrames < 1) continue;
    if (item.numberOrigin !== "ocr") continue;
    if (item.durationOrigin !== "ocr" && item.durationOrigin !== "manual") continue;
    rows.push({
      cutId: item.cutId,
      panelId: typeof item.panelId === "string" ? item.panelId : null,
      pageNumber: item.pageNumber,
      rowNumber: item.rowNumber,
      draftId: typeof item.draftId === "string" ? item.draftId : null,
      cutNumber: String(item.cutNumber ?? ""),
      numberOrigin: "ocr",
      numberRaw: item.numberRaw == null ? null : String(item.numberRaw),
      durationFrames: item.durationFrames,
      durationOrigin: item.durationOrigin,
    });
  }
  return rows;
}

export function formatRegisteredTraceLines(trace) {
  return sanitizeResearchTrace(trace).map((item) => {
    const duration = item.durationOrigin === "manual"
      ? `尺補完${item.durationFrames}（手動）`
      : `尺OCR${item.durationFrames}`;
    const raw = item.numberRaw == null ? "番号OCR" : `番号OCR「${item.numberRaw}」`;
    return `登録済み p${item.pageNumber} r${item.rowNumber} ${item.draftId ?? "draftなし"} ${raw} 整数${item.cutNumber} ${duration}`;
  });
}

function rollbackProjectRegistration(stores, panelIds, cutIds) {
  for (const cutId of cutIds ?? []) stores?.timelineStore?.removeByCutId?.(cutId);
  for (const cutId of cutIds ?? []) stores?.cutStore?.remove?.(cutId);
  for (const panelId of panelIds ?? []) stores?.panelStore?.remove?.(panelId);
}

export function registerResearchIntoProject({
  playable,
  drafts,
  pageCount,
  pdfReady,
  stores,
  projectId,
  readProjectId,
} = {}) {
  if (!projectId) {
    return { ok: false, message: "登録先プロジェクトが確定していません。" };
  }
  if (typeof readProjectId === "function" && readProjectId() !== projectId) {
    return { ok: false, message: "登録先プロジェクトが変わったため、登録しません。" };
  }
  const existingPanels = stores?.panelStore?.listAll?.() ?? [];
  const existingCuts = stores?.cutStore?.listAll?.() ?? [];
  if (existingPanels.length > 0 || existingCuts.length > 0) {
    return { ok: false, message: "既存のPanelまたはCutがあるため、このプロジェクトには登録しません。" };
  }
  const committed = commitResearchPreview({ playable, drafts, pageCount, pdfReady, stores });
  if (!committed.ok) return committed;
  if (typeof readProjectId === "function" && readProjectId() !== projectId) {
    rollbackProjectRegistration(stores, committed.panelIds, committed.cutIds);
    return { ok: false, message: "登録先プロジェクトが変わったため、登録を取り消しました。" };
  }
  const trace = sanitizeResearchTrace(committed.records.map((record, index) => ({
    ...record,
    cutId: committed.cutIds[index],
    panelId: committed.panelIds[index],
  })));
  return {
    ok: true,
    message: null,
    projectId,
    panelIds: committed.panelIds,
    cutIds: committed.cutIds,
    records: committed.records,
    trace,
  };
}

export function commitResearchPreview({ playable, drafts, pageCount, pdfReady, stores } = {}) {
  const wanted = new Set((playable ?? []).map((item) => item.draftId));
  const plan = planPlaybackRegistration({
    playbackCuts: (playable ?? []).map((item) => ({
      playbackNumber: item.cutNumber,
      draftIds: [item.draftId],
      durationFrames: item.durationFrames,
    })),
    drafts: (drafts ?? []).filter((draft) => wanted.has(draft.id)),
    pageCount,
    pdfReady,
  });
  if (!plan.ok) return { ok: false, message: plan.message, records: playable ?? [] };
  const committed = commitPlaybackRegistration(plan, stores);
  if (!committed.ok) return { ok: false, message: committed.message, records: playable ?? [] };
  return {
    ok: true,
    message: null,
    panelIds: committed.panelIds,
    cutIds: committed.cutIds,
    records: (playable ?? []).map((item) => ({
      pageNumber: item.pageNumber,
      rowNumber: item.rowNumber,
      draftId: item.draftId,
      cutNumber: item.cutNumber,
      numberOrigin: "ocr",
      numberRaw: item.numberRaw,
      durationFrames: item.durationFrames,
      durationOrigin: item.durationOrigin,
    })),
  };
}
