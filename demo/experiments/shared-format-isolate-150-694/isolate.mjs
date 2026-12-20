/**
 * 150.694 isolated shared-format verification.
 * Product auto-acquire, cut-start, OCR, duration, and registration are unchanged.
 *
 * A: 337 header verticals. Drop a band whose width is already a column
 *    (existing MIN_COLUMN_WIDTH_FRAC). EXP-004 keepPageSpanningVerticals is
 *    measured only; it is not the gate.
 * B: CUT = columns[0], PIC = columns[1], TIME = last. No widest PIC.
 * C: 098/099 on the PIC column, and shared body from 007 accepted
 *    horizontals aligned by order on donor pages. No fixed column/row counts.
 */
import { otsuThreshold } from "../../js/auto-acquire/detect-frames.js";
import {
  BODY_Y0_FRAC,
  BODY_Y1_FRAC,
  HEADER_Y0_FRAC,
  HEADER_Y1_FRAC,
  MIN_ACCEPT_COLUMNS,
  MIN_COLUMN_WIDTH_FRAC,
  STRIP_HORIZONTAL_INK_FRAC,
  VERTICAL_BODY_INK_FRAC,
  VERTICAL_HEADER_INK_FRAC,
} from "../../js/auto-acquire/detect-page-grid.js";
import { cropImageData } from "../../js/auto-acquire/detect-table-boundary.js";
import { detectRowsInPictureColumn, keepPageSpanningVerticals } from "../../js/auto-acquire/detect-picture-frames.js";
import { applySharedFormatRows, distinguishHeader } from "../shared-format-rows-150-338/template.mjs";
import { sharedPaperTemplate } from "../shared-format-simple-150-337/template.mjs";

function round6(value) {
  return Number.isFinite(value) ? Math.round(value * 1e6) / 1e6 : null;
}

function toGray(imageData) {
  const { width, height, data } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const o = i * 4;
    gray[i] = Math.round((data[o] * 299 + data[o + 1] * 587 + data[o + 2] * 114) / 1000);
  }
  return gray;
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
      if (proj[j] > peak) peak = proj[j];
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
  if (bands.length === 0) return [];
  const merged = [{ ...bands[0] }];
  for (let i = 1; i < bands.length; i += 1) {
    const prev = merged[merged.length - 1];
    const next = bands[i];
    if (next.start - prev.end <= mergePx) {
      const weight = prev.strength + next.strength;
      prev.end = next.end;
      prev.pos = weight > 0
        ? (prev.pos * prev.strength + next.pos * next.strength) / weight
        : (prev.pos + next.pos) / 2;
      prev.strength = Math.max(prev.strength, next.strength);
      continue;
    }
    merged.push({ ...next });
  }
  return merged;
}

function inkAlongX(gray, width, height, ink, x, y0, y1) {
  const yStart = Math.max(0, Math.floor(y0));
  const yEnd = Math.min(height, Math.ceil(y1));
  const span = Math.max(1, yEnd - yStart);
  const px = Math.max(0, Math.min(width - 1, Math.round(x)));
  let count = 0;
  for (let y = yStart; y < yEnd; y += 1) {
    if (gray[y * width + px] <= ink) count += 1;
  }
  return count / span;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

export function labelColumnsByOrder(columns = []) {
  if (!columns.length) return { cut: null, picture: null, time: null };
  return {
    cut: columns[0] ?? null,
    picture: columns.length >= 2 ? columns[1] : null,
    time: columns.length > 2 ? columns[columns.length - 1] : columns[0] ?? null,
  };
}

export function headerVerticalBands(crop) {
  const gray = toGray(crop);
  const ink = otsuThreshold(gray);
  const mergePx = Math.max(2, Math.round(Math.min(crop.width, crop.height) * 0.004));
  const yStart = Math.floor(crop.height * HEADER_Y0_FRAC);
  const yEnd = Math.ceil(crop.height * HEADER_Y1_FRAC);
  const span = Math.max(1, yEnd - yStart);
  const proj = new Float64Array(crop.width);
  for (let x = 0; x < crop.width; x += 1) {
    let count = 0;
    for (let y = yStart; y < yEnd; y += 1) {
      if (gray[y * crop.width + x] <= ink) count += 1;
    }
    proj[x] = count / span;
  }
  return mergeCloseBands(findBands(proj, VERTICAL_HEADER_INK_FRAC), mergePx).map((band) => {
    const body = inkAlongX(
      gray,
      crop.width,
      crop.height,
      ink,
      band.pos,
      crop.height * BODY_Y0_FRAC,
      crop.height * BODY_Y1_FRAC,
    );
    const widthFrac = (band.end - band.start + 1) / crop.width;
    const filled = widthFrac >= MIN_COLUMN_WIDTH_FRAC;
    const bodyOk = body >= VERTICAL_BODY_INK_FRAC;
    return {
      ...band,
      widthFrac,
      body,
      bodyOk,
      filled,
      accepted337: bodyOk,
      acceptedA: bodyOk && !filled,
    };
  });
}

function columnsFromThinVerticals(bands, cropWidth) {
  const lines = bands.filter((band) => band.acceptedA).sort((a, b) => a.pos - b.pos);
  const columns = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const left = lines[i];
    const right = lines[i + 1];
    const innerLeft = left.end + 1;
    const innerRight = right.start;
    const width = innerRight - innerLeft;
    const widthFrac = width / cropWidth;
    if (widthFrac < MIN_COLUMN_WIDTH_FRAC) continue;
    columns.push({
      left: innerLeft / cropWidth,
      right: innerRight / cropWidth,
      width: widthFrac,
    });
  }
  return columns;
}

function mapTableX(boundary, tableX) {
  return boundary.left + tableX * (boundary.right - boundary.left);
}

export function applyAToGrid(grid, imageData) {
  const spanningProbe = { keptThick: false, droppedBySpanning: 0, spanningCount: null };
  if (!grid?.boundary?.ok || !imageData) {
    return { grid, spanningProbe, bands: [] };
  }
  const crop = cropImageData(imageData, grid.boundary);
  const bands = headerVerticalBands(crop);
  const gray = toGray(imageData);
  const ink = otsuThreshold(gray);
  const mapped = bands.filter((band) => band.accepted337).map((band) => ({
    ...band,
    pos: mapTableX(grid.boundary, band.pos / crop.width) * imageData.width,
    start: mapTableX(grid.boundary, band.start / crop.width) * imageData.width,
    end: mapTableX(grid.boundary, (band.end + 1) / crop.width) * imageData.width,
  }));
  const spanning = keepPageSpanningVerticals(gray, imageData.width, imageData.height, ink, mapped, 0.12);
  spanningProbe.spanningCount = spanning.length;
  spanningProbe.droppedBySpanning = mapped.length - spanning.length;
  spanningProbe.keptThick = spanning.some((band) => (band.end - band.start) / imageData.width >= MIN_COLUMN_WIDTH_FRAC);
  const aColumns = columnsFromThinVerticals(bands, crop.width).map((column) => ({
    left: round6(mapTableX(grid.boundary, column.left)),
    right: round6(mapTableX(grid.boundary, column.right)),
    width: round6(column.width * (grid.boundary.right - grid.boundary.left)),
  }));
  const filledN = bands.filter((band) => band.filled && band.accepted337).length;
  const originalN = grid.tableRelative?.columns?.length ?? 0;
  if (filledN === 0 && originalN >= MIN_ACCEPT_COLUMNS) {
    return { grid, spanningProbe, bands, keptOriginalColumns: true };
  }
  const next = {
    ...grid,
    tableRelative: {
      ...grid.tableRelative,
      columns: aColumns,
      columnCount: aColumns.length,
      ok: aColumns.length >= MIN_ACCEPT_COLUMNS,
    },
  };
  return { grid: next, spanningProbe, bands, keptOriginalColumns: false };
}

export function sharedPaperByOrder(analyses) {
  const paper = sharedPaperTemplate(analyses);
  const named = labelColumnsByOrder(paper.columns ?? []);
  return {
    ...paper,
    picture: named.picture,
    pictureSource: "column-order",
    named,
  };
}

function acceptedTableFractions(grid) {
  const span = grid.boundary.bottom - grid.boundary.top;
  const values = [];
  for (const line of grid.tableRelative?.clusterTable ?? []) {
    if (line?.accepted !== true || !Number.isFinite(line.y) || !(span > 0)) continue;
    const fraction = (line.y - grid.boundary.top) / span;
    if (fraction <= 0.02 || fraction >= 0.98) continue;
    values.push(fraction);
  }
  return values.sort((a, b) => a - b);
}

export function sharedBodyFromAcceptedHorizontals(analyses) {
  const donors = analyses.filter((grid) => grid?.boundary?.ok === true && (grid.tableRelative?.columns?.length ?? 0) >= MIN_ACCEPT_COLUMNS);
  const lists = donors.map((grid) => ({ page: grid.pageNumber, values: acceptedTableFractions(grid) }));
  const counts = new Map();
  for (const item of lists) counts.set(item.values.length, (counts.get(item.values.length) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const [modeCount, modePages] = ranked[0] ?? [0, 0];
  const modal = lists.filter((item) => item.values.length === modeCount);
  const fractions = [0];
  for (let index = 0; index < modeCount; index += 1) {
    fractions.push(median(modal.map((item) => item.values[index])));
  }
  fractions.push(1);
  const split = distinguishHeader(fractions);
  return {
    modeCount,
    modePages,
    secondPages: ranked[1]?.[1] ?? 0,
    fractions,
    split,
    source: "007-accepted-horizontals-in-order",
  };
}

export function picColumnRows(imageData, picture, options = {}) {
  if (!picture || !(picture.right > picture.left) || !imageData) {
    return { ok: false, rejectionReason: "picture-missing", rowsNormalized: [], horizontals: [] };
  }
  return detectRowsInPictureColumn(imageData, picture.left, picture.right, options);
}

export function sharedBodyFromPicHorizontals(pageRows, frame) {
  const span = frame?.bottom - frame?.top;
  if (!(span > 0)) {
    return { ok: false, reason: "frame-missing", source: "099-picture-column-rows" };
  }
  const lists = [];
  for (const item of pageRows) {
    const ys = [...new Set((item.horizontals ?? []).map((band) => {
      const y = Number.isFinite(band.pos) ? band.pos / item.height : null;
      if (!Number.isFinite(y)) return null;
      return (y - frame.top) / span;
    }).filter((value) => Number.isFinite(value) && value > 0.02 && value < 0.98))].sort((a, b) => a - b);
    lists.push({ page: item.pageNumber, values: ys, ok: item.ok === true, rowN: item.rowsNormalized?.length ?? 0 });
  }
  const ready = lists.filter((item) => item.values.length > 0);
  const counts = new Map();
  for (const item of ready) counts.set(item.values.length, (counts.get(item.values.length) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const [modeCount, modePages] = ranked[0] ?? [0, 0];
  const modal = ready.filter((item) => item.values.length === modeCount);
  if (!modal.length) {
    return { ok: false, modeCount: 0, modePages: 0, source: "099-picture-column-rows" };
  }
  const fractions = [0];
  for (let index = 0; index < modeCount; index += 1) {
    fractions.push(median(modal.map((item) => item.values[index])));
  }
  fractions.push(1);
  const split = distinguishHeader(fractions);
  return {
    ok: split.ok === true,
    modeCount,
    modePages,
    secondPages: ranked[1]?.[1] ?? 0,
    fractions,
    split,
    pages: lists,
    source: "099-picture-column-rows",
  };
}

export function chooseSharedBody(analyses) {
  const paper = sharedPaperTemplate(analyses);
  const clustered = distinguishHeader(paper.rowFractions ?? []);
  const ordered = sharedBodyFromAcceptedHorizontals(analyses);
  const clusteredN = clustered.bodyRows?.length ?? 0;
  const orderedN = ordered.split?.bodyRows?.length ?? 0;
  if (clustered.ok === true && clusteredN >= orderedN) {
    return {
      split: clustered,
      source: "337-cluster-338-header",
      clusteredN,
      orderedN,
      rows007: ordered,
    };
  }
  return {
    split: ordered.split,
    source: ordered.source,
    clusteredN,
    orderedN,
    rows007: ordered,
  };
}

export function placeDrafts(analyses, paper, split, { pictureFromOrder = true } = {}) {
  const template = {
    ...paper,
    applicable: paper.applicable === true && split?.ok === true,
    header: split?.header ?? null,
    bodyRows: split?.bodyRows ?? [],
    formatRowCount: split?.bodyRows?.length ?? 0,
    fallback: null,
    perPageRowBoundaryUsed: false,
  };
  const placed = analyses.map((grid) => {
    const layout = applySharedFormatRows(grid, template, pictureFromOrder ? (paper.named?.picture ?? null) : null);
    const named = labelColumnsByOrder(layout.columns);
    const picture = pictureFromOrder ? named.picture : layout.picture;
    const panels = [];
    if (picture && layout.bodyRows?.length) {
      layout.bodyRows.forEach((row, index) => {
        panels.push({
          id: `fmt-${grid.pageNumber}-r${index + 1}`,
          userPosition: `p${grid.pageNumber}:r${index + 1}`,
          pageNumber: grid.pageNumber,
          slot: index + 1,
          x: picture.left,
          y: row.top,
          width: picture.right - picture.left,
          height: row.height,
          bottom: row.bottom,
        });
      });
    }
    return {
      pageNumber: grid.pageNumber,
      box: layout.box,
      columns: layout.columns,
      named,
      header: layout.header,
      bodyRows: layout.bodyRows,
      picture,
      panels,
    };
  });
  return {
    template,
    placed,
    draftN: placed.reduce((n, page) => n + page.panels.length, 0),
  };
}

export { MIN_COLUMN_WIDTH_FRAC, MIN_ACCEPT_COLUMNS, STRIP_HORIZONTAL_INK_FRAC };
