/**
 * Research inspect for 150.227. Does not change dividedInterior or its thresholds.
 * Recomputes the same hole count so intermediates can be logged.
 */

import { DARK_THRESHOLD } from "../cut-boundary.js";
import { dividedInterior } from "../cut-visual-evidence.js";

function isDark(image, x, y) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const offset = (y * image.width + x) * 4;
  return Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) < DARK_THRESHOLD;
}

/**
 * Same rule as dividedInterior: exterior flood-fill, then count interior holes
 * with size >= max(40, round(mark.area * 0.015)). True iff large holes >= 4.
 */
export function inspectDividedInterior(imageData, mark) {
  const product = dividedInterior(imageData, mark);
  if (!imageData?.data || !mark || !(mark.width > 0) || !(mark.height > 0)) {
    return {
      product,
      applied: false,
      largeHoles: 0,
      minHole: null,
      reason: "missing-mark-or-image",
    };
  }
  const x0 = Math.max(0, mark.x - 2);
  const y0 = Math.max(0, mark.y - 2);
  const x1 = Math.min(imageData.width - 1, mark.right + 2);
  const y1 = Math.min(imageData.height - 1, mark.bottom + 2);
  const width = x1 - x0 + 1;
  const height = y1 - y0 + 1;
  if (width < 8 || height < 8) {
    return {
      product,
      applied: true,
      largeHoles: 0,
      minHole: null,
      pad: { x0, y0, x1, y1, width, height },
      reason: "pad-smaller-than-8",
      divided: false,
    };
  }
  const inked = new Uint8Array(width * height);
  let inkCount = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isDark(imageData, x0 + x, y0 + y)) {
        inked[y * width + x] = 1;
        inkCount += 1;
      }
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
  const holeSizes = [];
  const largeHolesDetail = [];
  for (let index = 0; index < inked.length; index += 1) {
    if (inked[index] || seen[index]) continue;
    let size = 0;
    let sumX = 0;
    let sumY = 0;
    stack.push(index);
    seen[index] = 1;
    while (stack.length) {
      const current = stack.pop();
      size += 1;
      const x = current % width;
      const y = (current - x) / width;
      sumX += x;
      sumY += y;
      push(x + 1, y);
      push(x - 1, y);
      push(x, y + 1);
      push(x, y - 1);
    }
    holeSizes.push(size);
    if (size >= minHole) {
      large += 1;
      largeHolesDetail.push({
        size,
        cx: x0 + sumX / size,
        cy: y0 + sumY / size,
      });
    }
  }
  const divided = large >= 4;
  return {
    product,
    applied: true,
    matchesProduct: product === divided,
    divided,
    largeHoles: large,
    largeHolesDetail,
    holeSizes: holeSizes.sort((a, b) => b - a).slice(0, 12),
    minHole,
    inkCount,
    pad: { x0, y0, x1, y1, width, height },
    mark: {
      x: mark.x,
      y: mark.y,
      right: mark.right,
      bottom: mark.bottom,
      width: mark.width,
      height: mark.height,
    },
    darkThreshold: DARK_THRESHOLD,
    reason: divided ? "large-holes>=4" : (large === 0 ? "no-large-interior-hole" : `large-holes=${large}<4`),
  };
}

export function classifyUnadoptedOrigin(origin, row = {}) {
  const labels = [];
  if (origin === "divided-mark" || row.dividedMark === true) labels.push("divided-mark");
  if (origin === "unread" || origin === "none" || !origin) {
    if (!row.mark) labels.push("no-mark");
    else labels.push("unread-with-mark");
  }
  if (origin === "strike-held") labels.push("strike-continuation");
  if (origin === "struck-circle") labels.push("picture-line-through-circle");
  if (origin === "colored-cross") labels.push("colored-cross");
  if (origin === "circle-apart-from-vertical") labels.push("other-held");
  if (origin === "cut-column-mark" && row.researchCandidate !== true) labels.push("other-held");
  if (!labels.length) labels.push("unknown");
  return labels;
}
