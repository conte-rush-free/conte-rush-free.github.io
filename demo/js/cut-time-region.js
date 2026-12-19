// TIME-column cells for a duration crop.
// The column rule and the edge-band limits are the research values.
// A missing column yields no cell. This module does not read a duration
// and does not store the page image.

const COLUMN_GAP = 0.015;
const FARTHEST_TIE = 0.002;

export const TIME_DARK_THRESHOLD = 160;
export const TIME_EDGE_DARK_FRACTION = 0.7;
export const TIME_MAX_EDGE_THICKNESS = 4;

export function locateTimeColumn({ pictureLeft, pictureRight, columns } = {}) {
  if (!Number.isFinite(pictureLeft) || !Number.isFinite(pictureRight) || pictureRight <= pictureLeft) {
    return null;
  }
  const pictureWidth = pictureRight - pictureLeft;
  const rightOfPicture = (columns ?? []).filter((column) =>
    Number.isFinite(column?.left)
    && Number.isFinite(column?.right)
    && column.right > column.left
    && column.left + 1e-6 >= pictureRight - COLUMN_GAP
    && (column.right - column.left) < pictureWidth * 0.5
  );
  if (rightOfPicture.length === 0) return null;
  const maxRight = Math.max(...rightOfPicture.map((column) => column.right));
  const farthest = rightOfPicture.filter((column) => Math.abs(column.right - maxRight) <= FARTHEST_TIE);
  if (farthest.length !== 1) return null;
  return { left: farthest[0].left, right: farthest[0].right };
}

export function timeCellRect(column, row, width, height) {
  if (!column || !Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
  if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom) || row.bottom <= row.top) return null;
  const left = Math.max(0, Math.floor(column.left * width));
  const top = Math.max(0, Math.floor(row.top * height));
  const right = Math.min(width, Math.ceil(column.right * width));
  const bottom = Math.min(height, Math.ceil(row.bottom * height));
  if (right <= left || bottom <= top) return null;
  return {
    x0: left,
    y0: top,
    x1: right - 1,
    y1: bottom - 1,
    width: right - left,
    height: bottom - top,
  };
}

function darkFractionColumn(imageData, x, y0, y1, threshold) {
  if (x < 0 || x >= imageData.width) return 0;
  const span = y1 - y0 + 1;
  if (span <= 0) return 0;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    const offset = (y * imageData.width + x) * 4;
    const red = imageData.data[offset];
    const green = imageData.data[offset + 1];
    const blue = imageData.data[offset + 2];
    if (Math.min(red, green, blue) < threshold) count += 1;
  }
  return count / span;
}

function darkFractionRow(imageData, y, x0, x1, threshold) {
  if (y < 0 || y >= imageData.height) return 0;
  const span = x1 - x0 + 1;
  if (span <= 0) return 0;
  let count = 0;
  for (let x = x0; x <= x1; x += 1) {
    const offset = (y * imageData.width + x) * 4;
    const red = imageData.data[offset];
    const green = imageData.data[offset + 1];
    const blue = imageData.data[offset + 2];
    if (Math.min(red, green, blue) < threshold) count += 1;
  }
  return count / span;
}

export function expandTimeBoundaryRules(imageData, cell) {
  if (!imageData?.data || !cell) return null;
  const threshold = TIME_DARK_THRESHOLD;
  const fraction = TIME_EDGE_DARK_FRACTION;
  const limit = TIME_MAX_EDGE_THICKNESS;
  let { x0, y0, x1, y1 } = cell;
  const added = { left: 0, right: 0, top: 0, bottom: 0 };
  while (added.left < limit && darkFractionColumn(imageData, x0 - 1, y0, y1, threshold) >= fraction) {
    x0 -= 1;
    added.left += 1;
  }
  while (added.right < limit && darkFractionColumn(imageData, x1 + 1, y0, y1, threshold) >= fraction) {
    x1 += 1;
    added.right += 1;
  }
  while (added.top < limit && darkFractionRow(imageData, y0 - 1, x0, x1, threshold) >= fraction) {
    y0 -= 1;
    added.top += 1;
  }
  while (added.bottom < limit && darkFractionRow(imageData, y1 + 1, x0, x1, threshold) >= fraction) {
    y1 += 1;
    added.bottom += 1;
  }
  return {
    x0,
    y0,
    x1,
    y1,
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
    added,
    identical: added.left === 0 && added.right === 0 && added.top === 0 && added.bottom === 0,
  };
}

function cropInclusiveRect(imageData, rect) {
  if (!imageData?.data || !rect) return null;
  const { x0, y0, x1, y1 } = rect;
  if (![x0, y0, x1, y1].every((value) => Number.isInteger(value))) return null;
  if (x0 < 0 || y0 < 0 || x1 < x0 || y1 < y0) return null;
  if (x1 >= imageData.width || y1 >= imageData.height) return null;
  const width = x1 - x0 + 1;
  const height = y1 - y0 + 1;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((y0 + y) * imageData.width + (x0 + x)) * 4;
      const target = (y * width + x) * 4;
      pixels[target] = imageData.data[source];
      pixels[target + 1] = imageData.data[source + 1];
      pixels[target + 2] = imageData.data[source + 2];
      pixels[target + 3] = imageData.data[source + 3];
    }
  }
  return { width, height, data: pixels };
}

export function readCutTimeRegions({
  imageData,
  pageNumber = null,
  pictureLeft,
  pictureRight,
  columns,
  rows,
} = {}) {
  const timeColumn = locateTimeColumn({ pictureLeft, pictureRight, columns });
  const width = imageData?.width;
  const height = imageData?.height;
  const cells = (rows ?? []).map((row, index) => {
    const rowNumber = index + 1;
    let reason = "unread";
    let cell = null;
    let ruleBand = null;
    let cellPixels = null;
    let rulePixels = null;
    try {
      if (!timeColumn) {
        reason = "no-column";
      } else {
        cell = timeCellRect(timeColumn, row, width, height);
        if (!cell) {
          reason = "empty-cell";
          cell = null;
        } else {
          ruleBand = expandTimeBoundaryRules(imageData, cell);
          cellPixels = cropInclusiveRect(imageData, cell);
          rulePixels = cropInclusiveRect(imageData, ruleBand);
          if (!cellPixels || !rulePixels) {
            reason = "unread";
            cellPixels = null;
            rulePixels = null;
          } else {
            reason = "cell";
          }
        }
      }
    } catch {
      reason = "unread";
      cell = null;
      ruleBand = null;
      cellPixels = null;
      rulePixels = null;
    }
    const meta = { pageNumber, rowNumber, reason, cell, ruleBand };
    if (row && typeof row === "object") row.timeRegion = meta;
    return { ...meta, cellPixels, rulePixels };
  });
  return { timeColumn, cells };
}

export function publishCutTimeRegions(readings, onCutTimeRegion) {
  for (const reading of readings ?? []) {
    try {
      if (reading?.reason === "cell" && reading.cellPixels && reading.rulePixels) {
        onCutTimeRegion?.(reading);
      }
    } finally {
      if (reading) {
        reading.cellPixels = null;
        reading.rulePixels = null;
      }
    }
  }
}
