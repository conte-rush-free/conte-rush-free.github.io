/**
 * Renumber only a sequence whose every Cut is numberOrigin "provisional".
 * Recognized, edited, OCR, and hand-entered numbers are left untouched.
 * Does not invent gaps. Does not read GT or OCR.
 *
 * Mixed-number insert uses compareCutNumbers. A new number is a positive
 * integer, or that integer plus one A–Z letter. No other branch form is invented.
 */

import { compareCutNumbers } from "./cut-order.js";

const BRANCH_CUT_NUMBER = /^(\d+)([A-Z])?$/;

export function isProvisionalSequence(cuts = []) {
  return (cuts ?? []).every((cut) => cut?.numberOrigin === "provisional");
}

export function renumberApplies(existingCuts = [], { handEdited = false } = {}) {
  if (handEdited) return false;
  return isProvisionalSequence(existingCuts);
}

export function orderForRegistration({ orderedExisting = [], created = null, beforeId = null } = {}) {
  const existing = [...orderedExisting];
  if (!created) return existing;
  if (!beforeId) return [...existing, created];
  const index = existing.findIndex((cut) => cut.id === beforeId);
  if (index < 0) return null;
  const next = [...existing];
  next.splice(index, 0, created);
  return next;
}

export function provisionalRenumberPlan(orderedCuts = []) {
  if (!isProvisionalSequence(orderedCuts)) {
    return { apply: false, reason: "mixed-number-origin", updates: [] };
  }
  const updates = orderedCuts.map((cut, index) => ({
    id: cut.id,
    cutNumber: String(index + 1),
  }));
  const numbers = updates.map((row) => row.cutNumber);
  if (new Set(numbers).size !== numbers.length) {
    return { apply: false, reason: "duplicate", updates: [] };
  }
  return { apply: true, reason: null, updates };
}

function parseBranchNumber(value) {
  const text = String(value ?? "").trim();
  const match = text.match(BRANCH_CUT_NUMBER);
  if (!match) return null;
  let numeric;
  try {
    numeric = BigInt(match[1]);
  } catch {
    return null;
  }
  if (numeric < 1n) return null;
  return { text, digits: match[1], letter: match[2] ?? "", numeric };
}

function predecessorNumber(selected) {
  if (selected.letter) {
    if (selected.letter === "A") return selected.digits;
    return `${selected.digits}${String.fromCharCode(selected.letter.charCodeAt(0) - 1)}`;
  }
  if (selected.numeric <= 1n) return null;
  return (selected.numeric - 1n).toString();
}

function nextLetter(letter) {
  if (!letter) return "A";
  if (letter === "Z") return null;
  return String.fromCharCode(letter.charCodeAt(0) + 1);
}

function strictlyBetween(candidate, previousText, selectedText) {
  if (previousText != null && compareCutNumbers(candidate, previousText) <= 0) return false;
  return compareCutNumbers(candidate, selectedText) < 0;
}

function uniqueByCompare(candidate, usedNumbers) {
  for (const existing of usedNumbers ?? []) {
    const text = String(existing ?? "").trim();
    if (!text) continue;
    if (text === candidate || compareCutNumbers(candidate, text) === 0) return false;
  }
  return true;
}

/**
 * Number that sorts after previousNumber and before selectedNumber.
 * Verified with compareCutNumbers. Existing numbers are not rewritten.
 * Returns ok:false when the current branch rule has no such number.
 */
export function proposeInsertedCutNumber({
  previousNumber = null,
  selectedNumber,
  usedNumbers = [],
} = {}) {
  const selected = parseBranchNumber(selectedNumber);
  const previousBlank = previousNumber == null || String(previousNumber).trim() === "";
  const previous = previousBlank ? null : parseBranchNumber(previousNumber);
  const stop = (message) => ({ ok: false, cutNumber: null, message });
  if (!selected || (!previousBlank && !previous)) {
    return stop("前後の番号から一意の挿入番号を決められないため、挿入を中止しました。");
  }
  if (previous && compareCutNumbers(previous.text, selected.text) >= 0) {
    return stop(`${previous.text} と ${selected.text} の間に入る番号を決められないため、挿入を中止しました。`);
  }

  const candidates = [];
  const predecessor = predecessorNumber(selected);
  if (predecessor) candidates.push(predecessor);
  if (previous) {
    for (let letter = nextLetter(previous.letter); letter; letter = nextLetter(letter)) {
      candidates.push(`${previous.digits}${letter}`);
    }
  }

  for (const candidate of candidates) {
    if (!parseBranchNumber(candidate)) continue;
    if (!uniqueByCompare(candidate, usedNumbers)) continue;
    if (!strictlyBetween(candidate, previous?.text ?? null, selected.text)) continue;
    return { ok: true, cutNumber: candidate, message: "" };
  }

  const left = previous ? previous.text : "先頭";
  return stop(`${left} と ${selected.text} の間に入る番号を決められないため、挿入を中止しました。`);
}
