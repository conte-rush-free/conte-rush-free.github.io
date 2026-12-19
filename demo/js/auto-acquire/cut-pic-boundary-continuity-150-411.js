/**
 * 150.411. Shared-format CUT|PIC ink continuity for PIC intrusion.
 * Reuses DARK_THRESHOLD / INK_CORE and isPicRightIntrusion.
 * Does not change those thresholds. Not a new start detector.
 */
import { DARK_THRESHOLD, INK_CORE, darkComponents, parametersForRaster } from "../cut-boundary.js";
import { inspectCutColumnPiece } from "../cut-start-composite.js";
import { shapeGateReport } from "../../experiments/shared-format-cut-plan-150-349/plan.mjs";
import { isPicRightIntrusion, markCellMetrics } from "./cut-pic-intrusion-hold.js";

export const PIC_CONTINUITY_LOOKAHEAD_PX = 48;
export const MIN_CROSS_CUT_DARK = 40;
export const MIN_CROSS_PIC_DARK = 120;
export const RULE_MAX_WIDTH = 6;

function shadeValue(data, width, x, y) {
  const index = (y * width + x) * 4;
  const min = Math.min(data[index], data[index + 1], data[index + 2]);
  if (min < INK_CORE) return 2;
  if (min < DARK_THRESHOLD) return 1;
  return 0;
}

function px(norm, size) {
  return Math.round(Number(norm) * size);
}

export function sharedCutPicBoundaryPx(cutColumn, picture, width) {
  const cutRight = px(cutColumn?.right, width);
  const picLeft = Number.isFinite(picture?.left) ? px(picture.left, width) : cutRight;
  return { cutRight, picLeft, boundary: Math.round((cutRight + picLeft) / 2) };
}

function isBoundaryRule(component, cutRight, picLeft, rowHeight) {
  const touchesRule = component.x <= picLeft + 2 && component.right >= cutRight - 2;
  return component.width <= RULE_MAX_WIDTH
    && component.height >= Math.max(24, rowHeight * 0.45)
    && touchesRule;
}

/**
 * 4-connected dark components on the shared CUT right edge plus a PIC band.
 * A component that has enough ink on both sides, and is not the rule itself,
 * is grayscale continuity across the printed CUT|PIC boundary.
 */
export function measureCutPicContinuity({
  imageData,
  cutColumn,
  picture,
  top,
  bottom,
} = {}) {
  const empty = {
    crosses: false,
    reason: "unmeasured",
    components: [],
    cutRight: null,
    picLeft: null,
    maskedImage: imageData ?? null,
  };
  if (!imageData?.data || !cutColumn || !Number.isFinite(top) || !Number.isFinite(bottom)) {
    return empty;
  }
  const width = imageData.width;
  const height = imageData.height;
  const { cutRight, picLeft, boundary } = sharedCutPicBoundaryPx(cutColumn, picture, width);
  const y0 = Math.max(0, Math.ceil(top * height) + 2);
  const y1 = Math.min(height - 1, Math.floor(bottom * height) - 2);
  const x0 = Math.max(0, px(cutColumn.left, width) + 2);
  const x1 = Math.min(width - 1, picLeft + PIC_CONTINUITY_LOOKAHEAD_PX);
  if (!(y1 > y0) || !(x1 > x0) || !(picLeft >= cutRight - 4)) {
    return { ...empty, reason: "bounds", cutRight, picLeft };
  }
  const bandW = x1 - x0 + 1;
  const bandH = y1 - y0 + 1;
  const seen = new Uint8Array(bandW * bandH);
  const components = [];
  const stack = [];
  function idx(x, y) {
    return (y - y0) * bandW + (x - x0);
  }
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const seed = idx(x, y);
      if (seen[seed] || shadeValue(imageData.data, width, x, y) === 0) continue;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;
      let cutDark = 0;
      let picDark = 0;
      const pixels = [];
      stack.push(x, y);
      seen[seed] = 1;
      while (stack.length) {
        const cy = stack.pop();
        const cx = stack.pop();
        count += 1;
        pixels.push(cx, cy);
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);
        if (cx < boundary) cutDark += 1;
        if (cx > boundary) picDark += 1;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
          if ((cx < boundary && nx > boundary) || (cx > boundary && nx < boundary)) continue;
          if (cx === boundary || nx === boundary) continue;
          const next = idx(nx, ny);
          if (seen[next] || shadeValue(imageData.data, width, nx, ny) === 0) continue;
          seen[next] = 1;
          stack.push(nx, ny);
        }
      }
      const component = {
        x: minX,
        y: minY,
        right: maxX,
        bottom: maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        count,
        cutDark,
        picDark,
        rule: isBoundaryRule({
          x: minX,
          right: maxX,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
        }, cutRight, picLeft, y1 - y0 + 1),
      };
      component.side = minX >= boundary ? "pic" : "cut";
      component.crosses = false;
      component.pixels = pixels;
      components.push(component);
    }
  }
  for (const cut of components.filter((row) => row.side === "cut" && row.rule !== true)) {
    for (const pic of components.filter((row) => row.side === "pic" && row.rule !== true)) {
      const yOverlap = Math.min(cut.bottom, pic.bottom) >= Math.max(cut.y, pic.y) - 1;
      const xTouch = cut.right >= boundary - 4 && pic.x <= boundary + 4;
      if (
        yOverlap
        && xTouch
        && cut.cutDark >= MIN_CROSS_CUT_DARK
        && pic.picDark >= MIN_CROSS_PIC_DARK
      ) {
        cut.crosses = true;
        pic.crosses = true;
      }
    }
  }
  const crosses = components.some((row) => row.crosses === true);
  const crossingPixels = [];
  for (const row of components) {
    if (row.crosses && row.side === "cut") crossingPixels.push(...row.pixels);
  }
  let maskedImage = imageData;
  if (crosses) {
    const data = new Uint8ClampedArray(imageData.data);
    for (let i = 0; i < crossingPixels.length; i += 2) {
      const x = crossingPixels[i];
      const y = crossingPixels[i + 1];
      if (x >= picLeft) continue;
      const index = (y * width + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
    }
    maskedImage = { width, height, data };
  }
  return {
    crosses,
    reason: crosses ? "cut-pic-ink-continuity" : "no-crossing-component",
    cutRight,
    picLeft,
    lookahead: PIC_CONTINUITY_LOOKAHEAD_PX,
    components: components.map((row) => ({
      x: row.x,
      y: row.y,
      width: row.width,
      height: row.height,
      count: row.count,
      cutDark: row.cutDark,
      picDark: row.picDark,
      rule: row.rule,
      crosses: row.crosses,
    })),
    maskedImage,
  };
}

export function independentCutMarkAfterContinuity({
  imageData,
  cell,
  pictureLocated,
  continuity,
  geometric = false,
} = {}) {
  const parameters = parametersForRaster(imageData?.width);
  if (continuity?.crosses !== true && geometric !== true) {
    return inspectCutColumnPiece({
      imageData,
      cell,
      parameters,
      pictureLocated,
    });
  }
  const width = imageData.width;
  let data = imageData.data;
  const rawOf = (pixels) => ({ data: pixels, info: { width, channels: 4 } });
  const first = darkComponents(rawOf(data), cell, { ...parameters, linkGray: false });
  const rowHeight = cell.bottom - cell.y;
  const thin = first.filter((component) =>
    component.width <= RULE_MAX_WIDTH && component.height >= Math.max(24, rowHeight * 0.35)
  );
  if (thin.length) {
    data = new Uint8ClampedArray(imageData.data);
    for (const component of thin) {
      for (let y = Math.ceil(component.y); y <= Math.floor(component.bottom); y += 1) {
        for (let x = Math.ceil(component.x); x <= Math.floor(component.right); x += 1) {
          const index = (y * width + x) * 4;
          data[index] = 255;
          data[index + 1] = 255;
          data[index + 2] = 255;
        }
      }
    }
  }
  const standalone = darkComponents(rawOf(data), cell, { ...parameters, linkGray: false }).filter((component) =>
    shapeGateReport({
      width: component.width,
      height: component.height,
      darkCount: component.count,
      fromTop: component.fromTop,
    }, parameters).shaped === true
  );
  return {
    candidate: standalone.length > 0,
    mark: standalone[0] ?? null,
    origin: standalone.length > 0 ? "existing-mark" : "unread",
  };
}

/**
 * A independent start mark
 * B PIC intrusion only
 * C start mark and PIC intrusion together
 * D not enough to withhold
 */
export function stackedJoinIntrusionMark(mark) {
  if (!mark || !(mark.height > 0)) return false;
  const aspect = mark.width / mark.height;
  const dark = mark.darkCount ?? mark.count ?? Infinity;
  return mark.height >= 90 && aspect > 0 && aspect < 0.75 && dark < 900;
}

export function classifySharedPicIntrusion({
  inspectCandidate = false,
  inspectMark = null,
  cutCell = null,
  continuity = null,
  independentCandidate = null,
} = {}) {
  const geometric = cutCell && inspectMark
    ? isPicRightIntrusion(cutCell, inspectMark) === true
    : false;
  const metrics = cutCell && inspectMark ? markCellMetrics(cutCell, inspectMark) : null;
  const crosses = continuity?.crosses === true;
  const independent = independentCandidate === true;
  const stackedJoin = stackedJoinIntrusionMark(inspectMark);
  let kind = "D";
  if (inspectCandidate === true && independent && !crosses && !geometric) kind = "A";
  else if (inspectCandidate === true && geometric && independent !== true) kind = "B";
  else if (inspectCandidate === true && crosses && stackedJoin) kind = "B";
  else if (inspectCandidate === true && independent && (crosses || geometric)) kind = "C";
  else if (inspectCandidate === true && independent !== true && (crosses || geometric)) kind = "D";
  else if (inspectCandidate === true) kind = "D";
  return {
    kind,
    withholdStart: kind === "B",
    geometric,
    crosses,
    independent,
    stackedJoin,
    metrics,
    continuityReason: continuity?.reason ?? null,
  };
}
