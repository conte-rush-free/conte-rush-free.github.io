/**
 * Research 150.239: recover clipped/dropped leading digits on already-acquired
 * starts. Same PP-OCRv6. Does not move starts, membership, duration, PHASE3,
 * persist, or Rush. Does not revive 231 holes, 238 crossing-only BANK, or
 * gap-spanning jump holds.
 */

import { BANK_IDENTITY } from "./cut-number-reading-shadow.js";
import { cropInkBox, inkBoundingBox, preferSuffixInteger } from "./cut-number-reading-improve-shadow.js";

export const LEADING_DROP_KINDS = Object.freeze({
  A_clip: "A-left-clip",
  B_ocrDrop: "B-ocr-drop-in-crop",
  C_touching: "C-touching-digits",
  D_circled: "D-circled-interference",
  E_thin: "E-thin-ink",
  F_columnEdge: "F-column-boundary",
  G_unknown: "G-unknown",
});

export function leftInkMargin(pixels, threshold = 80, strip = 4) {
  const data = pixels?.data;
  const width = pixels?.width;
  const height = pixels?.height;
  if (!data || !width || !height) return { fraction: null, dark: 0 };
  const cols = Math.min(strip, width);
  let dark = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = (y * width + x) * 4;
      const min = Math.min(data[index], data[index + 1], data[index + 2]);
      if (min < threshold) dark += 1;
    }
  }
  return { fraction: dark / (cols * height), dark };
}

export function horizontalBlobCount(pixels, threshold = 80) {
  const data = pixels?.data;
  const width = pixels?.width;
  const height = pixels?.height;
  if (!data || !width || !height) return 0;
  const col = new Uint8Array(width);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      const index = (y * width + x) * 4;
      if (Math.min(data[index], data[index + 1], data[index + 2]) < threshold) {
        col[x] = 1;
        break;
      }
    }
  }
  let blobs = 0;
  let inRun = false;
  for (let x = 0; x < width; x += 1) {
    if (col[x] && !inRun) {
      blobs += 1;
      inRun = true;
    } else if (!col[x]) inRun = false;
  }
  return blobs;
}

export function classifyLeadingCrop(pixels, { atColumnLeft = false, raw = null } = {}) {
  if (!pixels?.data) return { kind: LEADING_DROP_KINDS.G_unknown, reason: "no-pixels" };
  const margin = leftInkMargin(pixels);
  const blobs = horizontalBlobCount(pixels);
  const ink = inkBoundingBox(pixels);
  const area = pixels.width * pixels.height;
  const fill = ink?.dark && area ? ink.dark / area : 0;
  const circled = /[①-⑳❶-❿]/.test(String(raw ?? ""));
  if (circled) return { kind: LEADING_DROP_KINDS.D_circled, reason: "circled-raw", margin, blobs, fill };
  if (atColumnLeft && margin.fraction != null && margin.fraction >= 0.12) {
    return { kind: LEADING_DROP_KINDS.F_columnEdge, reason: "dark-at-column-left", margin, blobs, fill };
  }
  if (margin.fraction != null && margin.fraction >= 0.12) {
    return { kind: LEADING_DROP_KINDS.A_clip, reason: "dark-at-crop-left", margin, blobs, fill };
  }
  if (fill > 0 && fill < 0.06) return { kind: LEADING_DROP_KINDS.E_thin, reason: "sparse-ink", margin, blobs, fill };
  if (blobs >= 3) return { kind: LEADING_DROP_KINDS.C_touching, reason: "many-horizontal-blobs", margin, blobs, fill };
  if (margin.fraction != null && margin.fraction < 0.04) {
    return { kind: LEADING_DROP_KINDS.B_ocrDrop, reason: "ink-inset-ocr-drop", margin, blobs, fill };
  }
  return { kind: LEADING_DROP_KINDS.G_unknown, reason: "unresolved", margin, blobs, fill };
}

export function padRegion(region, imageWidth, imageHeight, { left = 0, right = 0, top = 0, bottom = 0 } = {}) {
  if (!region) return region;
  return {
    x0: Math.max(0, region.x0 - left),
    y0: Math.max(0, region.y0 - top),
    x1: Math.min(imageWidth - 1, region.x1 + right),
    y1: Math.min(imageHeight - 1, region.y1 + bottom),
  };
}

export function verticalPadRegion(region, imageWidth, imageHeight, ratio = 0.12) {
  const height = region.y1 - region.y0 + 1;
  const pad = Math.max(2, Math.round(height * ratio));
  return padRegion(region, imageWidth, imageHeight, { top: pad, bottom: pad });
}

export function reconcileCropReads(reads = []) {
  const ints = (reads ?? []).filter((read) => read?.integer != null);
  if (ints.length === 0) return { integer: null, method: "none", conflict: false };
  if (ints.every((read) => read.integer === ints[0].integer)) {
    return { integer: ints[0].integer, method: "agree", conflict: false };
  }
  let best = ints[0];
  for (const read of ints.slice(1)) {
    const preferred = preferSuffixInteger(best.integer, read.integer);
    if (preferred.method === "conflict") {
      return { integer: null, method: "conflict", conflict: true, raws: ints.map((item) => item.raw) };
    }
    if (preferred.method === "leading-digit-recovery") best = { ...read, integer: preferred.integer };
  }
  return { integer: best.integer, method: "suffix-longer", conflict: false };
}

export function scoreAdoptionAblation(baselineRows, filteredKeys, gtOf) {
  let keptCorrect = 0;
  let lostCorrect = 0;
  let keptWrong = 0;
  let removedWrong = 0;
  for (const row of baselineRows ?? []) {
    if (row.state !== "recognized") continue;
    const gtNumber = gtOf?.(row.key, row.pageNumber) ?? null;
    const filtered = filteredKeys.has(row.key);
    const correct = gtNumber != null && Number(row.evidenceNumber) === gtNumber;
    const wrong = gtNumber != null && Number(row.evidenceNumber) !== gtNumber;
    if (correct && !filtered) keptCorrect += 1;
    if (correct && filtered) lostCorrect += 1;
    if (wrong && !filtered) keptWrong += 1;
    if (wrong && filtered) removedWrong += 1;
  }
  return { keptCorrect, lostCorrect, keptWrong, removedWrong };
}

export function numberSidecarHandoff(row, meta = {}) {
  return {
    startKey: row?.key ?? meta.startKey ?? null,
    storeCutNumberUnchanged: meta.storeCutNumber ?? true,
    existingEditor: "#cut-number-input",
    newStartUi: false,
    persist: false,
    sidecar: {
      state: row?.state ?? "temporary",
      recognized: row?.state === "recognized" ? row.display : null,
      predicted: row?.state === "predicted" ? row.display : null,
      temporary: row?.state === "temporary" ? row.display : null,
      unknown: row?.state === "unknown" ? row.display : null,
      bankIdentity: row?.bankIdentity ?? meta.bankIdentity ?? null,
      evidenceNumber: row?.evidenceNumber ?? null,
      raw: meta.raw ?? null,
      documentOrder: row?.documentOrder ?? null,
    },
    nextTask: "write sidecar into 234 metaByCutId only; do not copy predicted into cutStore.cutNumber",
  };
}

export { BANK_IDENTITY };
