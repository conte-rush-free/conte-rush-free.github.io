/**
 * 150.355 research combination.
 * Existing candidates stay. Shared-column passes and pre-join seeds are
 * added only on format slots that do not already have a candidate.
 * This module does not read ground truth, page exceptions, or expected counts.
 */

function position(candidate) {
  return candidate.slot == null ? null : `${candidate.pageNumber}:${candidate.slot}`;
}

function verticalOverlap(seed, mark) {
  if (!seed || !mark) return 0;
  const top = Math.max(seed.y, mark.y);
  const bottom = Math.min(seed.bottom, mark.bottom);
  return Math.max(0, bottom - top);
}

export function sameDetection(seed, mark) {
  const height = Number(seed?.bottom) - Number(seed?.y);
  if (!(height > 0) || !mark) return false;
  return verticalOverlap(seed, mark) >= 0.35 * height;
}

export function combineSupplies({ baseline = [], shared = [], seeds = [] } = {}) {
  const kept = baseline.map((candidate) => ({ ...candidate, supply: candidate.supply ?? "baseline" }));
  const occupied = new Set(kept.map(position).filter(Boolean));
  const sharedOnOccupied = [];
  const bAdded = [];
  for (const candidate of shared) {
    if (occupied.has(position(candidate))) sharedOnOccupied.push(candidate);
    else bAdded.push({ ...candidate, supply: "shared-cut-column" });
  }
  const bMarks = new Map(bAdded.map((candidate) => [position(candidate), candidate.mark ?? null]));
  const seedsOnOccupied = [];
  const cAdded = [];
  for (const candidate of seeds) {
    if (occupied.has(position(candidate))) {
      seedsOnOccupied.push(candidate);
      continue;
    }
    cAdded.push({ ...candidate, supply: "pre-join-seed" });
  }
  const dAdded = [...bAdded];
  const sameAsShared = [];
  for (const candidate of cAdded) {
    const mark = bMarks.get(position(candidate));
    if (sameDetection(candidate.mark, mark)) sameAsShared.push(candidate);
    else dAdded.push(candidate);
  }
  return {
    baseline: kept,
    b: [...kept, ...bAdded],
    c: [...kept, ...cAdded],
    d: [...kept, ...dAdded],
    bAdded,
    cAdded,
    dAdded,
    sameAsShared,
    sharedOnOccupied,
    seedsOnOccupied,
    removed: [],
  };
}
