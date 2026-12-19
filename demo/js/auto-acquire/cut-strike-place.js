/**
 * 150.278 placement, used by the localhost registration path.
 * A span is diagonals that occupy more than one printed cell and lie
 * on one line. This module does not delete panels or decide exclusion.
 */

const DARK = 160;
const MIN_SLOPE = 0.15;

function darkAt(image, x, y) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < DARK;
}

function residual(image, x, y) {
  if (!darkAt(image, x, y)) return false;
  let horizontal = 0;
  let vertical = 0;
  for (let delta = -18; delta <= 18; delta += 6) {
    if (darkAt(image, x + delta, y)) horizontal += 1;
    if (darkAt(image, x, y + delta)) vertical += 1;
  }
  return horizontal < 5 && vertical < 5;
}

function fit(points) {
  const count = points.length;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const point of points) {
    sx += point.x;
    sy += point.y;
    sxx += point.x * point.x;
    sxy += point.x * point.y;
  }
  const denom = count * sxx - sx * sx;
  if (Math.abs(denom) < 1) return null;
  const slope = (count * sxy - sx * sy) / denom;
  return { slope, intercept: (sy - slope * sx) / count };
}

function armFrom(points, minInliers) {
  const fitted = fit(points);
  if (!fitted || Math.abs(fitted.slope) < MIN_SLOPE || Math.abs(fitted.slope) > 2.8) return null;
  const inliers = points.filter((point) => Math.abs(point.y - (fitted.slope * point.x + fitted.intercept)) <= 8);
  if (inliers.length < minInliers) return null;
  const again = fit(inliers);
  if (!again || Math.abs(again.slope) < MIN_SLOPE || Math.abs(again.slope) > 2.8) return null;
  const xs = inliers.map((point) => point.x);
  if (Math.max(...xs) - Math.min(...xs) < 24) return null;
  return {
    slope: again.slope,
    intercept: again.intercept,
    sign: again.slope > 0 ? "positive" : "negative",
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    inliers: inliers.length,
  };
}

function signedArms(points, minInliers) {
  const positive = [];
  const negative = [];
  const ordered = [...points].sort((leftPoint, rightPoint) => leftPoint.x - rightPoint.x);
  for (let index = 0; index < ordered.length; index += 1) {
    const next = ordered.slice(index + 1, index + 8).find((point) => point.x - ordered[index].x >= 12);
    if (!next) continue;
    const slope = (next.y - ordered[index].y) / (next.x - ordered[index].x);
    if (Math.abs(slope) < MIN_SLOPE || Math.abs(slope) > 2.8) continue;
    (slope > 0 ? positive : negative).push(ordered[index]);
  }
  const arms = [];
  for (const arm of [armFrom(positive, minInliers), armFrom(negative, minInliers)]) {
    if (!arm) continue;
    if (arms.some((kept) => kept.sign === arm.sign)) continue;
    arms.push(arm);
  }
  return arms;
}

export function cellArms(image, box) {
  const left = Math.round(box.left);
  const right = Math.round(box.right);
  const top = Math.round(box.top);
  const bottom = Math.round(box.bottom);
  if (right - left < 30 || bottom - top < 16) return [];
  const points = [];
  for (let y = top; y <= bottom; y += 2) {
    for (let x = left; x <= right; x += 2) {
      if (residual(image, x, y)) points.push({ x, y });
      if (points.length > 500) break;
    }
    if (points.length > 500) break;
  }
  if (points.length < 6) return [];
  const minInliers = points.length > 500 ? 80 : 6;
  const signed = signedArms(points, minInliers);
  if (points.length <= 500) {
    if (signed.length) return signed;
    const whole = armFrom(points, minInliers);
    return whole ? [whole] : [];
  }
  const whole = armFrom(points, minInliers);
  const arms = [...signed];
  if (whole && !arms.some((arm) => arm.sign === whole.sign)) arms.push(whole);
  return arms;
}

export function columnPieces(columns, pictureLeft, pictureRight) {
  const pieces = [];
  let picture = null;
  let cutTaken = false;
  columns.forEach((column, index) => {
    const left = column.left;
    const right = column.right;
    if (!(right > left)) return;
    const overlaps = right > pictureLeft + 8 && left < pictureRight - 8;
    if (overlaps) {
      const picLeft = Math.max(left, pictureLeft);
      const picRight = Math.min(right, pictureRight);
      if (picRight - picLeft >= 30) {
        if (!picture) picture = { column: "picture", left: picLeft, right: picRight };
        else {
          picture.left = Math.min(picture.left, picLeft);
          picture.right = Math.max(picture.right, picRight);
        }
      }
      if (pictureLeft - left >= 34) pieces.push({ column: `field-${index}`, left, right: pictureLeft });
      if (right - pictureRight >= 34) pieces.push({ column: `field-${index}`, left: pictureRight, right });
      return;
    }
    const isCut = !cutTaken && right <= pictureLeft + 8 && pictureLeft - right < 48;
    if (isCut) cutTaken = true;
    if (!isCut && right - left < 34) return;
    pieces.push({ column: isCut ? "cut" : `field-${index}`, left, right });
  });
  if (picture) pieces.push(picture);
  return pieces;
}

function xAt(arm, y) {
  return (y - arm.intercept) / arm.slope;
}

function aligned(left, right) {
  if (left.sign !== right.sign) return false;
  if (Math.abs(left.slope - right.slope) > 0.5) return false;
  if (Math.abs(left.rowIndex - right.rowIndex) > 2) return false;
  const y = (left.top + left.bottom + right.top + right.bottom) / 4;
  return Math.abs(xAt(left, y) - xAt(right, y)) <= 64;
}

/** 150.284. Measured on every current span of pdf40, the third PDF, and lab146.
 *  Links with hitRatio >= 0.80 have a longest blank of 0–4, plus one link at 39.
 *  Every other open link has hitRatio <= 0.56. */
export const JOIN_INK_MIN_HIT = 0.8;
export const JOIN_INK_MAX_HOLE = 48;
const JOIN_INK_ADJACENT = 24;

function darkNear(image, x, y) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const width = image.width ?? 0;
  const height = image.height ?? 0;
  const data = image.data;
  if (!data || ix < 1 || iy < 1 || ix >= width - 1 || iy >= height - 1) return false;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const offset = ((iy + dy) * width + (ix + dx)) * 4;
      if (Math.min(data[offset], data[offset + 1], data[offset + 2]) < DARK) return true;
    }
  }
  return false;
}

export function inkJoins(image, left, right) {
  if (!image?.data || !left || !right) return false;
  if (![left.slope, left.intercept, left.x0, left.x1, right.slope, right.intercept, right.x0, right.x1].every(Number.isFinite)) {
    return false;
  }
  const [first, second] = left.x0 <= right.x0 ? [left, right] : [right, left];
  const xGap = second.x0 - first.x1;
  if (xGap < JOIN_INK_ADJACENT) return true;
  const y0 = first.slope * first.x1 + first.intercept;
  const y1 = second.slope * second.x0 + second.intercept;
  const steps = Math.max(1, Math.round(Math.max(Math.abs(second.x0 - first.x1), Math.abs(y1 - y0))));
  let hits = 0;
  let run = 0;
  let longest = 0;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const x = first.x1 + (second.x0 - first.x1) * t;
    const y = y0 + (y1 - y0) * t;
    if (darkNear(image, x, y)) {
      hits += 1;
      run = 0;
    } else {
      run += 1;
      if (run > longest) longest = run;
    }
  }
  return hits / (steps + 1) >= JOIN_INK_MIN_HIT && longest <= JOIN_INK_MAX_HOLE;
}

function kindOf(rows, columns) {
  const fields = [...columns].filter((name) => name !== "cut" && name !== "picture");
  const spanColumns = new Set([...columns].filter((name) => name === "cut" || name === "picture" || name.startsWith("field")));
  if (rows.size >= 2 && spanColumns.size >= 2) return "both";
  if (rows.size >= 2) return "row";
  if (spanColumns.size >= 2) return "column";
  if (columns.size === 1 && columns.has("cut")) return "cut-only";
  if (columns.size === 1 && columns.has("picture")) return "pic-cell";
  if (fields.length) return "single";
  return "single";
}

function groupOf(marks) {
  const rows = new Set(marks.map((mark) => mark.rowKey));
  const columns = new Set(marks.map((mark) => mark.column));
  const indexes = [...new Set(marks.map((mark) => mark.rowIndex))].sort((left, right) => left - right);
  const gap = indexes.some((value, index) => index > 0 && value - indexes[index - 1] > 1);
  return {
    kind: kindOf(rows, columns),
    shape: "diagonal",
    sign: marks[0].sign,
    rows: [...rows],
    columns: [...columns],
    gap,
    slope: marks[0].slope,
    arms: marks.map((mark) => ({
      rowKey: mark.rowKey,
      column: mark.column,
      sign: mark.sign,
      slope: Number(mark.slope.toFixed(3)),
      x0: mark.x0,
      x1: mark.x1,
    })),
    excludeFromRegistration: false,
    panelDeleted: false,
  };
}

export function placeCells(cells, image = null) {
  const marks = [];
  for (const cell of cells) {
    for (const arm of cell.arms ?? []) {
      marks.push({ ...arm, ...cell, arms: undefined });
    }
  }
  const parent = marks.map((_, index) => index);
  const find = (index) => {
    let cursor = index;
    while (parent[cursor] !== cursor) cursor = parent[cursor];
    return cursor;
  };
  for (let left = 0; left < marks.length; left += 1) {
    for (let right = left + 1; right < marks.length; right += 1) {
      if (!aligned(marks[left], marks[right])) continue;
      if (image && !inkJoins(image, marks[left], marks[right])) continue;
      parent[find(left)] = find(right);
    }
  }
  const buckets = new Map();
  marks.forEach((mark, index) => {
    const root = find(index);
    if (!buckets.has(root)) buckets.set(root, []);
    buckets.get(root).push(mark);
  });
  return pairSameRegion([...buckets.values()].map(groupOf));
}

function pairSameRegion(groups) {
  const used = new Set();
  const paired = [];
  for (let index = 0; index < groups.length; index += 1) {
    if (used.has(index)) continue;
    const group = groups[index];
    const otherIndex = groups.findIndex((other, cursor) => {
      if (cursor <= index || used.has(cursor) || other.sign === group.sign) return false;
      const sharedRow = group.rows.some((key) => other.rows.includes(key));
      const sharedColumn = group.columns.some((name) => other.columns.includes(name));
      return sharedRow && sharedColumn;
    });
    if (otherIndex < 0) {
      paired.push(group);
      continue;
    }
    used.add(index);
    used.add(otherIndex);
    const other = groups[otherIndex];
    const rows = [...new Set([...group.rows, ...other.rows])];
    const columns = [...new Set([...group.columns, ...other.columns])];
    paired.push({
      kind: kindOf(new Set(rows), new Set(columns)),
      shape: "batsu",
      rows,
      columns,
      gap: group.gap || other.gap,
      diagonals: [group, other],
      arms: [...group.arms, ...other.arms],
      excludeFromRegistration: false,
      panelDeleted: false,
    });
  }
  return paired;
}
