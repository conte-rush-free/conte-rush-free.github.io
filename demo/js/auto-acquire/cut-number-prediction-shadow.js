/**
 * Research shadow 150.236: assign Cut numbers onto already-acquired starts.
 * Does not re-judge starts, membership, duration, PHASE3, persist, or Rush.
 * Reuses P2 slot rules from cut-groups.js (fillBetween / one-sided / branch).
 */

import { assignCutGroupValues } from "../cut-groups.js?v=phase3-cut-003";

export const NUMBER_STATES = Object.freeze({
  recognized: "recognized",
  predicted: "predicted",
  temporary: "temporary",
  unknown: "unknown",
});

export const TEMPORARY_SCHEMES = Object.freeze({
  evidenceKey: "evidence-key",
  paddedToken: "padded-token",
  integerPlayback: "integer-playback",
});

function padIndex(index) {
  return `t:${String(index + 1).padStart(4, "0")}`;
}

function isIdentifiedBank(cut) {
  return cut?.bankIdentity === "bank" || cut?.bankIdentity === "identified-bank";
}

function isUnresolvedBank(cut) {
  return cut?.bankIdentity === "unknown" && cut?.startKind === "provisional-plan-c";
}

function readInteger(read) {
  if (read?.integer == null) return null;
  const text = String(read.integer).trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 1) return null;
  return value;
}

function mapState(slot) {
  if (slot.numberState === "recognized") return NUMBER_STATES.recognized;
  if (slot.numberState === "both") return NUMBER_STATES.predicted;
  if (slot.numberState === "unresolved" || slot.numberState === "duplicate" || slot.numberState === "branch") {
    return NUMBER_STATES.unknown;
  }
  return NUMBER_STATES.temporary;
}

export function temporaryDisplay(cut, index, scheme = TEMPORARY_SCHEMES.paddedToken) {
  if (scheme === TEMPORARY_SCHEMES.integerPlayback) return String(index + 1);
  if (scheme === TEMPORARY_SCHEMES.evidenceKey) return `要確認:${cut.key}`;
  return padIndex(index);
}

export function assignNumbersToPhysicalCuts(cuts = [], {
  reads = [],
  temporaryScheme = TEMPORARY_SCHEMES.paddedToken,
} = {}) {
  const groups = cuts.map((cut, index) => {
    const bankHold = isIdentifiedBank(cut);
    const integer = bankHold ? null : readInteger(reads[index]);
    return {
      id: cut.key,
      boundary: bankHold ? "unresolved" : "user",
      number: integer != null ? String(integer) : (bankHold ? null : (reads[index]?.raw ?? null)),
      draftIds: [`shadow-draft-${index + 1}`],
      documentOrder: index,
    };
  });
  const assigned = assignCutGroupValues(groups);
  const usedIntegers = new Set();
  const rows = assigned.map((slot, index) => {
    const cut = cuts[index];
    const state = mapState(slot);
    const recognized = state === NUMBER_STATES.recognized ? slot.recognizedNumber : null;
    const predicted = state === NUMBER_STATES.predicted ? String(slot.predicted) : null;
    if (recognized) usedIntegers.add(Number(recognized));
    if (predicted) usedIntegers.add(Number(predicted));
    let display = recognized ?? predicted ?? temporaryDisplay(cut, index, temporaryScheme);
    if (state === NUMBER_STATES.unknown && slot.recognizedNumber && slot.numberState === "branch") {
      display = String(slot.recognizedNumber);
    }
    if (state === NUMBER_STATES.temporary && /^\d+$/.test(display) && temporaryScheme !== TEMPORARY_SCHEMES.integerPlayback) {
      display = padIndex(index);
    }
    return {
      key: cut.key,
      pageNumber: cut.pageNumber,
      startKind: cut.startKind,
      bankIdentity: cut.bankIdentity ?? null,
      documentOrder: index,
      state,
      display,
      evidenceNumber: recognized ?? predicted ?? null,
      numberState: slot.numberState,
      numberReason: slot.numberReason,
      integerPlayback: slot.playback ?? null,
      panelIdsUnchanged: true,
    };
  });
  const collision = rows.filter((row) => /^\d+$/.test(row.display)).reduce((count, row, _, list) => {
    const dup = list.filter((other) => other.display === row.display).length > 1;
    return count + (dup ? 1 : 0);
  }, 0);
  return {
    rows,
    counts: {
      recognized: rows.filter((row) => row.state === NUMBER_STATES.recognized).length,
      predicted: rows.filter((row) => row.state === NUMBER_STATES.predicted).length,
      temporary: rows.filter((row) => row.state === NUMBER_STATES.temporary).length,
      unknown: rows.filter((row) => row.state === NUMBER_STATES.unknown).length,
      bankHeld: rows.filter((row) => isIdentifiedBank(row) || isUnresolvedBank(row)).length,
      integerDisplayCollision: collision / 2,
    },
    usedIntegers: [...usedIntegers].sort((a, b) => a - b),
    durationUntouched: true,
  };
}

export function replaceDisplayNumber(row, nextDisplay) {
  return {
    ...row,
    display: String(nextDisplay ?? "").trim(),
    panelIdsUnchanged: true,
  };
}

export function parseStartRow(key) {
  const text = String(key ?? "");
  const shared = /^sf-(\d+)-r(\d+)$/.exec(text);
  if (shared) return { pageNumber: Number(shared[1]), startRow: Number(shared[2]), kind: "sf" };
  const prov = /^prov-(\d+)-r(\d+)$/.exec(text);
  if (prov) return { pageNumber: Number(prov[1]), startRow: Number(prov[2]), kind: "prov" };
  const local = /^(\d+):(\d+)$/.exec(text);
  if (local) return { pageNumber: Number(local[1]), startRow: Number(local[2]), kind: "local" };
  const sr = /^(\d+):sr(\d+)$/.exec(text);
  if (sr) return { pageNumber: Number(sr[1]), startRow: null, kind: "sr", srIndex: Number(sr[2]) };
  return { pageNumber: null, startRow: null, kind: "other" };
}

export function scoreNumberAssignmentAgainstGt(rows, gtStarts, { useGtAsInput = false } = {}) {
  if (useGtAsInput) {
    return { ok: false, message: "GTを番号生成条件に使わない" };
  }
  const byPageRow = new Map();
  for (const start of gtStarts ?? []) {
    if (!Number.isInteger(start.page) || !Number.isInteger(start.start_row) || !Number.isInteger(start.cut_number)) continue;
    byPageRow.set(`${start.page}:${start.start_row}`, start.cut_number);
  }
  let matchedStarts = 0;
  let displayEqualsGt = 0;
  let recognizedEqualsGt = 0;
  let predictedEqualsGt = 0;
  let unmatchedStarts = 0;
  const pairs = [];
  for (const row of rows ?? []) {
    const parsed = parseStartRow(row.key);
    if (parsed.startRow == null) {
      unmatchedStarts += 1;
      continue;
    }
    const gtNumber = byPageRow.get(`${row.pageNumber}:${parsed.startRow}`);
    if (gtNumber == null) {
      unmatchedStarts += 1;
      continue;
    }
    matchedStarts += 1;
    const displayInt = /^\d+$/.test(row.display) ? Number(row.display) : null;
    if (displayInt === gtNumber) displayEqualsGt += 1;
    if (row.state === "recognized" && Number(row.evidenceNumber) === gtNumber) recognizedEqualsGt += 1;
    if (row.state === "predicted" && Number(row.evidenceNumber) === gtNumber) predictedEqualsGt += 1;
    pairs.push({ key: row.key, state: row.state, display: row.display, gtNumber });
  }
  return {
    ok: true,
    gtStartN: byPageRow.size,
    matchedStarts,
    unmatchedStarts,
    displayEqualsGt,
    recognizedEqualsGt,
    predictedEqualsGt,
    pairs,
  };
}
