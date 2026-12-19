// Provisional first-row frame top. Prefer the thin full-width rule under the
// column title. When that rule is absent, a compact title, a low-ink gap, and
// a wide dark resume can separate the title from the picture. Cut detection
// does not read this.

const REFERENCE_WIDTH = 1457;
const DARK = 140;
const RULE_FRAC = 0.85;
const HEADER_BAND = 0.06;
const LABEL_MIN_FRAC = 0.06;
const LABEL_MAX_FRAC = 0.36;

function scale(pixels, width) {
  return Math.max(1, Math.round((pixels * width) / REFERENCE_WIDTH));
}

function round6(value) {
  return Math.round(value * 1e6) / 1e6;
}

function isDark(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < DARK;
}

export function pictureSpanForHeader(structure, analysis) {
  const left = structure?.pictureLeft;
  const right = structure?.pictureRight;
  if (Number.isFinite(left) && Number.isFinite(right) && right - left > 0.12) {
    return { left, right };
  }
  const columns = analysis?.tableRelative?.columns ?? [];
  const inner = columns.length >= 3 ? columns.slice(1, -1) : columns;
  let widest = null;
  for (const column of inner) {
    const width = (column?.right ?? 0) - (column?.left ?? 0);
    if (width > 0 && (!widest || width > widest.width)) {
      widest = { left: column.left, right: column.right, width };
    }
  }
  return widest ? { left: widest.left, right: widest.right } : null;
}

function denseSpan(xs) {
  if (xs.length === 0) return { minX: Infinity, maxX: -1, span: 0 };
  const need = Math.max(1, Math.ceil(xs.length * 0.8));
  let best = xs[xs.length - 1] - xs[0];
  let minX = xs[0];
  let maxX = xs[xs.length - 1];
  for (let index = 0; index + need <= xs.length; index += 1) {
    const start = xs[index];
    const end = xs[index + need - 1];
    if (end - start < best) {
      best = end - start;
      minX = start;
      maxX = end;
    }
  }
  return { minX, maxX, span: maxX - minX + 1 };
}

function labelGapHeader({ imageData, rows, x0, x1, columnWidth, yStart, height, width }) {
  const gapNeed = scale(4, width);
  const minCount = scale(8, width);
  const blockAt = scale(80, width);
  const quiet = rows.filter((row) => row.frac < 0.3);
  const occupancy = new Map();
  for (const row of quiet) {
    for (let x = x0; x <= x1; x += 1) {
      if (!isDark(imageData, x, row.y)) continue;
      occupancy.set(x, (occupancy.get(x) ?? 0) + 1);
    }
  }
  const quietCount = Math.max(1, quiet.length);
  const persistent = [...occupancy.entries()]
    .filter(([, count]) => count >= quietCount * 0.7)
    .map(([x]) => x)
    .sort((left, right) => left - right);
  const verticals = new Set();
  let group = [];
  const keepGroup = () => {
    if (group.length > 0 && group.length <= scale(6, width)) {
      for (const x of group) verticals.add(x);
    }
    group = [];
  };
  for (const x of persistent) {
    if (group.length > 0 && x !== group.at(-1) + 1) keepGroup();
    group.push(x);
  }
  keepGroup();
  const measured = rows.map((row) => {
    const xs = [];
    for (let x = x0; x <= x1; x += 1) {
      if (verticals.has(x) || !isDark(imageData, x, row.y)) continue;
      xs.push(x);
    }
    const span = denseSpan(xs);
    return {
      y: row.y,
      count: xs.length,
      minX: xs[0] ?? Infinity,
      maxX: xs.at(-1) ?? -1,
      span: span.span,
    };
  });
  const text = measured.filter((row) => (
    row.y > yStart + scale(6, width)
    && row.count >= minCount
    && row.span >= columnWidth * LABEL_MIN_FRAC
    && row.span <= columnWidth * LABEL_MAX_FRAC
  ));
  if (text.length === 0) return { found: false, blocked: false };
  let label = { y: text[0].y, bottom: text[0].y, minX: text[0].minX, maxX: text[0].maxX };
  for (const row of text) {
    if (row.y <= label.bottom + 2) {
      label.bottom = row.y;
      label.minX = Math.min(label.minX, row.minX);
      label.maxX = Math.max(label.maxX, row.maxX);
    }
  }
  if (label.bottom - label.y > scale(24, width)) return { found: false, blocked: false };
  let gap = 0;
  let content = null;
  for (const row of measured) {
    if (row.y <= label.bottom) continue;
    if (content) break;
    const wide = row.span > columnWidth * LABEL_MAX_FRAC && row.count >= minCount;
    const speck = row.span < columnWidth * LABEL_MIN_FRAC || row.count < minCount;
    if (speck && !wide) {
      gap += 1;
      continue;
    }
    if (gap >= gapNeed && wide) content = row;
    else return { found: false, blocked: false };
  }
  if (!content) return { found: false, blocked: false };
  let other = 0;
  for (const row of measured) {
    if (row.y < label.y || row.y > label.bottom) continue;
    for (let x = x0; x <= x1; x += 1) {
      if (verticals.has(x) || (x >= label.minX && x <= label.maxX)) continue;
      if (isDark(imageData, x, row.y)) other += 1;
    }
  }
  return {
    found: true,
    blocked: other >= blockAt,
    contentTop: round6(content.y / height),
    labelClearTop: round6(content.y / height),
    other,
  };
}

export function measurePictureHeader({ imageData, left, right, tableTop } = {}) {
  if (!imageData?.data || !imageData.width || !imageData.height) return null;
  if (!Number.isFinite(left) || !Number.isFinite(right) || !(right > left)) return null;
  if (!Number.isFinite(tableTop)) return null;
  const width = imageData.width;
  const height = imageData.height;
  const inset = scale(6, width);
  const x0 = Math.max(0, Math.round(left * width) + inset);
  const x1 = Math.min(width - 1, Math.round(right * width) - inset);
  const columnWidth = x1 - x0 + 1;
  if (columnWidth < 40) return null;
  const yStart = Math.max(0, Math.round(tableTop * height));
  const yLimit = Math.min(height - 1, yStart + Math.round(HEADER_BAND * height));
  const rows = [];
  for (let y = yStart; y <= yLimit; y += 1) {
    let count = 0;
    let minX = Infinity;
    let maxX = -1;
    for (let x = x0; x <= x1; x += 1) {
      if (!isDark(imageData, x, y)) continue;
      count += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    rows.push({
      y,
      count,
      minX,
      maxX,
      span: maxX >= 0 ? maxX - minX + 1 : 0,
      frac: count / columnWidth,
    });
  }
  const ruleRows = rows.filter((row) => row.frac >= RULE_FRAC && row.y > yStart + scale(6, width));
  let bandEnd = ruleRows[0]?.y ?? null;
  let bandStart = ruleRows[0]?.y ?? null;
  let ruleTooThick = false;
  if (bandStart != null) {
    for (const row of ruleRows) {
      if (row.y > bandEnd + 2) break;
      if (row.y - bandStart + 1 > Math.max(4, scale(6, width))) {
        ruleTooThick = true;
        break;
      }
      bandEnd = row.y;
    }
  }
  if (bandStart == null || ruleTooThick) {
    return labelGapHeader({ imageData, rows, x0, x1, columnWidth, yStart, height, width });
  }
  const gap = scale(4, width);
  const minCount = scale(8, width);
  const labelRows = rows.filter((row) => (
    row.y < bandStart - gap
    && row.count >= minCount
    && row.span >= columnWidth * LABEL_MIN_FRAC
    && row.span <= columnWidth * LABEL_MAX_FRAC
  ));
  let label = null;
  for (const row of labelRows) {
    if (label && row.y <= label.bottom + 2) {
      label.bottom = row.y;
      label.minX = Math.min(label.minX, row.minX);
      label.maxX = Math.max(label.maxX, row.maxX);
    } else if (!label || row.y > label.bottom) {
      label = { y: row.y, bottom: row.y, minX: row.minX, maxX: row.maxX };
    }
  }
  if (label) {
    for (const row of rows) {
      if (row.y <= label.bottom || row.y >= bandStart) continue;
      let inside = 0;
      for (let x = label.minX; x <= label.maxX; x += 1) {
        if (isDark(imageData, x, row.y)) inside += 1;
      }
      if (inside < minCount) break;
      label.bottom = row.y;
    }
  }
  const blockAt = scale(80, width);
  const labelCut = label ? label.bottom : bandStart - 1;
  let other = 0;
  for (const row of rows) {
    if (row.y >= bandStart || row.y > labelCut || row.frac >= RULE_FRAC) continue;
    for (let x = x0; x <= x1; x += 1) {
      if (label && x >= label.minX && x <= label.maxX) continue;
      if (isDark(imageData, x, row.y)) other += 1;
    }
  }
  return {
    found: true,
    blocked: other >= blockAt,
    contentTop: round6((bandEnd + 1) / height),
    labelClearTop: label ? round6((label.bottom + 1) / height) : null,
    other,
  };
}

export function firstRowTopForHeader(row, header) {
  if (!header?.found || header.blocked || !Number.isFinite(header.contentTop) || !row) return null;
  if (!(header.contentTop > row.top + 0.005 && header.contentTop < row.bottom - 0.05)) return null;
  if (header.contentTop - row.top > HEADER_BAND) return null;
  return header.contentTop;
}

export function clampFrameBelowHeaderLabel(frame, header) {
  if (!frame || !header?.found || header.blocked || !Number.isFinite(header.labelClearTop)) return frame;
  const limit = header.labelClearTop;
  const bottom = frame.y + frame.height;
  if (!(limit > frame.y && limit < bottom - frame.height * 0.5)) return frame;
  return {
    ...frame,
    y: round6(limit),
    height: round6(bottom - limit),
  };
}

export function draftsWithHeaderClearance(drafts, headers) {
  const byPage = new Map();
  for (const item of headers ?? []) {
    if (!Number.isInteger(item?.pageNumber)) continue;
    byPage.set(item.pageNumber, item.header ?? item);
  }
  let changed = false;
  const next = [];
  for (const draft of drafts ?? []) {
    const clamped = clampFrameBelowHeaderLabel(draft, byPage.get(draft?.pageNumber));
    if (clamped === draft) {
      next.push(draft);
      continue;
    }
    changed = true;
    next.push({ ...draft, y: clamped.y, height: clamped.height });
  }
  return changed ? next : (drafts ?? []);
}
