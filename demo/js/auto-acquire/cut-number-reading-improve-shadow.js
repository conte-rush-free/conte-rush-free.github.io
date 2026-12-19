/**
 * Research 150.238: reduce adopted misreads, recover clipped digits / no-mark
 * crops, and improve BANK ink without the 231 hole-statistic classifier.
 * Does not move starts, membership, duration, PHASE3, persist, or Rush.
 */

import { inspectNumberMark, parametersForRaster } from "../cut-boundary.js";
import { extractCutNumberRegion } from "../cut-number-region.js";
import {
  BANK_IDENTITY,
  assignReadNumbers,
  classifyCutNumberRaw,
  identifyBank,
  readingRecord,
  starInkHint,
} from "./cut-number-reading-shadow.js";
import { parseStartRow } from "./cut-number-prediction-shadow.js";

export const MAX_ADJACENT_JUMP = 8;
export const MAX_PREFIX_DIGITS = 2;
export const TALL_ASPECT = 3.2;

export function cropPixels(imageData, region) {
  const width = region.x1 - region.x0 + 1;
  const height = region.y1 - region.y0 + 1;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
  if (region.x0 < 0 || region.y0 < 0 || region.x1 >= imageData.width || region.y1 >= imageData.height) {
    return null;
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((region.y0 + y) * imageData.width + (region.x0 + x)) * 4;
      const target = (y * width + x) * 4;
      data[target] = imageData.data[source];
      data[target + 1] = imageData.data[source + 1];
      data[target + 2] = imageData.data[source + 2];
      data[target + 3] = imageData.data[source + 3];
    }
  }
  return { width, height, data };
}

export function expandRegionLeft(region, cutColumn, imageWidth, { extraRatio = 0.55 } = {}) {
  if (!region || !cutColumn) return region;
  const colLeft = Math.max(0, Math.floor(cutColumn.left * imageWidth));
  const extra = Math.max(4, Math.round((region.x1 - region.x0 + 1) * extraRatio));
  const x0 = Math.max(colLeft, region.x0 - extra);
  const colRight = Math.min(imageWidth - 1, Math.ceil(cutColumn.right * imageWidth) - 1);
  const x1 = Math.min(colRight, region.x1);
  if (x1 <= x0) return region;
  return { ...region, x0, x1 };
}

export function inkBoundingBox(pixels, threshold = 80) {
  const data = pixels?.data;
  const width = pixels?.width;
  const height = pixels?.height;
  if (!data || !width || !height) return null;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  let dark = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const min = Math.min(data[index], data[index + 1], data[index + 2]);
      if (min >= threshold) continue;
      dark += 1;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (dark < 12 || x1 < x0) return { dark, box: null };
  return { dark, box: { x0, y0, x1, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 } };
}

export function cropInkBox(pixels) {
  const found = inkBoundingBox(pixels);
  if (!found?.box) return pixels;
  const { box } = found;
  const width = box.width;
  const height = box.height;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((box.y0 + y) * pixels.width + (box.x0 + x)) * 4;
      const target = (y * width + x) * 4;
      data[target] = pixels.data[source];
      data[target + 1] = pixels.data[source + 1];
      data[target + 2] = pixels.data[source + 2];
      data[target + 3] = pixels.data[source + 3];
    }
  }
  return { width, height, data };
}

export function radialCrossings(pixels, samples = 48) {
  const tight = cropInkBox(pixels);
  const data = tight?.data;
  const width = tight?.width;
  const height = tight?.height;
  if (!data || !width || !height) return { crossings: 0, method: "no-pixels" };
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const radius = Math.max(3, Math.min(width, height) * 0.32);
  const darkAt = (x, y) => {
    const xi = Math.max(0, Math.min(width - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(height - 1, Math.round(y)));
    const index = (yi * width + xi) * 4;
    return Math.min(data[index], data[index + 1], data[index + 2]) < 80 ? 1 : 0;
  };
  const ring = [];
  for (let step = 0; step < samples; step += 1) {
    const angle = (Math.PI * 2 * step) / samples;
    ring.push(darkAt(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
  }
  let crossings = 0;
  for (let step = 0; step < samples; step += 1) {
    if (ring[step] !== ring[(step + 1) % samples]) crossings += 1;
  }
  return { crossings, width, height, method: "radial-ring" };
}

export const CIRCLED_STAR_LETTER = Object.freeze({
  raw: "A",
  minConfidence: 0.9,
  minPeaks: 7,
});

export function circledStarLetter({ raw, confidence, integer, peaks } = {}) {
  if (integer != null) return false;
  if (String(raw ?? "") !== CIRCLED_STAR_LETTER.raw) return false;
  if (!(Number(confidence) >= CIRCLED_STAR_LETTER.minConfidence)) return false;
  if (!(Number(peaks) >= CIRCLED_STAR_LETTER.minPeaks)) return false;
  return true;
}

export function attachBankInkToUniqueRead(image, read) {
  const started = typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
  const pixels = image?.rgba && Number.isInteger(image.width) && Number.isInteger(image.height)
    ? { data: image.rgba, width: image.width, height: image.height }
    : null;
  const starInk = starInkHint(pixels);
  const classified = classifyCutNumberRaw(read?.raw, {
    uniqueReason: "unique",
    confidence: read?.confidence,
    darkPixels: starInk.darkPixels,
  });
  let bank = identifyBankImproved({
    glyph: classified.glyph,
    starInk,
    integer: classified.integer,
    pixels,
    confidence: read?.confidence,
  });
  if (circledStarLetter({
    raw: read?.raw,
    confidence: read?.confidence,
    integer: classified.integer,
    peaks: starInk.peaks,
  })) {
    bank = {
      bankIdentity: BANK_IDENTITY.identified,
      reason: "circled-star-letter",
      keepStart: true,
      crossings: bank.crossings,
    };
  }
  const ended = typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
  return {
    ...read,
    bankIdentity: bank.bankIdentity,
    bankReason: bank.reason,
    starInk: {
      peaks: starInk.peaks,
      method: starInk.method,
      darkPixels: starInk.darkPixels,
      identity: starInk.identity,
    },
    crossings: bank.crossings ?? null,
    inkMs: Math.round(ended - started),
  };
}

export function identifyBankImproved({ glyph, starInk, integer, pixels, confidence = null } = {}) {
  const crossings = pixels ? radialCrossings(pixels) : { crossings: 0 };
  const starLike = crossings.crossings >= 8 && crossings.crossings <= 12;
  const fiveArm = starInk?.method === "five-arm-ink";
  if (starLike && !fiveArm && integer == null) {
    return {
      bankIdentity: BANK_IDENTITY.unknown,
      reason: "star-crossings-unresolved",
      keepStart: true,
      crossings: crossings.crossings,
    };
  }
  if (fiveArm && (integer == null || (Number.isFinite(confidence) && confidence < 0.4))) {
    return {
      bankIdentity: BANK_IDENTITY.identified,
      reason: starLike ? "star-crossings+five-arm" : "five-arm-ink",
      keepStart: true,
      crossings: crossings.crossings,
    };
  }
  if (integer != null) {
    return { bankIdentity: BANK_IDENTITY.notBank, reason: "integer-read", keepStart: true, crossings: crossings.crossings };
  }
  return {
    ...identifyBank({ glyph, starInk, integer }),
    crossings: crossings.crossings,
  };
}

export function restoreCrossingsOnlyBank(record) {
  if (record?.bankReason !== "star-crossings") return record;
  const classified = classifyCutNumberRaw(record.raw, {
    uniqueReason: record.raw ? "unique" : "unread",
    confidence: record.confidence,
  });
  return {
    ...record,
    bankIdentity: BANK_IDENTITY.unknown,
    bankReason: "star-crossings-unresolved",
    integer: classified.integer,
    glyph: classified.glyph,
    keepStart: true,
  };
}

export function preferSuffixInteger(baseInteger, expandedInteger) {
  if (expandedInteger == null && baseInteger == null) return { integer: null, method: "none" };
  if (expandedInteger == null) return { integer: baseInteger, method: "base" };
  if (baseInteger == null) return { integer: expandedInteger, method: "expanded-only" };
  const base = String(baseInteger);
  const expanded = String(expandedInteger);
  if (expanded === base) return { integer: baseInteger, method: "agree" };
  if (
    expanded.endsWith(base)
    && expanded.length > base.length
    && expanded.length - base.length <= MAX_PREFIX_DIGITS
  ) {
    return { integer: expandedInteger, method: "leading-digit-recovery" };
  }
  return { integer: null, method: "conflict" };
}

export function cropAspect(region) {
  if (!region) return { ratio: null, tall: false };
  const width = region.x1 - region.x0 + 1;
  const height = region.y1 - region.y0 + 1;
  const ratio = width > 0 ? height / width : null;
  return { ratio, tall: Number.isFinite(ratio) && ratio >= TALL_ASPECT };
}

export function shouldAdoptInteger(integer, {
  previousAdopted = null,
  previousIndex = null,
  index = 0,
  tallCrop = false,
  circled = false,
  bankIdentity = null,
} = {}) {
  if (bankIdentity === BANK_IDENTITY.identified) return { adopt: false, reason: "bank" };
  if (integer == null) return { adopt: false, reason: "no-integer" };
  if (tallCrop) return { adopt: false, reason: "tall-crop" };
  if (previousAdopted != null && Number.isInteger(previousIndex) && Number.isInteger(index)) {
    const deltaIndex = index - previousIndex;
    const numberDiff = integer - previousAdopted;
    if (numberDiff < 1) return { adopt: false, reason: "not-increasing" };
    if (String(integer).length < String(previousAdopted).length) {
      return { adopt: false, reason: "fewer-digits" };
    }
    if (deltaIndex === 1 && numberDiff > 2) return { adopt: false, reason: "jump" };
    if (circled && previousAdopted >= 20 && integer <= 20) return { adopt: false, reason: "circled-after-20" };
  }
  return { adopt: true, reason: "ok" };
}

export function fallbackNoMarkCrop({ imageData, measure, row } = {}) {
  if (!imageData?.data || !measure?.cutColumn || !row) return { reason: "no-cell", region: null, pixels: null };
  const parameters = parametersForRaster(imageData.width);
  const inspected = row.components ? inspectNumberMark(row.components, row.innerWidth, parameters) : { mark: null };
  if (inspected.mark) {
    const extracted = extractCutNumberRegion({
      imageData,
      column: measure.cutColumn,
      row,
      mark: inspected.mark,
    });
    if (extracted.reason === "unique" && extracted.region) {
      const pixels = cropPixels(imageData, extracted.region);
      if (pixels) return { reason: "unshaped-unique", region: extracted.region, pixels, mixInRisk: "mark-unshaped" };
    }
  }
  return { reason: "no-unshaped", region: null, pixels: null, mixInRisk: "none" };
}

export function classifyOcrDisagreement({ raw, integer, gtNumber, uniqueReason, bankIdentity, region } = {}) {
  if (gtNumber == null) return { kind: "unscored" };
  if (integer == null) {
    if (uniqueReason === "no-mark") return { kind: "unread-no-mark" };
    return { kind: "unread-other" };
  }
  if (integer === gtNumber) return { kind: "match" };
  const text = String(raw ?? "");
  const gt = String(gtNumber);
  const got = String(integer);
  const circled = /[①-⑳❶-❿]/.test(text);
  const aspect = cropAspect(region);
  if (bankIdentity === BANK_IDENTITY.identified) return { kind: "bank-confused" };
  if (circled && got !== gt) {
    if (gt.endsWith(got)) return { kind: "circled-last-digit" };
    return { kind: "circled-wrong-value" };
  }
  if (gt.endsWith(got) && gt.length > got.length) return { kind: "leading-digit-drop" };
  if (got.endsWith(gt) && got.length > gt.length) return { kind: "leading-digit-extra" };
  if (Math.abs(integer - gtNumber) === 1) return { kind: "off-by-one" };
  if (got.length !== gt.length) return { kind: "digit-count" };
  if (aspect.tall) return { kind: "tall-crop" };
  if (/^[0-9]+$/.test(text)) return { kind: "shape-confuse" };
  return { kind: "unknown" };
}

export function adoptReadsInDocumentOrder(records = []) {
  let previous = null;
  let previousIndex = null;
  return records.map((record, index) => {
    const circled = /[①-⑳❶-❿]/.test(String(record.raw ?? ""));
    const tallCrop = cropAspect(record.region).tall;
    const decision = shouldAdoptInteger(record.integer, {
      previousAdopted: previous,
      previousIndex,
      index,
      tallCrop,
      circled,
      bankIdentity: record.bankIdentity,
    });
    const next = {
      ...record,
      adopt: decision.adopt,
      adoptReason: decision.reason,
      integerForAssign: decision.adopt ? record.integer : null,
    };
    if (decision.adopt) {
      previous = record.integer;
      previousIndex = index;
    }
    return next;
  });
}

export function assignImprovedReads(starts = [], records = []) {
  const restored = records.map((record) => restoreCrossingsOnlyBank(record));
  const adopted = adoptReadsInDocumentOrder(restored);
  const assigned = assignReadNumbers(starts, restored);
  return {
    adopted,
    assigned,
    droppedStarts: 0,
    startN: starts.length,
    ablationNeighborHold: adopted.filter((row) => row.adoptReason === "jump" || row.adoptReason === "fewer-digits").length,
  };
}

export function improvedReadingRecord(args = {}) {
  const base = readingRecord(args);
  const bank = identifyBankImproved({
    glyph: base.glyph,
    starInk: args.starInk,
    integer: base.integer,
    pixels: args.pixels,
    confidence: args.confidence,
  });
  const integer = bank.bankIdentity === BANK_IDENTITY.identified ? null : base.integer;
  return {
    ...base,
    integer,
    bankIdentity: bank.bankIdentity,
    bankReason: bank.reason,
    evidence: {
      ...base.evidence,
      crossings: bank.crossings ?? null,
      expandMethod: args.expandMethod ?? null,
    },
  };
}

export { assignReadNumbers, parseStartRow, starInkHint };
