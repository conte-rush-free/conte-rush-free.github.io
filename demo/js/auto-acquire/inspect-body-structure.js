/**
 * EXP-008 body-structure diagnostic.
 * Lists raw PDF-wide shared horizontal clusters, intervals, and strong runs.
 * Does not choose a body start, infer row count, or change drafts.
 */

import {
  CLUSTER_MERGE_FRAC,
  STRONG_CLUSTER_SUPPORT_RATIO,
  aggregateRangeAnalyses,
} from "./aggregate-range.js";

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function near(value, target, mergeFrac = CLUSTER_MERGE_FRAC) {
  return (
    Number.isFinite(value) &&
    Number.isFinite(target) &&
    Math.abs(value - target) <= mergeFrac
  );
}

function median(values) {
  const sorted = (values ?? []).filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function coefficientOfVariation(values) {
  const nums = (values ?? []).filter((value) => Number.isFinite(value) && value >= 0);
  if (nums.length < 2) {
    return null;
  }
  const mean = nums.reduce((sum, value) => sum + value, 0) / nums.length;
  if (mean === 0) {
    return 0;
  }
  const variance =
    nums.reduce((sum, value) => sum + (value - mean) ** 2, 0) / nums.length;
  return round6(Math.sqrt(variance) / mean);
}

function emptyStructure(fromPage, toPage, reason) {
  return {
    range: { from: fromPage ?? null, to: toPage ?? null },
    totalPages: 0,
    boundarySuccessPages: 0,
    gridSuccessPages: 0,
    sharedBoundaries: [],
    sharedIntervals: [],
    strongIntervals: [],
    strongRuns: [],
    pages: [],
    adopted: false,
    reason: reason ?? "no pages in range",
  };
}

function intersectPageNumbers(left, right) {
  const rightSet = new Set(right ?? []);
  return (left ?? []).filter((pageNumber) => rightSet.has(pageNumber));
}

function pageHasLine(pageYs, target, mergeFrac = CLUSTER_MERGE_FRAC) {
  return (pageYs ?? []).some((value) => near(value, target, mergeFrac));
}

function buildSharedBoundaries(sharedRows, mergeFrac = CLUSTER_MERGE_FRAC) {
  const sorted = [...(sharedRows ?? [])]
    .filter((item) => Number.isFinite(item?.median))
    .sort((a, b) => a.median - b.median);
  const strongIndexes = [];
  const boundaries = sorted.map((item, index) => {
    const supportRatio = item.supportRatio ?? 0;
    const strong = supportRatio + 1e-9 >= STRONG_CLUSTER_SUPPORT_RATIO;
    if (strong) {
      strongIndexes.push(index);
    }
    return {
      index,
      medianTableRelativeY: round6(item.median),
      supportingPageCount: item.supportingPageCount ?? 0,
      supportRatio: round6(supportRatio),
      spread: round6(item.spread ?? 0),
      strong,
      weak: !strong,
      pageNumbers: [...(item.pageNumbers ?? [])],
      distanceFromPreviousStrong: null,
      distanceToNextStrong: null,
    };
  });
  for (const boundary of boundaries) {
    const prevStrong = [...strongIndexes]
      .reverse()
      .find((index) => index < boundary.index);
    const nextStrong = strongIndexes.find((index) => index > boundary.index);
    if (prevStrong != null) {
      boundary.distanceFromPreviousStrong = round6(
        boundary.medianTableRelativeY - boundaries[prevStrong].medianTableRelativeY,
      );
    }
    if (nextStrong != null) {
      boundary.distanceToNextStrong = round6(
        boundaries[nextStrong].medianTableRelativeY - boundary.medianTableRelativeY,
      );
    }
  }
  return { boundaries, mergeFrac };
}

function buildInterval(top, bottom, pages) {
  const bothPages = intersectPageNumbers(top.pageNumbers, bottom.pageNumbers);
  const boundaryPages = (pages ?? []).filter((page) => page.boundaryOk);
  let presentOnPageCount = 0;
  for (const page of boundaryPages) {
    const ys = page.acceptedRowYsTableRelative ?? [];
    if (
      pageHasLine(ys, top.medianTableRelativeY) &&
      pageHasLine(ys, bottom.medianTableRelativeY)
    ) {
      presentOnPageCount += 1;
    }
  }
  const supportBase = boundaryPages.length;
  return {
    fromBoundaryIndex: top.index,
    toBoundaryIndex: bottom.index,
    topY: top.medianTableRelativeY,
    bottomY: bottom.medianTableRelativeY,
    height: round6(bottom.medianTableRelativeY - top.medianTableRelativeY),
    topSupportRatio: top.supportRatio,
    bottomSupportRatio: bottom.supportRatio,
    supportRatioMin: round6(Math.min(top.supportRatio, bottom.supportRatio)),
    supportingBothPageCount: bothPages.length,
    supportingBothRatio: supportBase
      ? round6(bothPages.length / supportBase)
      : 0,
    pagePresentCount: presentOnPageCount,
    pagePresentRatio: supportBase ? round6(presentOnPageCount / supportBase) : 0,
  };
}

function buildSharedIntervals(boundaries, pages) {
  const intervals = [];
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    intervals.push(buildInterval(boundaries[index], boundaries[index + 1], pages));
  }
  return intervals;
}

function buildStrongIntervals(boundaries, pages) {
  const strong = boundaries.filter((item) => item.strong);
  const intervals = [];
  for (let index = 0; index < strong.length - 1; index += 1) {
    intervals.push(buildInterval(strong[index], strong[index + 1], pages));
  }
  return intervals;
}

function buildStrongRuns(boundaries, pages) {
  const strong = boundaries.filter((item) => item.strong);
  if (strong.length === 0) {
    return [];
  }
  const intervals = buildStrongIntervals(boundaries, pages);
  const heights = intervals.map((item) => item.height).filter(Number.isFinite);
  return [
    {
      boundaryCount: strong.length,
      intervalCount: intervals.length,
      startY: strong[0].medianTableRelativeY,
      endY: strong[strong.length - 1].medianTableRelativeY,
      boundaryIndexes: strong.map((item) => item.index),
      intervalHeights: heights.map(round6),
      supportRatios: strong.map((item) => item.supportRatio),
      medianIntervalHeight: round6(median(heights)),
      intervalHeightCV: coefficientOfVariation(heights),
    },
  ];
}

function matchPageLineToBoundary(tableY, boundaries, mergeFrac = CLUSTER_MERGE_FRAC) {
  let best = null;
  for (const boundary of boundaries) {
    const distance = Math.abs(tableY - boundary.medianTableRelativeY);
    if (distance > mergeFrac) {
      continue;
    }
    if (!best || distance < best.distance) {
      best = { boundary, distance };
    }
  }
  return best;
}

function summarizeBoundaryConsole(boundary) {
  return {
    i: boundary.index,
    y: boundary.medianTableRelativeY,
    pages: boundary.supportingPageCount,
    ratio: boundary.supportRatio,
    spread: boundary.spread,
    strong: boundary.strong,
    dPrev: boundary.distanceFromPreviousStrong,
    dNext: boundary.distanceToNextStrong,
  };
}

function summarizeIntervalConsole(interval) {
  return {
    from: interval.fromBoundaryIndex,
    to: interval.toBoundaryIndex,
    top: interval.topY,
    bottom: interval.bottomY,
    height: interval.height,
    topRatio: interval.topSupportRatio,
    bottomRatio: interval.bottomSupportRatio,
    minRatio: interval.supportRatioMin,
    both: interval.supportingBothPageCount,
    bothRatio: interval.supportingBothRatio,
    present: interval.pagePresentRatio,
  };
}

function summarizeRunConsole(run) {
  return {
    boundaries: run.boundaryCount,
    intervals: run.intervalCount,
    startY: run.startY,
    endY: run.endY,
    medianH: run.medianIntervalHeight,
    cv: run.intervalHeightCV,
    heights: (run.intervalHeights ?? []).map(round6).join(", "),
  };
}

export function inspectBodyStructureAnalyses(
  analyses,
  fromPage,
  toPage,
  { log } = {},
) {
  const range = aggregateRangeAnalyses(analyses, fromPage, toPage);
  const from = range.range?.from ?? null;
  const to = range.range?.to ?? null;
  const pages = range.pages ?? [];
  if (!pages.length) {
    return emptyStructure(from, to);
  }
  const { boundaries } = buildSharedBoundaries(range.sharedRows);
  const sharedIntervals = buildSharedIntervals(boundaries, pages);
  const strongIntervals = buildStrongIntervals(boundaries, pages);
  const strongRuns = buildStrongRuns(boundaries, pages);
  const result = {
    range: { from, to },
    totalPages: range.aggregate.totalPages,
    boundarySuccessPages: range.aggregate.boundarySuccessCount,
    gridSuccessPages: range.aggregate.gridSuccessCount,
    sharedBoundaries: boundaries,
    sharedIntervals,
    strongIntervals,
    strongRuns,
    pages,
    adopted: false,
    reason: null,
  };
  const logger = log ?? console;
  if (typeof logger.info === "function") {
    logger.info("EXP-008 body-structure diagnostic (raw shared horizontals, not adopted)", {
      range: result.range,
      totalPages: result.totalPages,
      boundarySuccessPages: result.boundarySuccessPages,
      gridSuccessPages: result.gridSuccessPages,
      sharedBoundaryCount: boundaries.length,
      strongBoundaryCount: boundaries.filter((item) => item.strong).length,
      strongRunCount: strongRuns.length,
      adopted: false,
    });
  }
  if (typeof logger.table === "function") {
    logger.table([
      {
        total: result.totalPages,
        boundaryOk: result.boundarySuccessPages,
        gridOk: result.gridSuccessPages,
        shared: boundaries.length,
        strong: boundaries.filter((item) => item.strong).length,
        intervals: sharedIntervals.length,
        strongIntervals: strongIntervals.length,
        runs: strongRuns.length,
        adopted: false,
      },
    ]);
    logger.table(boundaries.map(summarizeBoundaryConsole));
    logger.table(sharedIntervals.map(summarizeIntervalConsole));
    logger.table(strongRuns.map(summarizeRunConsole));
  }
  return result;
}

export function inspectBodyStructurePageAnalysis(
  analyses,
  pageNumber,
  { log } = {},
) {
  if (!Number.isInteger(pageNumber)) {
    return null;
  }
  const structure = inspectBodyStructureAnalyses(analyses, undefined, undefined, {
    log: { info() {}, table() {} },
  });
  const page = (structure.pages ?? []).find((item) => item.pageNumber === pageNumber);
  const analysis = (analyses ?? []).find((item) => item.pageNumber === pageNumber);
  if (!page && !analysis) {
    return {
      pageNumber,
      tableBoundary: null,
      acceptedHorizontals: [],
      unmatchedLocalLines: [],
      missingSharedLines: [],
      reason: "page-not-loaded",
    };
  }
  const tableBoundary = analysis?.boundary
    ? {
        ok: analysis.boundary.ok === true,
        left: analysis.boundary.left ?? null,
        top: analysis.boundary.top ?? null,
        right: analysis.boundary.right ?? null,
        bottom: analysis.boundary.bottom ?? null,
      }
    : {
        ok: page?.boundaryOk === true,
        left: page?.tableLeft ?? null,
        top: page?.tableTop ?? null,
        right: page?.tableRight ?? null,
        bottom: page?.tableBottom ?? null,
      };
  const pageYs = page?.acceptedRowYsTableRelative ?? [];
  const acceptedHorizontals = pageYs.map((tableY) => {
    const match = matchPageLineToBoundary(tableY, structure.sharedBoundaries);
    return {
      tableY: round6(tableY),
      sharedClusterIndex: match ? match.boundary.index : null,
      medianTableRelativeY: match ? match.boundary.medianTableRelativeY : null,
      sharedSupportRatio: match ? match.boundary.supportRatio : null,
      sharedStrong: match ? match.boundary.strong : false,
      unmatched: !match,
    };
  });
  const unmatchedLocalLines = acceptedHorizontals
    .filter((item) => item.unmatched)
    .map((item) => item.tableY);
  const missingSharedLines = structure.sharedBoundaries
    .filter((boundary) => !pageHasLine(pageYs, boundary.medianTableRelativeY))
    .map((boundary) => ({
      index: boundary.index,
      medianTableRelativeY: boundary.medianTableRelativeY,
      supportRatio: boundary.supportRatio,
      strong: boundary.strong,
    }));
  const result = {
    pageNumber,
    tableBoundary,
    acceptedHorizontals,
    unmatchedLocalLines,
    missingSharedLines,
    missingStrongSharedLines: missingSharedLines.filter((item) => item.strong),
  };
  const logger = log ?? console;
  if (typeof logger.info === "function") {
    logger.info("EXP-008 body-structure page diagnostic", {
      pageNumber,
      accepted: acceptedHorizontals.length,
      unmatched: unmatchedLocalLines.length,
      missingShared: missingSharedLines.length,
      missingStrong: result.missingStrongSharedLines.length,
    });
  }
  if (typeof logger.table === "function") {
    logger.table([
      {
        page: pageNumber,
        boundaryOk: tableBoundary.ok,
        accepted: acceptedHorizontals.length,
        unmatched: unmatchedLocalLines.length,
        missingShared: missingSharedLines.length,
        missingStrong: result.missingStrongSharedLines.length,
      },
    ]);
    logger.table(acceptedHorizontals);
    if (missingSharedLines.length) {
      logger.table(missingSharedLines);
    }
  }
  return result;
}
