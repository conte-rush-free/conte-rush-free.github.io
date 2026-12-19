/**
 * 150.335 dev-plan repair. A page that misses its columns keeps the
 * document's table top when its own top sits above that common top.
 * Pages that already have columns are left as detected.
 * BOUNDARY_TOLERANCE is the existing shared-format tolerance, not a new one.
 */
import { BOUNDARY_TOLERANCE } from "./shared-format.js";
import { MIN_ACCEPT_COLUMNS } from "./detect-page-grid.js";

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

function nearestPrintedEdge(grid, target) {
  let best = null;
  let bestDistance = Infinity;
  for (const line of grid?.tableRelative?.clusterTable ?? []) {
    if (line?.accepted !== true) continue;
    const y = line?.y;
    if (!Number.isFinite(y)) continue;
    const distance = Math.abs(y - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = y;
    }
  }
  if (!(bestDistance <= BOUNDARY_TOLERANCE)) return null;
  return best;
}

export function sharedTableTopRepairs(analyses = []) {
  const donors = (analyses ?? []).filter((grid) => {
    const count = grid?.tableRelative?.columns?.length ?? grid?.tableRelative?.columnCount ?? 0;
    return grid?.boundary?.ok === true
      && count >= MIN_ACCEPT_COLUMNS
      && Number.isFinite(grid.boundary.top)
      && Number.isFinite(grid.boundary.bottom);
  });
  const commonTop = median(donors.map((grid) => grid.boundary.top));
  const commonBottom = median(donors.map((grid) => grid.boundary.bottom));
  if (!Number.isFinite(commonTop) || !Number.isFinite(commonBottom) || donors.length < 2) {
    return { commonTop: null, commonBottom: null, repairs: [] };
  }
  const repairs = [];
  for (const grid of analyses ?? []) {
    const count = grid?.tableRelative?.columns?.length ?? 0;
    const top = grid?.boundary?.top;
    const bottom = grid?.boundary?.bottom;
    if (grid?.boundary?.ok !== true || count >= MIN_ACCEPT_COLUMNS) continue;
    const topOut = Number.isFinite(top) && top < commonTop - BOUNDARY_TOLERANCE;
    const bottomOut = Number.isFinite(bottom) && Math.abs(bottom - commonBottom) > BOUNDARY_TOLERANCE;
    if (!topOut && !bottomOut) continue;
    const repair = { pageNumber: grid.pageNumber };
    if (topOut) repair.fixedTop = nearestPrintedEdge(grid, commonTop) ?? commonTop;
    if (bottomOut) repair.fixedBottom = nearestPrintedEdge(grid, commonBottom) ?? commonBottom;
    repairs.push(repair);
  }
  return { commonTop, commonBottom, repairs };
}

/**
 * A repaired page can recover its columns and still miss the upper
 * printed slots, because those rules are shorter than a full row.
 * Slots from the shared row projection that do not already overlap a
 * detected row are added. Detected rows stay as they are.
 */
export function uncoveredSharedRows(detectedRows = [], projectedRows = []) {
  const added = [];
  for (const slot of projectedRows ?? []) {
    const height = slot.bottom - slot.top;
    if (!(height > 0)) continue;
    const covered = (detectedRows ?? []).some((row) => {
      const overlap = Math.min(row.bottom, slot.bottom) - Math.max(row.top, slot.top);
      return overlap / height >= 0.5;
    });
    if (covered) continue;
    added.push({
      top: slot.top,
      bottom: slot.bottom,
      height,
    });
  }
  return added;
}
