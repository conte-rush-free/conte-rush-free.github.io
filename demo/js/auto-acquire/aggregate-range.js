/**
 * EXP-008 PDF-wide range diagnostics.
 * Observes printed sheet grid geometry only. Does not create drafts or Panels.
 */

export const CLUSTER_MERGE_FRAC = 0.035;
export const STRONG_CLUSTER_SUPPORT_RATIO = 2 / 3;

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function countMap(values) {
  const map = {};
  for (const value of values) {
    const key = String(value);
    map[key] = (map[key] ?? 0) + 1;
  }
  return map;
}

function axisStats(values) {
  const nums = values.filter(Number.isFinite);
  if (nums.length === 0) {
    return { median: null, min: null, max: null, spread: null, count: 0 };
  }
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return {
    median: round6(median(nums)),
    min: round6(min),
    max: round6(max),
    spread: round6(max - min),
    count: nums.length,
  };
}

function distributionObservation(map) {
  const entries = Object.entries(map)
    .map(([key, count]) => ({ value: Number(key), count }))
    .sort((a, b) => b.count - a.count || a.value - b.value);
  const total = entries.reduce((sum, item) => sum + item.count, 0);
  const top = entries[0] ?? null;
  const second = entries[1] ?? null;
  const dominantRatio = top && total ? top.count / total : 0;
  const competing =
    !top ||
    dominantRatio < STRONG_CLUSTER_SUPPORT_RATIO ||
    (second != null && second.count * 2 >= top.count);
  return {
    distribution: map,
    dominantValue: top?.value ?? null,
    dominantCount: top?.count ?? 0,
    dominantRatio: round6(dominantRatio),
    competing,
  };
}

export function summarizePageAnalysis(analysis) {
  const boundary = analysis?.boundary ?? {};
  const table = analysis?.tableRelative;
  const acceptedRows = (table?.clusterTable ?? []).filter((item) => item.accepted);
  const acceptedCols = (table?.peakTable ?? []).filter((item) => item.accepted);
  return {
    pageNumber: Number.isInteger(analysis?.pageNumber) ? analysis.pageNumber : null,
    boundaryOk: boundary.ok === true,
    boundaryConfidence: boundary.confidence ?? 0,
    tableLeft: boundary.left ?? null,
    tableTop: boundary.top ?? null,
    tableRight: boundary.right ?? null,
    tableBottom: boundary.bottom ?? null,
    tableWidth: boundary.width ?? null,
    tableHeight: boundary.height ?? null,
    gridOk: analysis?.ok === true,
    rowCount: table?.rowCount ?? 0,
    columnCount: table?.columnCount ?? 0,
    acceptedRowYsTableRelative: acceptedRows
      .map((item) => item.tableY)
      .filter(Number.isFinite),
    acceptedColumnXsTableRelative: acceptedCols
      .map((item) => item.tableX)
      .filter(Number.isFinite),
    rejectionReason:
      analysis?.rejectionReason ?? boundary.rejectionReason ?? null,
  };
}

export function clusterNormalizedPositions(
  samples,
  { mergeFrac = CLUSTER_MERGE_FRAC, supportBase = 0 } = {},
) {
  const sorted = [...(samples ?? [])]
    .filter((item) => Number.isFinite(item?.position))
    .sort((a, b) => a.position - b.position || (a.pageNumber ?? 0) - (b.pageNumber ?? 0));
  const groups = [];
  for (const sample of sorted) {
    const last = groups[groups.length - 1];
    const lastPos = last ? last.positions[last.positions.length - 1] : null;
    if (last && lastPos != null && sample.position - lastPos <= mergeFrac) {
      last.positions.push(sample.position);
      last.pageNumbers.add(sample.pageNumber);
      continue;
    }
    groups.push({
      positions: [sample.position],
      pageNumbers: new Set([sample.pageNumber]),
    });
  }
  const denom = supportBase > 0 ? supportBase : 0;
  return groups.map((group) => {
    const pages = [...group.pageNumbers].filter(Number.isInteger).sort((a, b) => a - b);
    const min = Math.min(...group.positions);
    const max = Math.max(...group.positions);
    return {
      median: round6(median(group.positions)),
      supportingPageCount: pages.length,
      supportRatio: denom ? round6(pages.length / denom) : 0,
      spread: round6(max - min),
      pageNumbers: pages,
    };
  });
}

function pageNumbersInRange(fromPage, toPage) {
  const pages = [];
  for (let page = fromPage; page <= toPage; page += 1) {
    pages.push(page);
  }
  return pages;
}

export function aggregateRangeAnalyses(analyses, fromPage, toPage) {
  const byPage = new Map();
  for (const analysis of analyses ?? []) {
    if (Number.isInteger(analysis?.pageNumber)) {
      byPage.set(analysis.pageNumber, analysis);
    }
  }
  const known = [...byPage.keys()].sort((a, b) => a - b);
  const from = Number.isInteger(fromPage) ? fromPage : known[0] ?? null;
  const to = Number.isInteger(toPage) ? toPage : known[known.length - 1] ?? null;
  if (!Number.isInteger(from) || !Number.isInteger(to)) {
    return {
      range: { from: null, to: null },
      pages: [],
      missingPageNumbers: [],
      aggregate: {
        totalPages: 0,
        boundarySuccessCount: 0,
        boundarySuccessRate: 0,
        gridSuccessCount: 0,
        gridSuccessRate: 0,
        boundaryFailurePages: [],
        gridFailurePages: [],
        rowCountDistribution: {},
        columnCountDistribution: {},
      },
      outerBoundary: {
        left: axisStats([]),
        top: axisStats([]),
        right: axisStats([]),
        bottom: axisStats([]),
        pageNumbers: [],
      },
      sharedRows: [],
      sharedColumns: [],
      sharedStructure: {
        note: "printed sheet grid observation only; not semantic Panel count",
        rowCounts: distributionObservation({}),
        columnCounts: distributionObservation({}),
        likelySinglePrintedFormat: false,
      },
    };
  }
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  const requested = pageNumbersInRange(low, high);
  const pages = [];
  const missingPageNumbers = [];
  for (const pageNumber of requested) {
    const analysis = byPage.get(pageNumber);
    if (!analysis) {
      missingPageNumbers.push(pageNumber);
      continue;
    }
    pages.push(summarizePageAnalysis(analysis));
  }
  const boundaryOkPages = pages.filter((page) => page.boundaryOk);
  const gridOkPages = pages.filter((page) => page.gridOk);
  const totalPages = pages.length;
  const rowSamples = [];
  const colSamples = [];
  for (const page of boundaryOkPages) {
    for (const position of page.acceptedRowYsTableRelative) {
      rowSamples.push({ position, pageNumber: page.pageNumber });
    }
    for (const position of page.acceptedColumnXsTableRelative) {
      colSamples.push({ position, pageNumber: page.pageNumber });
    }
  }
  const supportBase = boundaryOkPages.length;
  const sharedRows = clusterNormalizedPositions(rowSamples, { supportBase });
  const sharedColumns = clusterNormalizedPositions(colSamples, { supportBase });
  const rowCounts = distributionObservation(
    countMap(boundaryOkPages.map((page) => page.rowCount)),
  );
  const columnCounts = distributionObservation(
    countMap(boundaryOkPages.map((page) => page.columnCount)),
  );
  const strongSharedRows = sharedRows.filter(
    (item) => item.supportRatio >= STRONG_CLUSTER_SUPPORT_RATIO,
  );
  return {
    range: { from: low, to: high },
    pages,
    missingPageNumbers,
    aggregate: {
      totalPages,
      boundarySuccessCount: boundaryOkPages.length,
      boundarySuccessRate: totalPages
        ? round6(boundaryOkPages.length / totalPages)
        : 0,
      gridSuccessCount: gridOkPages.length,
      gridSuccessRate: totalPages ? round6(gridOkPages.length / totalPages) : 0,
      boundaryFailurePages: pages
        .filter((page) => !page.boundaryOk)
        .map((page) => page.pageNumber),
      gridFailurePages: pages
        .filter((page) => !page.gridOk)
        .map((page) => page.pageNumber),
      rowCountDistribution: rowCounts.distribution,
      columnCountDistribution: columnCounts.distribution,
    },
    outerBoundary: {
      left: axisStats(boundaryOkPages.map((page) => page.tableLeft)),
      top: axisStats(boundaryOkPages.map((page) => page.tableTop)),
      right: axisStats(boundaryOkPages.map((page) => page.tableRight)),
      bottom: axisStats(boundaryOkPages.map((page) => page.tableBottom)),
      pageNumbers: boundaryOkPages.map((page) => page.pageNumber),
    },
    sharedRows,
    sharedColumns,
    sharedStructure: {
      note: "printed sheet grid observation only; not semantic Panel count",
      rowCounts,
      columnCounts,
      strongSharedRowClusterCount: strongSharedRows.length,
      likelySinglePrintedFormat:
        !rowCounts.competing &&
        !columnCounts.competing &&
        strongSharedRows.length >= 2,
    },
  };
}

function pageConsoleRow(summary) {
  return {
    page: summary.pageNumber,
    boundaryOk: summary.boundaryOk,
    confidence: summary.boundaryConfidence,
    left: summary.tableLeft,
    top: summary.tableTop,
    right: summary.tableRight,
    bottom: summary.tableBottom,
    width: summary.tableWidth,
    height: summary.tableHeight,
    gridOk: summary.gridOk,
    rows: summary.rowCount,
    cols: summary.columnCount,
    rowYs: summary.acceptedRowYsTableRelative.map(round6).join(", "),
    colXs: summary.acceptedColumnXsTableRelative.map(round6).join(", "),
    reject: summary.rejectionReason,
  };
}

function clusterConsoleRow(cluster) {
  return {
    median: cluster.median,
    pages: cluster.supportingPageCount,
    ratio: cluster.supportRatio,
    spread: cluster.spread,
    pageNumbers: cluster.pageNumbers.join(", "),
  };
}

export function inspectRangeAnalyses(analyses, fromPage, toPage, { log } = {}) {
  const result = aggregateRangeAnalyses(analyses, fromPage, toPage);
  const logger = log ?? console;
  if (typeof logger.info === "function") {
    logger.info("EXP-008 range diagnostic (printed sheet grid, not Panel count)", {
      range: result.range,
      missingPageNumbers: result.missingPageNumbers,
      sharedStructure: result.sharedStructure,
    });
  }
  if (typeof logger.table === "function") {
    logger.table(result.pages.map(pageConsoleRow));
    logger.table([
      {
        total: result.aggregate.totalPages,
        boundaryOk: result.aggregate.boundarySuccessCount,
        boundaryRate: result.aggregate.boundarySuccessRate,
        gridOk: result.aggregate.gridSuccessCount,
        gridRate: result.aggregate.gridSuccessRate,
        boundaryFail: result.aggregate.boundaryFailurePages.join(", "),
        gridFail: result.aggregate.gridFailurePages.join(", "),
      },
    ]);
    logger.table([
      {
        leftMedian: result.outerBoundary.left.median,
        leftSpread: result.outerBoundary.left.spread,
        topMedian: result.outerBoundary.top.median,
        topSpread: result.outerBoundary.top.spread,
        rightMedian: result.outerBoundary.right.median,
        rightSpread: result.outerBoundary.right.spread,
        bottomMedian: result.outerBoundary.bottom.median,
        bottomSpread: result.outerBoundary.bottom.spread,
      },
    ]);
    logger.table(result.sharedRows.map(clusterConsoleRow));
    logger.table(result.sharedColumns.map(clusterConsoleRow));
  }
  return result;
}
