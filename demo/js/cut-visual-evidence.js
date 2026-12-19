// Research-only visual evidence for cut starts and row boundaries.
// Existing mark thresholds stay in cut-boundary.js. Nothing here is registered.

import {
  DARK_THRESHOLD,
  MARK_PARAMETERS,
  darkComponents,
  inspectNumberMark,
  parametersForRaster,
} from "./cut-boundary.js";
import { existingMarkRejections } from "./cut-layout-probe.js";
import { inspectCutColumnPiece } from "./cut-start-composite.js";
import { judgeCutEnds } from "./cut-end-research.js";

const STROKE_WIDTH = 6;
const STROKE_DARK_FRAC = 0.7;
const HALF_SPAN_MIN = 0.45;
const HALF_SPAN_MAX = 0.82;
const STRIKE_COVERAGE = 0.85;
const STRIKE_THIN = 0.2;

function isDark(image, x, y) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < DARK_THRESHOLD;
}

function chromaticDark(image, x, y) {
  if (!isDark(image, x, y)) return false;
  const offset = (y * image.width + x) * 4;
  const red = image.data[offset];
  const green = image.data[offset + 1];
  const blue = image.data[offset + 2];
  return Math.max(red, green, blue) - Math.min(red, green, blue) > 24;
}

// A number circle stays inside the CUT column. A colored picture can cross the
// CUT|PICTURE rule and still satisfy the circle measurements on the CUT side.
export function coloredPictureCrossesCutRule(image, cell, mark) {
  if (!image?.data || !cell || !mark) return false;
  const rule = Math.round(cell.right);
  let run = 0;
  let best = 0;
  const y0 = Math.max(0, Math.floor(mark.y));
  const y1 = Math.min(image.height - 1, Math.floor(mark.y + mark.height));
  for (let y = y0; y <= y1; y += 1) {
    let inside = false;
    let outside = false;
    for (let x = rule - 8; x <= rule - 3; x += 1) if (chromaticDark(image, x, y)) inside = true;
    for (let x = rule + 3; x <= rule + 14; x += 1) if (chromaticDark(image, x, y)) outside = true;
    if (inside && outside) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best >= 8;
}

function cellOf(column, row, image) {
  return {
    x: column.left * image.width,
    right: column.right * image.width,
    y: row.top * image.height,
    bottom: row.bottom * image.height,
  };
}

function inspectCell(image, cell, parameters) {
  const raw = { data: image.data, info: { width: image.width, channels: 4 } };
  const components = darkComponents(raw, cell, parameters);
  const innerWidth = cell.right - cell.x - parameters.inset * 2;
  return inspectNumberMark(components, innerWidth, parameters);
}

export function circleApartFromVertical({
  imageData,
  cell,
  parameters = MARK_PARAMETERS,
  clearEntireStroke = false,
} = {}) {
  if (!imageData?.data || !cell) return { shaped: false, mark: null, removedStroke: false };
  const copy = {
    width: imageData.width,
    height: imageData.height,
    data: new Uint8ClampedArray(imageData.data),
  };
  const x0 = Math.max(0, Math.floor(cell.x));
  const x1 = Math.min(copy.width - 1, Math.ceil(cell.right));
  const y0 = Math.max(0, Math.floor(cell.y));
  const y1 = Math.min(copy.height - 1, Math.ceil(cell.bottom));
  const tall = [];
  for (let x = x0; x <= x1; x += 1) {
    let run = 0;
    let longest = 0;
    let dark = 0;
    for (let y = y0; y <= y1; y += 1) {
      if (isDark(copy, x, y)) {
        dark += 1;
        run += 1;
        longest = Math.max(longest, run);
      } else {
        run = 0;
      }
    }
    const span = Math.max(1, y1 - y0);
    if (dark / span >= STROKE_DARK_FRAC && longest > parameters.markMaxHeight) tall.push(x);
  }
  const bands = [];
  for (const x of tall) {
    const last = bands.at(-1);
    if (last && x === last.right + 1) last.right = x;
    else bands.push({ left: x, right: x });
  }
  const narrow = bands.filter((band) => band.right - band.left + 1 <= STROKE_WIDTH);
  if (narrow.length === 0) {
    const inspected = inspectCell(imageData, cell, parameters);
    return { ...inspected, removedStroke: false };
  }
  const clearFrom = clearEntireStroke ? y0 : y0 + parameters.markMaxHeight;
  for (const band of narrow) {
    for (let x = band.left; x <= band.right; x += 1) {
      for (let y = clearFrom; y <= y1; y += 1) {
        const offset = (y * copy.width + x) * 4;
        copy.data[offset] = 255;
        copy.data[offset + 1] = 255;
        copy.data[offset + 2] = 255;
      }
    }
  }
  const inspected = inspectCell(copy, cell, parameters);
  return { ...acceptTopBand(copy, inspected, parameters), removedStroke: true };
}

function acceptTopBand(image, inspected, parameters) {
  const mark = inspected.mark;
  if (!mark || inspected.shaped) return inspected;
  if (mark.height <= parameters.markMaxHeight) return inspected;
  if (mark.width < parameters.markMinWidth || mark.width > parameters.markMaxWidth) return inspected;
  if (mark.fromTop > parameters.markMaxTop) return inspected;
  const bottom = mark.y + parameters.markMaxHeight - 1;
  let dark = 0;
  for (let y = mark.y; y <= bottom; y += 1) {
    for (let x = mark.x; x <= mark.right; x += 1) if (isDark(image, x, y)) dark += 1;
  }
  const height = parameters.markMaxHeight;
  const fill = dark / (mark.width * height);
  const shaped = dark >= parameters.markMinDark && fill >= 0.1 && fill <= 0.5;
  return {
    shaped,
    mark: { ...mark, bottom, height, darkCount: dark },
  };
}

// A cut number sits in one or two pockets inside the circle. A star drawn
// across the circle closes several large pockets. The box size is the same.
export function dividedInterior(imageData, mark) {
  if (!imageData?.data || !mark || !(mark.width > 0) || !(mark.height > 0)) return false;
  const x0 = Math.max(0, mark.x - 2);
  const y0 = Math.max(0, mark.y - 2);
  const x1 = Math.min(imageData.width - 1, mark.right + 2);
  const y1 = Math.min(imageData.height - 1, mark.bottom + 2);
  const width = x1 - x0 + 1;
  const height = y1 - y0 + 1;
  if (width < 8 || height < 8) return false;
  const inked = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isDark(imageData, x0 + x, y0 + y)) inked[y * width + x] = 1;
    }
  }
  const seen = new Uint8Array(width * height);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (seen[index] || inked[index]) return;
    seen[index] = 1;
    stack.push(index);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const index = stack.pop();
    const x = index % width;
    const y = (index - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  const minHole = Math.max(40, Math.round(mark.width * mark.height * 0.015));
  let large = 0;
  for (let index = 0; index < inked.length; index += 1) {
    if (inked[index] || seen[index]) continue;
    let size = 0;
    stack.push(index);
    seen[index] = 1;
    while (stack.length) {
      const current = stack.pop();
      size += 1;
      const x = current % width;
      const y = (current - x) / width;
      push(x + 1, y);
      push(x - 1, y);
      push(x, y + 1);
      push(x, y - 1);
    }
    if (size >= minHole) large += 1;
  }
  return large >= 4;
}

export function marginCircle({ imageData, cell, parameters = MARK_PARAMETERS } = {}) {
  if (!imageData?.data || !cell) return { shaped: false, mark: null };
  const inside = inspectCell(imageData, cell, parameters);
  if (inside.shaped) return { shaped: false, mark: inside.mark, alreadyInside: true };
  const insideReasons = existingMarkRejections(inside.mark, parameters);
  if (insideReasons.length !== 1 || insideReasons[0] !== "dark-below-min") {
    return { shaped: false, mark: inside.mark, alreadyInside: false };
  }
  const expanded = {
    ...cell,
    x: Math.max(0, cell.x - parameters.markMaxWidth),
  };
  const inspected = circleApartFromVertical({
    imageData,
    cell: expanded,
    parameters,
    clearEntireStroke: true,
  });
  const overlapsColumn = inspected.mark
    && inspected.mark.right >= cell.x
    && inspected.mark.x <= cell.right;
  if (!inspected.shaped || !overlapsColumn) return { shaped: false, mark: inspected.mark, alreadyInside: false, insideMark: inside.mark ?? null };
  return { ...inspected, alreadyInside: false, insideMark: inside.mark ?? null };
}

function lineSample(image, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 24) return null;
  let hits = 0;
  let thin = 0;
  let samples = 0;
  for (let index = 0; index <= steps; index += 2) {
    const x = Math.round(x0 + ((x1 - x0) * index) / steps);
    const y = Math.round(y0 + ((y1 - y0) * index) / steps);
    samples += 1;
    let thick = 0;
    let found = false;
    for (let delta = -8; delta <= 8; delta += 1) {
      if (isDark(image, x + delta, y)) {
        found = true;
        thick += 1;
      }
    }
    if (found) hits += 1;
    if (thick > 0 && thick <= 5) thin += 1;
  }
  if (!samples) return null;
  return { coverage: hits / samples, thin: thin / samples };
}

function lineThickness(image, x, y) {
  let thick = 0;
  for (let delta = -8; delta <= 8; delta += 1) {
    if (isDark(image, x + delta, y)) thick += 1;
  }
  return thick;
}

// A cancellation stroke passes through the circle and keeps going, thin,
// across most of the picture column. A digit stroke stays inside the circle.
export function circleContinuedByPictureLine({
  imageData,
  row,
  mark,
  pictureRight,
} = {}) {
  if (!imageData?.data || !mark || !Number.isFinite(pictureRight)) return false;
  if (mark.width < 36 || mark.height < 36 || mark.height > 160) return false;
  const x0 = Math.round((mark.x + mark.right) / 2);
  const x1 = Math.round(pictureRight);
  const minOut = Math.round((x1 - mark.right) * 0.55 / 2);
  if (minOut < 40) return false;
  const yTop = Math.round(row.top * imageData.height) + 8;
  const yBot = Math.round(row.bottom * imageData.height) - 8;
  if (yBot - yTop < 24) return false;
  for (let slope100 = -140; slope100 <= 140; slope100 += 5) {
    const slope = slope100 / 100;
    if (Math.abs(slope) < 0.35) continue;
    for (let start = yTop; start <= yBot; start += 6) {
      const end = start + slope * (x1 - x0);
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(Math.round(end) - start));
      if (steps < 40) continue;
      let out = 0;
      let outHit = 0;
      let outThin = 0;
      let crossed = false;
      for (let index = 0; index <= steps; index += 2) {
        const x = Math.round(x0 + ((x1 - x0) * index) / steps);
        const y = Math.round(start + ((end - start) * index) / steps);
        if (x >= mark.x && x <= mark.right && y >= mark.y && y <= mark.bottom) crossed = true;
        if (x <= mark.right + 8 || y < yTop || y > yBot) continue;
        out += 1;
        const thick = lineThickness(imageData, x, y);
        if (thick > 0) outHit += 1;
        if (thick > 0 && thick <= 5) outThin += 1;
      }
      if (!crossed || out < minOut) continue;
      if (outHit / out >= 0.9 && outThin / out >= 0.45) return true;
    }
  }
  return false;
}

// A ruled cell is paper when every sample is near white and nearly gray.
// One non-paper sample inside the rules counts as a drawing. The count is
// not a cutoff: an empty cell stays empty, and a faint mark stays.
export function interiorHasDrawing(imageData, box) {
  if (!imageData?.data || !box) return false;
  const x0 = Math.round(box.x) + 8;
  const x1 = Math.round(box.right) - 8;
  const y0 = Math.round(box.y) + 10;
  const y1 = Math.round(box.bottom) - 10;
  if (x1 - x0 < 8 || y1 - y0 < 8) return false;
  const width = imageData.width;
  for (let y = y0; y <= y1; y += 2) {
    if (y < 0 || y >= imageData.height) continue;
    for (let x = x0; x <= x1; x += 2) {
      if (x < 0 || x >= width) continue;
      const offset = (y * width + x) * 4;
      const red = imageData.data[offset];
      const green = imageData.data[offset + 1];
      const blue = imageData.data[offset + 2];
      const min = Math.min(red, green, blue);
      const max = Math.max(red, green, blue);
      if (min < 245 || max - min > 8) return true;
    }
  }
  return false;
}

export function diagonalStrike({ imageData, box } = {}) {
  if (!imageData?.data || !box) return { found: false, lines: [] };
  const x0 = Math.round(box.x);
  const x1 = Math.round(box.right);
  const y0 = Math.round(box.y);
  const y1 = Math.round(box.bottom);
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 40 || height < 24) return { found: false, lines: [] };
  const slopes = [-1.2, -0.8, -0.5, -0.3, 0.3, 0.5, 0.8, 1.2, height / width, -height / width];
  let best = null;
  for (const slope of slopes) {
    for (let start = y0; start <= y1; start += Math.max(6, Math.round(height / 6))) {
      const end = start + slope * width;
      if (end < y0 - height * 0.25 || end > y1 + height * 0.25) continue;
      const sample = lineSample(imageData, x0, start, x1, end);
      if (!sample) continue;
      const passes = sample.coverage >= STRIKE_COVERAGE && sample.thin >= STRIKE_THIN;
      const bestPasses = best != null && best.coverage >= STRIKE_COVERAGE && best.thin >= STRIKE_THIN;
      if (!best || (passes && !bestPasses) || (passes === bestPasses && sample.coverage > best.coverage)) {
        best = sample;
      }
    }
  }
  return {
    found: Boolean(best && best.coverage >= STRIKE_COVERAGE && best.thin >= STRIKE_THIN),
    lines: best ? [best] : [],
  };
}

export function halfSpanBoundaries(clusters) {
  return (clusters ?? [])
    .filter((item) => item.accepted === false
      && item.kind !== "distant-fragments"
      && Number(item.tableSpan) >= HALF_SPAN_MIN
      && Number(item.tableSpan) < HALF_SPAN_MAX
      && String(item.reject ?? "").includes("span-below-0.82"))
    .map((item) => item.y)
    .filter((y) => Number.isFinite(y));
}

export function isolatedHalfSpanBoundaries(clusters, rows, minGap) {
  const ys = halfSpanBoundaries(clusters);
  return ys.filter((y) => {
    const row = (rows ?? []).find((item) => y > item.top && y < item.bottom);
    if (!row) return false;
    const siblings = ys.filter((other) => other > row.top && other < row.bottom);
    return siblings.every((other) => other === y || Math.abs(other - y) >= minGap);
  });
}

export function splitRowsAtBoundaries(rows, boundaries, minHeight) {
  const cuts = (boundaries ?? []).filter((y) => Number.isFinite(y)).sort((left, right) => left - right);
  const pieces = [];
  for (const row of rows ?? []) {
    const inside = cuts.filter((y) => y > row.top + minHeight && y < row.bottom - minHeight);
    if (inside.length === 0) {
      pieces.push({ ...row, sourceRowNumber: row.sourceRowNumber ?? row.rowNumber, part: 0 });
      continue;
    }
    let top = row.top;
    inside.forEach((y, index) => {
      pieces.push({
        ...row,
        top,
        bottom: y,
        sourceRowNumber: row.rowNumber,
        part: index,
        candidate: index === 0 ? row.candidate : false,
        blankCut: index === 0 ? row.blankCut : false,
      });
      top = y;
    });
    pieces.push({
      ...row,
      top,
      bottom: row.bottom,
      sourceRowNumber: row.rowNumber,
      part: inside.length,
      candidate: false,
      blankCut: false,
    });
  }
  return pieces.map((row, index) => ({ ...row, rowNumber: index + 1 }));
}

export function annotateVisualEvidence({
  imageData,
  rows,
  column,
  pictureLocated = false,
  clusters,
  tableRight,
  tableLeft,
  pictureRight = null,
  parameters,
} = {}) {
  const resolved = parameters ?? parametersForRaster(imageData?.width ?? 0);
  const minHeight = imageData?.height ? resolved.minContentHeight / imageData.height : 0.04;
  const split = splitRowsAtBoundaries(rows, isolatedHalfSpanBoundaries(clusters, rows, minHeight), minHeight);
  return split.map((row) => {
    const officialCandidate = row.candidate === true && row.part === 0;
    const evidence = [];
    let researchCandidate = officialCandidate;
    let researchOrigin = officialCandidate ? (row.origin ?? "existing-mark") : "unread";
    if (imageData?.data && column && row.part > 0 && !researchCandidate) {
      const piece = inspectCutColumnPiece({
        imageData,
        cell: cellOf(column, row, imageData),
        parameters: resolved,
        pictureLocated,
      });
      if (piece.candidate) {
        researchCandidate = true;
        researchOrigin = piece.origin;
        row.cell = { ...(row.cell ?? {}), mark: piece.mark };
        evidence.push("半幅の罫で分かれた帯を測り直すと、既存の開始印の条件を満たす");
      }
    }
    if (imageData?.data && column && !researchCandidate && pictureLocated) {
      const cell = cellOf(column, row, imageData);
      const apart = circleApartFromVertical({ imageData, cell, parameters: resolved });
      if (apart.shaped && coloredPictureCrossesCutRule(imageData, cell, apart.mark)) {
        evidence.push("色のついた絵がCUTとPICTUREの境界をまたいでいる");
      } else if (apart.shaped) {
        researchCandidate = true;
        researchOrigin = "circle-apart-from-vertical";
        evidence.push("縦線を除いたあとの塊が、既存の開始印の条件を満たす");
      } else {
        const margin = marginCircle({ imageData, cell, parameters: resolved });
        if (margin.shaped) {
          researchCandidate = true;
          researchOrigin = "margin-circle";
          const insideMark = margin.insideMark;
          const expandedMark = margin.mark;
          row.marginGrowth = insideMark && expandedMark ? {
            insideDark: insideMark.darkCount,
            insideWidth: insideMark.width,
            expandedDark: expandedMark.darkCount,
            expandedWidth: expandedMark.width,
          } : null;
          evidence.push("CUT欄の左にはみ出した塊が、既存の開始印の条件を満たす");
        }
      }
    }
    if (
      researchCandidate
      && researchOrigin === "cut-column-mark"
      && imageData?.data
      && row.cell?.mark
      && Number.isFinite(row.cell?.column?.right)
    ) {
      const mark = row.cell.mark;
      const clipped = {
        ...mark,
        height: Math.min(mark.height, resolved.markMaxHeight),
      };
      if (coloredPictureCrossesCutRule(imageData, {
        right: row.cell.column.right * imageData.width,
      }, clipped)) {
        researchCandidate = false;
        researchOrigin = "colored-cross";
        evidence.push("色のついた絵がCUTとPICTUREの境界をまたいでいる");
      }
    }
    const box = imageData?.data && column ? {
      x: column.left * imageData.width,
      right: (Number.isFinite(tableRight) ? tableRight : column.right) * imageData.width,
      y: row.top * imageData.height,
      bottom: row.bottom * imageData.height,
    } : null;
    let strike = diagonalStrike({ imageData, box });
    const outerLeft = Number.isFinite(tableLeft) ? tableLeft * imageData.width : null;
    if (!strike.found && box && outerLeft != null && outerLeft < box.x - 1) {
      const outer = diagonalStrike({ imageData, box: { ...box, x: outerLeft } });
      if (outer.found) strike = outer;
    }
    if (strike.found) evidence.push("行を横切る細い斜線がある");
    if (strike.found) researchCandidate = false;
    const divided = researchCandidate && dividedInterior(imageData, row.cell?.mark);
    if (divided) {
      researchCandidate = false;
      evidence.push("囲みの内側が大きな領域に4つ以上分かれている");
    }
    const struckCircle = researchCandidate && circleContinuedByPictureLine({
      imageData,
      row,
      mark: row.cell?.mark,
      pictureRight,
    });
    if (struckCircle) {
      researchCandidate = false;
      evidence.push("丸印を通って絵欄へ続く細い斜線がある");
    }
    const researchBlank = !researchCandidate && !strike.found && (row.blankCut === true || row.part > 0);
    return {
      ...row,
      officialCandidate,
      researchCandidate,
      nonCutMark: divided === true || struckCircle === true,
      researchOrigin: researchCandidate
        ? researchOrigin
        : (divided ? "divided-mark" : (struckCircle ? "struck-circle" : (strike.found ? "strike-held" : researchOrigin))),
      strike: strike.found,
      researchBlank,
      evidence,
    };
  });
}

export function rebuildResearchSpans(rows) {
  const spans = judgeCutEnds({
    rows: (rows ?? []).map((row) => ({
      ...row,
      candidate: row.researchCandidate === true,
      origin: row.researchOrigin,
      blankCut: row.researchBlank === true,
    })),
  });
  return spans.map((span) => ({
    ...span,
    confirmed: span.endJudgment === "next-start" && span.missedStartRisk === false && span.crossPage === false,
  }));
}
