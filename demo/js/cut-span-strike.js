// Research-only multi-row cancellation lines.
// Acceptance still comes from diagonalStrike. Nothing here is registered.

import { diagonalStrike } from "./cut-visual-evidence.js?v=phase3-cut160-reprise-046b";

function finite(value) {
  return Number.isFinite(value) ? value : null;
}

function rowKey(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}:${row.part ?? 0}`;
}

function byPosition(left, right) {
  return (left.pageNumber - right.pageNumber)
    || ((finite(left.top) ?? 0) - (finite(right.top) ?? 0))
    || ((left.sourceRowNumber ?? left.rowNumber ?? 0) - (right.sourceRowNumber ?? right.rowNumber ?? 0))
    || ((left.part ?? 0) - (right.part ?? 0));
}

function segmentsOf(rows) {
  const segments = [];
  let current = [];
  for (const row of [...(rows ?? [])].sort(byPosition)) {
    if (row.researchCandidate === true) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    const previous = current.at(-1);
    if (previous && previous.pageNumber !== row.pageNumber) {
      if (current.length) segments.push(current);
      current = [];
    }
    current.push(row);
  }
  if (current.length) segments.push(current);
  return segments;
}

function windowBox(window, tableLeft, tableRight, imageHeight) {
  return {
    x: tableLeft,
    right: tableRight,
    y: Math.min(...window.map((row) => row.top)) * imageHeight,
    bottom: Math.max(...window.map((row) => row.bottom)) * imageHeight,
  };
}

export function findMultiRowCancellations({
  imageData,
  rows,
  tableLeft,
  tableRight,
  outerLeft = null,
  detect = diagonalStrike,
} = {}) {
  if (!imageData?.data || !Number.isFinite(tableLeft) || !Number.isFinite(tableRight)) {
    return { windows: [], keys: new Set() };
  }
  const windows = [];
  for (const segment of segmentsOf(rows)) {
    for (let length = 2; length <= segment.length; length += 1) {
      for (let start = 0; start + length <= segment.length; start += 1) {
        const window = segment.slice(start, start + length);
        const box = windowBox(window, tableLeft, tableRight, imageData.height);
        let strike = detect({ imageData, box });
        if (!strike?.found && Number.isFinite(outerLeft) && outerLeft < box.x - 1) {
          const outer = detect({ imageData, box: { ...box, x: outerLeft } });
          if (outer?.found) strike = outer;
        }
        if (!strike?.found) continue;
        windows.push({
          keys: window.map(rowKey),
          coverage: strike.lines?.[0]?.coverage ?? null,
          thin: strike.lines?.[0]?.thin ?? null,
        });
      }
    }
  }
  const keys = new Set(windows.flatMap((window) => window.keys));
  return { windows, keys };
}

function isDark(image, x, y) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < 160;
}

function traceLine(image, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 24) return null;
  const misses = [];
  let hits = 0;
  let thin = 0;
  let thick = 0;
  let samples = 0;
  let missRun = 0;
  let longestMiss = 0;
  for (let index = 0; index <= steps; index += 2) {
    const x = Math.round(x0 + ((x1 - x0) * index) / steps);
    const y = Math.round(y0 + ((y1 - y0) * index) / steps);
    samples += 1;
    let count = 0;
    let found = false;
    for (let delta = -8; delta <= 8; delta += 1) {
      if (isDark(image, x + delta, y)) {
        found = true;
        count += 1;
      }
    }
    if (found) {
      hits += 1;
      missRun = 0;
      if (count <= 5) thin += 1;
      else thick += 1;
    } else {
      misses.push(index / steps);
      missRun += 1;
      longestMiss = Math.max(longestMiss, missRun);
    }
  }
  return {
    coverage: hits / samples,
    thin: thin / samples,
    thick: thick / samples,
    longestMiss,
    missCount: misses.length,
    samples,
  };
}

export function describeStrikeMiss({ imageData, box } = {}) {
  const decision = diagonalStrike({ imageData, box });
  if (!imageData?.data || !box) {
    return { found: false, coverage: null, thin: null, thick: null, slope: null, longestMiss: null };
  }
  const x0 = Math.round(box.x);
  const x1 = Math.round(box.right);
  const y0 = Math.round(box.y);
  const y1 = Math.round(box.bottom);
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 40 || height < 24) {
    return { found: decision.found, coverage: null, thin: null, thick: null, slope: null, longestMiss: null };
  }
  const slopes = [-1.2, -0.8, -0.5, -0.3, 0.3, 0.5, 0.8, 1.2, height / width, -height / width];
  let best = null;
  for (const slope of slopes) {
    for (let start = y0; start <= y1; start += Math.max(6, Math.round(height / 6))) {
      const end = start + slope * width;
      if (end < y0 - height * 0.25 || end > y1 + height * 0.25) continue;
      const sample = traceLine(imageData, x0, start, x1, end);
      if (!sample) continue;
      if (!best || sample.coverage > best.coverage) best = { ...sample, slope: Number(slope.toFixed(3)) };
    }
  }
  return {
    found: decision.found === true,
    coverage: best ? Number(best.coverage.toFixed(3)) : null,
    thin: best ? Number(best.thin.toFixed(3)) : null,
    thick: best ? Number(best.thick.toFixed(3)) : null,
    slope: best?.slope ?? null,
    longestMiss: best?.longestMiss ?? null,
    missCount: best?.missCount ?? null,
    samples: best?.samples ?? null,
  };
}

function roleOf(row) {
  if (row?.researchCandidate === true || row?.rowClass === "start") return "start";
  if (row?.spanStrike === true) return "multi-row-cancellation-candidate";
  if (row?.strike === true || row?.rowClass === "strike") return "cancellation-candidate";
  if (row?.researchBlank === true || row?.blankCut === true || row?.rowClass === "blank") return "blank";
  return "unclassified";
}

export function separateSpanMembership(hypothesis, spanKeys) {
  const keys = spanKeys instanceof Set ? spanKeys : new Set(spanKeys ?? []);
  const outerRows = hypothesis?.included ?? [];
  const memberRows = [];
  const cancellationRows = [];
  const heldRows = [];
  for (const row of outerRows) {
    const entry = { ...row, spanStrike: keys.has(rowKey(row)), membershipRole: null };
    entry.membershipRole = roleOf(entry);
    if (entry.membershipRole === "cancellation-candidate" || entry.membershipRole === "multi-row-cancellation-candidate") {
      cancellationRows.push(entry);
      continue;
    }
    memberRows.push(entry);
    if (entry.membershipRole === "blank" || entry.membershipRole === "unclassified") heldRows.push(entry);
  }
  const closedAt = cancellationRows.reduce((earliest, row) => (
    earliest == null || byPosition(row, earliest) < 0 ? row : earliest
  ), null);
  const playbackRows = closedAt == null
    ? memberRows
    : memberRows.filter((row) => byPosition(row, closedAt) < 0);
  const playbackHeld = closedAt == null
    ? heldRows
    : heldRows.filter((row) => byPosition(row, closedAt) < 0);
  let drawnRows = playbackRows;
  let drawnHeld = playbackHeld;
  if (hypothesis?.nextStart == null) {
    let lastDrawn = -1;
    playbackRows.forEach((row, index) => {
      if (row.drawn === true) lastDrawn = index;
    });
    if (lastDrawn >= 0) {
      drawnRows = playbackRows.slice(0, lastDrawn + 1);
      const kept = new Set(drawnRows);
      drawnHeld = playbackHeld.filter((row) => kept.has(row));
    }
  }
  return {
    constructed: hypothesis?.constructed === true,
    confirmed: false,
    outerStart: hypothesis?.start ?? null,
    outerEnd: hypothesis?.provisionalEnd ?? null,
    nextStart: hypothesis?.nextStart ?? null,
    memberRows: drawnRows,
    includedEnd: drawnRows.at(-1) ?? null,
    cancellationRows,
    heldRows: drawnHeld,
    suppress: hypothesis?.suppress === true,
    reasons: [
      "外側の境界は次の開始の直前のままである",
      "複数行の斜線は取消候補であり、取消とは確定していない",
      ...(closedAt == null ? [] : [
        "取消候補より後ろの行は、次の開始までこのCutの再生対象にしない",
      ]),
      ...(drawnRows.length < playbackRows.length ? [
        "最後に絵またはアクションの描画がある行より後ろは、次の開始が無いので再生対象にしない",
      ] : []),
    ],
  };
}
