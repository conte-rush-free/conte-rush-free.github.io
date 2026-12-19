/**
 * EXP-008 strong-run body-format candidate diagnostic.
 * Evaluates the unique strong horizontal run. Does not adopt drafts or Panels.
 */

import {
  CLUSTER_MERGE_FRAC,
  aggregateRangeAnalyses,
} from "./aggregate-range.js";
import { inspectBodyStructureAnalyses } from "./inspect-body-structure.js";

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

function emptyCandidate(fromPage, toPage, reason) {
  return {
    range: { from: fromPage ?? null, to: toPage ?? null },
    totalPages: 0,
    boundarySuccessPages: 0,
    gridSuccessPages: 0,
    likelySinglePrintedFormat: false,
    candidate: null,
    candidateValid: false,
    rejectionReason: reason ?? "no pages in range",
    pageProjections: [],
    draftComparison: [],
    adopted: false,
  };
}

function readDraftSnapshot(readPageDraft, pageNumber) {
  if (typeof readPageDraft !== "function") {
    return null;
  }
  try {
    return readPageDraft(pageNumber) ?? null;
  } catch {
    return null;
  }
}

function projectTableY(page, tableY) {
  if (
    !page?.boundaryOk ||
    !Number.isFinite(page.tableTop) ||
    !Number.isFinite(page.tableBottom) ||
    !Number.isFinite(tableY)
  ) {
    return null;
  }
  return round6(page.tableTop + tableY * (page.tableBottom - page.tableTop));
}

function orderedPositive(values) {
  if (!values.length) {
    return false;
  }
  for (let index = 1; index < values.length; index += 1) {
    if (
      !Number.isFinite(values[index]) ||
      !Number.isFinite(values[index - 1]) ||
      values[index] <= values[index - 1]
    ) {
      return false;
    }
  }
  return values.every(Number.isFinite);
}

function evaluateCandidate(structure, likelySinglePrintedFormat) {
  const runs = structure.strongRuns ?? [];
  const strong = (structure.sharedBoundaries ?? []).filter((item) => item.strong);
  const intervals = structure.strongIntervals ?? [];
  if (runs.length !== 1) {
    return {
      candidate: null,
      candidateValid: false,
      rejectionReason: runs.length === 0 ? "no-strong-run" : "multiple-strong-runs",
    };
  }
  const run = runs[0];
  const boundaryYs = (run.boundaryIndexes ?? []).map((index) => {
    const boundary = (structure.sharedBoundaries ?? []).find((item) => item.index === index);
    return boundary?.medianTableRelativeY ?? null;
  });
  const boundarySupportRatios = (run.boundaryIndexes ?? []).map((index) => {
    const boundary = (structure.sharedBoundaries ?? []).find((item) => item.index === index);
    return boundary?.supportRatio ?? null;
  });
  const intervalSupportRatios = intervals.map((item) => item.supportingBothRatio);
  const intervalHeights = [...(run.intervalHeights ?? [])];
  const rowCount = Number.isInteger(run.boundaryCount)
    ? run.boundaryCount - 1
    : null;
  const candidate = {
    boundaryCount: run.boundaryCount,
    intervalCount: run.intervalCount,
    rowCount,
    startY: run.startY,
    endY: run.endY,
    boundaryYs: boundaryYs.map(round6),
    intervalHeights: intervalHeights.map(round6),
    boundarySupportRatios: boundarySupportRatios.map(round6),
    intervalSupportRatios: intervalSupportRatios.map(round6),
    medianIntervalHeight: run.medianIntervalHeight,
    intervalHeightCV: run.intervalHeightCV,
  };
  const allStrong = strong.length === run.boundaryCount && strong.every((item) => item.strong);
  const ordered = orderedPositive(boundaryYs);
  const positiveIntervals = intervalHeights.every((height) => Number.isFinite(height) && height > 0);
  let rejectionReason = null;
  if (run.boundaryCount < 2) {
    rejectionReason = "insufficient-boundaries";
  } else if (!ordered) {
    rejectionReason = "unordered-or-inverted-boundaries";
  } else if (!positiveIntervals) {
    rejectionReason = "non-positive-interval";
  } else if (!allStrong) {
    rejectionReason = "run-includes-weak-boundary";
  } else if (likelySinglePrintedFormat !== true) {
    rejectionReason = "not-single-printed-format";
  }
  return {
    candidate,
    candidateValid: rejectionReason == null,
    rejectionReason,
  };
}

function projectPage(page, candidate) {
  const boundaryYs = candidate?.boundaryYs ?? [];
  const projectedBoundaryYs = boundaryYs.map((tableY) => projectTableY(page, tableY));
  const projectedIntervals = [];
  for (let index = 0; index < projectedBoundaryYs.length - 1; index += 1) {
    const top = projectedBoundaryYs[index];
    const bottom = projectedBoundaryYs[index + 1];
    projectedIntervals.push({
      top,
      bottom,
      height: Number.isFinite(top) && Number.isFinite(bottom) ? round6(bottom - top) : null,
    });
  }
  const localYs = page.acceptedRowYsTableRelative ?? [];
  const localMatching = [];
  const missingCandidateBoundaries = [];
  for (const tableY of boundaryYs) {
    const match = localYs.find((value) => near(value, tableY));
    if (match != null) {
      localMatching.push(round6(match));
    } else {
      missingCandidateBoundaries.push(round6(tableY));
    }
  }
  const extraLocalBoundaries = localYs
    .filter((value) => !boundaryYs.some((tableY) => near(value, tableY)))
    .map(round6);
  const geometryValid =
    page.boundaryOk === true &&
    orderedPositive(projectedBoundaryYs.filter(Number.isFinite)) &&
    projectedBoundaryYs.every(Number.isFinite) &&
    projectedIntervals.every((item) => item.height > 0);
  return {
    pageNumber: page.pageNumber,
    projectedBoundaryYs,
    projectedIntervals,
    projectedRowCount: candidate?.rowCount ?? null,
    localMatchingStrongBoundaries: localMatching,
    missingCandidateBoundaries,
    extraLocalBoundaries,
    geometryValid,
  };
}

function compareDraft(page, projection, snapshot) {
  const frames = snapshot?.frames ?? [];
  const last = frames[frames.length - 1];
  const currentFirstDraftTop = Number.isFinite(snapshot?.firstDraftTop)
    ? snapshot.firstDraftTop
    : Number.isFinite(frames[0]?.y)
      ? frames[0].y
      : null;
  const currentLastDraftBottom =
    last && Number.isFinite(last.y) && Number.isFinite(last.height)
      ? round6(last.y + last.height)
      : null;
  const candidateFirstTop = projection.projectedBoundaryYs[0] ?? null;
  const candidateLastBottom =
    projection.projectedBoundaryYs[projection.projectedBoundaryYs.length - 1] ?? null;
  const tableHeight =
    page.boundaryOk && Number.isFinite(page.tableTop) && Number.isFinite(page.tableBottom)
      ? page.tableBottom - page.tableTop
      : null;
  const firstTopDelta =
    Number.isFinite(currentFirstDraftTop) && Number.isFinite(candidateFirstTop)
      ? round6(currentFirstDraftTop - candidateFirstTop)
      : null;
  const lastBottomDelta =
    Number.isFinite(currentLastDraftBottom) && Number.isFinite(candidateLastBottom)
      ? round6(currentLastDraftBottom - candidateLastBottom)
      : null;
  const currentDraftCount = Number.isInteger(snapshot?.draftCount)
    ? snapshot.draftCount
    : null;
  const close = (delta) =>
    Number.isFinite(delta) && Number.isFinite(tableHeight) && Math.abs(delta) <= CLUSTER_MERGE_FRAC * tableHeight;
  const geometryMatches =
    Number.isInteger(currentDraftCount) &&
    Number.isInteger(projection.projectedRowCount) &&
    currentDraftCount === projection.projectedRowCount &&
    close(firstTopDelta) &&
    close(lastBottomDelta);
  return {
    pageNumber: page.pageNumber,
    currentDraftStrategy: snapshot?.strategy ?? snapshot?.pipelineOrigin ?? null,
    currentDraftCount,
    candidateRowCount: projection.projectedRowCount,
    currentFirstDraftTop,
    candidateFirstTop,
    firstTopDelta,
    currentLastDraftBottom,
    candidateLastBottom,
    geometryMatches,
  };
}

export function rowsFromStrongRunCandidate(candidate) {
  const ys = (candidate?.boundaryYs ?? []).filter(Number.isFinite);
  if (ys.length < 2) {
    return null;
  }
  const rows = [];
  let prevBottom = -Infinity;
  for (let index = 0; index < ys.length - 1; index += 1) {
    const top = ys[index];
    const bottom = ys[index + 1];
    if (!(bottom > top) || top < prevBottom) {
      return null;
    }
    rows.push({ top: round6(top), bottom: round6(bottom) });
    prevBottom = bottom;
  }
  return rows;
}

export function projectStrongRunCandidateToBoundary(candidate, boundary) {
  const rows = rowsFromStrongRunCandidate(candidate);
  if (!rows || !boundary?.ok) {
    return null;
  }
  const span = boundary.bottom - boundary.top;
  if (!(span > 0)) {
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

export function inspectStrongRunCandidateAnalyses(
  analyses,
  fromPage,
  toPage,
  { log, readPageDraft } = {},
) {
  const structure = inspectBodyStructureAnalyses(analyses, fromPage, toPage, {
    log: { info() {}, table() {} },
  });
  const range = aggregateRangeAnalyses(analyses, fromPage, toPage);
  const from = structure.range?.from ?? range.range?.from ?? null;
  const to = structure.range?.to ?? range.range?.to ?? null;
  if (!(structure.pages ?? []).length) {
    return emptyCandidate(from, to);
  }
  const likelySinglePrintedFormat =
    range.sharedStructure?.likelySinglePrintedFormat === true;
  const evaluated = evaluateCandidate(structure, likelySinglePrintedFormat);
  const pages = (structure.pages ?? []).filter((page) => page.boundaryOk);
  const pageProjections = evaluated.candidate
    ? pages.map((page) => projectPage(page, evaluated.candidate))
    : [];
  const draftComparison = evaluated.candidate
    ? pages.map((page, index) =>
        compareDraft(
          page,
          pageProjections[index],
          readDraftSnapshot(readPageDraft, page.pageNumber),
        ),
      )
    : [];
  const result = {
    range: { from, to },
    totalPages: structure.totalPages,
    boundarySuccessPages: structure.boundarySuccessPages,
    gridSuccessPages: structure.gridSuccessPages,
    likelySinglePrintedFormat,
    candidate: evaluated.candidate,
    candidateValid: evaluated.candidateValid,
    rejectionReason: evaluated.rejectionReason,
    pageProjections,
    draftComparison,
    adopted: false,
  };
  const logger = log ?? console;
  if (typeof logger.info === "function") {
    logger.info("EXP-008 strong-run candidate (observation only, not adopted)", {
      range: result.range,
      candidateValid: result.candidateValid,
      rejectionReason: result.rejectionReason,
      rowCount: evaluated.candidate?.rowCount ?? null,
      startY: evaluated.candidate?.startY ?? null,
      endY: evaluated.candidate?.endY ?? null,
      adopted: false,
    });
  }
  if (typeof logger.table === "function") {
    logger.table([
      {
        total: result.totalPages,
        boundaryOk: result.boundarySuccessPages,
        gridOk: result.gridSuccessPages,
        single: likelySinglePrintedFormat,
        valid: result.candidateValid,
        rows: evaluated.candidate?.rowCount ?? null,
        startY: evaluated.candidate?.startY ?? null,
        endY: evaluated.candidate?.endY ?? null,
        reject: result.rejectionReason,
        adopted: false,
      },
    ]);
    if (evaluated.candidate) {
      logger.table([
        {
          boundaries: evaluated.candidate.boundaryCount,
          intervals: evaluated.candidate.intervalCount,
          rows: evaluated.candidate.rowCount,
          startY: evaluated.candidate.startY,
          endY: evaluated.candidate.endY,
          medianH: evaluated.candidate.medianIntervalHeight,
          cv: evaluated.candidate.intervalHeightCV,
          heights: evaluated.candidate.intervalHeights.join(", "),
        },
      ]);
    }
    const mismatches = draftComparison.filter((item) => item.geometryMatches !== true);
    if (mismatches.length) {
      logger.table(
        mismatches.map((item) => ({
          page: item.pageNumber,
          strategy: item.currentDraftStrategy,
          drafts: item.currentDraftCount,
          rows: item.candidateRowCount,
          firstDelta: item.firstTopDelta,
          match: item.geometryMatches,
        })),
      );
    }
  }
  return result;
}
