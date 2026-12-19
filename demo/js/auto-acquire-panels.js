/**
 * EXP-003: convert detected PDF-frame geometry into ordinary current Panels.
 * Duplicate check is geometry-only. No Candidate schema. No Cut creation.
 */

import { adoptedPictureColumnRows } from "./auto-acquire/picture-bounds-handoff.js";
import { formatAcquireProgressView } from "./auto-acquire/acquire-progress-150-423.js";
import { clampRect } from "./panel-overlay.js?v=layout-b2-1";
import { sourceDraftIdOf } from "./panel-store.js?v=panel-link-002";
import {
  applyPictureRuleOutset,
  computePictureRuleOutset,
  estimatePictureRuleThickness,
} from "./picture-rule-outset.js?v=picture-rule-1";
import {
  clampFrameBelowHeaderLabel,
  firstRowTopForHeader,
} from "./picture-header-frame.js?v=phase3-cut160-reprise-046b";

export const AUTO_ACQUIRE_IOU = 0.75;
export const AUTO_ACQUIRE_RENDER_SCALE = 2;
export const AUTO_ACQUIRE_HISTORY_LABEL = "候補Frameを取得";

export function rectIou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  if (union <= 0) {
    return 0;
  }
  return inter / union;
}

export function isPdfCrop(item) {
  return (
    item &&
    Number.isInteger(item.pageNumber) &&
    Number.isFinite(item.x) &&
    Number.isFinite(item.y) &&
    Number.isFinite(item.width) &&
    Number.isFinite(item.height)
  );
}

export function isSamePdfCrop(a, b, iouThreshold = AUTO_ACQUIRE_IOU) {
  if (!isPdfCrop(a) || !isPdfCrop(b)) {
    return false;
  }
  if (a.pageNumber !== b.pageNumber) {
    return false;
  }
  return rectIou(a, b) >= iouThreshold;
}

export function toPanelCrop(frame, pageNumber) {
  return {
    pageNumber,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
  };
}

export function flattenDetectedPages(pages) {
  const crops = [];
  for (const page of pages ?? []) {
    for (const frame of page.frames ?? []) {
      crops.push(toPanelCrop(frame, page.pageNumber));
    }
  }
  return crops;
}

export const DRAFT_SOURCE_DETECTED = "detected";
export const DRAFT_SOURCE_FORMAT_FALLBACK = "format-fallback";
export const DRAFT_SOURCE_SHARED_GRID = "shared-grid-baseline";
export const DRAFT_SOURCE_STRONG_RUN = "strong-run-baseline";
export const DRAFT_SOURCE_PICTURE_COLUMN = "picture-column-rows";
export const DRAFT_SOURCE_USER = "user";
export const DEFAULT_USER_DRAFT_RECT = {
  x: 0.18,
  y: 0.28,
  width: 0.64,
  height: 0.14,
};

function isFiniteRect(frame) {
  return (
    Number.isFinite(frame?.x) &&
    Number.isFinite(frame?.y) &&
    Number.isFinite(frame?.width) &&
    Number.isFinite(frame?.height) &&
    frame.width > 0 &&
    frame.height > 0
  );
}

export function usableRowGeometry(rows) {
  const list = [];
  for (const row of rows ?? []) {
    if (
      !Number.isFinite(row?.top) ||
      !Number.isFinite(row?.bottom) ||
      !(row.bottom > row.top)
    ) {
      continue;
    }
    list.push({ top: row.top, bottom: row.bottom });
  }
  return list.length > 0 ? list : null;
}

export function framesFromSharedColumn(rows, sharedFormat) {
  const left = sharedFormat?.pictureLeft;
  const right = sharedFormat?.pictureRight;
  const width = right - left;
  if (!(width > 0)) {
    return [];
  }
  const frames = [];
  for (const row of rows ?? []) {
    const height = row.bottom - row.top;
    if (!(height > 0)) {
      continue;
    }
    frames.push({
      x: left,
      y: row.top,
      width,
      height,
    });
  }
  return frames;
}

export function majorityFallbackRows(pages, sharedFormat) {
  const supporting = new Set(sharedFormat?.supportingPages ?? []);
  const fromSupport = [];
  const fromPicture = [];
  for (const page of pages ?? []) {
    const rows = usableRowGeometry(page?.structure?.rows);
    if (!rows) {
      continue;
    }
    if (supporting.has(page.pageNumber)) {
      fromSupport.push(rows);
    } else if (page?.structure?.pictureFound) {
      fromPicture.push(rows);
    }
  }
  const candidates = fromSupport.length > 0 ? fromSupport : fromPicture;
  if (candidates.length === 0) {
    return null;
  }
  const votes = new Map();
  for (const rows of candidates) {
    votes.set(rows.length, (votes.get(rows.length) ?? 0) + 1);
  }
  let bestCount = null;
  let bestVotes = -1;
  for (const [count, countVotes] of votes) {
    if (
      countVotes > bestVotes ||
      (countVotes === bestVotes && (bestCount == null || count < bestCount))
    ) {
      bestVotes = countVotes;
      bestCount = count;
    }
  }
  return candidates.find((rows) => rows.length === bestCount) ?? null;
}

function roundDiag(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function rowDiag(row, index) {
  return {
    index,
    y: roundDiag(row.top),
    height: roundDiag(row.bottom - row.top),
    top: roundDiag(row.top),
    bottom: roundDiag(row.bottom),
  };
}

function projectTableValue(boundary, tableValue) {
  if (!boundary?.ok || !Number.isFinite(tableValue)) {
    return null;
  }
  const span = boundary.bottom - boundary.top;
  if (!(span > 0)) {
    return null;
  }
  return roundDiag(boundary.top + tableValue * span);
}

export function inspectPageDrafts(drafts, pageSummaries, pageNumber, sharedGrid = null) {
  const frames = draftsForPage(drafts, pageNumber);
  const summary =
    (pageSummaries ?? []).find((page) => page.pageNumber === pageNumber) ?? null;
  const sources = [...new Set(frames.map((frame) => frame.source))];
  let pipelineOrigin = null;
  if (sources.includes(DRAFT_SOURCE_STRONG_RUN) && sources.length === 1) {
    pipelineOrigin = DRAFT_SOURCE_STRONG_RUN;
  } else if (sources.includes(DRAFT_SOURCE_SHARED_GRID) && sources.length === 1) {
    pipelineOrigin = DRAFT_SOURCE_SHARED_GRID;
  } else if (sources.includes("format-fallback") && sources.length === 1) {
    pipelineOrigin = "format-fallback";
  } else if (summary?.exp006Accepted) {
    pipelineOrigin = "exp006-in-column";
  } else if (summary?.recoveredFromSharedFormat) {
    pipelineOrigin = "exp005-recovery";
  } else if (frames.length > 0) {
    pipelineOrigin = "detected-pipeline";
  }
  const analysis = sharedGrid?.byPage?.get?.(pageNumber) ?? null;
  const boundary = analysis?.boundary ?? null;
  const strongRun = sharedGrid?.strongRun ?? null;
  const projectedStrongRows = projectStrongRunOnPage(sharedGrid, pageNumber);
  let fallbackReason = null;
  if (pipelineOrigin !== DRAFT_SOURCE_STRONG_RUN) {
    if (!strongRun) {
      fallbackReason = "strong-run-unavailable";
    } else if (strongRun.candidateValid !== true) {
      fallbackReason = strongRun.rejectionReason ?? "strong-run-invalid";
    } else if (!projectedStrongRows) {
      fallbackReason = "projection-invalid";
    } else {
      fallbackReason = "picture-column-unsafe";
    }
  }
  return {
    pageNumber,
    draftCount: frames.length,
    sources,
    strategy: pipelineOrigin,
    pipelineOrigin,
    currentDraftSource: sources.length === 1 ? sources[0] : sources,
    sharedTableTop: boundary?.ok ? boundary.top : null,
    sharedHeaderBottom: sharedGrid?.headerBottom ?? null,
    bodyTop: sharedGrid?.bodyTop ?? null,
    bodyTopCandidate: sharedGrid?.bodyTopCandidate ?? null,
    bodyTopCandidateSource: sharedGrid?.bodyTopCandidateSource ?? null,
    bodyTopRejectionReason: sharedGrid?.bodyTopRejectionReason ?? null,
    sharedBodyBottom: sharedGrid?.bodyBottom ?? null,
    bodyRowCount: sharedGrid?.rows?.length ?? null,
    sharedBodyRowCount: sharedGrid?.rows?.length ?? null,
    localDetectedRowCount: summary?.detectedRowCount ?? null,
    projectedBodyTop: projectTableValue(boundary, sharedGrid?.bodyTop),
    firstDraftTop: frames[0] ? roundDiag(frames[0].y) : null,
    exp006Accepted: summary?.exp006Accepted ?? null,
    recoveredFromSharedFormat: summary?.recoveredFromSharedFormat ?? null,
    recoveredUsingSharedPictureColumn:
      summary?.recoveredUsingSharedPictureColumn ?? null,
    pictureFound: summary?.pictureFound ?? null,
    pageHorizontalRuleCount: summary?.pageHorizontalRuleCount ?? null,
    detectedRowCount: summary?.detectedRowCount ?? null,
    strongRunCandidateValid: strongRun?.candidateValid === true,
    strongRunBoundaryCount: strongRun?.candidate?.boundaryCount ?? null,
    strongRunRowCount: strongRun?.candidate?.rowCount ?? null,
    projectedStrongRunBoundaries: projectedStrongRows
      ? projectedStrongRows.flatMap((row) => [row.top, row.bottom]).filter((value, index, list) => index === 0 || value !== list[index - 1])
      : [],
    fallbackReason,
    pictureRuleOutsetApplied:
      pipelineOrigin === DRAFT_SOURCE_STRONG_RUN &&
      frames.length > 0 &&
      frames.every((frame) => frame.pictureRuleOutsetApplied === true),
    estimatedRuleThickness:
      pipelineOrigin === DRAFT_SOURCE_STRONG_RUN
        ? estimatePictureRuleThickness(analysis)
        : null,
    appliedOutwardAmount:
      pipelineOrigin === DRAFT_SOURCE_STRONG_RUN
        ? computePictureRuleOutset(estimatePictureRuleThickness(analysis))
        : null,
    rawStrongRunFrames: frames
      .filter((frame) => frame.source === DRAFT_SOURCE_STRONG_RUN && frame.raw)
      .map((frame) => ({
        x: roundDiag(frame.raw.x),
        y: roundDiag(frame.raw.y),
        width: roundDiag(frame.raw.width),
        height: roundDiag(frame.raw.height),
      })),
    frames: frames.map((frame) => ({
      source: frame.source,
      x: roundDiag(frame.x),
      y: roundDiag(frame.y),
      width: roundDiag(frame.width),
      height: roundDiag(frame.height),
    })),
  };
}

export function inspectMajorityRowGeometry(pages, sharedFormat) {
  const supportingPages = [...(sharedFormat?.supportingPages ?? [])];
  const supporting = new Set(supportingPages);
  const listed = [];
  for (const page of pages ?? []) {
    const rows = usableRowGeometry(page?.structure?.rows);
    listed.push({
      pageNumber: page?.pageNumber ?? null,
      supporting: supporting.has(page?.pageNumber),
      pictureFound: Boolean(page?.structure?.pictureFound),
      rowCount: rows?.length ?? 0,
      rows: rows ?? [],
    });
  }
  const fromSupport = listed.filter((page) => page.supporting && page.rowCount > 0);
  const fromPicture = listed.filter((page) => page.pictureFound && page.rowCount > 0);
  const used = fromSupport.length > 0 ? fromSupport : fromPicture;
  const rowCountDistribution = {};
  for (const page of used) {
    const key = String(page.rowCount);
    rowCountDistribution[key] = (rowCountDistribution[key] ?? 0) + 1;
  }
  const representativeRows = majorityFallbackRows(pages, sharedFormat);
  const majorityRowCount = representativeRows?.length ?? null;
  const majorityPages = used.filter((page) => page.rowCount === majorityRowCount);
  const variation = [];
  if (majorityRowCount && majorityPages.length > 0) {
    for (let index = 0; index < majorityRowCount; index += 1) {
      const tops = majorityPages.map((page) => page.rows[index].top);
      const heights = majorityPages.map(
        (page) => page.rows[index].bottom - page.rows[index].top,
      );
      const topMin = Math.min(...tops);
      const topMax = Math.max(...tops);
      const heightMin = Math.min(...heights);
      const heightMax = Math.max(...heights);
      variation.push({
        index,
        topMin: roundDiag(topMin),
        topMax: roundDiag(topMax),
        topSpread: roundDiag(topMax - topMin),
        heightMin: roundDiag(heightMin),
        heightMax: roundDiag(heightMax),
        heightSpread: roundDiag(heightMax - heightMin),
      });
    }
  }
  const maxBoundarySpread = variation.reduce(
    (max, row) => Math.max(max, row.topSpread ?? 0, row.heightSpread ?? 0),
    0,
  );
  return {
    supportingPageCount: supportingPages.length,
    usedPageCount: used.length,
    pageRowCounts: used.map((page) => ({
      pageNumber: page.pageNumber,
      rowCount: page.rowCount,
    })),
    rowCountDistribution,
    majorityRowCount,
    majorityPageCount: majorityPages.length,
    representativePageNumber: majorityPages[0]?.pageNumber ?? null,
    representativeRows: (representativeRows ?? []).map(rowDiag),
    majorityPages: majorityPages.map((page) => ({
      pageNumber: page.pageNumber,
      rows: page.rows.map(rowDiag),
    })),
    variation,
    maxBoundarySpread: roundDiag(maxBoundarySpread) ?? 0,
  };
}

function pictureColumnForDrafts(page, sharedFormat) {
  const left = Number.isFinite(page?.structure?.sharedPictureLeft)
    ? page.structure.sharedPictureLeft
    : Number.isFinite(page?.structure?.pictureLeft)
      ? page.structure.pictureLeft
      : sharedFormat?.pictureLeft;
  const right = Number.isFinite(page?.structure?.sharedPictureRight)
    ? page.structure.sharedPictureRight
    : Number.isFinite(page?.structure?.pictureRight)
      ? page.structure.pictureRight
      : sharedFormat?.pictureRight;
  if (!(right > left)) {
    return null;
  }
  return { pictureLeft: left, pictureRight: right };
}

function projectStrongRunOnPage(sharedGrid, pageNumber) {
  const strongRun = sharedGrid?.strongRun;
  if (strongRun?.candidateValid !== true || !strongRun.candidate) {
    return null;
  }
  const analysis = sharedGrid.byPage?.get?.(pageNumber);
  const boundary = analysis?.boundary;
  if (boundary?.ok) {
    const ys = (strongRun.candidate.boundaryYs ?? []).filter(Number.isFinite);
    if (ys.length < 2) {
      return null;
    }
    const span = boundary.bottom - boundary.top;
    if (!(span > 0)) {
      return null;
    }
    const rows = [];
    let prevBottom = -Infinity;
    for (let index = 0; index < ys.length - 1; index += 1) {
      const tableTop = ys[index];
      const tableBottom = ys[index + 1];
      if (!(tableBottom > tableTop) || tableTop < prevBottom) {
        return null;
      }
      const top = boundary.top + tableTop * span;
      const bottom = boundary.top + tableBottom * span;
      if (!(bottom > top)) {
        return null;
      }
      rows.push({ top, bottom });
      prevBottom = tableBottom;
    }
    return rows.length > 0 ? rows : null;
  }
  const projection = (strongRun.pageProjections ?? []).find(
    (item) => item.pageNumber === pageNumber,
  );
  if (projection?.geometryValid !== true) {
    return null;
  }
  return (projection.projectedIntervals ?? [])
    .filter((item) => Number.isFinite(item.top) && Number.isFinite(item.bottom) && item.bottom > item.top)
    .map((item) => ({ top: item.top, bottom: item.bottom }));
}

export function projectSharedGridToPage(sharedGrid, pageNumber) {
  if (sharedGrid?.ok !== true || !Array.isArray(sharedGrid.rows)) {
    return null;
  }
  const analysis = sharedGrid.byPage?.get?.(pageNumber);
  const boundary = analysis?.boundary;
  if (!boundary?.ok) {
    return null;
  }
  const span = boundary.bottom - boundary.top;
  if (!(span > 0)) {
    return null;
  }
  const rows = [];
  let prevBottom = -Infinity;
  for (const row of sharedGrid.rows) {
    if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom)) {
      return null;
    }
    if (!(row.bottom > row.top) || row.top < prevBottom) {
      return null;
    }
    const top = boundary.top + row.top * span;
    const bottom = boundary.top + row.bottom * span;
    if (!(bottom > top)) {
      return null;
    }
    rows.push({ top, bottom });
    prevBottom = row.bottom;
  }
  return rows.length > 0 ? rows : null;
}

export function createDraftFrames(pages, sharedFormat, sharedGrid = null) {
  const drafts = [];
  let serial = 1;
  const majorityRows = sharedFormat?.ok
    ? majorityFallbackRows(pages, sharedFormat)
    : null;
  for (const page of pages ?? []) {
    const pageNumber = page?.pageNumber;
    if (!Number.isInteger(pageNumber)) {
      continue;
    }
    const pictureColumnRows = adoptedPictureColumnRows(sharedGrid?.byPage?.get?.(pageNumber));
    if (pictureColumnRows) {
      const column = {
        pictureLeft: pictureColumnRows.pictureLeft,
        pictureRight: pictureColumnRows.pictureRight,
      };
      const frames = framesFromSharedColumn(pictureColumnRows.rows, column);
      if (frames.length > 0) {
        for (const frame of frames) {
          drafts.push({
            id: `draft-${serial}`,
            pageNumber,
            x: frame.x,
            y: frame.y,
            width: frame.width,
            height: frame.height,
            source: DRAFT_SOURCE_PICTURE_COLUMN,
            rowStructure: pictureColumnRows.reason,
            pageSpanRowCount: pictureColumnRows.pageSpanRowCount,
          });
          serial += 1;
        }
        continue;
      }
    }
    const picture = pictureColumnForDrafts(page, sharedFormat);
    const strongProjected = projectStrongRunOnPage(sharedGrid, pageNumber);
    if (strongProjected && picture) {
      const analysis = sharedGrid?.byPage?.get?.(pageNumber) ?? null;
      const header = analysis?.pictureHeader ?? null;
      const headerRows = strongProjected.map((row, index) => {
        if (index !== 0) return row;
        const top = firstRowTopForHeader(row, header);
        return top == null ? row : { ...row, top };
      });
      for (const [index, frame] of framesFromSharedColumn(headerRows, picture).entries()) {
        const outset = applyPictureRuleOutset(frame, analysis);
        const expanded = outset?.frame ?? frame;
        const adopted = index === 0 ? clampFrameBelowHeaderLabel(expanded, header) : expanded;
        drafts.push({
          id: `draft-${serial}`,
          pageNumber,
          x: adopted.x,
          y: adopted.y,
          width: adopted.width,
          height: adopted.height,
          source: DRAFT_SOURCE_STRONG_RUN,
          pictureRuleOutsetApplied: Boolean(outset),
          raw: outset?.raw ?? {
            x: frame.x,
            y: frame.y,
            width: frame.width,
            height: frame.height,
          },
        });
        serial += 1;
      }
      continue;
    }
    const projected = projectSharedGridToPage(sharedGrid, pageNumber);
    if (projected && picture) {
      for (const frame of framesFromSharedColumn(projected, picture)) {
        drafts.push({
          id: `draft-${serial}`,
          pageNumber,
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height,
          source: DRAFT_SOURCE_SHARED_GRID,
        });
        serial += 1;
      }
      continue;
    }
    const detected = (page.frames ?? []).filter(isFiniteRect);
    if (detected.length > 0) {
      for (const frame of detected) {
        drafts.push({
          id: `draft-${serial}`,
          pageNumber,
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height,
          source: DRAFT_SOURCE_DETECTED,
        });
        serial += 1;
      }
      continue;
    }
    if (!sharedFormat?.ok) {
      continue;
    }
    const rows = usableRowGeometry(page.structure?.rows) ?? majorityRows;
    if (!rows) {
      continue;
    }
    for (const frame of framesFromSharedColumn(rows, sharedFormat)) {
      drafts.push({
        id: `draft-${serial}`,
        pageNumber,
        x: frame.x,
        y: frame.y,
        width: frame.width,
        height: frame.height,
        source: DRAFT_SOURCE_FORMAT_FALLBACK,
      });
      serial += 1;
    }
  }
  return drafts;
}

export function cropFromDraft(draft) {
  if (!isPdfCrop(draft)) {
    return null;
  }
  const crop = {
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
  };
  const sourceDraftId = sourceDraftIdOf(draft.id);
  if (sourceDraftId) {
    crop.sourceDraftId = sourceDraftId;
  }
  return crop;
}

export function addConfirmedPanelFromCrop(panelStore, crop) {
  if (!panelStore || !isPdfCrop(crop)) {
    return null;
  }
  return panelStore.add({
    pageNumber: crop.pageNumber,
    x: crop.x,
    y: crop.y,
    width: crop.width,
    height: crop.height,
    sourceDraftId: crop.sourceDraftId,
  });
}

export function flattenDraftCrops(drafts) {
  const crops = [];
  for (const draft of drafts ?? []) {
    const crop = cropFromDraft(draft);
    if (crop) {
      crops.push(crop);
    }
  }
  return crops;
}

export function draftsForPage(drafts, pageNumber) {
  return (drafts ?? []).filter((draft) => draft.pageNumber === pageNumber);
}

export function cloneDraft(draft) {
  if (!draft?.id || !Number.isInteger(draft.pageNumber)) {
    return null;
  }
  return {
    id: draft.id,
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
    source: draft.source,
    ...(draft.pictureRuleOutsetApplied === true
      ? { pictureRuleOutsetApplied: true }
      : {}),
    ...(draft.raw
      ? {
          raw: {
            x: draft.raw.x,
            y: draft.raw.y,
            width: draft.raw.width,
            height: draft.raw.height,
          },
        }
      : {}),
  };
}

function draftSerial(id) {
  const match = String(id ?? "").match(/^draft-(\d+)$/);
  if (!match) {
    return 0;
  }
  return Number(match[1]);
}

export function nextDraftId(drafts) {
  let max = 0;
  for (const draft of drafts ?? []) {
    max = Math.max(max, draftSerial(draft?.id));
  }
  return `draft-${max + 1}`;
}

export function isUserProvisionalFrame(draft) {
  return draft?.source === DRAFT_SOURCE_USER;
}

export function selectUserProvisionalFrames(drafts) {
  const kept = [];
  const seen = new Set();
  for (const draft of drafts ?? []) {
    if (!isUserProvisionalFrame(draft)) {
      continue;
    }
    const copy = cloneDraft(draft);
    if (!copy || seen.has(copy.id)) {
      continue;
    }
    seen.add(copy.id);
    kept.push(copy);
  }
  return kept;
}

/**
 * Keep pre-acquire user Frames on the display/persist list.
 * Acquired Frames stay the auto-acquire result. User Frames keep id/page/rect.
 * Overlap is not a reason to drop either side. Colliding acquired ids are
 * reassigned so user ids stay.
 */
export function mergeUserProvisionalFrames(acquiredDrafts, userDrafts) {
  const users = selectUserProvisionalFrames(userDrafts);
  const used = new Set(users.map((draft) => draft.id));
  const acquired = [];
  for (const draft of acquiredDrafts ?? []) {
    if (isUserProvisionalFrame(draft)) {
      continue;
    }
    const copy = cloneDraft(draft);
    if (!copy) {
      continue;
    }
    if (used.has(copy.id)) {
      copy.id = nextDraftId([...acquired, ...users]);
    }
    used.add(copy.id);
    acquired.push(copy);
  }
  return [...acquired, ...users];
}

export function findDraft(drafts, draftId) {
  if (!draftId) {
    return null;
  }
  return (drafts ?? []).find((draft) => draft.id === draftId) ?? null;
}

export function selectDraftId(drafts, draftId) {
  return findDraft(drafts, draftId)?.id ?? null;
}

export function updateDraftGeometry(drafts, draftId, rect) {
  if (!draftId || !rect) {
    return drafts ?? [];
  }
  const next = [];
  for (const draft of drafts ?? []) {
    if (draft.id !== draftId) {
      next.push(cloneDraft(draft));
      continue;
    }
    const clamped = clampRect(rect.x, rect.y, rect.width, rect.height);
    next.push({
      ...cloneDraft(draft),
      x: clamped.x,
      y: clamped.y,
      width: clamped.width,
      height: clamped.height,
    });
  }
  return next;
}

export function representativeFormatRect(drafts) {
  const preferred = (drafts ?? []).filter(
    (draft) => draft.source === DRAFT_SOURCE_STRONG_RUN && isFiniteRect(draft),
  );
  const fallback = (drafts ?? []).filter(
    (draft) =>
      (draft.source === DRAFT_SOURCE_SHARED_GRID ||
        draft.source === DRAFT_SOURCE_DETECTED) &&
      isFiniteRect(draft),
  );
  const pool = preferred.length > 0 ? preferred : fallback;
  if (pool.length === 0) {
    return null;
  }
  const widths = pool.map((draft) => draft.width).sort((a, b) => a - b);
  const heights = pool.map((draft) => draft.height).sort((a, b) => a - b);
  const mid = Math.floor((pool.length - 1) / 2);
  return {
    width: widths[mid],
    height: heights[mid],
  };
}

export function defaultRectFromFormat(formatRect, fallback = DEFAULT_USER_DRAFT_RECT) {
  if (
    !formatRect ||
    !Number.isFinite(formatRect.width) ||
    !Number.isFinite(formatRect.height) ||
    formatRect.width <= 0 ||
    formatRect.height <= 0
  ) {
    return {
      x: fallback.x,
      y: fallback.y,
      width: fallback.width,
      height: fallback.height,
    };
  }
  return clampRect(fallback.x, fallback.y, formatRect.width, formatRect.height);
}

export function resolveAddDraftRect({
  manualRect = null,
  formatRect = null,
  fallback = DEFAULT_USER_DRAFT_RECT,
} = {}) {
  if (isFiniteRect(manualRect)) {
    return clampRect(
      manualRect.x,
      manualRect.y,
      manualRect.width,
      manualRect.height,
    );
  }
  return defaultRectFromFormat(formatRect, fallback);
}

const ADD_DRAFT_PLACE_STEP = 0.04;

export function draftRectsOverlap(a, b) {
  if (!isFiniteRect(a) || !isFiniteRect(b)) {
    return false;
  }
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** Keep size; prefer a free slot on the page, then a slight offset. Existing rects stay put. */
export function placeRectAvoidingOverlap(rect, occupied = []) {
  const width = rect?.width;
  const height = rect?.height;
  const others = (occupied ?? []).filter(isFiniteRect);
  const tryPlace = (x, y) => {
    const candidate = clampRect(x, y, width, height);
    return {
      candidate,
      hits: others.some((item) => draftRectsOverlap(candidate, item)),
    };
  };
  const origin = tryPlace(rect?.x, rect?.y);
  if (!origin.hits) {
    return origin.candidate;
  }
  const maxY = Math.max(0, 1 - height);
  const maxX = Math.max(0, 1 - width);
  for (let y = 0; y <= maxY + 1e-9; y += ADD_DRAFT_PLACE_STEP) {
    for (let x = 0; x <= maxX + 1e-9; x += ADD_DRAFT_PLACE_STEP) {
      const next = tryPlace(x, y);
      if (!next.hits) {
        return next.candidate;
      }
    }
  }
  let last = origin.candidate;
  for (let i = 1; i <= 12; i += 1) {
    const next = tryPlace(
      (rect?.x ?? 0) + ADD_DRAFT_PLACE_STEP * i,
      (rect?.y ?? 0) + ADD_DRAFT_PLACE_STEP * i,
    );
    last = next.candidate;
    if (!next.hits) {
      return next.candidate;
    }
  }
  return last;
}

export function addDraftFrame(drafts, pageNumber, rect = DEFAULT_USER_DRAFT_RECT) {
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    return { drafts: drafts ?? [], added: null };
  }
  const current = drafts ?? [];
  const clamped = clampRect(
    rect?.x ?? DEFAULT_USER_DRAFT_RECT.x,
    rect?.y ?? DEFAULT_USER_DRAFT_RECT.y,
    rect?.width ?? DEFAULT_USER_DRAFT_RECT.width,
    rect?.height ?? DEFAULT_USER_DRAFT_RECT.height,
  );
  const added = {
    id: nextDraftId(current),
    pageNumber,
    x: clamped.x,
    y: clamped.y,
    width: clamped.width,
    height: clamped.height,
    source: DRAFT_SOURCE_USER,
  };
  return {
    drafts: [...current.map(cloneDraft), added],
    added,
  };
}

export function deleteDraftFrame(drafts, draftId) {
  if (!draftId) {
    return { drafts: drafts ?? [], removed: null };
  }
  const removed = findDraft(drafts, draftId);
  if (!removed) {
    return { drafts: drafts ?? [], removed: null };
  }
  return {
    drafts: (drafts ?? [])
      .filter((draft) => draft.id !== draftId)
      .map(cloneDraft),
    removed: cloneDraft(removed),
  };
}

export function countDraftSources(drafts) {
  let detectedCount = 0;
  let fallbackCount = 0;
  let sharedGridCount = 0;
  let strongRunCount = 0;
  for (const draft of drafts ?? []) {
    if (draft.source === DRAFT_SOURCE_FORMAT_FALLBACK) {
      fallbackCount += 1;
    } else if (draft.source === DRAFT_SOURCE_SHARED_GRID) {
      sharedGridCount += 1;
    } else if (draft.source === DRAFT_SOURCE_STRONG_RUN) {
      strongRunCount += 1;
    } else {
      detectedCount += 1;
    }
  }
  return {
    detectedCount,
    fallbackCount,
    sharedGridCount,
    strongRunCount,
    totalCount: detectedCount + fallbackCount + sharedGridCount + strongRunCount,
  };
}

export function formatDraftReadyMessage({
  detectedCount,
  fallbackCount,
  sharedGridCount,
  strongRunCount,
} = {}) {
  const detected = Number(detectedCount) || 0;
  const fallback = Number(fallbackCount) || 0;
  const shared = Number(sharedGridCount) || 0;
  const strong = Number(strongRunCount) || 0;
  const total = detected + fallback + shared + strong;
  if (total === 0) {
    return "候補Frameは見つかりませんでした。";
  }
  return `${total}件の候補Frameを用意しました。`;
}

export async function mapPageNumbersToDetections(pageNumbers, detectOne) {
  const requestedPageNumbers = [...(pageNumbers ?? [])];
  const renderedPageNumbers = [];
  const detectedPages = [];
  for (const pageNumber of requestedPageNumbers) {
    renderedPageNumbers.push(pageNumber);
    const result = await detectOne(pageNumber);
    const frames = Array.isArray(result) ? result : result?.frames ?? [];
    detectedPages.push({
      pageNumber,
      frames,
      structure: Array.isArray(result) ? undefined : result?.structure,
      imageData: Array.isArray(result) ? undefined : result?.imageData,
    });
  }
  return { requestedPageNumbers, renderedPageNumbers, detectedPages };
}

export async function runAutoAcquireDetection(
  pageNumbers,
  detectOne,
  applySharedPicturePerPageRows,
) {
  if (typeof applySharedPicturePerPageRows !== "function") {
    throw new Error("applySharedPicturePerPageRows is required.");
  }
  const mapped = await mapPageNumbersToDetections(pageNumbers, detectOne);
  const { sharedFormat, pages } = applySharedPicturePerPageRows(
    mapped.detectedPages,
  );
  return {
    requestedPageNumbers: mapped.requestedPageNumbers,
    renderedPageNumbers: mapped.renderedPageNumbers,
    detectedPages: mapped.detectedPages,
    sharedFormat,
    pages,
    pageSummaries: pageDetectionSummaries(pages),
  };
}

export function pageDetectionSummaries(detectedPages) {
  return (detectedPages ?? []).map((page) => ({
    pageNumber: page.pageNumber,
    detectedCount: (page.frames ?? []).length,
    verticalRuleCount: page.structure?.verticalRuleCount ?? null,
    horizontalRuleCount: page.structure?.horizontalRuleCount ?? null,
    rowCount: page.structure?.rowCount ?? null,
    columnCount: page.structure?.columnCount ?? null,
    pictureFound: page.structure?.pictureFound ?? null,
    columns: page.structure?.columns ?? [],
    verticalXs: page.structure?.verticalXs ?? [],
    pictureLeft: page.structure?.pictureLeft ?? null,
    pictureRight: page.structure?.pictureRight ?? null,
    sharedPictureLeft: page.structure?.sharedPictureLeft ?? null,
    sharedPictureRight: page.structure?.sharedPictureRight ?? null,
    pageHorizontalRuleCount: page.structure?.pageHorizontalRuleCount ?? null,
    detectedRowCount: page.structure?.detectedRowCount ?? page.structure?.rowCount ?? null,
    detectedPanelCount:
      page.structure?.detectedPanelCount ?? (page.frames ?? []).length,
    recoveredUsingSharedPictureColumn:
      page.structure?.recoveredUsingSharedPictureColumn ?? false,
    exp006Attempted: page.structure?.exp006Attempted ?? false,
    exp006Accepted: page.structure?.exp006Accepted ?? false,
    exp006RejectionReason: page.structure?.exp006RejectionReason ?? null,
    sharedPictureSupportChecked: page.structure?.sharedPictureSupportChecked ?? false,
    sharedLeftBoundaryMatched: page.structure?.sharedLeftBoundaryMatched ?? false,
    sharedRightBoundaryMatched: page.structure?.sharedRightBoundaryMatched ?? false,
    sharedLeftBoundaryDistance: page.structure?.sharedLeftBoundaryDistance ?? null,
    sharedRightBoundaryDistance: page.structure?.sharedRightBoundaryDistance ?? null,
    sharedPictureSupportTolerance: page.structure?.sharedPictureSupportTolerance ?? null,
    sharedPictureEdgesSupported: page.structure?.sharedPictureEdgesSupported ?? null,
    sharedLeftEdgeInkFrac: page.structure?.sharedLeftEdgeInkFrac ?? null,
    sharedRightEdgeInkFrac: page.structure?.sharedRightEdgeInkFrac ?? null,
    sharedEdgeVerticalInkFrac: page.structure?.sharedEdgeVerticalInkFrac ?? null,
    sharedPictureSupportRejectionReason:
      page.structure?.sharedPictureSupportRejectionReason ?? null,
    widestInteriorIndex: page.structure?.widestInteriorIndex ?? null,
    widestInteriorWidthFrac: page.structure?.widestInteriorWidthFrac ?? null,
    secondInteriorWidthFrac: page.structure?.secondInteriorWidthFrac ?? null,
    dominance: page.structure?.dominance ?? null,
    minimumWidthPassed: page.structure?.minimumWidthPassed ?? null,
    dominancePassed: page.structure?.dominancePassed ?? null,
    rejectionReason: page.structure?.rejectionReason ?? null,
    recoveredFromSharedFormat: page.structure?.recoveredFromSharedFormat ?? false,
    recoveryReason: page.structure?.recoveryReason ?? null,
  }));
}

export function selectNewPdfCrops(
  detected,
  existing,
  iouThreshold = AUTO_ACQUIRE_IOU,
) {
  const accepted = [];
  const skipped = [];
  const known = (existing ?? []).filter(isPdfCrop);
  for (const crop of detected ?? []) {
    if (!isPdfCrop(crop)) {
      skipped.push(crop);
      continue;
    }
    const duplicate =
      known.some((panel) => isSamePdfCrop(crop, panel, iouThreshold)) ||
      accepted.some((panel) => isSamePdfCrop(crop, panel, iouThreshold));
    if (duplicate) {
      skipped.push(crop);
      continue;
    }
    accepted.push(crop);
  }
  return { accepted, skipped };
}

export function applyDetectedCropsToStore(
  panelStore,
  detectedCrops,
  iouThreshold = AUTO_ACQUIRE_IOU,
) {
  const existing = panelStore.listInRegistrationOrder();
  const { accepted, skipped } = selectNewPdfCrops(
    detectedCrops,
    existing,
    iouThreshold,
  );
  const added = accepted
    .map((crop) => addConfirmedPanelFromCrop(panelStore, crop))
    .filter(Boolean);
  return { added, skipped, accepted };
}

export const AUTO_ACQUIRE_BUSY_MESSAGE = "候補Frameを取得しています…";
export const AUTO_ACQUIRE_COMPLETED_MESSAGE = "候補Frameの取得は完了しています。";

export function formatAutoAcquireProgressMessage(progress) {
  if (progress?.acquireView) {
    return formatAcquireProgressView(progress.acquireView);
  }
  const total = Number(progress?.totalPages) || 0;
  const current = Number(progress?.currentPage) || 0;
  if (total < 1) {
    return AUTO_ACQUIRE_BUSY_MESSAGE;
  }
  const shown = Math.min(Math.max(current, 0), total);
  const base = `${AUTO_ACQUIRE_BUSY_MESSAGE}（${shown} / ${total} ページ）`;
  const parts = [];
  if (progress?.limited === false) parts.push("指定 すべて");
  if (progress?.limited === true && Number.isInteger(progress.reviewFrom) && Number.isInteger(progress.reviewTo)) {
    parts.push(`指定 ${progress.reviewFrom}〜${progress.reviewTo}`);
  }
  if (Number.isInteger(progress?.acquireFrom) && Number.isInteger(progress?.acquireTo)) {
    parts.push(`描画 ${progress.acquireFrom}〜${progress.acquireTo}`);
  }
  if (Number.isInteger(progress?.ocrFrom) && Number.isInteger(progress?.ocrTo)) {
    parts.push(`番号 ${progress.ocrFrom}〜${progress.ocrTo}`);
  }
  if (Number.isInteger(progress?.pageNumber)) parts.push(`現在 ${progress.pageNumber}ページ`);
  if (parts.length === 0) return base;
  return `${base}\n${parts.join("、")}`;
}

export function formatAllPagesLabel(pageCount) {
  if (Number.isInteger(pageCount) && pageCount >= 1) {
    return `すべて（1〜${pageCount}）`;
  }
  return "すべて";
}

export function formatAutoAcquireMessage({ addedCount, skippedCount } = {}) {
  const added = Number(addedCount) || 0;
  const skipped = Number(skippedCount) || 0;
  if (added === 0 && skipped === 0) {
    return "検出できるPanelはありません";
  }
  if (added === 0) {
    return `新規Panelはありません\n（既存と重複 ${skipped}件）`;
  }
  if (skipped > 0) {
    return `${added} Panelを取得しました（重複 ${skipped}件をスキップ）`;
  }
  return `${added} Panelを取得しました`;
}

export function createBatchAcquireHistoryAction({
  addedIds,
  snapshots,
  removePanel,
  restorePanel,
}) {
  const ids = [...(addedIds ?? [])];
  const restored = [...(snapshots ?? [])];
  return {
    label: AUTO_ACQUIRE_HISTORY_LABEL,
    undo() {
      for (let index = ids.length - 1; index >= 0; index -= 1) {
        removePanel(ids[index]);
      }
    },
    redo() {
      for (const snapshot of restored) {
        restorePanel(snapshot);
      }
    },
  };
}
