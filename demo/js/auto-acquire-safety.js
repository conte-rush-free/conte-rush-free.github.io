/**
 * Auto-acquire raster safety limits.
 *
 * Derived from PDF.js scale=2 CSS pixels and existing synthetic fixtures.
 * Do not treat these as accuracy/threshold knobs.
 */

import { AUTO_ACQUIRE_RENDER_SCALE } from "./auto-acquire-panels.js";

/** ISO A4 in PDF user units (1/72 in). */
export const PDF_A4_POINTS = Object.freeze({ width: 595.28, height: 841.89 });
/** ISO A3 in PDF user units (1/72 in). */
export const PDF_A3_POINTS = Object.freeze({ width: 841.89, height: 1190.55 });
/** experiments/exp-002 synthetic storyboard page (pdf-lib points). */
export const FIXTURE_EXP002_POINTS = Object.freeze({ width: 600, height: 900 });
/** experiments/exp-004 KONTE_SHEET_V1 raster fixture (already pixels). */
export const FIXTURE_EXP004_PIXELS = Object.freeze({ width: 800, height: 1100 });

export function renderedPixelSize(pointSize, scale = AUTO_ACQUIRE_RENDER_SCALE) {
  const width = Math.max(1, Math.floor(Number(pointSize?.width) * scale));
  const height = Math.max(1, Math.floor(Number(pointSize?.height) * scale));
  return { width, height };
}

export function rasterPixelCount(size) {
  const width = Math.max(0, Math.floor(Number(size?.width) || 0));
  const height = Math.max(0, Math.floor(Number(size?.height) || 0));
  return width * height;
}

export function estimateRgbaBytes(pixelCount, copies = 1) {
  const pixels = Math.max(0, Number(pixelCount) || 0);
  const n = Math.max(1, Number(copies) || 1);
  return pixels * 4 * n;
}

export const RENDERED_A4_SCALE2 = renderedPixelSize(PDF_A4_POINTS);
export const RENDERED_A3_SCALE2 = renderedPixelSize(PDF_A3_POINTS);
export const RENDERED_FIXTURE_EXP002_SCALE2 = renderedPixelSize(FIXTURE_EXP002_POINTS);

export const A4_SCALE2_PIXELS = rasterPixelCount(RENDERED_A4_SCALE2);
export const A3_SCALE2_PIXELS = rasterPixelCount(RENDERED_A3_SCALE2);
export const FIXTURE_EXP002_SCALE2_PIXELS = rasterPixelCount(RENDERED_FIXTURE_EXP002_SCALE2);
export const FIXTURE_EXP004_PIXELS_COUNT = rasterPixelCount(FIXTURE_EXP004_PIXELS);

/**
 * 1000-Cut product scale (P5) on KONTE_SHEET_V1 is ~5 PICTURE rows/page → ~200
 * pages, plus title/margin pages. 300 selected pages is the v1 cap.
 */
export const AUTO_ACQUIRE_MAX_PAGE_COUNT = 300;

/**
 * 2× ISO A3 at PDF.js scale 2. Allows oversized コンテ sheets.
 * Rejects 300dpi-scan MediaBoxes (A4@300dpi already ~8.7MP before scale 2).
 */
export const AUTO_ACQUIRE_MAX_PAGE_PIXELS = A3_SCALE2_PIXELS * 2;

/**
 * 300 × A3@scale2 sequential raster work. Not resident memory.
 */
export const AUTO_ACQUIRE_MAX_CUMULATIVE_PIXELS =
  AUTO_ACQUIRE_MAX_PAGE_COUNT * A3_SCALE2_PIXELS;

export const AUTO_ACQUIRE_SAFETY = Object.freeze({
  MAX_PAGE_COUNT: AUTO_ACQUIRE_MAX_PAGE_COUNT,
  MAX_PAGE_PIXELS: AUTO_ACQUIRE_MAX_PAGE_PIXELS,
  MAX_CUMULATIVE_PIXELS: AUTO_ACQUIRE_MAX_CUMULATIVE_PIXELS,
});

export const AUTO_ACQUIRE_GUARD_PAGE_COUNT = "page-count";
export const AUTO_ACQUIRE_GUARD_PAGE_PIXELS = "page-pixels";
export const AUTO_ACQUIRE_GUARD_CUMULATIVE_PIXELS = "cumulative-pixels";
export const AUTO_ACQUIRE_GUARD_RUNTIME = "runtime";

export const AUTO_ACQUIRE_GUARD_MESSAGES = Object.freeze({
  [AUTO_ACQUIRE_GUARD_PAGE_COUNT]:
    "このPDFは大きすぎるため、候補Frameを取得できません。",
  [AUTO_ACQUIRE_GUARD_PAGE_PIXELS]:
    "このPDFは大きすぎるため、候補Frameを取得できません。",
  [AUTO_ACQUIRE_GUARD_CUMULATIVE_PIXELS]:
    "このPDFは大きすぎるため、候補Frameを取得できません。",
  [AUTO_ACQUIRE_GUARD_RUNTIME]: "候補Frameの取得に失敗しました。",
});
