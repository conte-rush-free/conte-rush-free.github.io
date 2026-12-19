/**
 * EXP-004: structural PICTURE-column detection from rendered page pixels.
 * Uses ruling lines. Does not OCR or classify drawings.
 *
 * Column rules are taken from the CONTENT BAND (detected row body),
 * not from header/footer page-span. Interior PICTURE|ACTION dividers
 * on KONTE_SHEET_V1 often stop below the header and above the footer.
 */

import { otsuThreshold } from "./detect-frames.js";
import {
  FORMAT_KONTE_SHEET_V1,
  columnsFromVerticals,
  identifyPictureColumn,
  pictureRectsFromStructure,
  rowsFromHorizontals,
} from "./format.js";

export const PICTURE_COLUMN_MIN_ROW_HEIGHT_FRAC = 0.07;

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

function projectInk(gray, width, height, ink, axis) {
  if (axis === "x") {
    return projectInkYRange(gray, width, height, ink, 0, height);
  }
  const proj = new Float64Array(height);
  for (let y = 0; y < height; y += 1) {
    let count = 0;
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (gray[row + x] <= ink) {
        count += 1;
      }
    }
    proj[y] = count / width;
  }
  return proj;
}

function projectInkXRange(gray, width, height, ink, x0, x1) {
  const xStart = Math.max(0, Math.floor(x0));
  const xEnd = Math.min(width, Math.ceil(x1));
  const span = Math.max(1, xEnd - xStart);
  const proj = new Float64Array(height);
  for (let y = 0; y < height; y += 1) {
    let count = 0;
    const row = y * width;
    for (let x = xStart; x < xEnd; x += 1) {
      if (gray[row + x] <= ink) {
        count += 1;
      }
    }
    proj[y] = count / span;
  }
  return proj;
}

function projectInkYRange(gray, width, height, ink, y0, y1) {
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

function inkRatioInRange(gray, width, ink, fixed, from, to, { alongX }) {
  let count = 0;
  const span = Math.max(1, to - from);
  if (alongX) {
    const y = Math.max(0, Math.min(Math.floor(gray.length / width) - 1, fixed));
    for (let x = from; x < to; x += 1) {
      if (gray[y * width + x] <= ink) {
        count += 1;
      }
    }
  } else {
    const x = Math.max(0, Math.min(width - 1, fixed));
    for (let y = from; y < to; y += 1) {
      if (gray[y * width + x] <= ink) {
        count += 1;
      }
    }
  }
  return count / span;
}

export function keepPageSpanningHorizontals(gray, width, height, ink, bands, minOuterFrac) {
  const leftEnd = Math.max(8, Math.floor(width * 0.16));
  const rightStart = Math.min(width - 8, Math.floor(width * 0.84));
  return bands.filter((band) => {
    const y = Math.round(band.pos);
    const left = inkRatioInRange(gray, width, ink, y, 0, leftEnd, { alongX: true });
    const right = inkRatioInRange(gray, width, ink, y, rightStart, width, { alongX: true });
    return left >= minOuterFrac && right >= minOuterFrac;
  });
}

export function keepColumnSpanningHorizontals(gray, width, x0, x1, ink, bands, minOuterFrac) {
  const xStart = Math.max(0, Math.floor(x0));
  const xEnd = Math.min(width, Math.ceil(x1));
  const span = Math.max(1, xEnd - xStart);
  const leftEnd = xStart + Math.max(4, Math.floor(span * 0.16));
  const rightStart = xEnd - Math.max(4, Math.floor(span * 0.16));
  return bands.filter((band) => {
    const y = Math.round(band.pos);
    const left = inkRatioInRange(gray, width, ink, y, xStart, leftEnd, { alongX: true });
    const right = inkRatioInRange(gray, width, ink, y, rightStart, xEnd, { alongX: true });
    return left >= minOuterFrac && right >= minOuterFrac;
  });
}

export const EDGE_VERTICAL_INK_FRAC = 0.42;

export function inspectSharedPictureEdges(imageData, pictureLeft, pictureRight, options = {}) {
  const minFrac = options.edgeVerticalInkFrac ?? EDGE_VERTICAL_INK_FRAC;
  const empty = {
    ok: false,
    leftInkFrac: null,
    rightInkFrac: null,
    minFrac,
  };
  const width = imageData?.width ?? 0;
  const height = imageData?.height ?? 0;
  if (!width || !height || !imageData.data) {
    return empty;
  }
  if (!Number.isFinite(pictureLeft) || !Number.isFinite(pictureRight) || pictureRight <= pictureLeft) {
    return empty;
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const y0 = Math.floor(height * 0.15);
  const y1 = Math.ceil(height * 0.85);
  const leftX = Math.round(pictureLeft * width);
  const rightX = Math.round(pictureRight * width);
  const left = inkRatioInRange(gray, width, ink, leftX, y0, y1, { alongX: false });
  const right = inkRatioInRange(gray, width, ink, rightX, y0, y1, { alongX: false });
  return {
    ok: left >= minFrac && right >= minFrac,
    leftInkFrac: left,
    rightInkFrac: right,
    minFrac,
  };
}

export function sharedPictureEdgesSupported(imageData, pictureLeft, pictureRight, options = {}) {
  return inspectSharedPictureEdges(imageData, pictureLeft, pictureRight, options).ok;
}

/**
 * Horizontal ruling lines inside a known PICTURE column only.
 * Does not use ACTION/DIALOGUE ink and does not classify drawings.
 */
export function detectRowsInPictureColumn(imageData, pictureLeft, pictureRight, options = {}) {
  const width = imageData?.width ?? 0;
  const height = imageData?.height ?? 0;
  const empty = {
    ok: false,
    horizontals: [],
    rows: [],
    rowsNormalized: [],
    horizontalRuleCount: 0,
    rejectionReason: "empty image",
  };
  if (!width || !height || !imageData.data) {
    return empty;
  }
  if (!Number.isFinite(pictureLeft) || !Number.isFinite(pictureRight) || pictureRight <= pictureLeft) {
    return { ...empty, rejectionReason: "shared PICTURE bounds are missing." };
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const inset = Math.max(3, Math.round(width * 0.004));
  const x0 = pictureLeft * width + inset;
  const x1 = pictureRight * width - inset;
  if (x1 - x0 < 8) {
    return { ...empty, rejectionReason: "shared PICTURE column is too narrow." };
  }
    const hMin = options.pictureRowInkFrac ?? 0.88;
  const outerFrac = options.pictureRowOuterFrac ?? 0.12;
  const mergePx =
    options.mergePx ?? Math.max(2, Math.round(Math.min(width, height) * 0.004));
  const maxRows = options.maxPictureRows ?? 12;
  const bands = keepColumnSpanningHorizontals(
    gray,
    width,
    x0,
    x1,
    ink,
    mergeCloseBands(findBands(projectInkXRange(gray, width, height, ink, x0, x1), hMin), mergePx),
    outerFrac,
  );
  const rows = rowsFromHorizontals(bands, height, {
    minRowHeightFrac: options.minPictureRowHeightFrac ?? PICTURE_COLUMN_MIN_ROW_HEIGHT_FRAC,
    maxRowHeightFrac: options.maxPictureRowHeightFrac ?? 0.42,
  });
  if (bands.length < 2) {
    return {
      ok: false,
      horizontals: bands,
      rows: [],
      rowsNormalized: [],
      horizontalRuleCount: bands.length,
      rejectionReason: "picture-column row boundaries are ambiguous.",
    };
  }
  if (rows.length === 0) {
    return {
      ok: false,
      horizontals: bands,
      rows: [],
      rowsNormalized: [],
      horizontalRuleCount: bands.length,
      rejectionReason: "picture-column row boundaries are ambiguous.",
    };
  }
  if (rows.length > maxRows) {
    return {
      ok: false,
      horizontals: bands,
      rows: [],
      rowsNormalized: [],
      horizontalRuleCount: bands.length,
      rejectionReason: "abnormally fine picture-column split.",
    };
  }
  return {
    ok: true,
    horizontals: bands,
    rows,
    rowsNormalized: rows.map((row) => ({
      top: row.top / height,
      bottom: row.bottom / height,
    })),
    horizontalRuleCount: bands.length,
    rejectionReason: null,
  };
}

/**
 * EXP-004 original vertical filter. Interior PICTURE|ACTION rules that
 * do not enter the header/footer fail this check and merge PICTURE+ACTION.
 */
export function keepPageSpanningVerticals(gray, width, height, ink, bands, minOuterFrac) {
  const headerEnd = Math.max(8, Math.floor(height * 0.12));
  const footerStart = Math.min(height - 8, Math.floor(height * 0.88));
  return bands.filter((band) => {
    const x = Math.round(band.pos);
    const top = inkRatioInRange(gray, width, ink, x, 0, headerEnd, { alongX: false });
    const bottom = inkRatioInRange(gray, width, ink, x, footerStart, height, {
      alongX: false,
    });
    return top >= minOuterFrac && bottom >= minOuterFrac;
  });
}

function contentYRange(rows, height) {
  if (rows.length > 0) {
    return {
      y0: Math.max(0, rows[0].top - 2),
      y1: Math.min(height, rows[rows.length - 1].bottom + 2),
    };
  }
  return {
    y0: Math.floor(height * 0.08),
    y1: Math.floor(height * 0.92),
  };
}

function splitWidePictureColumn(picture, contentProj, pageWidth, mergePx, options = {}) {
  if (!picture.ok || !picture.column) {
    return picture;
  }
  const maxFrac = options.maxPictureWidthFrac ?? 0.48;
  if (picture.column.widthFrac <= maxFrac) {
    return picture;
  }
  const innerMin = options.innerDividerInkFrac ?? 0.28;
  const margin = Math.max(6, Math.round(picture.column.width * 0.12));
  const x0 = Math.round(picture.column.left + margin);
  const x1 = Math.round(picture.column.right - margin);
  if (x1 <= x0) {
    return picture;
  }
  const innerProj = contentProj.slice(x0, x1 + 1);
  const peaks = mergeCloseBands(findBands(innerProj, innerMin), mergePx).map((band) => ({
    ...band,
    pos: band.pos + x0,
    start: band.start + x0,
    end: band.end + x0,
  }));
  if (peaks.length === 0) {
    return picture;
  }
  peaks.sort((a, b) => b.strength - a.strength);
  const minLeft = pageWidth * (options.minPictureWidthFrac ?? 0.18);
  let chosen = null;
  for (const peak of peaks) {
    const leftWidth = peak.start - picture.column.left;
    if (leftWidth >= minLeft) {
      chosen = peak;
      break;
    }
  }
  if (!chosen) {
    return picture;
  }
  const pictureRight = chosen.start;
  const width = pictureRight - picture.column.left;
  const column = {
    ...picture.column,
    right: pictureRight,
    width,
    widthFrac: width / pageWidth,
    rightLine: chosen.pos,
    splitFromMerged: true,
  };
  return {
    ...picture,
    ok: true,
    column,
    pictureLeft: column.left,
    pictureRight: column.right,
    confidence: picture.confidence,
  };
}

export function analyzeKonteSheetStructure(imageData, options = {}) {
  const width = imageData.width;
  const height = imageData.height;
  if (!width || !height || !imageData.data) {
    return {
      ok: false,
      format: FORMAT_KONTE_SHEET_V1,
      message: "empty image",
      verticals: [],
      horizontals: [],
      columns: [],
      rows: [],
    };
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const pageVMin = options.verticalInkFrac ?? 0.42;
  const contentVMin = options.contentVerticalInkFrac ?? 0.28;
  const hMin = options.horizontalInkFrac ?? 0.68;
  const outerFrac = options.spanOuterFrac ?? 0.12;
  const mergePx =
    options.mergePx ?? Math.max(2, Math.round(Math.min(width, height) * 0.004));

  const horizontals = keepPageSpanningHorizontals(
    gray,
    width,
    height,
    ink,
    mergeCloseBands(findBands(projectInk(gray, width, height, ink, "y"), hMin), mergePx),
    outerFrac,
  );
  const rows = rowsFromHorizontals(horizontals, height, options);
  const content = contentYRange(rows, height);
  const pageVerticals = mergeCloseBands(
    findBands(projectInk(gray, width, height, ink, "x"), pageVMin),
    mergePx,
  );
  const headerFooterVerticals = keepPageSpanningVerticals(
    gray,
    width,
    height,
    ink,
    pageVerticals,
    outerFrac,
  );
  const contentProj = projectInkYRange(gray, width, height, ink, content.y0, content.y1);
  const contentVerticals = mergeCloseBands(findBands(contentProj, contentVMin), mergePx);
  const droppedHeaderFooterVerticals = contentVerticals.filter(
    (band) =>
      !headerFooterVerticals.some((kept) => Math.abs(kept.pos - band.pos) <= mergePx + 1),
  );
  const columns = columnsFromVerticals(contentVerticals, width);
  let picture = identifyPictureColumn(columns, { ...options, pageWidth: width });
  picture = splitWidePictureColumn(picture, contentProj, width, mergePx, options);

  return {
    ok: picture.ok && rows.length > 0,
    format: FORMAT_KONTE_SHEET_V1,
    message: picture.ok ? undefined : picture.message,
    ink,
    contentY0: content.y0,
    contentY1: content.y1,
    verticals: contentVerticals,
    headerFooterVerticals,
    droppedHeaderFooterVerticals,
    horizontals,
    columns,
    rows,
    pictureClassification: picture,
    pictureLeft: picture.pictureLeft,
    pictureRight: picture.pictureRight,
    pictureColumn: picture.column ?? null,
    confidence: picture.confidence ?? 0,
  };
}

export function structureCounts(structure, pageWidth = 0, pageHeight = 0) {
  const classification = structure?.pictureClassification ?? {};
  const pictureFound = Boolean(structure?.ok && structure?.pictureColumn);
  const normX = (value) =>
    Number.isFinite(pageWidth) && pageWidth > 0 && Number.isFinite(value)
      ? value / pageWidth
      : null;
  const normY = (value) =>
    Number.isFinite(pageHeight) && pageHeight > 0 && Number.isFinite(value)
      ? value / pageHeight
      : null;
  return {
    verticalRuleCount: structure?.verticals?.length ?? 0,
    horizontalRuleCount: structure?.horizontals?.length ?? 0,
    rowCount: structure?.rows?.length ?? 0,
    columnCount: structure?.columns?.length ?? 0,
    pictureFound,
    columns: classification.columns ?? [],
    verticalXs: (structure?.verticals ?? [])
      .map((band) => normX(band.pos))
      .filter((x) => x != null),
    pictureLeft: pictureFound ? normX(structure.pictureLeft) : null,
    pictureRight: pictureFound ? normX(structure.pictureRight) : null,
    rows: (structure?.rows ?? [])
      .map((row) => ({
        top: normY(row.top),
        bottom: normY(row.bottom),
      }))
      .filter((row) => row.top != null && row.bottom != null),
    widestInteriorIndex: classification.widestInteriorIndex ?? null,
    widestInteriorWidthFrac: classification.widestInteriorWidthFrac ?? null,
    secondInteriorWidthFrac: classification.secondInteriorWidthFrac ?? null,
    dominance: classification.dominance ?? null,
    minimumWidthPassed: classification.minimumWidthPassed ?? null,
    dominancePassed: classification.dominancePassed ?? null,
    rejectionReason: classification.rejectionReason ?? null,
    recoveredFromSharedFormat: false,
    recoveryReason: null,
  };
}

export function detectPictureFramesFromImageData(imageData, pageNumber = 1, options = {}) {
  const structure = analyzeKonteSheetStructure(imageData, options);
  if (!structure.ok) {
    return [];
  }
  return pictureRectsFromStructure({
    pageNumber,
    pageWidth: imageData.width,
    pageHeight: imageData.height,
    pictureLeft: structure.pictureLeft,
    pictureRight: structure.pictureRight,
    rows: structure.rows,
    confidence: structure.confidence,
  });
}

export function detectPageFramesDetailed(imageData, pageNumber = 1, options = {}) {
  const structure = analyzeKonteSheetStructure(imageData, options);
  const frames = structure.ok
    ? pictureRectsFromStructure({
        pageNumber,
        pageWidth: imageData.width,
        pageHeight: imageData.height,
        pictureLeft: structure.pictureLeft,
        pictureRight: structure.pictureRight,
        rows: structure.rows,
        confidence: structure.confidence,
      }).map((frame) => ({
        x: frame.x,
        y: frame.y,
        width: frame.width,
        height: frame.height,
        confidence: frame.confidence,
      }))
    : [];
  return {
    frames,
    structure: structureCounts(structure, imageData.width, imageData.height),
    imageData,
  };
}

export function detectPageFrames(imageData, pageNumber, options = {}) {
  return detectPageFramesDetailed(imageData, pageNumber, options).frames;
}
