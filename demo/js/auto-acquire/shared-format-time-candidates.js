/**
 * Dev-only TIME reads for the shared-format range path.
 * Candidates stay beside the registration plan. This module does not
 * write durationFrames, Timeline, or project state.
 */
import {
  TIME_DARK_THRESHOLD,
  TIME_EDGE_DARK_FRACTION,
  TIME_MAX_EDGE_THICKNESS,
  locateTimeColumn,
  timeCellRect,
} from "../cut-time-region.js";
import { measureTimeMarks } from "../cut-time-position.js";
import { timeOcrCropE, timeOcrCropG } from "../time-duration-ocr-accuracy.js";
import { decideDualTimeReads, interpretTimeOcrText } from "../time-duration-ocr-pilot.js";
import { planProvisionalDevRegistration } from "./cut-provisional-dev-registration.js";
import { applySharedFormatRows, sharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";

function slotKey(page, slot) {
  return `${page}:${slot}`;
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
    rgbaBase64: btoa(binary),
  };
}

function visionLines(lines) {
  return (lines ?? []).map((line) => String(line).trim()).filter((line) => line.length > 0);
}

/** Per-line interpretTimeOcrText. Same frames collapse; distinct frames hold. */
export function readVisionDuration(lines) {
  const texts = visionLines(lines);
  if (texts.length === 0) {
    return { ok: false, text: "", frames: null, lines: texts, separated: false };
  }
  const unique = [];
  const firstByFrames = new Map();
  for (const line of texts) {
    const parsed = interpretTimeOcrText(line);
    if (parsed.ok !== true) continue;
    if (firstByFrames.has(parsed.durationFrames)) continue;
    firstByFrames.set(parsed.durationFrames, parsed);
    unique.push(parsed.durationFrames);
  }
  if (unique.length === 1) {
    const parsed = firstByFrames.get(unique[0]);
    return {
      ok: true,
      text: parsed.normalized,
      frames: parsed.durationFrames,
      lines: texts,
      separated: texts.length > 1,
    };
  }
  return {
    ok: false,
    text: "",
    frames: null,
    lines: texts,
    separated: texts.length > 1,
  };
}

export function interpretVisionTimePair(recognized) {
  if (!recognized || recognized.availability === "unsupported") {
    return { availability: "unsupported", dualOk: false, frames: null, e: "", g: "", eLines: [], gLines: [] };
  }
  if (recognized.availability !== "supported") {
    return { availability: "error", dualOk: false, frames: null, e: "", g: "", eLines: [], gLines: [] };
  }
  const cell = readVisionDuration(recognized.cell?.lines);
  const rule = readVisionDuration(recognized.ruleBand?.lines);
  const dual = cell.ok && rule.ok ? decideDualTimeReads(cell.text, rule.text) : { ok: false };
  return {
    availability: "supported",
    dualOk: dual.ok === true,
    frames: dual.ok ? dual.candidate.durationFrames : null,
    e: cell.text,
    g: rule.text,
    eLines: cell.lines,
    gLines: rule.lines,
    separated: cell.separated || rule.separated,
  };
}

function darkAt(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < TIME_DARK_THRESHOLD;
}

/** Ink rows inside one TIME cell, after the existing vertical-rule test. Thin edge bands are omitted. */
export function contentWritingBands(imageData, rect) {
  if (!imageData?.data || !rect) return [];
  const x0 = rect.x0;
  const x1 = rect.x1;
  const y0 = rect.y0;
  const y1 = rect.y1;
  const height = y1 - y0 + 1;
  const width = x1 - x0 + 1;
  if (height < 8 || width < 8 || x0 < 0 || y0 < 0 || x1 >= imageData.width || y1 >= imageData.height) return [];
  const verticalRule = [];
  for (let x = x0; x <= x1; x += 1) {
    let dark = 0;
    for (let y = y0; y <= y1; y += 1) {
      if (darkAt(imageData, x, y)) dark += 1;
    }
    verticalRule.push(dark / height >= TIME_EDGE_DARK_FRACTION);
  }
  const ink = [];
  for (let y = y0; y <= y1; y += 1) {
    let dark = 0;
    let index = 0;
    for (let x = x0; x <= x1; x += 1, index += 1) {
      if (verticalRule[index]) continue;
      if (darkAt(imageData, x, y)) dark += 1;
    }
    ink.push(dark > 0);
  }
  const bands = [];
  let start = null;
  for (let index = 0; index < ink.length; index += 1) {
    if (ink[index]) {
      if (start == null) start = index;
    } else if (start != null) {
      bands.push({ y0: y0 + start, y1: y0 + index - 1 });
      start = null;
    }
  }
  if (start != null) bands.push({ y0: y0 + start, y1 });
  return bands.filter((band) => band.y1 - band.y0 + 1 > TIME_MAX_EDGE_THICKNESS);
}

export function chooseDurationRead(detail) {
  if (!detail) return null;
  const fullOk = detail.full?.dualOk === true;
  const baselineOk = detail.baseline?.dualOk === true;
  const fullE = detail.full?.e ?? "";
  const fullG = detail.full?.g ?? "";
  let chosen = null;
  let readKind = "cell";
  if (fullOk && baselineOk && detail.full.frames !== detail.baseline.frames) {
    chosen = detail.baseline;
    readKind = "baseline";
  } else if (fullOk) {
    chosen = detail.full;
  } else if (baselineOk) {
    chosen = detail.baseline;
    readKind = "baseline";
  } else {
    chosen = detail.bandCount >= 2 ? (detail.baseline ?? detail.full) : detail.full;
    readKind = detail.bandCount >= 2 ? "baseline" : "cell";
  }
  if (!chosen) return null;
  return {
    ...chosen,
    readKind,
    bandCount: detail.bandCount ?? 0,
    fullE,
    fullG,
  };
}

export function selectEndDurationRegion(marksFromEnd = []) {
  for (const mark of marksFromEnd) {
    if (mark?.state === "empty") continue;
    if (mark?.state === "mark") return { at: mark.at, outcome: "selected" };
    return { at: null, outcome: "region-unknown" };
  }
  return { at: null, outcome: "region-unknown" };
}

export function durationFramesByStartKey(timeRead) {
  const map = new Map();
  if (timeRead?.availability !== "supported") return map;
  for (const row of timeRead.rows ?? []) {
    if (row?.outcome !== "one-candidate") continue;
    if (typeof row.startKey !== "string" || row.startKey.length === 0) continue;
    if (!Number.isInteger(row.frames) || row.frames < 1) continue;
    if (map.has(row.startKey)) continue;
    map.set(row.startKey, row.frames);
  }
  return map;
}

export function classifyCutTimeReads({ marksFromEnd = [], dualByAt = null } = {}) {
  const markCount = marksFromEnd.filter((mark) => mark?.state === "mark").length;
  const region = selectEndDurationRegion(marksFromEnd);
  if (region.outcome !== "selected") {
    return { outcome: "region-unknown", markCount, frames: null, regionAt: null };
  }
  if (dualByAt == null) {
    return { outcome: "vision-unavailable", markCount, frames: null, regionAt: region.at };
  }
  const dual = dualByAt.get(region.at);
  if (!dual?.dualOk) {
    return { outcome: "unread", markCount, frames: null, regionAt: region.at };
  }
  return {
    outcome: "one-candidate",
    markCount,
    frames: dual.frames,
    regionAt: region.at,
    readKind: dual.readKind ?? "cell",
  };
}

function registeredCuts(report, plan) {
  const startByKey = new Map((report?.merged ?? []).map((start) => [start.key, start]));
  return (plan?.cuts ?? []).filter((cut) => cut.withheld !== true).map((cut) => {
    const start = startByKey.get(cut.startKey) ?? {};
    const pageNumber = Number.isInteger(start.pageNumber) ? start.pageNumber : cut.pageNumber;
    const slot = Number.isInteger(start.slot)
      ? start.slot
      : (Number.isInteger(start.rowIndex) ? start.rowIndex : cut.rowIndex);
    return {
      startKey: cut.startKey,
      pageNumber,
      slot,
      durationFrames: cut.durationFrames,
    };
  }).filter((cut) => Number.isInteger(cut.pageNumber) && Number.isInteger(cut.slot))
    .sort((a, b) => a.pageNumber - b.pageNumber || a.slot - b.slot || String(a.startKey).localeCompare(String(b.startKey)));
}

function formatSlots(tableAnalyses) {
  const template = sharedFormatRows(tableAnalyses ?? []);
  const slots = [];
  for (const grid of tableAnalyses ?? []) {
    const placed = applySharedFormatRows(grid, template, null);
    (placed.bodyRows ?? []).forEach((row, index) => {
      if (!(row.bottom > row.top)) return;
      slots.push({
        page: grid.pageNumber,
        slot: index + 1,
        top: row.top,
        bottom: row.bottom,
      });
    });
  }
  slots.sort((a, b) => a.page - b.page || a.slot - b.slot);
  return { template, slots };
}

function ownedSlots(cuts, slots) {
  const startAt = cuts.map((cut) => slots.findIndex((slot) => slot.page === cut.pageNumber && slot.slot === cut.slot));
  return cuts.map((cut, index) => {
    const at = startAt[index];
    if (at < 0) return [];
    const nextAt = index + 1 < cuts.length ? startAt[index + 1] : slots.length;
    const end = nextAt < 0 ? slots.length : nextAt;
    return slots.slice(at, Math.max(at, end));
  });
}

function focusIndexes(ranges, focusSlots) {
  if (!Array.isArray(focusSlots) || focusSlots.length === 0) return null;
  const wanted = new Set(focusSlots.map((slot) => `${slot.page}:${slot.slot}`));
  const indexes = [];
  ranges.forEach((owned, index) => {
    if (owned.some((slot) => wanted.has(`${slot.page}:${slot.slot}`))) indexes.push(index);
  });
  return indexes;
}

export async function readSharedFormatTimeCandidates({
  report,
  tableAnalyses,
  withPage,
  invoke = null,
  planOptions = {},
  focusSlots = null,
} = {}) {
  const plan = planProvisionalDevRegistration(report, planOptions);
  if (!plan?.ok) {
    return {
      availability: "plan-failed",
      message: plan?.message ?? "",
      cuts: 0,
      oneCandidate: 0,
      unread: 0,
      conflict: 0,
      visionUnavailable: 0,
      durationFramesUntouched: true,
      rows: [],
    };
  }
  const cuts = registeredCuts(report, plan);
  const { template, slots } = formatSlots(tableAnalyses);
  const ranges = ownedSlots(cuts, slots);
  const focused = focusIndexes(ranges, focusSlots);
  const activeIndexes = focused ?? cuts.map((_, index) => index);
  const pagesNeeded = new Set(activeIndexes.flatMap((index) => (ranges[index] ?? []).map((slot) => slot.page)));
  const stateByAt = new Map();
  const visionOn = typeof invoke === "function";
  let availability = visionOn ? "supported" : "unavailable";
  if (typeof withPage === "function" && template?.applicable === true) {
    for (const pageNumber of [...pagesNeeded].sort((a, b) => a - b)) {
      await withPage(pageNumber, ({ imageData }) => {
        const grid = (tableAnalyses ?? []).find((item) => item.pageNumber === pageNumber);
        const placed = applySharedFormatRows(grid, template, null);
        const rows = (placed.bodyRows ?? []).map((row, index) => ({
          pageNumber,
          rowNumber: index + 1,
          top: row.top,
          bottom: row.bottom,
        })).filter((row) => row.bottom > row.top);
        const marks = measureTimeMarks({
          imageData,
          pictureLeft: placed.picture?.left,
          pictureRight: placed.picture?.right,
          columns: placed.columns,
          rows,
        });
        for (const mark of marks) stateByAt.set(slotKey(pageNumber, mark.rowNumber), mark.state);
        return null;
      });
    }
  }
  const regionByIndex = new Map();
  for (const index of activeIndexes) {
    const marksFromEnd = [...(ranges[index] ?? [])].reverse().map((slot) => ({
      at: slotKey(slot.page, slot.slot),
      state: stateByAt.get(slotKey(slot.page, slot.slot)) ?? "missing",
    }));
    regionByIndex.set(index, { marksFromEnd, region: selectEndDurationRegion(marksFromEnd) });
  }
  const selected = [...regionByIndex.values()]
    .map((item) => item.region)
    .filter((region) => region.outcome === "selected");
  const detailByAt = new Map();
  const pendingReads = [];
  if (visionOn && typeof withPage === "function" && template?.applicable === true && selected.length > 0) {
    const selectedAt = new Set(selected.map((region) => region.at));
    const ocrPages = [...new Set(selected.map((region) => Number(region.at.split(":")[0])))].sort((a, b) => a - b);
    for (const pageNumber of ocrPages) {
      await withPage(pageNumber, ({ imageData }) => {
        const grid = (tableAnalyses ?? []).find((item) => item.pageNumber === pageNumber);
        const placed = applySharedFormatRows(grid, template, null);
        const rows = (placed.bodyRows ?? []).map((row, index) => ({
          pageNumber,
          rowNumber: index + 1,
          top: row.top,
          bottom: row.bottom,
        })).filter((row) => row.bottom > row.top);
        const column = locateTimeColumn({
          pictureLeft: placed.picture?.left,
          pictureRight: placed.picture?.right,
          columns: placed.columns,
        });
        if (!column) return null;
        for (const row of rows) {
          const at = slotKey(pageNumber, row.rowNumber);
          if (!selectedAt.has(at)) continue;
          const cell = timeCellRect(column, row, imageData.width, imageData.height);
          if (!cell) continue;
          const bands = contentWritingBands(imageData, cell);
          const pushCrop = (role, source) => {
            const cropE = timeOcrCropE(source, imageData.width, imageData.height);
            const cropG = timeOcrCropG(source, imageData.width, imageData.height);
            const eImage = rgbaPayload(imageData, cropE);
            const gImage = rgbaPayload(imageData, cropG);
            if (!eImage || !gImage) return;
            pendingReads.push({
              at,
              role,
              bandCount: bands.length,
              pageNumber,
              rowNumber: row.rowNumber,
              cell: eImage,
              ruleBand: gImage,
            });
          };
          pushCrop("full", cell);
          if (bands.length >= 2) {
            const lower = bands[bands.length - 1];
            pushCrop("baseline", {
              x0: cell.x0,
              y0: lower.y0,
              x1: cell.x1,
              y1: lower.y1,
              width: cell.width,
              height: lower.y1 - lower.y0 + 1,
            });
          }
        }
        return null;
      });
    }
  }
  if (visionOn) {
    for (const job of pendingReads) {
      if (availability === "unsupported") break;
      let recognized;
      try {
        recognized = await invoke("recognize_time_images", {
          payload: {
            pageNumber: job.pageNumber,
            rowNumber: job.rowNumber,
            cell: job.cell,
            ruleBand: job.ruleBand,
          },
        });
      } catch {
        recognized = { availability: "error" };
      }
      const interpreted = interpretVisionTimePair(recognized);
      if (interpreted.availability === "unsupported") {
        availability = "unsupported";
        break;
      }
      const detail = detailByAt.get(job.at) ?? { bandCount: job.bandCount, full: null, baseline: null };
      detail.bandCount = job.bandCount;
      detail[job.role] = interpreted;
      detailByAt.set(job.at, detail);
    }
  }
  const dualByAt = visionOn ? new Map() : null;
  if (dualByAt) {
    for (const [at, detail] of detailByAt) {
      const chosen = chooseDurationRead(detail);
      if (chosen) dualByAt.set(at, chosen);
    }
  }
  const rows = activeIndexes.map((index) => {
    const cut = cuts[index];
    const packed = regionByIndex.get(index) ?? { marksFromEnd: [], region: { at: null, outcome: "region-unknown" } };
    const classified = classifyCutTimeReads({ marksFromEnd: packed.marksFromEnd, dualByAt });
    const dual = classified.regionAt ? dualByAt?.get(classified.regionAt) : null;
    const reads = classified.regionAt ? [{
      at: classified.regionAt,
      e: dual?.e ?? "",
      g: dual?.g ?? "",
      dualOk: dual?.dualOk === true,
      frames: dual?.frames ?? null,
      readKind: dual?.readKind ?? null,
      bandCount: dual?.bandCount ?? 0,
      fullE: dual?.fullE ?? "",
      fullG: dual?.fullG ?? "",
    }] : [];
    return {
      startKey: cut.startKey,
      at: `p${cut.pageNumber}:r${cut.slot}`,
      durationFrames: cut.durationFrames,
      reads,
      ...classified,
    };
  });
  const count = (outcome) => rows.filter((row) => row.outcome === outcome).length;
  return {
    availability,
    cuts: rows.length,
    planCuts: cuts.length,
    panels: plan.panels?.length ?? 0,
    focused: focused != null,
    oneCandidate: count("one-candidate"),
    unread: count("unread"),
    conflict: 0,
    regionUnknown: count("region-unknown"),
    visionUnavailable: count("vision-unavailable"),
    durationFramesUntouched: rows.every((row) => row.durationFrames === plan.cuts?.find((cut) => cut.startKey === row.startKey)?.durationFrames),
    rows,
  };
}
