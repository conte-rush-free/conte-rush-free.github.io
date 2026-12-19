/**
 * 150.328 half-span split suppression for the localhost dev plan.
 * Off unless devHandsOn=1 and halfSpanFormat=1 on a non-tauri localhost.
 * Constants stay column gap 0.015, picture-width tolerance 0.03,
 * slot overlap 0.5, and the existing minContentHeight. No page exceptions.
 */
import { formatRowsForPage } from "./panel-format-union.js";
import { parametersForRaster } from "../cut-boundary.js";
import { isolatedHalfSpanBoundaries } from "../cut-visual-evidence.js";

export const HALF_SPAN_FORMAT_GLOBAL = "__CONTE_RUSH_CUT_HALF_SPAN_FORMAT";

function round(value) {
  return Number.isFinite(value) ? Number(value.toFixed(4)) : null;
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function supportRange(cluster, boundary) {
  const spans = cluster?.individualSupportingSpans ?? [];
  if (!spans.length || !boundary) return null;
  const width = boundary.right - boundary.left;
  if (!(width > 0)) return null;
  return {
    left: boundary.left + Math.min(...spans.map((item) => item.x0)) * width,
    right: boundary.left + Math.max(...spans.map((item) => item.x1)) * width,
  };
}

function linePlacement(range, picture, boundary) {
  if (!range || !picture || !(range.right > range.left)) return null;
  const gap = 0.015;
  const inside = Math.max(0, Math.min(range.right, picture.right) - Math.max(range.left, picture.left));
  const span = range.right - range.left;
  return {
    entersCutSide: range.left < picture.left - gap,
    reachesTableEdge: Boolean(boundary && range.right >= boundary.right - gap),
    insideFraction: inside / span,
  };
}

function pictureInteriorLine(range, picture, boundary) {
  const placement = linePlacement(range, picture, boundary);
  if (!placement) return false;
  return placement.entersCutSide === false
    && placement.reachesTableEdge === false
    && placement.insideFraction > 0.5;
}

export function isHalfSpanFormatEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.halfSpanFormat === false) return false;
  if (options.halfSpanFormat === true) return true;
  try {
    return globalThis[HALF_SPAN_FORMAT_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function halfSpanClusterFilter({
  analyses = [],
  pages = [],
  strongRun,
  sharedFormat,
  pageSize = new Map(),
} = {}) {
  const pictures = [];
  for (const page of pages ?? []) {
    const left = page?.structure?.pictureLeft;
    const right = page?.structure?.pictureRight;
    if (Number.isFinite(left) && Number.isFinite(right) && right - left >= 0.18) {
      pictures.push({ pageNumber: page.pageNumber, left, right, width: right - left });
    }
  }
  const widths = pictures.map((item) => item.width).sort((a, b) => a - b);
  const medianWidth = widths.length ? widths[Math.floor(widths.length / 2)] : null;
  const slots = [];
  const slotSource = new Map();
  for (const page of pages ?? []) {
    const analysis = (analyses ?? []).find((item) => item.pageNumber === page.pageNumber);
    const projected = formatRowsForPage({ analysis, strongRun, sharedFormat, page });
    slotSource.set(page.pageNumber, projected.rowStructure ?? (projected.ok ? "strong-run" : projected.reason));
    if (projected.ok) slots.push(...projected.rows);
  }
  const dropByPage = new Map();
  let suppressedLines = 0;
  for (const grid of analyses ?? []) {
    const pageNumber = grid.pageNumber;
    const size = pageSize.get(pageNumber);
    const drop = new Set();
    dropByPage.set(pageNumber, drop);
    if (!size?.width || !size?.height) continue;
    const minHeight = parametersForRaster(size.width).minContentHeight / size.height;
    const tableRows = grid.tableRelative?.rows ?? [];
    const pageSlots = slots.filter((slot) => slot.pageNumber === pageNumber);
    const picture = pictures.find((item) => item.pageNumber === pageNumber) ?? null;
    const pictureReliable = Boolean(
      picture
      && medianWidth
      && Math.abs(picture.width - medianWidth) <= 0.03
      && slotSource.get(pageNumber) !== "picture-column-rules",
    );
    const halfYs = new Set(
      isolatedHalfSpanBoundaries(grid.tableRelative?.clusterTable ?? [], tableRows, minHeight).map((y) => round(y)),
    );
    for (const cluster of grid.tableRelative?.clusters ?? []) {
      const y = round(cluster.pageY);
      if (!halfYs.has(y)) continue;
      const range = supportRange(cluster, grid.boundary);
      const parent = tableRows.find((row) => cluster.pageY > row.top && cluster.pageY < row.bottom);
      const parentSlots = parent
        ? pageSlots.filter((slot) => overlap(parent.top, parent.bottom, slot.top, slot.bottom) / (slot.bottom - slot.top) >= 0.5)
        : [];
      const interiorSlot = pageSlots.filter((slot) => cluster.pageY > slot.top + minHeight && cluster.pageY < slot.bottom - minHeight);
      if (pictureReliable && pictureInteriorLine(range, picture, grid.boundary) && parentSlots.length === 1 && interiorSlot.length === 1) {
        drop.add(y);
      }
    }
    suppressedLines += drop.size;
  }
  const filtered = (analyses ?? []).map((grid) => {
    const drop = dropByPage.get(grid.pageNumber);
    if (!drop?.size) return grid;
    return {
      ...grid,
      tableRelative: {
        ...grid.tableRelative,
        clusterTable: (grid.tableRelative?.clusterTable ?? []).filter((item) => !drop.has(round(item.y))),
      },
    };
  });
  return {
    analyses: filtered,
    suppressedLines,
    droppedPages: [...dropByPage.entries()].filter(([, drop]) => drop.size).map(([pageNumber]) => pageNumber),
  };
}
