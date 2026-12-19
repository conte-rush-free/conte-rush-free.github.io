/**
 * EXP-005: infer a PDF-level storyboard format from repeated page structure.
 *
 * Ephemeral only. Not persisted. Does not OCR, read pixels as artwork,
 * or lower single-page PICTURE thresholds.
 */

export const BOUNDARY_TOLERANCE = 0.012;
export const MIN_SUPPORTING_PAGES = 2;

function finiteNumber(value) {
  return Number.isFinite(value) ? value : null;
}

function uniqueSortedPages(pageNumbers) {
  return [...new Set(pageNumbers.filter((n) => Number.isInteger(n)))].sort(
    (a, b) => a - b,
  );
}

function mean(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Cluster normalized X observations. Positions within `tolerance` of the
 * running cluster mean belong together. Not exact pixel equality.
 */
export function clusterNormalizedPositions(observations, options = {}) {
  const tolerance = options.tolerance ?? BOUNDARY_TOLERANCE;
  const items = [...(observations ?? [])]
    .filter((item) => Number.isFinite(item?.x))
    .sort((a, b) => a.x - b.x || (a.pageNumber ?? 0) - (b.pageNumber ?? 0));
  const clusters = [];
  for (const item of items) {
    const last = clusters[clusters.length - 1];
    if (last && item.x - last.mean <= tolerance) {
      last.items.push(item);
      last.mean = mean(last.items.map((entry) => entry.x));
      last.xMax = item.x;
      continue;
    }
    clusters.push({
      items: [item],
      mean: item.x,
      xMin: item.x,
      xMax: item.x,
    });
  }
  return clusters.map((cluster) => {
    const pageNumbers = uniqueSortedPages(cluster.items.map((item) => item.pageNumber));
    return {
      x: cluster.mean,
      xMin: cluster.xMin,
      xMax: cluster.xMax,
      count: cluster.items.length,
      support: pageNumbers.length,
      pageNumbers,
    };
  });
}

function rankClusters(clusters) {
  return [...(clusters ?? [])].sort((a, b) => {
    if (b.support !== a.support) {
      return b.support - a.support;
    }
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return a.x - b.x;
  });
}

function selectMajorityCluster(clusters, independentCount, minSupport) {
  const ranked = rankClusters(clusters);
  const best = ranked[0];
  if (!best || best.support < minSupport) {
    return {
      ok: false,
      cluster: null,
      reason: "need at least 2 pages with a stable PICTURE boundary.",
    };
  }
  if (best.support * 2 <= independentCount) {
    return {
      ok: false,
      cluster: null,
      reason: "PICTURE boundary lacks a majority among successful pages.",
    };
  }
  if (ranked[1] && ranked[1].support === best.support) {
    return {
      ok: false,
      cluster: null,
      reason: "PICTURE boundary has a tie between formats.",
    };
  }
  return { ok: true, cluster: best, reason: null };
}

function emptyFormat(extra = {}) {
  return {
    ok: false,
    pictureLeft: null,
    pictureRight: null,
    verticalBoundaries: [],
    supportingPages: [],
    supportCount: 0,
    independentPicturePages: extra.independentPicturePages ?? [],
    confidence: 0,
    tolerance: extra.tolerance ?? BOUNDARY_TOLERANCE,
    rejectionReason: extra.rejectionReason ?? "no shared format.",
  };
}

export function inferSharedStoryboardFormat(detectedPages, options = {}) {
  const tolerance = options.tolerance ?? BOUNDARY_TOLERANCE;
  const minSupport = options.minSupportingPages ?? MIN_SUPPORTING_PAGES;
  const pages = [...(detectedPages ?? [])];
  const successful = pages.filter(
    (page) =>
      page?.structure?.pictureFound &&
      Number.isFinite(page.structure.pictureLeft) &&
      Number.isFinite(page.structure.pictureRight),
  );
  const independentPicturePages = uniqueSortedPages(
    successful.map((page) => page.pageNumber),
  );
  if (successful.length < minSupport) {
    return emptyFormat({
      independentPicturePages,
      tolerance,
      rejectionReason: "need at least 2 pages with independent PICTURE columns.",
    });
  }

  const leftChoice = selectMajorityCluster(
    clusterNormalizedPositions(
      successful.map((page) => ({
        x: page.structure.pictureLeft,
        pageNumber: page.pageNumber,
      })),
      { tolerance },
    ),
    successful.length,
    minSupport,
  );
  if (!leftChoice.ok) {
    return emptyFormat({
      independentPicturePages,
      tolerance,
      rejectionReason: `PICTURE left: ${leftChoice.reason}`,
    });
  }
  const rightChoice = selectMajorityCluster(
    clusterNormalizedPositions(
      successful.map((page) => ({
        x: page.structure.pictureRight,
        pageNumber: page.pageNumber,
      })),
      { tolerance },
    ),
    successful.length,
    minSupport,
  );
  if (!rightChoice.ok) {
    return emptyFormat({
      independentPicturePages,
      tolerance,
      rejectionReason: `PICTURE right: ${rightChoice.reason}`,
    });
  }
  if (rightChoice.cluster.x <= leftChoice.cluster.x) {
    return emptyFormat({
      independentPicturePages,
      tolerance,
      rejectionReason: "inferred PICTURE span is empty.",
    });
  }

  const supportingPages = uniqueSortedPages(
    leftChoice.cluster.pageNumbers.filter((pageNumber) =>
      rightChoice.cluster.pageNumbers.includes(pageNumber),
    ),
  );
  if (supportingPages.length < minSupport) {
    return emptyFormat({
      independentPicturePages,
      tolerance,
      rejectionReason: "PICTURE left and right do not share enough supporting pages.",
    });
  }

  const verticalBoundaries = clusterNormalizedPositions(
    successful.flatMap((page) =>
      (page.structure.verticalXs ?? []).map((x) => ({
        x,
        pageNumber: page.pageNumber,
      })),
    ),
    { tolerance },
  )
    .filter((cluster) => cluster.support >= minSupport)
    .map((cluster) => cluster.x);

  const confidence = Math.min(
    1,
    Math.round(
      ((leftChoice.cluster.support + rightChoice.cluster.support) /
        (2 * successful.length)) *
        1000,
    ) / 1000,
  );

  return {
    ok: true,
    pictureLeft: leftChoice.cluster.x,
    pictureRight: rightChoice.cluster.x,
    verticalBoundaries,
    supportingPages,
    supportCount: supportingPages.length,
    independentPicturePages,
    confidence,
    tolerance,
    rejectionReason: null,
  };
}

export function pageHasNormalizedBoundary(verticalXs, target, options = {}) {
  const tolerance = options.tolerance ?? BOUNDARY_TOLERANCE;
  if (!Number.isFinite(target)) {
    return false;
  }
  return (verticalXs ?? []).some((x) => Number.isFinite(x) && Math.abs(x - target) <= tolerance);
}

export function pageCompatibleWithSharedFormat(structure, sharedFormat, options = {}) {
  if (!sharedFormat?.ok) {
    return false;
  }
  const xs = structure?.verticalXs ?? [];
  return (
    pageHasNormalizedBoundary(xs, sharedFormat.pictureLeft, options) &&
    pageHasNormalizedBoundary(xs, sharedFormat.pictureRight, options)
  );
}

function recoverFrames(rows, sharedFormat) {
  const frames = [];
  const width = sharedFormat.pictureRight - sharedFormat.pictureLeft;
  if (!(width > 0)) {
    return frames;
  }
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

export function recoverPageWithSharedFormat(page, sharedFormat, options = {}) {
  const structure = page?.structure ?? {};
  const originalFrames = [...(page?.frames ?? [])];
  const base = {
    pageNumber: page?.pageNumber,
    frames: originalFrames,
    structure: {
      ...structure,
      recoveredFromSharedFormat: false,
      recoveryReason: null,
    },
  };
  if (structure.pictureFound && originalFrames.length > 0) {
    return base;
  }
  if (!sharedFormat?.ok) {
    return {
      ...base,
      structure: {
        ...base.structure,
        recoveryReason: sharedFormat?.rejectionReason ?? "no shared format.",
      },
    };
  }
  if (!(structure.rowCount > 0) || !Array.isArray(structure.rows) || structure.rows.length === 0) {
    return {
      ...base,
      structure: {
        ...base.structure,
        recoveryReason: "no rows.",
      },
    };
  }
  if (!pageCompatibleWithSharedFormat(structure, sharedFormat, options)) {
    return {
      ...base,
      structure: {
        ...base.structure,
        recoveryReason: "shared format incompatible.",
      },
    };
  }
  const frames = recoverFrames(structure.rows, sharedFormat);
  if (frames.length === 0) {
    return {
      ...base,
      structure: {
        ...base.structure,
        recoveryReason: "shared format produced no PICTURE rows.",
      },
    };
  }
  return {
    pageNumber: page.pageNumber,
    frames,
    structure: {
      ...structure,
      pictureLeft: sharedFormat.pictureLeft,
      pictureRight: sharedFormat.pictureRight,
      recoveredFromSharedFormat: true,
      recoveryReason: null,
    },
  };
}

export function applySharedStoryboardFormat(detectedPages, options = {}) {
  const pagesIn = [...(detectedPages ?? [])];
  const sharedFormat = inferSharedStoryboardFormat(pagesIn, options);
  const pages = pagesIn.map((page) =>
    recoverPageWithSharedFormat(page, sharedFormat, options),
  );
  return { sharedFormat, pages };
}

export function sharedFormatSummary(sharedFormat) {
  if (!sharedFormat) {
    return null;
  }
  return {
    ok: Boolean(sharedFormat.ok),
    pictureLeft: finiteNumber(sharedFormat.pictureLeft),
    pictureRight: finiteNumber(sharedFormat.pictureRight),
    supportingPages: [...(sharedFormat.supportingPages ?? [])],
    supportCount: sharedFormat.supportCount ?? 0,
    independentPicturePages: [...(sharedFormat.independentPicturePages ?? [])],
    confidence: sharedFormat.confidence ?? 0,
    verticalBoundaries: [...(sharedFormat.verticalBoundaries ?? [])],
    tolerance: sharedFormat.tolerance ?? BOUNDARY_TOLERANCE,
    rejectionReason: sharedFormat.rejectionReason ?? null,
  };
}
