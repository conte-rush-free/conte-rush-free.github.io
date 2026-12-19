/**
 * Research shadow 150.237: read Cut numbers from CUT-column unique crops
 * onto already-acquired starts. Does not move starts, membership, duration,
 * PHASE3, persist, or Rush. Does not import the 231 hole-statistic classifier.
 */

import { interpretCutNumber } from "../cut-number-ocr.js";
import {
  assignNumbersToPhysicalCuts,
  parseStartRow,
  scoreNumberAssignmentAgainstGt,
} from "./cut-number-prediction-shadow.js";

export const GLYPH_KINDS = Object.freeze({
  integer: "integer",
  branch: "branch",
  thin: "thin",
  cancel: "cancel",
  star: "star",
  symbol: "symbol",
  unread: "unread",
});

export const BANK_IDENTITY = Object.freeze({
  identified: "identified-bank",
  unknown: "unknown",
  notBank: "not-bank",
});

const STAR_RAW = /[☆★✦✧✪✫✬✭✮✯✰＊※∗✱✲✳✴✵✶✷✸✹✺✻]/;
const BRANCH_RAW = /^(?:\d+[A-Za-z]|[A-Za-z]\d+|\d+[-./]\d+)$/;
const CANCEL_RAW = /[Xx×✕✖]/;
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const CIRCLED_BOLD = "❶❷❸❹❺❻❼❽❾❿";
export const MIN_INTEGER_CONFIDENCE = 0.35;

function circledInteger(text) {
  if (text.length !== 1) return null;
  const circled = CIRCLED.indexOf(text);
  if (circled >= 0) return circled + 1;
  const bold = CIRCLED_BOLD.indexOf(text);
  if (bold >= 0) return bold + 1;
  return null;
}

export function overlapLength(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function mapStartToMeasureIndex(start, rows = []) {
  const parsed = parseStartRow(start?.key);
  if (parsed.startRow != null && rows[parsed.startRow - 1]) {
    return { index: parsed.startRow - 1, method: "key-row" };
  }
  let best = { index: -1, overlap: 0, method: "overlap" };
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const overlap = overlapLength(start?.top ?? 0, start?.bottom ?? 0, row?.top ?? 0, row?.bottom ?? 0);
    if (overlap > best.overlap) best = { index, overlap, method: "overlap" };
  }
  if (best.index < 0 || best.overlap <= 0) return { index: -1, method: "unmapped" };
  return best;
}

export function classifyCutNumberRaw(raw, { confidence = null, uniqueReason = null, darkPixels = null } = {}) {
  const text = String(raw ?? "").trim();
  if (!text || uniqueReason !== "unique") {
    return {
      glyph: GLYPH_KINDS.unread,
      integer: null,
      raw: text || null,
      status: uniqueReason === "no-mark" ? "no-mark" : (uniqueReason || "unread"),
    };
  }
  if (STAR_RAW.test(text) || text === "*") {
    return { glyph: GLYPH_KINDS.star, integer: null, raw: text, status: "star" };
  }
  if (CANCEL_RAW.test(text) && /\d/.test(text)) {
    return { glyph: GLYPH_KINDS.cancel, integer: null, raw: text, status: "cancel" };
  }
  if (BRANCH_RAW.test(text)) {
    return { glyph: GLYPH_KINDS.branch, integer: null, raw: text, status: "branch" };
  }
  const circled = circledInteger(text);
  if (circled != null) {
    if (Number.isFinite(confidence) && confidence < MIN_INTEGER_CONFIDENCE) {
      return { glyph: GLYPH_KINDS.thin, integer: null, raw: text, status: "low-confidence", confidence };
    }
    return { glyph: GLYPH_KINDS.integer, integer: circled, raw: text, status: "circled-integer", confidence };
  }
  const interpreted = interpretCutNumber(text);
  if (interpreted.kind === "integer") {
    if (Number.isFinite(confidence) && confidence < MIN_INTEGER_CONFIDENCE) {
      return { glyph: GLYPH_KINDS.thin, integer: null, raw: text, status: "low-confidence", confidence };
    }
    const thin = Number.isFinite(darkPixels) && darkPixels < 80;
    return {
      glyph: thin ? GLYPH_KINDS.thin : GLYPH_KINDS.integer,
      integer: interpreted.integer,
      raw: text,
      status: thin ? "thin-integer" : "integer",
      confidence,
    };
  }
  return {
    glyph: GLYPH_KINDS.symbol,
    integer: null,
    raw: text,
    status: interpreted.kind,
    confidence,
  };
}

export function starInkHint(pixels) {
  const data = pixels?.data;
  const width = pixels?.width;
  const height = pixels?.height;
  if (!data || !width || !height) {
    return { peaks: 0, darkPixels: 0, identity: BANK_IDENTITY.unknown, method: "no-pixels" };
  }
  const points = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const min = Math.min(data[index], data[index + 1], data[index + 2]);
      if (min < 80) points.push({ x, y });
    }
  }
  if (points.length < 24) {
    return { peaks: 0, darkPixels: points.length, identity: BANK_IDENTITY.unknown, method: "thin-or-empty" };
  }
  const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const bins = 36;
  const mag = new Float64Array(bins);
  for (const point of points) {
    const angle = Math.atan2(point.y - cy, point.x - cx);
    const bin = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * bins) % bins;
    mag[bin] += 1;
  }
  const smoothed = mag.map((_, index) => (
    mag[(index + bins - 1) % bins] + mag[index] + mag[(index + 1) % bins]
  ) / 3);
  const max = Math.max(...smoothed);
  const floor = max * 0.55;
  let peaks = 0;
  for (let index = 0; index < bins; index += 1) {
    const previous = smoothed[(index + bins - 1) % bins];
    const next = smoothed[(index + 1) % bins];
    if (smoothed[index] >= floor && smoothed[index] >= previous && smoothed[index] > next) peaks += 1;
  }
  if (peaks === 5) {
    return { peaks, darkPixels: points.length, identity: BANK_IDENTITY.identified, method: "five-arm-ink" };
  }
  if (peaks >= 4 && peaks <= 6) {
    return { peaks, darkPixels: points.length, identity: BANK_IDENTITY.unknown, method: "star-like-ink" };
  }
  return { peaks, darkPixels: points.length, identity: BANK_IDENTITY.unknown, method: "not-star-ink" };
}

export function identifyBank({ glyph, starInk, integer } = {}) {
  if (integer != null) {
    return { bankIdentity: BANK_IDENTITY.notBank, reason: "integer-read", keepStart: true };
  }
  if (glyph === GLYPH_KINDS.star) {
    return { bankIdentity: BANK_IDENTITY.identified, reason: "ocr-star", keepStart: true };
  }
  if (starInk?.identity === BANK_IDENTITY.identified && glyph !== GLYPH_KINDS.integer) {
    return { bankIdentity: BANK_IDENTITY.identified, reason: starInk.method, keepStart: true };
  }
  if (starInk?.identity === BANK_IDENTITY.unknown && starInk?.method === "star-like-ink") {
    return { bankIdentity: BANK_IDENTITY.unknown, reason: "star-like-unresolved", keepStart: true };
  }
  return { bankIdentity: BANK_IDENTITY.unknown, reason: "unresolved", keepStart: true };
}

export function readingRecord({
  start,
  uniqueReason = "unread",
  region = null,
  raw = null,
  confidence = null,
  method = "unique-crop-ppocrv6",
  mapMethod = "unmapped",
  starInk = null,
} = {}) {
  const classified = classifyCutNumberRaw(raw, {
    confidence,
    uniqueReason,
    darkPixels: starInk?.darkPixels,
  });
  const bank = identifyBank({
    glyph: classified.glyph,
    starInk,
    integer: classified.integer,
  });
  const recognized = classified.integer != null && bank.bankIdentity !== BANK_IDENTITY.identified;
  return {
    startKey: start?.key ?? null,
    pageNumber: start?.pageNumber ?? null,
    raw: classified.raw,
    region,
    method,
    mapMethod,
    uniqueReason,
    glyph: classified.glyph,
    integer: recognized ? classified.integer : null,
    confidence,
    bankIdentity: bank.bankIdentity,
    bankReason: bank.reason,
    keepStart: true,
    status: recognized ? "recognized-candidate" : classified.status,
    evidence: {
      uniqueReason,
      interpret: classified.status,
      starInk: starInk ? { peaks: starInk.peaks, method: starInk.method } : null,
    },
  };
}

export function readsForPrediction(records = []) {
  return records.map((record) => {
    if (record?.bankIdentity === BANK_IDENTITY.identified) {
      return { integer: null, raw: record.raw, origin: "bank" };
    }
    if (record?.integer != null) return { integer: record.integer, raw: record.raw, origin: "ocr" };
    return { integer: null, raw: record.raw ?? null, origin: "unread" };
  });
}

export function applyReadingsToStarts(starts = [], records = []) {
  const byKey = new Map(records.map((record) => [record.startKey, record]));
  return starts.map((start) => {
    const record = byKey.get(start.key);
    const bankIdentity = record?.bankIdentity === BANK_IDENTITY.identified
      ? BANK_IDENTITY.identified
      : (record?.bankIdentity === BANK_IDENTITY.unknown && record?.bankReason === "star-like-unresolved"
        ? BANK_IDENTITY.unknown
        : start.bankIdentity);
    return {
      ...start,
      bankIdentity,
      numberRead: record ?? readingRecord({ start, uniqueReason: "unread", method: "none" }),
    };
  });
}

export function assignReadNumbers(starts = [], records = []) {
  const annotated = applyReadingsToStarts(starts, records);
  const assigned = assignNumbersToPhysicalCuts(annotated, {
    reads: readsForPrediction(annotated.map((row) => row.numberRead)),
  });
  return {
    starts: annotated,
    assignment: assigned,
    startN: starts.length,
    recordN: records.length,
    droppedStarts: 0,
  };
}

export function attachNumberSidecar(planCuts = [], assignment) {
  const byKey = new Map((assignment?.rows ?? []).map((row) => [row.key, row]));
  return planCuts.map((cut) => {
    const row = byKey.get(cut.startKey);
    return {
      startKey: cut.startKey,
      storeCutNumber: cut.cutNumber,
      panelIdsUnchanged: true,
      rangeUnchanged: true,
      durationUnchanged: true,
      sidecar: {
        state: row?.state ?? "temporary",
        recognized: row?.state === "recognized" ? row.display : null,
        predicted: row?.state === "predicted" ? row.display : null,
        temporary: row?.state === "temporary" ? row.display : null,
        unknown: row?.state === "unknown" ? row.display : null,
        evidenceNumber: row?.evidenceNumber ?? null,
        bankIdentity: row?.bankIdentity ?? cut.bankIdentity ?? null,
        documentOrder: row?.documentOrder ?? null,
      },
    };
  });
}

export function scoreReadsAgainstGt(records, gtStarts, { useGtAsInput = false } = {}) {
  if (useGtAsInput) return { ok: false, message: "GTを番号生成条件に使わない" };
  const byPageRow = new Map();
  for (const start of gtStarts ?? []) {
    if (!Number.isInteger(start.page) || !Number.isInteger(start.start_row) || !Number.isInteger(start.cut_number)) continue;
    byPageRow.set(`${start.page}:${start.start_row}`, start.cut_number);
  }
  let recognized = 0;
  let recognizedMatch = 0;
  let misread = 0;
  let unread = 0;
  let scored = 0;
  for (const record of records ?? []) {
    const parsed = parseStartRow(record.startKey);
    if (parsed.startRow == null) continue;
    const gtNumber = byPageRow.get(`${record.pageNumber}:${parsed.startRow}`);
    if (gtNumber == null) continue;
    scored += 1;
    if (record.integer == null) {
      unread += 1;
      continue;
    }
    recognized += 1;
    if (record.integer === gtNumber) recognizedMatch += 1;
    else misread += 1;
  }
  return {
    ok: true,
    scored,
    recognized,
    recognizedMatch,
    misread,
    unread,
    misreadRate: recognized ? misread / recognized : null,
  };
}

export { scoreNumberAssignmentAgainstGt };
