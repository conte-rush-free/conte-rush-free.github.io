/**
 * EXP-001: classical storyboard-frame detection from rendered page pixels.
 * Input is ImageData (or { width, height, data }). Output is ephemeral
 * normalized 0–1 rects in the same convention as PDF Panels.
 * Does not read layout constants or ground truth.
 */

export function rectIou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  if (union <= 0) {
    return 0;
  }
  return inter / union;
}

export function matchDetections(detected, expected, iouThreshold = 0.75) {
  const unused = detected.map((_, index) => index);
  const matches = [];
  const missed = [];
  for (const truth of expected) {
    let bestIndex = -1;
    let bestIou = 0;
    for (const index of unused) {
      const iou = rectIou(detected[index], truth);
      if (iou > bestIou) {
        bestIou = iou;
        bestIndex = index;
      }
    }
    if (bestIndex >= 0 && bestIou >= iouThreshold) {
      unused.splice(unused.indexOf(bestIndex), 1);
      matches.push({ expected: truth, detected: detected[bestIndex], iou: bestIou });
    } else {
      missed.push({ expected: truth, bestIou });
    }
  }
  const falsePositives = unused.map((index) => detected[index]);
  const meanIou =
    matches.length === 0
      ? 0
      : matches.reduce((sum, item) => sum + item.iou, 0) / matches.length;
  return {
    matches,
    missed,
    falsePositives,
    meanIou,
    matched: matches.length,
    expectedCount: expected.length,
    detectedCount: detected.length,
  };
}

export function otsuThreshold(gray) {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i += 1) {
    hist[gray[i]] += 1;
  }
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i += 1) {
    sum += i * hist[i];
  }
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) {
      continue;
    }
    const wF = total - wB;
    if (wF === 0) {
      break;
    }
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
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

function collectAxisRuns(gray, width, height, ink, { alongX, minLength }) {
  const runs = [];
  const major = alongX ? height : width;
  const minor = alongX ? width : height;
  for (let a = 0; a < major; a += 1) {
    let start = -1;
    for (let b = 0; b <= minor; b += 1) {
      const inside = b < minor;
      const inkHere =
        inside &&
        gray[alongX ? a * width + b : b * width + a] <= ink;
      if (inkHere && start < 0) {
        start = b;
      } else if (!inkHere && start >= 0) {
        const length = b - start;
        if (length >= minLength) {
          runs.push(
            alongX
              ? { y: a, x1: start, x2: b - 1 }
              : { x: a, y1: start, y2: b - 1 },
          );
        }
        start = -1;
      }
    }
  }
  return runs;
}

function mergeBands(runs, { axis, bandPx, gapPx }) {
  if (runs.length === 0) {
    return [];
  }
  const sorted = [...runs].sort((a, b) =>
    axis === "h" ? a.y - b.y || a.x1 - b.x1 : a.x - b.x || a.y1 - b.y1,
  );
  const bands = [];
  let current = null;
  for (const run of sorted) {
    if (!current) {
      current =
        axis === "h"
          ? { y1: run.y, y2: run.y, x1: run.x1, x2: run.x2 }
          : { x1: run.x, x2: run.x, y1: run.y1, y2: run.y2 };
      continue;
    }
    if (axis === "h") {
      const closeY = run.y - current.y2 <= bandPx;
      const overlapX =
        Math.min(current.x2, run.x2) - Math.max(current.x1, run.x1) >= -gapPx;
      if (closeY && overlapX) {
        current.y2 = run.y;
        current.x1 = Math.min(current.x1, run.x1);
        current.x2 = Math.max(current.x2, run.x2);
        continue;
      }
      bands.push(current);
      current = { y1: run.y, y2: run.y, x1: run.x1, x2: run.x2 };
    } else {
      const closeX = run.x - current.x2 <= bandPx;
      const overlapY =
        Math.min(current.y2, run.y2) - Math.max(current.y1, run.y1) >= -gapPx;
      if (closeX && overlapY) {
        current.x2 = run.x;
        current.y1 = Math.min(current.y1, run.y1);
        current.y2 = Math.max(current.y2, run.y2);
        continue;
      }
      bands.push(current);
      current = { x1: run.x, x2: run.x, y1: run.y1, y2: run.y2 };
    }
  }
  if (current) {
    bands.push(current);
  }
  return bands;
}

function spans(start, end, rangeStart, rangeEnd, slack) {
  return start <= rangeStart + slack && end >= rangeEnd - slack;
}

function sampleEdgeCoverage(gray, width, height, ink, rect) {
  const x1 = Math.round(rect.x);
  const y1 = Math.round(rect.y);
  const x2 = Math.round(rect.x + rect.width);
  const y2 = Math.round(rect.y + rect.height);
  const clampX = (x) => Math.min(width - 1, Math.max(0, x));
  const clampY = (y) => Math.min(height - 1, Math.max(0, y));
  let inkCount = 0;
  let total = 0;
  const step = 2;
  for (let x = x1; x <= x2; x += step) {
    total += 2;
    if (gray[clampY(y1) * width + clampX(x)] <= ink) {
      inkCount += 1;
    }
    if (gray[clampY(y2) * width + clampX(x)] <= ink) {
      inkCount += 1;
    }
  }
  for (let y = y1; y <= y2; y += step) {
    total += 2;
    if (gray[clampY(y) * width + clampX(x1)] <= ink) {
      inkCount += 1;
    }
    if (gray[clampY(y) * width + clampX(x2)] <= ink) {
      inkCount += 1;
    }
  }
  return total === 0 ? 0 : inkCount / total;
}

function suppressDuplicates(rects, iouThreshold) {
  const sorted = [...rects].sort((a, b) => b.width * b.height - a.width * a.height);
  const kept = [];
  for (const rect of sorted) {
    if (kept.some((other) => rectIou(rect, other) >= iouThreshold)) {
      continue;
    }
    kept.push(rect);
  }
  return kept.sort((a, b) => a.y - b.y || a.x - b.x);
}

export function detectFramesFromImageData(imageData, options = {}) {
  const width = imageData.width;
  const height = imageData.height;
  if (!width || !height || !imageData.data) {
    return [];
  }
  const gray = toGray(imageData);
  const ink = Number.isFinite(options.inkThreshold)
    ? options.inkThreshold
    : otsuThreshold(gray);
  const minH = Math.max(8, Math.round(width * (options.minHLineFrac ?? 0.22)));
  const minV = Math.max(8, Math.round(height * (options.minVLineFrac ?? 0.12)));
  const bandPx = options.bandPx ?? Math.max(3, Math.round(Math.min(width, height) * 0.006));
  const gapPx = options.gapPx ?? Math.max(6, Math.round(width * 0.02));
  const alignPx = options.alignPx ?? Math.max(6, Math.round(width * 0.012));
  const minWidth = width * (options.minWidthFrac ?? 0.18);
  const minHeight = height * (options.minHeightFrac ?? 0.1);
  const maxWidth = width * (options.maxWidthFrac ?? 0.9);
  const maxHeight = height * (options.maxHeightFrac ?? 0.82);
  const minCoverage = options.minCoverage ?? 0.55;

  const hRuns = collectAxisRuns(gray, width, height, ink, { alongX: true, minLength: minH });
  const vRuns = collectAxisRuns(gray, width, height, ink, { alongX: false, minLength: minV });
  const hLines = mergeBands(hRuns, { axis: "h", bandPx, gapPx });
  const vLines = mergeBands(vRuns, { axis: "v", bandPx, gapPx });

  const found = [];
  for (let i = 0; i < hLines.length; i += 1) {
    const top = hLines[i];
    for (let j = i + 1; j < hLines.length; j += 1) {
      const bottom = hLines[j];
      const innerTop = top.y2;
      const innerBottom = bottom.y1;
      const boxHeight = innerBottom - innerTop;
      if (boxHeight < minHeight || boxHeight > maxHeight) {
        continue;
      }
      const x1 = Math.max(top.x1, bottom.x1);
      const x2 = Math.min(top.x2, bottom.x2);
      if (x2 - x1 < minWidth || x2 - x1 > maxWidth) {
        continue;
      }
      const left = vLines.find(
        (line) =>
          Math.abs(line.x1 - x1) <= alignPx &&
          spans(line.y1, line.y2, innerTop, innerBottom, alignPx),
      );
      const right = vLines.find(
        (line) =>
          Math.abs(line.x2 - x2) <= alignPx &&
          spans(line.y1, line.y2, innerTop, innerBottom, alignPx),
      );
      if (!left || !right) {
        continue;
      }
      const innerLeft = left.x2;
      const innerRight = right.x1;
      const boxWidth = innerRight - innerLeft;
      if (boxWidth < minWidth || boxWidth > maxWidth) {
        continue;
      }
      const pixelRect = {
        x: innerLeft,
        y: innerTop,
        width: boxWidth,
        height: boxHeight,
      };
      const coverage = sampleEdgeCoverage(gray, width, height, ink, {
        x: innerLeft,
        y: innerTop,
        width: boxWidth,
        height: boxHeight,
      });
      if (coverage < minCoverage) {
        continue;
      }
      found.push({
        pageNumber: options.pageNumber ?? 1,
        x: innerLeft / width,
        y: innerTop / height,
        width: boxWidth / width,
        height: boxHeight / height,
        confidence: Math.round(coverage * 1000) / 1000,
        _pixel: pixelRect,
      });
    }
  }

  return suppressDuplicates(found, options.nmsIou ?? 0.45).map((rect) => {
    const { _pixel, ...rest } = rect;
    return rest;
  });
}
