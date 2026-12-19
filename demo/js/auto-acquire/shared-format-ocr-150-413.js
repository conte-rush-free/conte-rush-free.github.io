/**
 * 150.413: existing Cut-number and TIME OCR onto shared-format slots.
 * Does not change OCR models, thresholds, or start detection.
 */
import { extractCutNumberRegion } from "../cut-number-region.js";
import { createCutNumberOcrSession } from "../cut-number-ocr.js";
import { classifyCutNumberRaw } from "./cut-number-reading-shadow.js";
import { timeOcrCropE, timeOcrCropG } from "../time-duration-ocr-accuracy.js";
import { locateTimeColumn, timeCellRect } from "../cut-time-region.js";
import { measureTimeCell } from "../cut-time-position.js";
import {
  chooseDurationRead,
  contentWritingBands,
  interpretVisionTimePair,
} from "./shared-format-time-candidates.js";

function cropRegionPixels(imageData, region) {
  const width = region.x1 - region.x0 + 1;
  const height = region.y1 - region.y0 + 1;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
  if (region.x0 < 0 || region.y0 < 0 || region.x1 >= imageData.width || region.y1 >= imageData.height) {
    return null;
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((region.y0 + y) * imageData.width + (region.x0 + x)) * 4;
      const target = (y * width + x) * 4;
      pixels[target] = imageData.data[source];
      pixels[target + 1] = imageData.data[source + 1];
      pixels[target + 2] = imageData.data[source + 2];
      pixels[target + 3] = imageData.data[source + 3];
    }
  }
  return { width, height, data: pixels };
}

function rgbaPayload(imageData, rect) {
  if (!imageData?.data || !rect || rect.width < 1 || rect.height < 1) return null;
  const bytes = new Uint8Array(rect.width * rect.height * 4);
  for (let y = 0; y < rect.height; y += 1) {
    for (let x = 0; x < rect.width; x += 1) {
      const source = ((rect.y0 + y) * imageData.width + (rect.x0 + x)) * 4;
      const target = (y * rect.width + x) * 4;
      bytes[target] = imageData.data[source];
      bytes[target + 1] = imageData.data[source + 1];
      bytes[target + 2] = imageData.data[source + 2];
      bytes[target + 3] = 255;
    }
  }
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return {
    width: rect.width,
    height: rect.height,
    rgbaBase64: typeof btoa === "function" ? btoa(binary) : Buffer.from(bytes).toString("base64"),
  };
}

function unreadNumber({ pageNumber, slot, userPosition, reason }) {
  return {
    pageNumber,
    rowNumber: slot,
    slot,
    userPosition,
    origin: "unread",
    cutNumber: null,
    integer: null,
    raw: null,
    kind: "unread",
    status: "未読",
    reason: reason ?? "unread",
    region: null,
  };
}

/** Unique crop exists but number OCR was not run. Not a claim that the slot has no number. */
export function skippedCutNumberRead({ pageNumber, slot, userPosition, region, why } = {}) {
  return {
    pageNumber,
    rowNumber: slot,
    slot,
    userPosition,
    origin: "unread",
    cutNumber: null,
    integer: null,
    raw: null,
    kind: "unread",
    status: "未実行",
    reason: "ocr-not-run",
    note: "番号OCR未実行。番号が無いとは限らない。",
    region: region ?? null,
    ocrSkipped: true,
    ocrSkipWhy: why ?? "not-adopted-start",
  };
}

export function captureSharedCutNumberSlot({
  imageData,
  cutColumn,
  row,
  mark,
  pageNumber,
  slot,
} = {}) {
  const userPosition = `p${pageNumber}:r${slot}`;
  if (!imageData?.data || !cutColumn) {
    return { read: unreadNumber({ pageNumber, slot, userPosition, reason: "no-cell" }), capture: null };
  }
  const extracted = extractCutNumberRegion({
    imageData,
    column: cutColumn,
    row,
    mark,
  });
  if (!mark || extracted.reason === "no-mark") {
    return { read: unreadNumber({ pageNumber, slot, userPosition, reason: "no-mark" }), capture: null };
  }
  if (extracted.reason !== "unique" || !extracted.region) {
    return { read: unreadNumber({ pageNumber, slot, userPosition, reason: extracted.reason }), capture: null };
  }
  const pixels = cropRegionPixels(imageData, extracted.region);
  if (!pixels) {
    return { read: unreadNumber({ pageNumber, slot, userPosition, reason: "crop-failed" }), capture: null };
  }
  return {
    read: {
      pageNumber,
      rowNumber: slot,
      slot,
      userPosition,
      origin: "pending",
      cutNumber: null,
      integer: null,
      raw: null,
      kind: "unread",
      status: "pending",
      reason: "unique",
      region: extracted.region,
    },
    capture: {
      pageNumber,
      rowNumber: slot,
      width: pixels.width,
      height: pixels.height,
      pixels,
      region: extracted.region,
    },
  };
}

export function planCTimeSlot({
  placed,
  imageData,
  pageNumber,
  row,
  slot,
  copyOcrImages = true,
} = {}) {
  const picture = placed?.picture;
  const column = locateTimeColumn({
    pictureLeft: picture?.left,
    pictureRight: picture?.right,
    columns: placed?.columns,
  });
  const cell = imageData && column ? timeCellRect(column, row, imageData.width, imageData.height) : null;
  const presence = !column
    ? { state: "no-column", top: null, bottom: null }
    : measureTimeCell(imageData, cell);
  const bands = copyOcrImages && cell ? contentWritingBands(imageData, cell) : [];
  const cropE = cell ? timeOcrCropE(cell, imageData.width, imageData.height) : null;
  const cropG = cell ? timeOcrCropG(cell, imageData.width, imageData.height) : null;
  const baselineSource = bands.length >= 2
    ? {
      x0: cell.x0,
      y0: bands[bands.length - 1].y0,
      x1: cell.x1,
      y1: bands[bands.length - 1].y1,
      width: cell.width,
      height: bands[bands.length - 1].y1 - bands[bands.length - 1].y0 + 1,
    }
    : null;
  return {
    pageNumber,
    slot,
    userPosition: `p${pageNumber}:r${slot}`,
    draftId: `fmt-${pageNumber}-r${slot}`,
    timeColumn: column,
    rect: cell,
    cropE,
    cropG,
    presence,
    bandCount: copyOcrImages ? bands.length : null,
    baselineRect: baselineSource
      ? timeOcrCropE(baselineSource, imageData.width, imageData.height)
      : null,
    durationRead: {
      origin: "unread",
      frames: null,
      text: null,
      dualOk: false,
      note: "位置のみ。OCR前。",
    },
    captures: copyOcrImages && cell && cropE && cropG
      ? {
        full: {
          cell: rgbaPayload(imageData, cropE),
          ruleBand: rgbaPayload(imageData, cropG),
        },
        baseline: baselineSource
          ? {
            cell: rgbaPayload(imageData, timeOcrCropE(baselineSource, imageData.width, imageData.height)),
            ruleBand: rgbaPayload(imageData, timeOcrCropG(baselineSource, imageData.width, imageData.height)),
          }
          : null,
      }
      : null,
  };
}

function unreadDuration(reason) {
  return {
    origin: "unread",
    frames: null,
    text: null,
    dualOk: false,
    note: reason,
  };
}

export async function recognizePlanCDurationSlot(slot, invoke) {
  if (typeof invoke !== "function") {
    return unreadDuration("既存尺OCR（recognize_time_images）がこの環境にない");
  }
  if (!slot?.captures?.full?.cell || !slot.captures.full.ruleBand) {
    return unreadDuration("no-time-crop");
  }
  const detail = { bandCount: slot.bandCount ?? 0, full: null, baseline: null };
  const run = async (role, payload) => {
    let recognized;
    try {
      recognized = await invoke("recognize_time_images", {
        payload: {
          pageNumber: slot.pageNumber,
          rowNumber: slot.slot,
          cell: payload.cell,
          ruleBand: payload.ruleBand,
        },
      });
    } catch {
      recognized = { availability: "error" };
    }
    detail[role] = interpretVisionTimePair(recognized);
  };
  await run("full", slot.captures.full);
  if (slot.captures.baseline) await run("baseline", slot.captures.baseline);
  const chosen = chooseDurationRead(detail);
  if (!chosen?.dualOk) {
    return {
      origin: "unread",
      frames: null,
      text: chosen?.e ?? null,
      dualOk: false,
      readKind: chosen?.readKind ?? null,
      bandCount: detail.bandCount,
      note: "判定不能または不一致。最終Cut尺にしない。",
    };
  }
  return {
    origin: "ocr",
    frames: chosen.frames,
    text: chosen.e ?? null,
    dualOk: true,
    readKind: chosen.readKind,
    bandCount: detail.bandCount,
    note: "事前解析の候補読み。Cut尺確定ではない。",
  };
}

export const CUT_ONE_SEARCH_PAGE_LIMIT = 30;

function pdfOrder(left, right) {
  return Number(left.pageNumber) - Number(right.pageNumber)
    || Number(left.slot ?? left.top ?? 0) - Number(right.slot ?? right.top ?? 0)
    || String(left.key ?? left.userPosition ?? "").localeCompare(String(right.key ?? right.userPosition ?? ""));
}

/**
 * OCR adopted starts in PDF order until the first normalized integer 1.
 * Does not guess numbers or widen the page window.
 */
export async function searchCutOneNumberOcr({
  starts = [],
  captures = [],
  recognize = null,
  cache = null,
  cacheContext = null,
  onProgress = null,
  pageLimit = CUT_ONE_SEARCH_PAGE_LIMIT,
  totalPages = null,
} = {}) {
  const limit = Number.isInteger(totalPages) && totalPages > 0
    ? Math.min(pageLimit, totalPages)
    : pageLimit;
  const captureByPos = new Map();
  for (const capture of captures ?? []) {
    captureByPos.set(`p${capture.pageNumber}:r${capture.rowNumber}`, capture);
  }
  const ordered = [...(starts ?? [])]
    .filter((start) => Number(start.pageNumber) >= 1 && Number(start.pageNumber) <= limit)
    .sort(pdfOrder);
  const ocrReads = new Map();
  const ranPositions = [];
  let stoppedAt = null;
  let stopReason = ordered.length === 0 ? "no-search-starts" : "exhausted-search-window";
  for (let index = 0; index < ordered.length; index += 1) {
    const start = ordered[index];
    const pos = start.userPosition
      ?? (start.pageNumber != null && start.slot != null ? `p${start.pageNumber}:r${start.slot}` : null);
    if (!pos) continue;
    const capture = captureByPos.get(pos);
    if (!capture) continue;
    ranPositions.push(pos);
    if (typeof onProgress === "function") {
      onProgress({ done: ranPositions.length, total: ordered.length, phase: "cut-1-search" });
    }
    const batch = await finishSharedCutNumberOcr({
      captures: [capture],
      recognize,
      cache,
      cacheContext,
    });
    const read = batch.get(pos) ?? null;
    if (read) ocrReads.set(pos, read);
    const merged = mergeNumberRead({
      reason: "unique",
      userPosition: pos,
      pageNumber: start.pageNumber,
      slot: start.slot,
    }, read);
    if (Number.isInteger(merged.integer) && merged.integer === 1) {
      stoppedAt = pos;
      stopReason = "first-normalized-1";
      if (typeof onProgress === "function") {
        onProgress({
          done: ranPositions.length,
          total: ordered.length,
          phase: "cut-1-search",
          stoppedAt,
        });
      }
      break;
    }
  }
  return {
    ocrReads,
    ran: ranPositions.length,
    ranPositions,
    searchedStarts: ordered.length,
    pageLimit: limit,
    stoppedAt,
    stopReason,
  };
}

export async function finishSharedCutNumberOcr({
  captures = [],
  recognize = null,
  cache = null,
  cacheContext = null,
  onProgress = null,
} = {}) {
  if (typeof recognize !== "function" || captures.length === 0) {
    return new Map();
  }
  const session = createCutNumberOcrSession({ recognize, cache, cacheContext });
  for (const capture of captures) {
    session.onCutNumberRegion({
      pageNumber: capture.pageNumber,
      rowNumber: capture.rowNumber,
      reason: "unique",
      pixels: capture.pixels,
      region: capture.region,
    });
  }
  const results = await session.finish({ onProgress });
  const byKey = new Map();
  for (const read of results) {
    byKey.set(`p${read.pageNumber}:r${read.rowNumber}`, read);
  }
  return byKey;
}

export function mergeNumberRead(pending, ocr) {
  const uniqueReason = pending?.reason === "unique" ? "unique" : (pending?.reason ?? "unread");
  if (!ocr) {
    const classified = classifyCutNumberRaw(null, { uniqueReason });
    return {
      ...pending,
      origin: "unread",
      cutNumber: null,
      integer: null,
      raw: null,
      glyph: classified.glyph,
      kind: classified.status,
      status: uniqueReason === "unique" ? "未読" : classified.status,
      note: uniqueReason === "unique" ? "OCRモデルなし、または認識なし" : pending?.reason,
    };
  }
  const classified = classifyCutNumberRaw(ocr.raw, {
    uniqueReason,
    confidence: ocr.confidence,
    darkPixels: ocr.starInk?.darkPixels ?? ocr.darkPixels ?? null,
  });
  const integer = Number.isInteger(classified.integer) && classified.integer > 0
    ? classified.integer
    : null;
  return {
    ...pending,
    origin: integer != null ? "ocr" : "unread",
    cutNumber: integer,
    integer,
    raw: classified.raw ?? ocr.raw ?? null,
    glyph: classified.glyph,
    kind: classified.status,
    status: classified.status,
    confidence: classified.confidence ?? ocr.confidence ?? null,
    bankProbe: ocr.bankProbe === true,
    bankIdentity: ocr.bankIdentity ?? null,
    bankReason: ocr.bankReason ?? null,
    note: integer != null
      ? `既存classifyCutNumberRaw（${classified.status}）`
      : "正規化不能のため未読",
  };
}

export function durationFramesByStartFromTargets(targets = []) {
  const map = new Map();
  for (const row of targets) {
    if (row?.outcome !== "selected") continue;
    if (row.durationRead?.dualOk !== true) continue;
    if (!Number.isInteger(row.durationRead.frames) || row.durationRead.frames < 1) continue;
    if (typeof row.startKey !== "string" || row.startKey.length === 0) continue;
    if (map.has(row.startKey)) continue;
    map.set(row.startKey, row.durationRead.frames);
  }
  return map;
}
