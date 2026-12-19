/**
 * Build an adoptable PDF-level printed sheet grid from EXP-008 range evidence.
 * Drafts only. Does not write panelStore / Cuts / Production Facts.
 */

import {
  BODY_Y0_FRAC,
  HEADER_Y0_FRAC,
  MIN_ACCEPT_ROWS,
  MIN_ROW_HEIGHT_FRAC,
} from "./detect-page-grid.js";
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

function analysesByPage(analyses) {
  const byPage = new Map();
  for (const analysis of analyses ?? []) {
    if (Number.isInteger(analysis?.pageNumber)) {
      byPage.set(analysis.pageNumber, analysis);
    }
  }
  return byPage;
}

function uniqueSorted(values) {
  return [...new Set((values ?? []).filter(Number.isFinite))].sort((a, b) => a - b);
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

function emptyBodyDiagnostics(reason) {
  return {
    bodyTopCandidate: null,
    bodyTopCandidateSource: null,
    bodyTopRejectionReason: reason,
    outside005HeaderBand: null,
  };
}

export function selectSharedBodyRows(
  clusters,
  {
    mergeFrac = CLUSTER_MERGE_FRAC,
    strongRatio = STRONG_CLUSTER_SUPPORT_RATIO,
  } = {},
) {
  const strong = (clusters ?? [])
    .filter((item) => item?.supportRatio >= strongRatio && Number.isFinite(item.median))
    .sort((a, b) => a.median - b.median);
  const interior = strong.filter(
    (item) => item.median > mergeFrac && item.median < 1 - mergeFrac,
  );
  if (interior.length < 1) {
    return {
      ok: false,
      rows: null,
      diagnostics: emptyBodyDiagnostics("no strong interior shared line"),
    };
  }
  const firstLine = interior[0].median;
  const followingHeights = [];
  for (let index = 0; index < interior.length - 1; index += 1) {
    followingHeights.push(interior[index + 1].median - interior[index].median);
  }
  const last = interior[interior.length - 1].median;
  if (1 - last >= MIN_ROW_HEIGHT_FRAC) {
    followingHeights.push(1 - last);
  }
  const medianFollow = median(
    followingHeights.filter((height) => height >= MIN_ROW_HEIGHT_FRAC),
  ) ?? median(followingHeights);
  const leadingHeight = firstLine;
  const outside005HeaderBand =
    firstLine < HEADER_Y0_FRAC || firstLine > BODY_Y0_FRAC;
  let bodyTop;
  let source;
  if (!Number.isFinite(medianFollow) || followingHeights.length === 0) {
    return {
      ok: false,
      rows: null,
      diagnostics: {
        bodyTopCandidate: round6(firstLine),
        bodyTopCandidateSource: "first-strong-interior",
        bodyTopRejectionReason: "no following shared body intervals",
        outside005HeaderBand,
      },
    };
  }
  if (leadingHeight + 1e-9 < medianFollow || leadingHeight < MIN_ROW_HEIGHT_FRAC) {
    bodyTop = firstLine;
    source =
      leadingHeight < MIN_ROW_HEIGHT_FRAC
        ? "first-strong-interior-below-min-row-height"
        : "first-strong-interior-after-shorter-leading-interval";
  } else {
    bodyTop = 0;
    source = "table-top-no-shorter-header";
  }
  const lines = uniqueSorted([
    bodyTop,
    ...interior.map((item) => item.median).filter((value) => value >= bodyTop - 1e-9),
  ]).filter((value) => value === bodyTop || value <= 1 - mergeFrac);
  if (lines.length < 2) {
    return {
      ok: false,
      rows: null,
      diagnostics: {
        bodyTopCandidate: round6(bodyTop),
        bodyTopCandidateSource: source,
        bodyTopRejectionReason: "not enough body lines after body top",
        outside005HeaderBand,
      },
    };
  }
  const rows = [];
  for (let index = 0; index < lines.length - 1; index += 1) {
    const top = lines[index];
    const bottom = lines[index + 1];
    if (!(bottom > top)) {
      return {
        ok: false,
        rows: null,
        diagnostics: {
          bodyTopCandidate: round6(bodyTop),
          bodyTopCandidateSource: source,
          bodyTopRejectionReason: "shared body geometry is invalid",
          outside005HeaderBand,
        },
      };
    }
    if (bottom - top < MIN_ROW_HEIGHT_FRAC) {
      continue;
    }
    rows.push({ top: round6(top), bottom: round6(bottom) });
  }
  if (!sharedRowGeometryIsValid(rows) || rows.length < MIN_ACCEPT_ROWS) {
    return {
      ok: false,
      rows: null,
      diagnostics: {
        bodyTopCandidate: round6(bodyTop),
        bodyTopCandidateSource: source,
        bodyTopRejectionReason: "not enough valid body rows",
        outside005HeaderBand,
      },
    };
  }
  return {
    ok: true,
    rows,
    tableTop: 0,
    headerBottom: bodyTop > 0 ? round6(bodyTop) : null,
    bodyTop: round6(bodyTop),
    bodyBottom: rows[rows.length - 1].bottom,
    diagnostics: {
      bodyTopCandidate: round6(bodyTop),
      bodyTopCandidateSource: source,
      bodyTopRejectionReason: null,
      outside005HeaderBand,
    },
  };
}

export function rowsFromStrongLinePositions(
  positions,
  { mergeFrac = CLUSTER_MERGE_FRAC, expectedRowCount = null } = {},
) {
  let lines = [...new Set((positions ?? []).filter(Number.isFinite))].sort(
    (a, b) => a - b,
  );
  lines = lines.filter((value) => value > mergeFrac && value < 1 - mergeFrac);
  const needed =
    Number.isInteger(expectedRowCount) && expectedRowCount > 0
      ? expectedRowCount + 1
      : null;
  if (needed != null && lines.length < needed) {
    if (lines[0] == null || lines[0] > mergeFrac) {
      lines = [0, ...lines];
    }
    if (lines[lines.length - 1] == null || 1 - lines[lines.length - 1] > mergeFrac) {
      lines = [...lines, 1];
    }
  }
  if (lines.length < 2) {
    return null;
  }
  const rows = [];
  for (let index = 0; index < lines.length - 1; index += 1) {
    const top = lines[index];
    const bottom = lines[index + 1];
    if (!(bottom > top)) {
      return null;
    }
    rows.push({ top: round6(top), bottom: round6(bottom) });
  }
  if (needed != null && rows.length !== expectedRowCount) {
    return null;
  }
  return rows.length > 0 ? rows : null;
}

export function sharedRowGeometryIsValid(rows) {
  if (!Array.isArray(rows) || rows.length < 1) {
    return false;
  }
  let prevBottom = -Infinity;
  for (const row of rows) {
    if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom)) {
      return false;
    }
    if (!(row.bottom > row.top)) {
      return false;
    }
    if (row.top < prevBottom) {
      return false;
    }
    prevBottom = row.bottom;
  }
  return true;
}

export function projectTableRowsToPage(rows, boundary) {
  if (!boundary?.ok) {
    return null;
  }
  const span = boundary.bottom - boundary.top;
  if (!(span > 0) || !sharedRowGeometryIsValid(rows)) {
    return null;
  }
  const projected = [];
  for (const row of rows) {
    const top = boundary.top + row.top * span;
    const bottom = boundary.top + row.bottom * span;
    if (!(bottom > top)) {
      return null;
    }
    projected.push({ top: round6(top), bottom: round6(bottom) });
  }
  return projected;
}

export function buildAdoptableSharedGrid(analyses, fromPage, toPage) {
  const byPage = analysesByPage(analyses);
  const range = aggregateRangeAnalyses(analyses, fromPage, toPage);
  if (range.sharedStructure?.likelySinglePrintedFormat !== true) {
    return {
      ok: false,
      reason: "shared printed format is not safe",
      rows: null,
      tableTop: 0,
      headerBottom: null,
      bodyTop: null,
      bodyBottom: null,
      bodyTopCandidate: null,
      bodyTopCandidateSource: null,
      bodyTopRejectionReason: "shared printed format is not safe",
      range,
      byPage,
    };
  }
  const body = selectSharedBodyRows(range.sharedRows);
  if (!body.ok) {
    return {
      ok: false,
      reason: body.diagnostics?.bodyTopRejectionReason ?? "header/body boundary is not safe",
      rows: null,
      tableTop: 0,
      headerBottom: null,
      bodyTop: body.diagnostics?.bodyTopCandidate ?? null,
      bodyBottom: null,
      bodyTopCandidate: body.diagnostics?.bodyTopCandidate ?? null,
      bodyTopCandidateSource: body.diagnostics?.bodyTopCandidateSource ?? null,
      bodyTopRejectionReason: body.diagnostics?.bodyTopRejectionReason ?? null,
      range,
      byPage,
    };
  }
  return {
    ok: true,
    reason: null,
    rows: body.rows,
    tableTop: body.tableTop,
    headerBottom: body.headerBottom,
    bodyTop: body.bodyTop,
    bodyBottom: body.bodyBottom,
    bodyTopCandidate: body.diagnostics.bodyTopCandidate,
    bodyTopCandidateSource: body.diagnostics.bodyTopCandidateSource,
    bodyTopRejectionReason: null,
    range,
    byPage,
  };
}

export function sharedGridRowsForPage(sharedGrid, pageNumber) {
  if (sharedGrid?.ok !== true) {
    return null;
  }
  const analysis = sharedGrid.byPage?.get?.(pageNumber);
  if (!analysis?.boundary?.ok) {
    return null;
  }
  return projectTableRowsToPage(sharedGrid.rows, analysis.boundary);
}
