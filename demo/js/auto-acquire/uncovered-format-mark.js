/**
 * Dev-only 150.267. A printed format row with no local cover is still
 * inspected by the existing CUT-column mark detector. A shaped mark is kept
 * as a start candidate. Strike and divided interior do not drop it.
 * Production registration does not import this module.
 */

import { darkComponents, parametersForRaster, selectNumberMark } from "../cut-boundary.js";
import { cutColumnFromAnalysis } from "./strong-run-row-ownership.js";

export function uncoveredMarkStart(slot, mark) {
  if (!slot || slot.class !== "C" || !mark) return null;
  if (!Number.isInteger(slot.pageNumber) || !Number.isInteger(slot.index)) return null;
  if (!Number.isFinite(slot.top) || !Number.isFinite(slot.bottom) || !(slot.bottom > slot.top)) return null;
  return {
    key: `${slot.pageNumber}:${slot.index}`,
    pageNumber: slot.pageNumber,
    top: slot.top,
    bottom: slot.bottom,
    rowIndex: slot.index,
    startKind: "uncovered-format-mark",
    rangeKind: "provisional",
    bankIdentity: "not-plan-c",
    numberOrigin: "unread",
    durationOrigin: "unresolved",
    origin: "uncovered-format-mark",
    officialCandidate: false,
    source: "uncovered-format-mark",
  };
}

export function measureFormatSlotMark(imageData, slot, cutColumn) {
  if (!imageData?.data || !slot || !cutColumn) return null;
  if (!Number.isFinite(slot.top) || !Number.isFinite(slot.bottom)) return null;
  const params = parametersForRaster(imageData.width);
  const cell = {
    x: cutColumn.left * imageData.width,
    right: cutColumn.right * imageData.width,
    y: slot.top * imageData.height,
    bottom: slot.bottom * imageData.height,
  };
  if (!(cell.right > cell.x) || !(cell.bottom > cell.y)) return null;
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const components = darkComponents(raw, cell, params);
  return selectNumberMark(components, cell.right - cell.x - params.inset * 2, params);
}

export async function recoverUncoveredFormatMarks({
  slots = [],
  existingKeys = [],
  withPage = null,
  analyses = [],
  measure = null,
} = {}) {
  const taken = new Set(existingKeys);
  const analysisByPage = new Map((analyses ?? []).map((item) => [item.pageNumber, item]));
  const byPage = new Map();
  for (const slot of slots ?? []) {
    if (slot?.class !== "C" || !Number.isFinite(slot.top)) continue;
    const key = `${slot.pageNumber}:${slot.index}`;
    if (taken.has(key)) continue;
    const list = byPage.get(slot.pageNumber) ?? [];
    list.push(slot);
    byPage.set(slot.pageNumber, list);
  }
  const starts = [];
  for (const [pageNumber, rows] of byPage) {
    const column = cutColumnFromAnalysis(analysisByPage.get(pageNumber));
    let pageImage = null;
    if (!measure && withPage && column) {
      pageImage = await withPage(pageNumber, (page) => page);
    }
    for (const slot of rows) {
      const mark = measure
        ? await measure(slot, column)
        : measureFormatSlotMark(pageImage?.imageData, slot, column);
      const start = uncoveredMarkStart(slot, mark);
      if (!start || taken.has(start.key)) continue;
      taken.add(start.key);
      starts.push(start);
    }
  }
  return starts;
}
