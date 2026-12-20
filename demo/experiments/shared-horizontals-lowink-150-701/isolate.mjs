/**
 * 150.701 isolated shared horizontals from lower-ink columns.
 * Hypothesis: prefer columns whose 007 inkDensity is lower. Not a named
 * column. PIC is not excluded by rule.
 *
 * Reuses 007 observePageGrid inkDensity / clusters / strip peaks,
 * EXP-005 page-support clustering, 338 header+place, 694 PIC-by-order.
 * No new numeric thresholds.
 */
import { observePageGrid } from "../../js/auto-acquire/detect-page-grid.js";
import { cropImageData } from "../../js/auto-acquire/detect-table-boundary.js";
import {
  BOUNDARY_TOLERANCE,
  MIN_SUPPORTING_PAGES,
  clusterNormalizedPositions,
} from "../../js/auto-acquire/shared-format.js";
import { applySharedFormatRows, distinguishHeader } from "../shared-format-rows-150-338/template.mjs";
import {
  applyAToGrid,
  placeDrafts,
  sharedPaperByOrder,
} from "../shared-format-isolate-150-694/isolate.mjs";

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

function interiorFraction(fraction) {
  return Number.isFinite(fraction) && fraction > 0.02 && fraction < 0.98;
}

function columnRoles(columns = []) {
  const last = columns.length - 1;
  return columns.map((column, index) => {
    let role = `mid${index}`;
    if (index === 0) role = "cut";
    else if (index === 1) role = "pic";
    else if (index === last && last > 1) role = "time";
    return { index, role, left: column.left, right: column.right };
  });
}

export function observeColumn(imageData, box) {
  if (!imageData || !(box?.right > box?.left) || !(box?.bottom > box?.top)) {
    return { ok: false, reason: "box-missing" };
  }
  const crop = cropImageData(imageData, box);
  if (!(crop.width > 1) || !(crop.height > 1)) return { ok: false, reason: "crop-too-small" };
  const observed = observePageGrid(crop);
  const densities = (observed.rowEvidence?.bands ?? []).map((band) => band.inkDensity).filter(Number.isFinite);
  const mapY = (tableY) => box.top + tableY * (box.bottom - box.top);
  const clusters = observed.rowEvidence?.clusters ?? [];
  const peaks = [];
  for (const band of observed.rowEvidence?.bands ?? []) {
    for (const peak of band.peaks ?? []) peaks.push({ tableY: peak.y, quiet: band.quiet === true });
  }
  return {
    ok: true,
    inkDensity: median(densities),
    bandDensities: densities,
    clusters,
    peaks,
    mapY,
  };
}

export function pageColumns(grid, imageData, paper) {
  const layout = applySharedFormatRows(grid, {
    ...paper,
    applicable: paper?.applicable === true,
    bodyRows: [],
    header: null,
  }, paper?.named?.picture ?? null);
  const roles = columnRoles(layout.columns ?? []);
  const box = layout.box;
  const columns = roles.map((role) => {
    const colBox = { left: role.left, right: role.right, top: box.top, bottom: box.bottom };
    const observed = observeColumn(imageData, colBox);
    return { ...role, observed };
  });
  return { box, columns };
}

export function pdfWideLowestInkColumn(pageColumnsList) {
  const indexes = pageColumnsList[0]?.columns?.map((column) => column.index) ?? [];
  const ranked = indexes.map((index) => {
    const densities = pageColumnsList
      .map((page) => page.columns.find((column) => column.index === index)?.observed?.inkDensity)
      .filter(Number.isFinite);
    return { index, medianDensity: median(densities), pages: densities.length };
  }).sort((a, b) => {
    if (a.medianDensity == null) return 1;
    if (b.medianDensity == null) return -1;
    return a.medianDensity - b.medianDensity || a.index - b.index;
  });
  return {
    ranked,
    selectedIndex: ranked[0]?.index ?? null,
    hypothesis: "pdf-wide lowest 007 inkDensity column; names are labels only",
  };
}

export function observationsFromColumn(grid, column) {
  const span = grid.boundary?.bottom - grid.boundary?.top;
  if (!(span > 0) || !column?.observed?.ok) return [];
  const items = [];
  const pageNumber = grid.pageNumber;
  for (const cluster of column.observed.clusters ?? []) {
    const pageY = column.observed.mapY(cluster.y);
    const fraction = (pageY - grid.boundary.top) / span;
    if (!interiorFraction(fraction)) continue;
    items.push({
      x: fraction,
      pageNumber,
      source: cluster.accepted === true ? "007-accepted" : "007-rejected",
      accepted: cluster.accepted === true,
      columnIndex: column.index,
    });
  }
  for (const peak of column.observed.peaks ?? []) {
    const pageY = column.observed.mapY(peak.tableY);
    const fraction = (pageY - grid.boundary.top) / span;
    if (!interiorFraction(fraction)) continue;
    items.push({
      x: fraction,
      pageNumber,
      source: "007-strip-peak",
      accepted: false,
      quiet: peak.quiet === true,
      columnIndex: column.index,
    });
  }
  return items;
}

export function sharedBodyFromObservations(observations, successfulPageCount) {
  const clusters = clusterNormalizedPositions(observations, { tolerance: BOUNDARY_TOLERANCE });
  const kept = clusters.filter((cluster) => (
    cluster.support >= MIN_SUPPORTING_PAGES
    && cluster.support * 2 > successfulPageCount
  ));
  const interiors = kept.map((cluster) => cluster.x).sort((a, b) => a - b);
  const fractions = [0, ...interiors, 1];
  const split = distinguishHeader(fractions);
  return {
    clusters: clusters.map((cluster) => ({
      fraction: cluster.x,
      support: cluster.support,
      pageNumbers: cluster.pageNumbers,
      majority: cluster.support >= MIN_SUPPORTING_PAGES && cluster.support * 2 > successfulPageCount,
    })),
    kept,
    fractions,
    split,
    successfulPageCount,
    source: "low-ink-column-007-then-exp-005",
  };
}

export function runLowInkSharedHorizontals(analyses, imageByPage) {
  const aGrids = analyses.map((grid) => {
    const image = imageByPage.get(grid.pageNumber);
    return image ? applyAToGrid(grid, image).grid : grid;
  });
  const paper = sharedPaperByOrder(aGrids);
  const donors = [];
  const pageColumnsList = [];
  for (const grid of aGrids) {
    if (grid?.boundary?.ok !== true || (grid.tableRelative?.columns?.length ?? 0) < 3) continue;
    const image = imageByPage.get(grid.pageNumber);
    if (!image) continue;
    donors.push(grid);
    pageColumnsList.push({ pageNumber: grid.pageNumber, ...pageColumns(grid, image, paper) });
  }
  const choice = pdfWideLowestInkColumn(pageColumnsList);
  const observations = [];
  for (let index = 0; index < donors.length; index += 1) {
    const grid = donors[index];
    const page = pageColumnsList[index];
    const column = page.columns.find((item) => item.index === choice.selectedIndex);
    observations.push(...observationsFromColumn(grid, column));
  }
  const shared = sharedBodyFromObservations(observations, donors.length);
  const placed = placeDrafts(aGrids, paper, shared.split, { pictureFromOrder: true });
  return {
    paper,
    donors: donors.length,
    choice,
    pageColumnsList,
    shared,
    placed,
  };
}

export { applyAToGrid, placeDrafts, sharedPaperByOrder };
