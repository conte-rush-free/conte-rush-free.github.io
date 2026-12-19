/**
 * 150.352 measurement only.
 * A candidate joins a shared-format body row by the existing format overlap:
 * the shared vertical overlap is at least 0.35 of either interval.
 * One GT start accepts one candidate. Later candidates on that same row
 * stay in the list as extras.
 */
const FORMAT_OVERLAP = 0.35;

function overlapAmount(top, bottom, rowTop, rowBottom) {
  return Math.max(0, Math.min(bottom, rowBottom) - Math.max(top, rowTop));
}

export function assignFormatSlot(start, rows = []) {
  const top = Number(start?.top);
  const bottom = Number(start?.bottom);
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || !(bottom > top)) {
    return { slot: null, reason: "start-interval-missing" };
  }
  const height = bottom - top;
  const hits = rows.filter((row) => {
    const rowHeight = row.bottom - row.top;
    if (!(rowHeight > 0)) return false;
    const amount = overlapAmount(top, bottom, row.top, row.bottom);
    return amount >= FORMAT_OVERLAP * height || amount >= FORMAT_OVERLAP * rowHeight;
  });
  if (hits.length === 1) return { slot: hits[0].slot, reason: null };
  if (hits.length === 0) return { slot: null, reason: "no-format-row-overlaps" };
  return {
    slot: null,
    reason: "overlaps-multiple-format-rows",
    slots: hits.map((row) => row.slot),
  };
}

export function matchStarts({ candidates = [], groundTruth = [] } = {}) {
  const gtByPos = new Map();
  const gtCollisions = [];
  for (const gt of groundTruth) {
    const position = `${gt.page}:${gt.startRow}`;
    if (gtByPos.has(position)) gtCollisions.push(gt);
    else gtByPos.set(position, gt);
  }
  const used = new Set();
  const tp = [];
  const fp = [];
  const unmapped = [];
  for (const candidate of candidates) {
    if (candidate.slot == null) {
      unmapped.push(candidate);
      continue;
    }
    const position = `${candidate.pageNumber}:${candidate.slot}`;
    const gt = gtByPos.get(position) ?? null;
    if (gt && !used.has(position)) {
      used.add(position);
      tp.push({ ...candidate, userPosition: `p${candidate.pageNumber}:r${candidate.slot}`, gt });
    } else {
      fp.push({
        ...candidate,
        userPosition: `p${candidate.pageNumber}:r${candidate.slot}`,
        gtRelation: gt ? "extra-candidate-on-gt-slot" : "no-gt-at-slot",
        gt,
      });
    }
  }
  const fn = [];
  for (const [position, gt] of gtByPos) {
    if (!used.has(position)) {
      fn.push({
        ...gt,
        userPosition: `p${gt.page}:r${gt.startRow}`,
        formatPosition: position,
      });
    }
  }
  const precisionDenom = tp.length + fp.length;
  const recallDenom = tp.length + fn.length;
  const precision = precisionDenom === 0 ? null : tp.length / precisionDenom;
  const recall = recallDenom === 0 ? null : tp.length / recallDenom;
  const f1 = precision == null || recall == null || precision + recall === 0
    ? null
    : (2 * precision * recall) / (precision + recall);
  return {
    candidates: candidates.length,
    groundTruth: groundTruth.length,
    tp: tp.length,
    fp: fp.length,
    fn: fn.length,
    unmapped: unmapped.length,
    precision,
    recall,
    f1,
    denominators: {
      precision: "TP / (TP + FP)。対応不能は分母に入れない。",
      recall: "TP / (TP + FN)。対応不能は FN にしない。",
      f1: "2 × Precision × Recall / (Precision + Recall)。",
    },
    gtCollisions,
    tpRows: tp,
    fpRows: fp,
    fnRows: fn,
    unmappedRows: unmapped,
  };
}

export function percent(value) {
  return value == null ? null : Number((value * 100).toFixed(2));
}
