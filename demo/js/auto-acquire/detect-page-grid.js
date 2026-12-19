/**
 * EXP-007: recover printed storyboard TABLE geometry from quiet regions.
 *
 * Looks at multi-column ink/line continuity, not PICTURE drawings.
 * Does not read labels, classify handwriting, or hard-code row counts.
 * Sheet structure ≠ semantic Panel count.
 */

import { otsuThreshold } from "./detect-frames.js";

export const REGION_COUNT_X = 8;
export const STRIP_HORIZONTAL_INK_FRAC = 0.58;
export const MIN_ROW_SUPPORT_COUNT = 2;
export const MIN_ROW_SUPPORT_SPAN_FRAC = 0.82;
export const HEADER_Y0_FRAC = 0.042;
export const HEADER_Y1_FRAC = 0.086;
export const BODY_Y0_FRAC = 0.12;
export const BODY_Y1_FRAC = 0.88;
export const VERTICAL_HEADER_INK_FRAC = 0.32;
export const VERTICAL_BODY_INK_FRAC = 0.32;
export const MIN_COLUMN_WIDTH_FRAC = 0.03;
export const MIN_ACCEPT_COLUMNS = 3;
export const MIN_ACCEPT_ROWS = 2;
export const MIN_ROW_HEIGHT_FRAC = 0.06;
export const MAX_ROW_HEIGHT_FRAC = 0.5;

function toGray(imageData) {
  const { width, height, data } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const o = i * 4;
    gray[i] = Math.round(
      (data[o] * 299 + data[o + 1] * 587 + data[o + 2] * 114) / 1000,
    );
  }
  return gray;
}

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function findBands(proj, minValue) {
  const bands = [];
  let i = 0;
  while (i < proj.length) {
    if (proj[i] < minValue) {
      i += 1;
      continue;
    }
    let j = i;
    let weighted = 0;
    let weight = 0;
    let peak = 0;
    while (j < proj.length && proj[j] >= minValue) {
      weighted += j * proj[j];
      weight += proj[j];
      if (proj[j] > peak) {
        peak = proj[j];
      }
      j += 1;
    }
    bands.push({
      start: i,
      end: j - 1,
      pos: weight > 0 ? weighted / weight : (i + j - 1) / 2,
      strength: peak,
    });
    i = j;
  }
  return bands;
}

function mergeCloseBands(bands, mergePx) {
  if (bands.length === 0) {
    return [];
  }
  const merged = [{ ...bands[0] }];
  for (let i = 1; i < bands.length; i += 1) {
    const prev = merged[merged.length - 1];
    const next = bands[i];
    if (next.start - prev.end <= mergePx) {
      const weight = prev.strength + next.strength;
      prev.end = next.end;
      prev.pos =
        weight > 0
          ? (prev.pos * prev.strength + next.pos * next.strength) / weight
          : (prev.pos + next.pos) / 2;
      prev.strength = Math.max(prev.strength, next.strength);
      continue;
    }
    merged.push({ ...next });
  }
  return merged;
}

function projectStripY(gray, width, height, ink, x0, x1) {
  const xStart = Math.max(0, Math.floor(x0));
  const xEnd = Math.min(width, Math.ceil(x1));
  const span = Math.max(1, xEnd - xStart);
  const proj = new Float64Array(height);
  let inkCount = 0;
  for (let y = 0; y < height; y += 1) {
    let count = 0;
    const row = y * width;
    for (let x = xStart; x < xEnd; x += 1) {
      if (gray[row + x] <= ink) {
        count += 1;
      }
    }
    inkCount += count;
    proj[y] = count / span;
  }
  return {
    proj,
    inkDensity: inkCount / (span * height),
    x0: xStart,
    x1: xEnd,
  };
}

function projectXInYRange(gray, width, height, ink, y0, y1) {
  const yStart = Math.max(0, Math.floor(y0));
  const yEnd = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, yEnd - yStart);
  const proj = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    let count = 0;
    for (let y = yStart; y < yEnd; y += 1) {
      if (gray[y * width + x] <= ink) {
        count += 1;
      }
    }
    proj[x] = count / span;
  }
  return proj;
}

function inkAlongX(gray, width, height, ink, x, y0, y1) {
  const yStart = Math.max(0, Math.floor(y0));
  const yEnd = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, yEnd - yStart);
  const px = Math.max(0, Math.min(width - 1, Math.round(x)));
  let count = 0;
  for (let y = yStart; y < yEnd; y += 1) {
    if (gray[y * width + px] <= ink) {
      count += 1;
    }
  }
  return count / span;
}

function buildXRegions(width) {
  const regions = [];
  const span = width / REGION_COUNT_X;
  for (let index = 0; index < REGION_COUNT_X; index += 1) {
    regions.push({
      index,
      x0: Math.round(index * span),
      x1: Math.round((index + 1) * span),
    });
  }
  return regions;
}

function measureRowContinuity(gray, width, ink, py, x0, x1) {
  const row = py * width;
  const span = Math.max(1, x1 - x0);
  let inkCount = 0;
  let run = 0;
  let longest = 0;
  let runCount = 0;
  let inRun = false;
  for (let x = x0; x < x1; x += 1) {
    if (gray[row + x] <= ink) {
      inkCount += 1;
      run += 1;
      if (!inRun) {
        runCount += 1;
        inRun = true;
      }
      if (run > longest) {
        longest = run;
      }
    } else {
      run = 0;
      inRun = false;
    }
  }
  return {
    localInkFrac: inkCount / span,
    localSpanFrac: longest / span,
    runCount,
  };
}

function measurePeakContinuity(gray, width, ink, y, x0, x1, yStart, yEnd) {
  const maxY = Math.floor(gray.length / width) - 1;
  const from = Math.max(0, Math.min(maxY, Number.isFinite(yStart) ? yStart : Math.round(y)));
  const to = Math.max(from, Math.min(maxY, Number.isFinite(yEnd) ? yEnd : Math.round(y)));
  let best = measureRowContinuity(gray, width, ink, Math.round(y), x0, x1);
  for (let py = from; py <= to; py += 1) {
    const next = measureRowContinuity(gray, width, ink, py, x0, x1);
    if (next.localSpanFrac > best.localSpanFrac) {
      best = next;
    }
  }
  return best;
}

function voteSupport(vote) {
  return {
    bandIndex: vote.regionIndex,
    x0: vote.x0,
    x1: vote.x1,
    y: vote.pos,
    strength: vote.strength,
    quiet: vote.quiet,
    localInkFrac: vote.localInkFrac,
    localSpanFrac: vote.localSpanFrac,
    runCount: vote.runCount,
    start: vote.start,
    end: vote.end,
  };
}

function clusterHorizontalVotes(regionBands, width, mergePx) {
  const votes = [];
  for (const region of regionBands) {
    for (const band of region.bands) {
      votes.push({
        pos: band.pos,
        start: band.start,
        end: band.end,
        strength: band.strength,
        regionIndex: region.index,
        x0: region.x0,
        x1: region.x1,
        quiet: region.quiet,
        localInkFrac: band.localInkFrac,
        localSpanFrac: band.localSpanFrac,
        runCount: band.runCount,
      });
    }
  }
  votes.sort((a, b) => a.pos - b.pos);
  const clusters = [];
  for (const vote of votes) {
    const prev = clusters[clusters.length - 1];
    if (prev && vote.start - prev.end <= mergePx) {
      const weight = prev.strength + vote.strength;
      prev.end = Math.max(prev.end, vote.end);
      prev.pos =
        weight > 0
          ? (prev.pos * prev.strength + vote.pos * vote.strength) / weight
          : (prev.pos + vote.pos) / 2;
      prev.strength = Math.max(prev.strength, vote.strength);
      prev.regionIndexes.add(vote.regionIndex);
      prev.quietIndexes.add(vote.quiet ? vote.regionIndex : -1);
      prev.x0 = Math.min(prev.x0, vote.x0);
      prev.x1 = Math.max(prev.x1, vote.x1);
      prev.supports.push(voteSupport(vote));
      continue;
    }
    clusters.push({
      pos: vote.pos,
      start: vote.start,
      end: vote.end,
      strength: vote.strength,
      regionIndexes: new Set([vote.regionIndex]),
      quietIndexes: new Set(vote.quiet ? [vote.regionIndex] : []),
      x0: vote.x0,
      x1: vote.x1,
      supports: [voteSupport(vote)],
    });
  }
  for (const cluster of clusters) {
    cluster.quietIndexes.delete(-1);
    cluster.supportingRegionCount = cluster.regionIndexes.size;
    cluster.quietSupportingRegionCount = cluster.quietIndexes.size;
    cluster.supportSpanFrac = (cluster.x1 - cluster.x0) / width;
  }
  return clusters;
}

function finishCluster(cluster, width) {
  cluster.quietIndexes.delete(-1);
  cluster.supportingRegionCount = cluster.regionIndexes.size;
  cluster.quietSupportingRegionCount = cluster.quietIndexes.size;
  cluster.supportSpanFrac = (cluster.x1 - cluster.x0) / width;
  return cluster;
}

// A picture fill can bridge two printed rules, or thicken one rule, inside the
// columns that hold the image. Quiet columns still share the thin rule at the
// edge of that fill. An interior spike is the picture, so the original cluster
// stays. Keep the shared edge and drop the fill from the rule thickness.
function splitThickFilledRules(clusters, height, width) {
  const limit = Math.max(4, Math.round(height * 0.004));
  const next = [];
  for (const cluster of clusters) {
    const quiet = cluster.supports.filter((item) => item.quiet && Number.isFinite(item.start));
    const distinct = new Set(quiet.map((item) => item.bandIndex));
    const y0 = quiet.length ? Math.min(...quiet.map((item) => item.start)) : cluster.start;
    const y1 = quiet.length ? Math.max(...quiet.map((item) => item.end)) : cluster.end;
    // Only an accepted rule can swallow a content row. A rejected fragment stays,
    // so a nearby half-width line does not become the only split in that row.
    if (!isSheetRowBoundary(cluster) || distinct.size < 2 || y1 - y0 <= limit) {
      next.push(cluster);
      continue;
    }
    const need = Math.max(2, Math.ceil(distinct.size * 0.6));
    const runs = [];
    let run = null;
    for (let y = y0; y <= y1; y += 1) {
      const ids = new Set(
        quiet.filter((item) => y >= item.start && y <= item.end).map((item) => item.bandIndex),
      );
      if (ids.size >= need) {
        if (!run) run = { start: y, end: y };
        run.end = y;
      } else if (run) {
        runs.push(run);
        run = null;
      }
    }
    if (run) runs.push(run);
    // A fill makes quiet columns overlap across the picture. The printed rule is
    // the shared edge of that overlap. An interior spike is the picture, so the
    // original cluster stays.
    const thin = runs.filter((item) => (
      item.end - item.start + 1 <= limit
      && (item.start - y0 <= limit || y1 - item.end <= limit)
    ));
    if (thin.length === 0) {
      next.push(cluster);
      continue;
    }
    for (const item of thin) {
      const supports = cluster.supports.filter((support) => support.end >= item.start && support.start <= item.end);
      if (supports.length === 0) continue;
      const quietIndexes = new Set(supports.filter((support) => support.quiet).map((support) => support.bandIndex));
      next.push(finishCluster({
        pos: (item.start + item.end) / 2,
        start: item.start,
        end: item.end,
        strength: cluster.strength,
        regionIndexes: new Set(supports.map((support) => support.bandIndex)),
        quietIndexes,
        x0: Math.min(...supports.map((support) => support.x0)),
        x1: Math.max(...supports.map((support) => support.x1)),
        supports,
      }, width));
    }
  }
  return next;
}

// A flat picture can join the rule below it. Quiet columns still see that rule
// as a thin line, while the filled columns make one tall cluster. The gap above
// then falls under the minimum row height and the picture row disappears.
// Move only that cluster's top back to the quiet edge, and only when the opened
// gap is one normal row. A thick quiet rule, a row that already exists, and the
// rule's bottom edge stay as they are.
function restoreRowAbovePictureFill(clusters, height) {
  const limit = Math.max(4, Math.round(height * 0.004));
  const minRow = height * MIN_ROW_HEIGHT_FRAC;
  const maxRow = height * MAX_ROW_HEIGHT_FRAC;
  const accepted = clusters.filter(isSheetRowBoundary).sort((a, b) => a.pos - b.pos);
  for (let index = 1; index < accepted.length; index += 1) {
    const above = accepted[index - 1];
    const below = accepted[index];
    const quiet = (below.supports ?? []).filter((item) => item.quiet && Number.isFinite(item.start));
    const bands = new Set(quiet.map((item) => item.bandIndex));
    if (bands.size < 2) continue;
    const quietStart = Math.min(...quiet.map((item) => item.start));
    const quietEnd = Math.max(...quiet.map((item) => item.end));
    if (quietEnd - quietStart > limit) continue;
    if (Math.abs(below.end - quietEnd) > limit) continue;
    if (quietStart - below.start <= limit) continue;
    const thickGap = below.start - above.end;
    const openGap = quietStart - above.end;
    if (thickGap >= minRow || openGap < minRow || openGap > maxRow) continue;
    below.start = quietStart;
    below.pos = (quietStart + quietEnd) / 2;
  }
}

function countIndexGaps(indexes) {
  const sorted = [...indexes].sort((a, b) => a - b);
  let gaps = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    gaps += Math.max(0, sorted[i] - sorted[i - 1] - 1);
  }
  return gaps;
}

function describeSpanKind(cluster) {
  const gaps = countIndexGaps(cluster.regionIndexes);
  const union = cluster.x1 - cluster.x0;
  const covered = cluster.supports.reduce((sum, item) => sum + (item.x1 - item.x0), 0);
  const coverageFrac = union > 0 ? covered / union : 0;
  const interior = cluster.supports.filter((item) => item.bandIndex > 0 && item.bandIndex < 7);
  const broken =
    interior.length > 0 &&
    interior.filter((item) => item.runCount > 2 && (item.localSpanFrac ?? 1) < 0.55)
      .length >=
      Math.ceil(interior.length / 2);
  if (cluster.supportingRegionCount < MIN_ROW_SUPPORT_COUNT) {
    return { spanKind: "single-band", coverageFrac, bandGaps: gaps, broken };
  }
  if (cluster.supportSpanFrac < MIN_ROW_SUPPORT_SPAN_FRAC) {
    return {
      spanKind: gaps > 0 ? "distant-fragments" : "partial-columns",
      coverageFrac,
      bandGaps: gaps,
      broken,
    };
  }
  if (gaps > 0) {
    return { spanKind: "distant-fragments", coverageFrac, bandGaps: gaps, broken };
  }
  if (broken) {
    return { spanKind: "broken-or-weak", coverageFrac, bandGaps: gaps, broken };
  }
  return { spanKind: "full-width-line", coverageFrac, bandGaps: gaps, broken };
}

function clusterRejectionReasons(cluster) {
  const reasons = [];
  if (cluster.supportingRegionCount < MIN_ROW_SUPPORT_COUNT) {
    reasons.push("support-count");
  }
  if (cluster.quietSupportingRegionCount < 1) {
    reasons.push("no-quiet-support");
  }
  if (cluster.supportSpanFrac < MIN_ROW_SUPPORT_SPAN_FRAC) {
    reasons.push("span-below-0.82");
  }
  return reasons;
}

function isSheetRowBoundary(cluster) {
  return (
    cluster.supportingRegionCount >= MIN_ROW_SUPPORT_COUNT &&
    cluster.quietSupportingRegionCount >= 1 &&
    cluster.supportSpanFrac >= MIN_ROW_SUPPORT_SPAN_FRAC
  );
}

// A picture can cover the bottom rule in the picture strips. Quiet side strips
// still meet that rule at the table edge. The span test then rejects it, and
// the last row never closes. Use that edge when it is one row below the last
// accepted rule. An interior partial line is not this edge.
function bottomEdgeBoundary(accepted, clusters, height) {
  if (accepted.length === 0) return null;
  const last = accepted.reduce((best, cluster) => (cluster.pos > best.pos ? cluster : best));
  const gap = height - last.end;
  if (gap / height < MIN_ROW_HEIGHT_FRAC || gap / height > MAX_ROW_HEIGHT_FRAC) return null;
  const edge = Math.max(4, Math.round(height * 0.006));
  const candidates = clusters.filter((cluster) => (
    cluster !== last
    && !isSheetRowBoundary(cluster)
    && cluster.quietSupportingRegionCount >= 2
    && cluster.pos > last.end
    && height - cluster.end <= edge
  ));
  return candidates.length === 1 ? candidates[0] : null;
}

function rowsFromBoundaries(boundaries, height) {
  const lines = [...boundaries].sort((a, b) => a.pos - b.pos);
  const rows = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const top = lines[i];
    const bottom = lines[i + 1];
    const innerTop = top.end + 1;
    const innerBottom = bottom.start;
    const rowHeight = innerBottom - innerTop;
    const heightFrac = rowHeight / height;
    if (heightFrac < MIN_ROW_HEIGHT_FRAC || heightFrac > MAX_ROW_HEIGHT_FRAC) {
      continue;
    }
    rows.push({
      index: rows.length,
      top: innerTop,
      bottom: innerBottom,
      height: rowHeight,
      heightFrac,
    });
  }
  return rows;
}

function columnsFromVerticals(verticals, width) {
  const lines = [...verticals].sort((a, b) => a.pos - b.pos);
  const columns = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const left = lines[i];
    const right = lines[i + 1];
    const innerLeft = left.end + 1;
    const innerRight = right.start;
    const colWidth = innerRight - innerLeft;
    const widthFrac = colWidth / width;
    if (widthFrac < MIN_COLUMN_WIDTH_FRAC) {
      continue;
    }
    columns.push({
      index: columns.length,
      left: innerLeft,
      right: innerRight,
      width: colWidth,
      widthFrac,
    });
  }
  return columns;
}

function emptyResult(pageNumber, reason) {
  return {
    ok: false,
    pageNumber: Number.isInteger(pageNumber) ? pageNumber : null,
    rowBoundaries: [],
    columnBoundaries: [],
    rowCount: 0,
    columnCount: 0,
    confidence: 0,
    rejectionReason: reason,
    evidence: {
      quietRegionIndexes: [],
      regionInkDensity: [],
      meanRowSupport: 0,
      meanQuietRowSupport: 0,
      headerVerticalCount: 0,
    },
  };
}

function analyzePageGrid(imageData, options = {}) {
  const width = imageData?.width ?? 0;
  const height = imageData?.height ?? 0;
  const pageNumber = options.pageNumber;
  if (!width || !height || !imageData?.data) {
    return emptyResult(pageNumber, "empty image");
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const mergePx =
    options.mergePx ?? Math.max(2, Math.round(Math.min(width, height) * 0.004));
  const regions = buildXRegions(width);
  const regionBands = [];
  for (const region of regions) {
    const strip = projectStripY(gray, width, height, ink, region.x0, region.x1);
    const bands = mergeCloseBands(
      findBands(strip.proj, STRIP_HORIZONTAL_INK_FRAC),
      mergePx,
    );
    for (const band of bands) {
      const continuity = measurePeakContinuity(
        gray,
        width,
        ink,
        band.pos,
        strip.x0,
        strip.x1,
        band.start,
        band.end,
      );
      band.localInkFrac = continuity.localInkFrac;
      band.localSpanFrac = continuity.localSpanFrac;
      band.runCount = continuity.runCount;
    }
    regionBands.push({
      index: region.index,
      x0: strip.x0,
      x1: strip.x1,
      inkDensity: strip.inkDensity,
      bands,
      quiet: false,
    });
  }
  const densities = regionBands.map((region) => region.inkDensity).sort((a, b) => a - b);
  const densityMedian = densities[Math.floor(densities.length / 2)] ?? 0;
  for (const region of regionBands) {
    region.quiet = region.inkDensity <= densityMedian;
  }
  const quietRegionIndexes = regionBands
    .filter((region) => region.quiet)
    .map((region) => region.index);
  const clusters = splitThickFilledRules(
    clusterHorizontalVotes(regionBands, width, mergePx),
    height,
    width,
  );
  restoreRowAbovePictureFill(clusters, height);
  const acceptedBoundaries = clusters.filter(isSheetRowBoundary);
  const bottomEdge = bottomEdgeBoundary(acceptedBoundaries, clusters, height);
  const rowBoundaries = bottomEdge ? [...acceptedBoundaries, bottomEdge] : acceptedBoundaries;
  const rows = rowsFromBoundaries(rowBoundaries, height);

  const headerProj = projectXInYRange(
    gray,
    width,
    height,
    ink,
    height * HEADER_Y0_FRAC,
    height * HEADER_Y1_FRAC,
  );
  const headerVerticals = mergeCloseBands(
    findBands(headerProj, VERTICAL_HEADER_INK_FRAC),
    mergePx,
  );
  const columnCandidates = [];
  const columnBoundaries = [];
  for (const band of headerVerticals) {
    const headerContinuity = inkAlongX(
      gray,
      width,
      height,
      ink,
      band.pos,
      height * HEADER_Y0_FRAC,
      height * HEADER_Y1_FRAC,
    );
    const bodyInk = inkAlongX(
      gray,
      width,
      height,
      ink,
      band.pos,
      height * BODY_Y0_FRAC,
      height * BODY_Y1_FRAC,
    );
    const accepted = bodyInk >= VERTICAL_BODY_INK_FRAC;
    const candidate = {
      pos: band.pos,
      start: band.start,
      end: band.end,
      headerInk: band.strength,
      headerContinuity,
      bodyInk,
      accepted,
      rejectionReason: accepted ? null : "body-continuity",
    };
    columnCandidates.push(candidate);
    if (!accepted) {
      continue;
    }
    columnBoundaries.push({
      pos: band.pos,
      start: band.start,
      end: band.end,
      headerInk: band.strength,
      bodyInk,
    });
  }
  const columns = columnsFromVerticals(columnBoundaries, width);
  const meanRowSupport =
    rowBoundaries.length === 0
      ? 0
      : rowBoundaries.reduce((sum, item) => sum + item.supportingRegionCount, 0) /
        rowBoundaries.length;
  const meanQuietRowSupport =
    rowBoundaries.length === 0
      ? 0
      : rowBoundaries.reduce(
          (sum, item) => sum + item.quietSupportingRegionCount,
          0,
        ) / rowBoundaries.length;

  let rejectionReason = null;
  if (columns.length < MIN_ACCEPT_COLUMNS) {
    rejectionReason = "insufficient column structure.";
  } else if (rows.length < MIN_ACCEPT_ROWS) {
    rejectionReason = "insufficient row structure.";
  }
  const ok = rejectionReason == null;
  const confidence = ok
    ? round6(
        Math.min(
          1,
          0.4 * Math.min(1, meanRowSupport / REGION_COUNT_X) +
            0.3 * Math.min(1, columns.length / 5) +
            0.3 * Math.min(1, meanQuietRowSupport / 3),
        ),
      )
    : 0;

  return {
    ok,
    pageNumber: Number.isInteger(pageNumber) ? pageNumber : null,
    rowBoundaries: rowBoundaries.map((item) => ({
      y: round6(item.pos / height),
      supportingRegionCount: item.supportingRegionCount,
      quietSupportingRegionCount: item.quietSupportingRegionCount,
      supportSpanFrac: round6(item.supportSpanFrac),
    })),
    columnBoundaries: columnBoundaries.map((item) => ({
      x: round6(item.pos / width),
      headerInk: round6(item.headerInk),
      bodyInk: round6(item.bodyInk),
    })),
    rows: rows.map((row) => ({
      top: round6(row.top / height),
      bottom: round6(row.bottom / height),
      height: round6(row.heightFrac),
    })),
    columns: columns.map((column) => ({
      left: round6(column.left / width),
      right: round6(column.right / width),
      width: round6(column.widthFrac),
    })),
    rowCount: rows.length,
    columnCount: columns.length,
    confidence: confidence ?? 0,
    rejectionReason,
    evidence: {
      quietRegionIndexes,
      regionInkDensity: regionBands.map((region) => ({
        index: region.index,
        inkDensity: round6(region.inkDensity),
        horizontalBandCount: region.bands.length,
      })),
      meanRowSupport: round6(meanRowSupport),
      meanQuietRowSupport: round6(meanQuietRowSupport),
      headerVerticalCount: headerVerticals.length,
    },
    _observation: {
      width,
      height,
      regionBands,
      clusters,
      columnCandidates,
    },
  };
}

function rowClusterEvidence(cluster, width, height) {
  const accepted = isSheetRowBoundary(cluster);
  const reasons = clusterRejectionReasons(cluster);
  const kind = describeSpanKind(cluster);
  const supportingBandIndices = [...cluster.regionIndexes].sort((a, b) => a - b);
  return {
    y: round6(cluster.pos / height),
    supportingBandCount: cluster.supportingRegionCount,
    supportingBandIndices,
    quietSupportingBandCount: cluster.quietSupportingRegionCount,
    unionXSpan: round6(cluster.supportSpanFrac),
    individualSupportingSpans: cluster.supports.map((item) => ({
      bandIndex: item.bandIndex,
      x0: round6(item.x0 / width),
      x1: round6(item.x1 / width),
      span: round6((item.x1 - item.x0) / width),
      strength: round6(item.strength),
      localInkFrac: round6(item.localInkFrac),
      localSpanFrac: round6(item.localSpanFrac),
      runCount: item.runCount,
      quiet: item.quiet,
      start: item.start,
      end: item.end,
    })),
    coverageFrac: round6(kind.coverageFrac),
    bandGaps: kind.bandGaps,
    spanKind: kind.spanKind,
    accepted,
    rejectionReasons: reasons,
    rejectionReason: accepted ? null : reasons.join("+") || null,
  };
}

function buildRowEvidence(grid) {
  const observation = grid?._observation;
  if (!grid || !observation) {
    return {
      pageNumber: grid?.pageNumber ?? null,
      ok: grid?.ok ?? false,
      rowCount: grid?.rowCount ?? 0,
      rejectionReason: grid?.rejectionReason ?? "empty image",
      thresholds: {
        stripHorizontalInkFrac: STRIP_HORIZONTAL_INK_FRAC,
        minSupportCount: MIN_ROW_SUPPORT_COUNT,
        minUnionXSpan: MIN_ROW_SUPPORT_SPAN_FRAC,
        minQuietSupport: 1,
      },
      bands: [],
      clusters: [],
      clusterTable: [],
      bandTable: [],
    };
  }
  const { width, height, regionBands, clusters } = observation;
  const bands = regionBands.map((region) => ({
    bandIndex: region.index,
    xStart: round6(region.x0 / width),
    xEnd: round6(region.x1 / width),
    inkDensity: round6(region.inkDensity),
    quiet: region.quiet,
    peaks: region.bands.map((band) => ({
      y: round6(band.pos / height),
      strength: round6(band.strength),
      localInkFrac: round6(band.localInkFrac),
      localSpanFrac: round6(band.localSpanFrac),
      runCount: band.runCount,
    })),
  }));
  const clusterEvidence = clusters.map((cluster) =>
    rowClusterEvidence(cluster, width, height),
  );
  return {
    pageNumber: grid.pageNumber,
    ok: grid.ok,
    rowCount: grid.rowCount,
    rejectionReason: grid.rejectionReason,
    thresholds: {
      stripHorizontalInkFrac: STRIP_HORIZONTAL_INK_FRAC,
      minSupportCount: MIN_ROW_SUPPORT_COUNT,
      minUnionXSpan: MIN_ROW_SUPPORT_SPAN_FRAC,
      minQuietSupport: 1,
    },
    bands,
    clusters: clusterEvidence,
    clusterTable: clusterEvidence.map((item) => ({
      y: item.y,
      bands: item.supportingBandCount,
      quiet: item.quietSupportingBandCount,
      union: item.unionXSpan,
      kind: item.spanKind,
      gaps: item.bandGaps,
      accepted: item.accepted,
      reject: item.rejectionReason,
    })),
    bandTable: bands.map((band) => ({
      band: band.bandIndex,
      x0: band.xStart,
      x1: band.xEnd,
      density: band.inkDensity,
      quiet: band.quiet,
      peaks: band.peaks.length,
    })),
  };
}

function buildColumnEvidence(grid) {
  const observation = grid?._observation;
  const width = observation?.width;
  const height = observation?.height;
  const peaks = (observation?.columnCandidates ?? []).map((item) => ({
    x: width ? round6(item.pos / width) : null,
    strength: round6(item.headerInk),
    headerContinuity: round6(item.headerContinuity),
    bodyContinuity: round6(item.bodyInk),
    accepted: item.accepted,
    rejectionReason: item.rejectionReason,
  }));
  return {
    pageNumber: grid?.pageNumber ?? null,
    ok: grid?.ok ?? false,
    columnCount: grid?.columnCount ?? 0,
    rejectionReason: grid?.rejectionReason ?? "empty image",
    headerObservation: {
      y0: HEADER_Y0_FRAC,
      y1: HEADER_Y1_FRAC,
      y0Px: height ? Math.floor(height * HEADER_Y0_FRAC) : null,
      y1Px: height ? Math.ceil(height * HEADER_Y1_FRAC) : null,
    },
    bodyObservation: {
      y0: BODY_Y0_FRAC,
      y1: BODY_Y1_FRAC,
    },
    thresholds: {
      headerInkFrac: VERTICAL_HEADER_INK_FRAC,
      bodyInkFrac: VERTICAL_BODY_INK_FRAC,
      minColumnWidthFrac: MIN_COLUMN_WIDTH_FRAC,
      minAcceptColumns: MIN_ACCEPT_COLUMNS,
    },
    peaks,
    peakTable: peaks.map((item) => ({
      x: item.x,
      header: item.headerContinuity,
      body: item.bodyContinuity,
      accepted: item.accepted,
      reject: item.rejectionReason,
    })),
  };
}

export function detectPageGrid(imageData, options = {}) {
  const analyzed = analyzePageGrid(imageData, options);
  const { _observation: _ignored, ...grid } = analyzed;
  return grid;
}

export function observePageGrid(imageData, options = {}) {
  const grid = analyzePageGrid(imageData, options);
  return {
    grid: summarizePageGrid(grid),
    rowEvidence: buildRowEvidence(grid),
    columnEvidence: buildColumnEvidence(grid),
  };
}

export function inspectRowEvidence(imageData, options = {}) {
  return observePageGrid(imageData, options).rowEvidence;
}

export function inspectColumnEvidence(imageData, options = {}) {
  return observePageGrid(imageData, options).columnEvidence;
}

export function summarizePageGrid(grid) {
  if (!grid) {
    return null;
  }
  return {
    pageNumber: grid.pageNumber,
    ok: grid.ok,
    rowCount: grid.rowCount,
    columnCount: grid.columnCount,
    confidence: grid.confidence,
    rejectionReason: grid.rejectionReason,
    rows: grid.rows,
    columns: grid.columns,
    rowBoundaries: grid.rowBoundaries,
    columnBoundaries: grid.columnBoundaries,
    evidence: {
      meanRowSupport: grid.evidence?.meanRowSupport ?? 0,
      meanQuietRowSupport: grid.evidence?.meanQuietRowSupport ?? 0,
      quietRegionIndexes: grid.evidence?.quietRegionIndexes ?? [],
      headerVerticalCount: grid.evidence?.headerVerticalCount ?? 0,
    },
  };
}
