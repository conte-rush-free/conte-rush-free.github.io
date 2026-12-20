/**
 * 150.705 isolated product connection.
 * 337 column-share gate after 694 A. Horizontals from 703.
 * 338 header/place. Inapplicable → existing T5 branch.
 * Does not change product js/, 419, 703, IndexedDB.
 */
import { applyAToGrid, labelColumnsByOrder, sharedPaperByOrder } from "../shared-format-isolate-150-694/isolate.mjs";
import { runPerColumnSharedHorizontals } from "../shared-horizontals-per-column-150-702/isolate.mjs";

export { labelColumnsByOrder };

export function connectSharedFormat705(analyses = [], imageByPage = new Map()) {
  const aGrids = analyses.map((grid) => {
    const image = imageByPage?.get?.(grid.pageNumber);
    return image ? applyAToGrid(grid, image).grid : grid;
  });
  const paper = sharedPaperByOrder(aGrids);
  const named = paper.named ?? labelColumnsByOrder(paper.columns ?? []);
  if (paper.applicable !== true) {
    return {
      applicable: false,
      reason: paper.reason ?? "shared-format-inapplicable",
      path: "t5-inapplicable",
      paper,
      named,
      aGrids,
      template: {
        ...paper,
        applicable: false,
        header: null,
        bodyRows: [],
        formatRowCount: 0,
        fallback: "per-page-format-rows",
        picture: named.picture ?? null,
      },
      selectedColumnIndex: null,
      isolated: null,
    };
  }
  const isolated = runPerColumnSharedHorizontals(analyses, imageByPage);
  const candidate = isolated.variants.find((item) => item.index === isolated.fallbackIndex) ?? null;
  if (candidate?.splitOk !== true) {
    return {
      applicable: false,
      reason: candidate?.splitReason ?? "header and body could not be separated",
      path: "t5-inapplicable",
      paper,
      named,
      aGrids,
      template: {
        ...paper,
        applicable: false,
        reason: candidate?.splitReason ?? "header and body could not be separated",
        header: null,
        bodyRows: [],
        formatRowCount: 0,
        fallback: "per-page-format-rows",
        picture: named.picture ?? null,
      },
      selectedColumnIndex: isolated.fallbackIndex,
      isolated,
    };
  }
  const template = {
    ...paper,
    applicable: true,
    reason: null,
    header: candidate.header,
    bodyRows: candidate.bodyRows,
    formatRowCount: candidate.bodyN,
    perPageRowBoundaryUsed: false,
    fallback: null,
    picture: named.picture ?? null,
    named,
    selectedColumnIndex: candidate.index,
    source: "150.705-337-gate-694-order-703-horiz-338-place",
  };
  return {
    applicable: true,
    reason: null,
    path: "simple-shared-705",
    paper,
    named,
    aGrids,
    template,
    selectedColumnIndex: candidate.index,
    isolated,
  };
}
