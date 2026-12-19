/**
 * EXP-006: shared PICTURE left/right, per-page rows inside that column.
 *
 * Shared across pages: PICTURE column bounds.
 * Per page: horizontal rulings and row count inside that column.
 * Not shared: rowCount, row Ys, a 5-panel template.
 */

import {
  EDGE_VERTICAL_INK_FRAC,
  detectRowsInPictureColumn,
  inspectSharedPictureEdges,
} from "./detect-picture-frames.js";
import {
  BOUNDARY_TOLERANCE,
  inferSharedStoryboardFormat,
  pageCompatibleWithSharedFormat,
  pageHasNormalizedBoundary,
  recoverPageWithSharedFormat,
  sharedFormatSummary,
} from "./shared-format.js";

export const MIN_PICTURE_ROW_HEIGHT_FRAC = 0.07;
export const MAX_PICTURE_ROW_HEIGHT_FRAC = 0.42;
export const MAX_PICTURE_ROWS = 12;
export const PICTURE_ROW_INK_FRAC = 0.88;

function stripImageData(page) {
  const { imageData: _imageData, ...rest } = page ?? {};
  return rest;
}

function exp006Structure(page, extra) {
  const stripped = stripImageData(page);
  const accepted = Boolean(extra.exp006Accepted);
  return {
    ...stripped,
    pageNumber: page?.pageNumber,
    frames: extra.frames ?? page?.frames ?? [],
    structure: {
      ...(page?.structure ?? {}),
      sharedPictureLeft: extra.sharedPictureLeft ?? null,
      sharedPictureRight: extra.sharedPictureRight ?? null,
      pageHorizontalRuleCount: extra.pageHorizontalRuleCount ?? null,
      detectedRowCount: extra.detectedRowCount ?? 0,
      detectedPanelCount: extra.detectedPanelCount ?? 0,
      recoveredUsingSharedPictureColumn: accepted,
      exp006Attempted: Boolean(extra.exp006Attempted),
      exp006Accepted: accepted,
      exp006RejectionReason: accepted ? null : extra.exp006RejectionReason ?? null,
      recoveryReason: extra.recoveryReason ?? null,
      pictureLeft: extra.pictureLeft ?? page?.structure?.pictureLeft ?? null,
      pictureRight: extra.pictureRight ?? page?.structure?.pictureRight ?? null,
      rows: extra.rows ?? page?.structure?.rows,
      rowCount: extra.rowCount ?? page?.structure?.rowCount,
      recoveredFromSharedFormat: extra.recoveredFromSharedFormat ?? false,
      rejectionReason: page?.structure?.rejectionReason ?? null,
      sharedPictureSupportChecked: extra.sharedPictureSupportChecked ?? false,
      sharedLeftBoundaryMatched: extra.sharedLeftBoundaryMatched ?? false,
      sharedRightBoundaryMatched: extra.sharedRightBoundaryMatched ?? false,
      sharedLeftBoundaryDistance: extra.sharedLeftBoundaryDistance ?? null,
      sharedRightBoundaryDistance: extra.sharedRightBoundaryDistance ?? null,
      sharedPictureSupportTolerance: extra.sharedPictureSupportTolerance ?? null,
      sharedPictureEdgesSupported: extra.sharedPictureEdgesSupported ?? null,
      sharedLeftEdgeInkFrac: extra.sharedLeftEdgeInkFrac ?? null,
      sharedRightEdgeInkFrac: extra.sharedRightEdgeInkFrac ?? null,
      sharedEdgeVerticalInkFrac: extra.sharedEdgeVerticalInkFrac ?? null,
      sharedPictureSupportRejectionReason:
        extra.sharedPictureSupportRejectionReason ?? null,
    },
  };
}

function nearestBoundaryDistance(verticalXs, target) {
  if (!Number.isFinite(target)) {
    return null;
  }
  let best = null;
  for (const x of verticalXs ?? []) {
    if (!Number.isFinite(x)) {
      continue;
    }
    const distance = Math.abs(x - target);
    if (best == null || distance < best) {
      best = distance;
    }
  }
  return best;
}

function supportRejectionReason(info) {
  if (info.supported) {
    return null;
  }
  if (!info.checked) {
    return info.sharedFormatReason ?? "no shared format.";
  }
  const missing = [];
  if (!info.leftMatched) {
    missing.push("left");
  }
  if (!info.rightMatched) {
    missing.push("right");
  }
  const xsPart = missing.length
    ? `shared ${missing.join("/")} missing from page verticalXs`
    : "page verticalXs incompatible";
  if (info.edgesChecked === true) {
    const weak = [];
    if (!(info.leftInkFrac >= info.minEdgeInkFrac)) {
      weak.push("left");
    }
    if (!(info.rightInkFrac >= info.minEdgeInkFrac)) {
      weak.push("right");
    }
    if (weak.length > 0) {
      return `${xsPart}; shared ${weak.join("/")} edge ink too weak.`;
    }
    return `${xsPart}; shared picture edges not supported.`;
  }
  return `${xsPart}.`;
}

export function inspectSharedPictureColumnSupport(page, sharedFormat, options = {}) {
  const tolerance = options.tolerance ?? sharedFormat?.tolerance ?? BOUNDARY_TOLERANCE;
  const minEdgeInkFrac = options.edgeVerticalInkFrac ?? EDGE_VERTICAL_INK_FRAC;
  const xs = page?.structure?.verticalXs ?? [];
  const leftDistance = nearestBoundaryDistance(xs, sharedFormat?.pictureLeft);
  const rightDistance = nearestBoundaryDistance(xs, sharedFormat?.pictureRight);
  const leftMatched = pageHasNormalizedBoundary(xs, sharedFormat?.pictureLeft, options);
  const rightMatched = pageHasNormalizedBoundary(xs, sharedFormat?.pictureRight, options);
  const compatible = pageCompatibleWithSharedFormat(page?.structure, sharedFormat, options);
  const base = {
    checked: Boolean(sharedFormat?.ok),
    supported: false,
    compatible,
    leftMatched,
    rightMatched,
    leftDistance,
    rightDistance,
    tolerance,
    edgesChecked: false,
    edgesSupported: null,
    leftInkFrac: null,
    rightInkFrac: null,
    minEdgeInkFrac,
    sharedFormatReason: sharedFormat?.rejectionReason ?? null,
  };
  if (!sharedFormat?.ok) {
    return { ...base, rejectionReason: supportRejectionReason(base) };
  }
  if (compatible) {
    return {
      ...base,
      supported: true,
      rejectionReason: null,
    };
  }
  if (!page?.imageData) {
    return { ...base, rejectionReason: supportRejectionReason(base) };
  }
  const edges = inspectSharedPictureEdges(
    page.imageData,
    sharedFormat.pictureLeft,
    sharedFormat.pictureRight,
    options,
  );
  const withEdges = {
    ...base,
    edgesChecked: true,
    edgesSupported: edges.ok,
    leftInkFrac: edges.leftInkFrac,
    rightInkFrac: edges.rightInkFrac,
    minEdgeInkFrac: edges.minFrac,
    supported: edges.ok,
  };
  return {
    ...withEdges,
    rejectionReason: supportRejectionReason(withEdges),
  };
}

function supportDiagnostics(info) {
  return {
    sharedPictureSupportChecked: Boolean(info.checked),
    sharedLeftBoundaryMatched: Boolean(info.leftMatched),
    sharedRightBoundaryMatched: Boolean(info.rightMatched),
    sharedLeftBoundaryDistance: info.leftDistance ?? null,
    sharedRightBoundaryDistance: info.rightDistance ?? null,
    sharedPictureSupportTolerance: info.tolerance ?? null,
    sharedPictureEdgesSupported: info.edgesSupported,
    sharedLeftEdgeInkFrac: info.leftInkFrac ?? null,
    sharedRightEdgeInkFrac: info.rightInkFrac ?? null,
    sharedEdgeVerticalInkFrac: info.minEdgeInkFrac ?? null,
    sharedPictureSupportRejectionReason: info.rejectionReason ?? null,
  };
}

function framesFromNormalizedRows(rows, sharedFormat) {
  const width = sharedFormat.pictureRight - sharedFormat.pictureLeft;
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
      x: sharedFormat.pictureLeft,
      y: row.top,
      width,
      height,
      confidence: sharedFormat.confidence,
    });
  }
  return frames;
}

export function pageSupportsSharedPictureColumn(page, sharedFormat, options = {}) {
  return inspectSharedPictureColumnSupport(page, sharedFormat, options).supported;
}

function resolvePage(page, sharedFormat, options = {}) {
  const originalFrames = [...(page?.frames ?? [])];
  const sharedPictureLeft = sharedFormat?.pictureLeft ?? null;
  const sharedPictureRight = sharedFormat?.pictureRight ?? null;
  const support = inspectSharedPictureColumnSupport(page, sharedFormat, options);
  const base = {
    sharedPictureLeft,
    sharedPictureRight,
    pageHorizontalRuleCount: null,
    recoveredFromSharedFormat: false,
    ...supportDiagnostics(support),
  };

  if (!sharedFormat?.ok) {
    return exp006Structure(page, {
      ...base,
      frames: originalFrames,
      exp006Attempted: false,
      exp006Accepted: false,
      exp006RejectionReason: sharedFormat?.rejectionReason ?? "no shared format.",
      recoveryReason: sharedFormat?.rejectionReason ?? "no shared format.",
      detectedRowCount: page?.structure?.rowCount ?? 0,
      detectedPanelCount: originalFrames.length,
    });
  }

  const supported = support.supported;
  if (!page?.imageData) {
    const recovered = recoverPageWithSharedFormat(stripImageData(page), sharedFormat, options);
    const frames = (recovered.frames ?? []).length > 0 ? recovered.frames : originalFrames;
    return exp006Structure(recovered, {
      ...base,
      frames,
      pictureLeft: recovered.structure?.pictureLeft,
      pictureRight: recovered.structure?.pictureRight,
      rows: recovered.structure?.rows,
      rowCount: recovered.structure?.rows?.length ?? recovered.structure?.rowCount,
      recoveredFromSharedFormat: recovered.structure?.recoveredFromSharedFormat ?? false,
      exp006Attempted: true,
      exp006Accepted: false,
      exp006RejectionReason: "no page image for picture-column row detection.",
      recoveryReason:
        recovered.structure?.recoveryReason ?? "no page image for picture-column row detection.",
      detectedRowCount: recovered.structure?.rows?.length ?? page?.structure?.rowCount ?? 0,
      detectedPanelCount: frames.length,
    });
  }

  if (!supported) {
    const recovered = recoverPageWithSharedFormat(stripImageData(page), sharedFormat, options);
    const frames = (recovered.frames ?? []).length > 0 ? recovered.frames : originalFrames;
    return exp006Structure(recovered, {
      ...base,
      frames,
      pictureLeft: recovered.structure?.pictureLeft,
      pictureRight: recovered.structure?.pictureRight,
      rows: recovered.structure?.rows,
      rowCount: recovered.structure?.rows?.length ?? recovered.structure?.rowCount,
      recoveredFromSharedFormat: recovered.structure?.recoveredFromSharedFormat ?? false,
      exp006Attempted: true,
      exp006Accepted: false,
      exp006RejectionReason: "page does not support shared PICTURE column.",
      recoveryReason:
        recovered.structure?.recoveryReason ?? "page does not support shared PICTURE column.",
      detectedRowCount: recovered.structure?.rows?.length ?? page?.structure?.rowCount ?? 0,
      detectedPanelCount: frames.length,
    });
  }

  const column = detectRowsInPictureColumn(
    page.imageData,
    sharedFormat.pictureLeft,
    sharedFormat.pictureRight,
    {
      ...options,
      minPictureRowHeightFrac: options.minPictureRowHeightFrac ?? MIN_PICTURE_ROW_HEIGHT_FRAC,
      maxPictureRowHeightFrac: options.maxPictureRowHeightFrac ?? MAX_PICTURE_ROW_HEIGHT_FRAC,
      maxPictureRows: options.maxPictureRows ?? MAX_PICTURE_ROWS,
      pictureRowInkFrac: options.pictureRowInkFrac ?? PICTURE_ROW_INK_FRAC,
    },
  );
  const frames = column.ok
    ? framesFromNormalizedRows(column.rowsNormalized, sharedFormat)
    : [];
  if (frames.length > 0) {
    return exp006Structure(page, {
      ...base,
      frames,
      rows: column.rowsNormalized,
      rowCount: column.rowsNormalized.length,
      pictureLeft: sharedFormat.pictureLeft,
      pictureRight: sharedFormat.pictureRight,
      pageHorizontalRuleCount: column.horizontalRuleCount,
      recoveredFromSharedFormat: Boolean(!page.structure?.pictureFound),
      exp006Attempted: true,
      exp006Accepted: true,
      exp006RejectionReason: null,
      recoveryReason: null,
      detectedRowCount: column.rowsNormalized.length,
      detectedPanelCount: frames.length,
    });
  }

  const recovered = recoverPageWithSharedFormat(stripImageData(page), sharedFormat, options);
  const fallbackFrames =
    (recovered.frames ?? []).length > 0 ? recovered.frames : originalFrames;
  return exp006Structure(recovered, {
    ...base,
    frames: fallbackFrames,
    rows: recovered.structure?.rows,
    rowCount: recovered.structure?.rows?.length ?? recovered.structure?.rowCount,
    pictureLeft: recovered.structure?.pictureLeft,
    pictureRight: recovered.structure?.pictureRight,
    pageHorizontalRuleCount: column.horizontalRuleCount,
    recoveredFromSharedFormat: recovered.structure?.recoveredFromSharedFormat ?? false,
    exp006Attempted: true,
    exp006Accepted: false,
    exp006RejectionReason:
      column.rejectionReason ?? "picture-column rows failed.",
    recoveryReason:
      recovered.structure?.recoveryReason ??
      column.rejectionReason ??
      "picture-column rows failed.",
    detectedRowCount: recovered.structure?.rows?.length ?? page?.structure?.rowCount ?? 0,
    detectedPanelCount: fallbackFrames.length,
  });
}

export function applySharedPicturePerPageRows(detectedPages, options = {}) {
  const pagesIn = [...(detectedPages ?? [])];
  const sharedFormat = inferSharedStoryboardFormat(pagesIn, options);
  const pages = pagesIn.map((page) => resolvePage(page, sharedFormat, options));
  return { sharedFormat, pages };
}

export function resolveSharedPicturePage(page, sharedFormat, options = {}) {
  return resolvePage(page, sharedFormat, options);
}

export { sharedFormatSummary };
