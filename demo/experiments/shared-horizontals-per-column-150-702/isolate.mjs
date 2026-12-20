/**
 * 150.702 per-column shared-format check.
 * Applies 701 (007 column observe → EXP-005 → 338 → 694 PIC drafts)
 * to every column, ranked by PDF-wide 007 inkDensity.
 * Fallback: first 338-ok column in that order is a hypothesis, not a verdict.
 */
import {
  applyAToGrid,
  observationsFromColumn,
  pageColumns,
  pdfWideLowestInkColumn,
  placeDrafts,
  sharedBodyFromObservations,
  sharedPaperByOrder,
} from "../shared-horizontals-lowink-150-701/isolate.mjs";

export function runPerColumnSharedHorizontals(analyses, imageByPage) {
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
  const variants = [];
  for (const rank of choice.ranked) {
    const observations = [];
    for (let index = 0; index < donors.length; index += 1) {
      const column = pageColumnsList[index].columns.find((item) => item.index === rank.index);
      observations.push(...observationsFromColumn(donors[index], column));
    }
    const shared = sharedBodyFromObservations(observations, donors.length);
    const split = shared.split;
    const placed = placeDrafts(aGrids, paper, split, { pictureFromOrder: true });
    const panels = placed.placed.flatMap((page) => page.panels);
    variants.push({
      index: rank.index,
      medianDensity: rank.medianDensity,
      splitOk: split.ok === true,
      splitReason: split.reason ?? null,
      bodyN: split.bodyRows?.length ?? 0,
      header: split.header ?? null,
      bodyRows: split.bodyRows ?? [],
      kept: shared.kept.map((cluster) => ({
        fraction: cluster.x,
        support: cluster.support,
      })),
      draftN: placed.draftN,
      panels,
      observationN: observations.length,
    });
  }
  const fallback = variants.find((item) => item.splitOk === true) ?? null;
  return {
    paper,
    donors: donors.length,
    choice,
    pageColumnsList,
    variants,
    fallbackIndex: fallback?.index ?? null,
    fallbackHypothesis: "first 338-ok column in PDF-wide low-ink order; success is not judged correct by itself",
  };
}

export { applyAToGrid, placeDrafts, sharedPaperByOrder };
