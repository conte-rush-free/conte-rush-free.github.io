import { darkComponents, inspectNumberMark, parametersForRaster, selectNumberMark } from "./cut-boundary.js";
import { cutColumnFromAnalysis } from "./auto-acquire/strong-run-row-ownership.js";
import { starInkHint } from "./auto-acquire/cut-number-reading-shadow.js?v=cr285=1";
import { CIRCLED_STAR_LETTER } from "./auto-acquire/cut-number-reading-improve-shadow.js?v=cr285=1";
// The steps and parameters are the research region-mark path:
// grayscale window, straight-rule removal that keeps crossings, ink regions,
// then the one region that overlaps the start mark.
// A missing mark yields no region. Neighboring numbers are not used.
// This module does not read text and does not store the page image.

const INK = {
  minPixels: 4,
  mergeGap: 12,
  pad: 8,
  edgeDarkFraction: 0.7,
  maxEdgeThickness: 4,
};

const STRAIGHT = {
  minLengthRatio: 0.8,
  minLengthFloor: 28,
  maxGap: 2,
  thickness: 1,
  crossReach: 3,
};

function otsuThreshold(gray) {
  const hist = new Uint32Array(256);
  for (let index = 0; index < gray.length; index += 1) hist[gray[index]] += 1;
  const total = gray.length;
  let sum = 0;
  for (let tone = 0; tone < 256; tone += 1) sum += tone * hist[tone];
  let sumBackground = 0;
  let weightBackground = 0;
  let best = -1;
  let threshold = 0;
  for (let tone = 0; tone < 256; tone += 1) {
    weightBackground += hist[tone];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += tone * hist[tone];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sum - sumBackground) / weightForeground;
    const between = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (between > best) {
      best = between;
      threshold = tone;
    }
  }
  return threshold;
}

function darkMask(gray, threshold) {
  const mask = new Uint8Array(gray.length);
  for (let index = 0; index < gray.length; index += 1) mask[index] = gray[index] <= threshold ? 1 : 0;
  return mask;
}

function clearEdgeRules(mask, width, height) {
  const clearRow = (y) => {
    for (let x = 0; x < width; x += 1) mask[y * width + x] = 0;
  };
  const clearColumn = (x) => {
    for (let y = 0; y < height; y += 1) mask[y * width + x] = 0;
  };
  const rowFraction = (y) => {
    let count = 0;
    for (let x = 0; x < width; x += 1) count += mask[y * width + x];
    return count / width;
  };
  const columnFraction = (x) => {
    let count = 0;
    for (let y = 0; y < height; y += 1) count += mask[y * width + x];
    return count / height;
  };
  for (let step = 0; step < INK.maxEdgeThickness; step += 1) {
    if (rowFraction(step) >= INK.edgeDarkFraction) clearRow(step);
    const bottom = height - 1 - step;
    if (bottom > step && rowFraction(bottom) >= INK.edgeDarkFraction) clearRow(bottom);
  }
  for (let step = 0; step < INK.maxEdgeThickness; step += 1) {
    if (columnFraction(step) >= INK.edgeDarkFraction) clearColumn(step);
    const right = width - 1 - step;
    if (right > step && columnFraction(right) >= INK.edgeDarkFraction) clearColumn(right);
  }
}

function components(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  const found = [];
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    stack.push(start);
    seen[start] = 1;
    let count = 0;
    let x0 = width;
    let y0 = height;
    let x1 = 0;
    let y1 = 0;
    while (stack.length > 0) {
      const index = stack.pop();
      const x = index % width;
      const y = Math.floor(index / width);
      count += 1;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      const deltas = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
      for (const delta of deltas) {
        const next = index + delta;
        if (next < 0 || next >= mask.length || seen[next] || !mask[next]) continue;
        const nextX = next % width;
        if (Math.abs(nextX - x) > 1) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count >= INK.minPixels) found.push({ x0, y0, x1, y1, darkCount: count });
  }
  return found;
}

function overlaps(left, right) {
  const gap = INK.mergeGap;
  return left.x0 - gap <= right.x1
    && right.x0 - gap <= left.x1
    && left.y0 - gap <= right.y1
    && right.y0 - gap <= left.y1;
}

function mergeRegions(regions) {
  const groups = regions.map((region) => ({ ...region }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let index = 0; index < groups.length; index += 1) {
      for (let other = index + 1; other < groups.length; other += 1) {
        if (!overlaps(groups[index], groups[other])) continue;
        const left = groups[index];
        const right = groups[other];
        groups[index] = {
          x0: Math.min(left.x0, right.x0),
          y0: Math.min(left.y0, right.y0),
          x1: Math.max(left.x1, right.x1),
          y1: Math.max(left.y1, right.y1),
          darkCount: left.darkCount + right.darkCount,
        };
        groups.splice(other, 1);
        merged = true;
        break;
      }
      if (merged) break;
    }
  }
  return groups;
}

function padRegion(region, width, height) {
  return {
    x0: Math.max(0, region.x0 - INK.pad),
    y0: Math.max(0, region.y0 - INK.pad),
    x1: Math.min(width - 1, region.x1 + INK.pad),
    y1: Math.min(height - 1, region.y1 + INK.pad),
  };
}

function findInkRegions(gray, width, height) {
  const mask = darkMask(gray, otsuThreshold(gray));
  clearEdgeRules(mask, width, height);
  const raw = components(mask, width, height);
  return mergeRegions(raw).map((region) => padRegion(region, width, height));
}

function longRuns(mask, width, height, orientation, minLength) {
  const horizontal = orientation === "horizontal";
  const major = horizontal ? height : width;
  const minor = horizontal ? width : height;
  const found = [];
  for (let majorIndex = 0; majorIndex < major; majorIndex += 1) {
    const runs = [];
    let minorIndex = 0;
    const dark = (index) => (
      horizontal ? mask[majorIndex * width + index] : mask[index * width + majorIndex]
    );
    while (minorIndex < minor) {
      while (minorIndex < minor && !dark(minorIndex)) minorIndex += 1;
      if (minorIndex >= minor) break;
      const start = minorIndex;
      while (minorIndex < minor && dark(minorIndex)) minorIndex += 1;
      runs.push([start, minorIndex - 1]);
    }
    const bridged = [];
    for (const run of runs) {
      const previous = bridged[bridged.length - 1];
      if (previous && run[0] - previous[1] - 1 <= STRAIGHT.maxGap) previous[1] = run[1];
      else bridged.push([run[0], run[1]]);
    }
    for (const [start, end] of bridged) {
      if (end - start + 1 >= minLength) found.push({ orientation, majorIndex, start, end });
    }
  }
  return found;
}

function paintRuns(mask, lineMask, width, height, runs) {
  for (const run of runs) {
    for (let delta = -STRAIGHT.thickness; delta <= STRAIGHT.thickness; delta += 1) {
      const major = run.majorIndex + delta;
      if (major < 0 || major >= (run.orientation === "horizontal" ? height : width)) continue;
      for (let minor = run.start; minor <= run.end; minor += 1) {
        const index = run.orientation === "horizontal" ? major * width + minor : minor * width + major;
        if (mask[index]) lineMask[index] = 1;
      }
    }
  }
}

function crossingPixels(mask, lineMask, width, height) {
  const keep = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (!lineMask[index]) continue;
      let offLine = false;
      for (let step = 1; step <= STRAIGHT.crossReach && !offLine; step += 1) {
        const neighbors = [y - step, y + step].map((nextY) => (
          nextY >= 0 && nextY < height ? nextY * width + x : -1
        )).concat([x - step, x + step].map((nextX) => (
          nextX >= 0 && nextX < width ? y * width + nextX : -1
        )));
        for (const neighbor of neighbors) {
          if (neighbor >= 0 && mask[neighbor] && !lineMask[neighbor]) {
            offLine = true;
            break;
          }
        }
      }
      if (offLine) keep[index] = 1;
    }
  }
  return keep;
}

function separateStraightKeep(gray, width, height) {
  const horizontalMin = Math.max(STRAIGHT.minLengthFloor, Math.round(width * STRAIGHT.minLengthRatio));
  const verticalMin = Math.max(STRAIGHT.minLengthFloor, Math.round(height * STRAIGHT.minLengthRatio));
  const mask = darkMask(gray, otsuThreshold(gray));
  const runs = [
    ...longRuns(mask, width, height, "horizontal", horizontalMin),
    ...longRuns(mask, width, height, "vertical", verticalMin),
  ];
  const lineMask = new Uint8Array(mask.length);
  paintRuns(mask, lineMask, width, height, runs);
  const keep = crossingPixels(mask, lineMask, width, height);
  const out = new Uint8Array(gray);
  for (let index = 0; index < lineMask.length; index += 1) {
    if (lineMask[index] && !keep[index]) out[index] = 255;
  }
  return out;
}

function grayWindow(imageData, box) {
  const gray = new Uint8Array(box.width * box.height);
  const { data } = imageData;
  for (let y = 0; y < box.height; y += 1) {
    for (let x = 0; x < box.width; x += 1) {
      const offset = ((box.top + y) * imageData.width + (box.left + x)) * 4;
      gray[y * box.width + x] = Math.round((data[offset] * 299 + data[offset + 1] * 587 + data[offset + 2] * 114) / 1000);
    }
  }
  return gray;
}

function pixelCell(column, row, width, height) {
  const left = Math.max(0, Math.floor(column.left * width));
  const top = Math.max(0, Math.floor(row.top * height));
  const right = Math.min(width, Math.ceil(column.right * width));
  const bottom = Math.min(height, Math.ceil(row.bottom * height));
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function overlapArea(mark, rect) {
  const right = mark.right ?? (mark.x + mark.width - 1);
  const bottom = mark.bottom ?? (mark.y + mark.height - 1);
  const width = Math.max(0, Math.min(right, rect.x1) - Math.max(mark.x, rect.x0) + 1);
  const height = Math.max(0, Math.min(bottom, rect.y1) - Math.max(mark.y, rect.y0) + 1);
  return width * height;
}

export function extractCutNumberRegion({ imageData, column, row, mark } = {}) {
  if (!mark) return { region: null, reason: "no-mark", regionCount: 0 };
  const width = imageData?.width;
  const height = imageData?.height;
  if (!width || !height || !imageData.data || !column || !row) {
    return { region: null, reason: "no-cell", regionCount: 0 };
  }
  const box = pixelCell(column, row, width, height);
  if (!box) return { region: null, reason: "no-cell", regionCount: 0 };
  const gray = grayWindow(imageData, box);
  const kept = separateStraightKeep(gray, box.width, box.height);
  const regions = findInkRegions(kept, box.width, box.height).map((region) => ({
    x0: box.left + region.x0,
    y0: box.top + region.y0,
    x1: box.left + region.x1,
    y1: box.top + region.y1,
  }));
  const hits = regions
    .map((region) => ({ region, overlap: overlapArea(mark, region) }))
    .filter((hit) => hit.overlap > 0)
    .sort((left, right) => right.overlap - left.overlap);
  if (hits.length === 0) return { region: null, reason: "no-overlap", regionCount: regions.length };
  if (hits.length > 1 && hits[0].overlap === hits[1].overlap) {
    return { region: null, reason: "ambiguous", regionCount: regions.length };
  }
  return { region: hits[0].region, reason: "unique", regionCount: regions.length };
}

function cropRegionPixels(imageData, region) {
  const width = region.x1 - region.x0 + 1;
  const height = region.y1 - region.y0 + 1;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
  if (region.x0 < 0 || region.y0 < 0 || region.x1 >= imageData.width || region.y1 >= imageData.height) {
    return null;
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((region.y0 + y) * imageData.width + (region.x0 + x)) * 4;
      const target = (y * width + x) * 4;
      pixels[target] = imageData.data[source];
      pixels[target + 1] = imageData.data[source + 1];
      pixels[target + 2] = imageData.data[source + 2];
      pixels[target + 3] = imageData.data[source + 3];
    }
  }
  return { width, height, data: pixels };
}

export function readCutNumberRegions({ imageData, measure } = {}) {
  if (!measure?.ok || !measure.cutColumn || !imageData?.data) return [];
  const parameters = parametersForRaster(imageData.width);
  const readings = [];
  for (let index = 0; index < (measure.rows ?? []).length; index += 1) {
    const row = measure.rows[index];
    const rowNumber = index + 1;
    let reason = "unread";
    let region = null;
    let pixels = null;
    try {
      const mark = row?.components
        ? selectNumberMark(row.components, row.innerWidth, parameters)
        : null;
      const extracted = extractCutNumberRegion({
        imageData,
        column: measure.cutColumn,
        row,
        mark,
      });
      if (!mark || extracted.reason === "no-mark") reason = "no-mark";
      else if (extracted.reason === "unique" && extracted.region) {
        pixels = cropRegionPixels(imageData, extracted.region);
        if (pixels) {
          reason = "unique";
          region = extracted.region;
        }
      }
    } catch {
      reason = "unread";
      region = null;
      pixels = null;
    }
    const meta = {
      pageNumber: measure.pageNumber,
      rowNumber,
      reason,
      region,
    };
    if (row && typeof row === "object") row.numberRegion = meta;
    readings.push({ ...meta, pixels });
  }
  return readings;
}

function cropMark(imageData, mark) {
  const x0 = Math.max(0, Math.floor(mark.x));
  const y0 = Math.max(0, Math.floor(mark.y));
  const x1 = Math.min(imageData.width, Math.ceil(mark.right));
  const y1 = Math.min(imageData.height, Math.ceil(mark.bottom));
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 8 || height < 8) return null;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    data.set(
      imageData.data.subarray(((y0 + y) * imageData.width + x0) * 4, ((y0 + y) * imageData.width + x0) * 4 + width * 4),
      y * width * 4,
    );
  }
  return {
    pixels: { data, width, height },
    region: { x0, y0, x1: x1 - 1, y1: y1 - 1 },
  };
}

export function supplementBankMarkReadings({ imageData, tableAnalysis, readings = [], pageNumber } = {}) {
  const column = cutColumnFromAnalysis(tableAnalysis);
  const rows = tableAnalysis?.tableRelative?.rows ?? [];
  if (!column || !imageData?.data || rows.length === 0) return readings;
  const covered = new Set(
    (readings ?? [])
      .filter((reading) => reading?.reason === "unique" && reading?.pixels?.data)
      .map((reading) => reading.rowNumber),
  );
  const params = parametersForRaster(imageData.width);
  const extra = [];
  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    if (covered.has(rowNumber)) return;
    const cell = {
      x: column.left * imageData.width,
      right: column.right * imageData.width,
      y: row.top * imageData.height,
      bottom: row.bottom * imageData.height,
    };
    const inspected = inspectNumberMark(
      darkComponents({ data: imageData.data, info: { width: imageData.width, channels: 4 } }, cell, params),
      cell.right - cell.x - params.inset * 2,
      params,
    );
    if (!inspected.shaped || !inspected.mark) return;
    const cropped = cropMark(imageData, inspected.mark);
    if (!cropped) return;
    const hint = starInkHint(cropped.pixels);
    if (!(hint.peaks >= CIRCLED_STAR_LETTER.minPeaks)) return;
    extra.push({
      pageNumber,
      rowNumber,
      reason: "bank-mark",
      region: cropped.region,
      pixels: cropped.pixels,
    });
  });
  return extra.length ? readings.concat(extra) : readings;
}

export function publishCutNumberRegions(readings, onCutNumberRegion) {
  for (const reading of readings ?? []) {
    try {
      if ((reading?.reason === "unique" || reading?.reason === "bank-mark") && reading.pixels) {
        onCutNumberRegion?.(reading);
      }
    } finally {
      if (reading) reading.pixels = null;
    }
  }
}
