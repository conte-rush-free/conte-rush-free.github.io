/**
 * 150.337 independent template.
 * One table, learned from pages that already share a column grid.
 * Full-width accepted rules only. No per-page column or row recount.
 * BOUNDARY_TOLERANCE and the 0.03 picture-width spread are existing values.
 */
import { BOUNDARY_TOLERANCE } from "../../js/auto-acquire/shared-format.js";
import { MIN_ACCEPT_COLUMNS } from "../../js/auto-acquire/detect-page-grid.js";

const EDGE_SPREAD = 0.03;

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

function columnCount(grid) {
  return grid?.tableRelative?.columns?.length ?? 0;
}

function edgeSpread(donors, index, side) {
  const values = donors.map((grid) => grid.tableRelative.columns[index][side]).filter(Number.isFinite);
  if (!values.length) return null;
  return Math.max(...values) - Math.min(...values);
}

function matchesMedian(grid, columns) {
  return columns.every((column, index) => {
    const local = grid.tableRelative.columns[index];
    return Math.abs(local.left - column.left) <= EDGE_SPREAD
      && Math.abs(local.right - column.right) <= EDGE_SPREAD;
  });
}

function rowFractions(donors) {
  const samples = [];
  for (const grid of donors) {
    const span = grid.boundary.bottom - grid.boundary.top;
    if (!(span > 0)) continue;
    for (const line of grid.tableRelative?.clusterTable ?? []) {
      if (line?.accepted !== true || !Number.isFinite(line.y)) continue;
      const fraction = (line.y - grid.boundary.top) / span;
      if (fraction <= 0.02 || fraction >= 0.98) continue;
      samples.push(fraction);
    }
  }
  samples.sort((a, b) => a - b);
  const clusters = [];
  for (const value of samples) {
    const last = clusters.at(-1);
    if (!last || value - last.values[0] > BOUNDARY_TOLERANCE) clusters.push({ values: [value] });
    else last.values.push(value);
  }
  const support = donors.length / 2;
  return [0, ...clusters.filter((cluster) => cluster.values.length >= support).map((cluster) => median(cluster.values)), 1];
}

export function sharedPaperTemplate(analyses = []) {
  const pages = analyses.length;
  const ready = analyses.filter((grid) => grid?.boundary?.ok === true && columnCount(grid) >= MIN_ACCEPT_COLUMNS);
  const counts = new Map();
  for (const grid of ready) counts.set(columnCount(grid), (counts.get(columnCount(grid)) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [modeCount, modePages] = ranked[0] ?? [0, 0];
  const secondPages = ranked[1]?.[1] ?? 0;
  const modal = ready.filter((grid) => columnCount(grid) === modeCount);
  const columns = [];
  for (let index = 0; index < modeCount; index += 1) {
    columns.push({
      left: median(modal.map((grid) => grid.tableRelative.columns[index].left)),
      right: median(modal.map((grid) => grid.tableRelative.columns[index].right)),
    });
  }
  const inliers = modal.filter((grid) => matchesMedian(grid, columns));
  const frame = {
    left: median(inliers.map((grid) => grid.boundary.left)),
    right: median(inliers.map((grid) => grid.boundary.right)),
    top: median(inliers.map((grid) => grid.boundary.top)),
    bottom: median(inliers.map((grid) => grid.boundary.bottom)),
  };
  const fractions = inliers.length ? rowFractions(inliers) : [0, 1];
  const spreads = [];
  for (let index = 0; index < modeCount; index += 1) {
    spreads.push({
      left: edgeSpread(inliers, index, "left"),
      right: edgeSpread(inliers, index, "right"),
    });
  }
  let reason = null;
  if (modeCount < MIN_ACCEPT_COLUMNS || inliers.length * 2 < pages) {
    reason = "no column grid is shared by half the pages";
  } else if (secondPages * 2 >= inliers.length) {
    reason = "a second column count is large enough to be another format";
  } else if (fractions.length < 4) {
    reason = "full-width rules do not repeat as one row structure";
  }
  const widest = columns.reduce((best, column) => Math.max(best, column.right - column.left), 0);
  const picture = columns.find((column) => column.right - column.left === widest) ?? null;
  return {
    applicable: reason == null,
    reason,
    pages,
    readyPages: ready.length,
    modeCount,
    modePages,
    secondPages,
    inliers: inliers.length,
    frame,
    columns,
    spreads,
    rowFractions: fractions,
    picture,
    tolerance: BOUNDARY_TOLERANCE,
    edgeSpread: EDGE_SPREAD,
  };
}

export function applySharedPaper(grid, template) {
  const frame = template.frame;
  const boundary = grid?.boundary;
  const near = boundary?.ok === true && ["left", "right", "top", "bottom"].every((side) => (
    Math.abs(boundary[side] - frame[side]) <= BOUNDARY_TOLERANCE
  ));
  const box = near
    ? { left: boundary.left, right: boundary.right, top: boundary.top, bottom: boundary.bottom }
    : { ...frame };
  const spanY = box.bottom - box.top;
  const spanX = box.right - box.left;
  const templateSpan = frame.right - frame.left;
  const rows = [];
  for (let index = 0; index < template.rowFractions.length - 1; index += 1) {
    const top = box.top + template.rowFractions[index] * spanY;
    const bottom = box.top + template.rowFractions[index + 1] * spanY;
    if (bottom > top) rows.push({ top, bottom, height: bottom - top });
  }
  const columns = template.columns.map((column) => {
    const left = box.left + ((column.left - frame.left) / templateSpan) * spanX;
    const right = box.left + ((column.right - frame.left) / templateSpan) * spanX;
    return { left, right, width: right - left };
  });
  return { alignedToPage: near, box, rows, columns };
}
