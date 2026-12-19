/**
 * Research 150.243: suppress Cut registration only for high-confidence
 * identified BANK. Start candidates, image evidence, and 189 Panel drafts
 * stay. Default OFF. Does not change T1–T5, 189, UNION, duration, Rush,
 * persist, or number OCR. GT is never an input.
 */

import { BANK_IDENTITY } from "./cut-number-reading-shadow.js";
import { restoreCrossingsOnlyBank } from "./cut-number-reading-improve-shadow.js";

export const CUT_BANK_START_SUPPRESS_GLOBAL = "__CONTE_RUSH_CUT_BANK_START_SUPPRESS";

export const BANK_SUPPRESS_CLASS = Object.freeze({
  A_identified_high: "A",
  B_suspect: "B",
  C_number: "C",
  D_unresolved: "D",
});

const STAR_RAW = /[☆★✦✧✪✫✬✭✮✯✰＊※∗✱✲✳✴✵✶✷✸✹✺✻]/;
const CIRCLED_RAW = /[①-⑳❶-❿]/;

export function isBankStartSuppressEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.suppressIdentifiedBank === true) return true;
  if (options.suppressIdentifiedBank === false) return false;
  try {
    return globalThis[CUT_BANK_START_SUPPRESS_GLOBAL] === true;
  } catch {
    return false;
  }
}

function identified(value) {
  return value === BANK_IDENTITY.identified || value === "bank";
}

function emptyRaw(record) {
  return String(record?.raw ?? "").trim() === "";
}

export function prepareBankRecord(record) {
  if (!record) return null;
  return restoreCrossingsOnlyBank(record);
}

export function isHighConfidenceIdentifiedBank(record) {
  const restored = prepareBankRecord(record);
  if (!restored) return false;
  if (!identified(restored.bankIdentity)) return false;
  if (restored.integer != null) return false;
  if (CIRCLED_RAW.test(String(restored.raw ?? ""))) return false;
  const reason = String(restored.bankReason ?? "");
  if (reason === "ocr-star" || reason === "circled-star-letter" || STAR_RAW.test(String(restored.raw ?? ""))) return true;
  if (emptyRaw(restored)) return true;
  return false;
}

export function classifyBankForSuppression(record) {
  const restored = prepareBankRecord(record);
  if (!restored) {
    return {
      class: BANK_SUPPRESS_CLASS.D_unresolved,
      suppressCut: false,
      keepStart: true,
      bankIdentity: null,
      bankReason: null,
    };
  }
  if (restored.integer != null || CIRCLED_RAW.test(String(restored.raw ?? ""))) {
    return {
      class: BANK_SUPPRESS_CLASS.C_number,
      suppressCut: false,
      keepStart: true,
      bankIdentity: restored.bankIdentity ?? null,
      bankReason: restored.bankReason ?? restored.reason ?? null,
    };
  }
  if (isHighConfidenceIdentifiedBank(restored)) {
    return {
      class: BANK_SUPPRESS_CLASS.A_identified_high,
      suppressCut: true,
      keepStart: true,
      bankIdentity: restored.bankIdentity,
      bankReason: restored.bankReason ?? restored.reason ?? null,
    };
  }
  if (identified(restored.bankIdentity) || restored.bankIdentity === BANK_IDENTITY.unknown) {
    return {
      class: BANK_SUPPRESS_CLASS.B_suspect,
      suppressCut: false,
      keepStart: true,
      bankIdentity: restored.bankIdentity ?? null,
      bankReason: restored.bankReason ?? restored.reason ?? null,
    };
  }
  return {
    class: BANK_SUPPRESS_CLASS.D_unresolved,
    suppressCut: false,
    keepStart: true,
    bankIdentity: restored.bankIdentity ?? null,
    bankReason: restored.bankReason ?? restored.reason ?? null,
  };
}

export function bankRecordMap(records = []) {
  const map = new Map();
  for (const record of records ?? []) {
    const key = record?.startKey ?? record?.key;
    if (!key) continue;
    map.set(key, record);
  }
  return map;
}

export function summarizeBankSuppression(rows = []) {
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  let suppressN = 0;
  let heldDraftN = 0;
  for (const row of rows) {
    const cls = row?.class;
    if (counts[cls] != null) counts[cls] += 1;
    if (row?.suppressed) {
      suppressN += 1;
      heldDraftN += (row.draftIds ?? []).length;
    }
  }
  return { counts, suppressN, heldDraftN, keepStart: true, mergedUnchanged: true };
}
