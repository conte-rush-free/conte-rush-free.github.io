/**
 * Sequential Auto-acquire page processing with raster release and safety guards.
 * Does not persist. Does not change cut-detector thresholds.
 */

import { inferSharedStoryboardFormat } from "./auto-acquire/shared-format.js";
import { resolveSharedPicturePage } from "./auto-acquire/shared-picture-rows.js";
import { resolveMeasurePictureInputs, sharedFormatPageView } from "./auto-acquire/picture-bounds-handoff.js?v=phase3-picture-bounds-draft-handoff-114";
import { cutColumnHandoffFromMeasure } from "./cut-column-handoff.js";
import { pageDetectionSummaries } from "./auto-acquire-panels.js";
import { measurePictureHeader, pictureSpanForHeader } from "./picture-header-frame.js?v=phase3-cut160-reprise-046b";
import { publishCutNumberRegions, readCutNumberRegions, supplementBankMarkReadings } from "./cut-number-region.js?v=cr285=1";
import { publishCutTimeRegions, readCutTimeRegions } from "./cut-time-region.js";
import {
  AUTO_ACQUIRE_GUARD_CUMULATIVE_PIXELS,
  AUTO_ACQUIRE_GUARD_MESSAGES,
  AUTO_ACQUIRE_GUARD_PAGE_COUNT,
  AUTO_ACQUIRE_GUARD_PAGE_PIXELS,
  AUTO_ACQUIRE_GUARD_RUNTIME,
  AUTO_ACQUIRE_SAFETY,
  rasterPixelCount,
} from "./auto-acquire-safety.js";
import { collectStrongRunCutComplements } from "./auto-acquire/strong-run-cut-complement.js";
import { noteRasterPerf249 } from "./auto-acquire/pdf-raster-perf-249.js";

function defaultYield() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function compactDetectedPage(detailed, pageNumber) {
  const frames = Array.isArray(detailed)
    ? detailed
    : [...(detailed?.frames ?? [])];
  return {
    pageNumber,
    frames,
    structure: Array.isArray(detailed) ? undefined : detailed?.structure,
  };
}

export function releaseDetectionRaster(raster) {
  if (!raster || typeof raster !== "object") {
    return;
  }
  const canvas = raster.canvas;
  if (canvas) {
    try {
      canvas.width = 0;
      canvas.height = 0;
    } catch {
      /* ignore unsafe canvas reset */
    }
  }
  if (typeof raster.page?.cleanup === "function") {
    try {
      raster.page.cleanup();
    } catch {
      /* PDF.js page cleanup is best-effort; do not destroy the document */
    }
  }
  raster.imageData = null;
  raster.canvas = null;
  raster.context = null;
  raster.page = null;
}

function fail(reason, extra = {}) {
  const message =
    AUTO_ACQUIRE_GUARD_MESSAGES[reason] ||
    AUTO_ACQUIRE_GUARD_MESSAGES[AUTO_ACQUIRE_GUARD_RUNTIME];
  return {
    ok: false,
    persist: false,
    reason,
    message,
    progress: extra.progress ?? null,
    maxInFlightRasters: extra.maxInFlightRasters ?? 0,
  };
}

async function withOneRaster(state, renderPage, pageNumber, fn, purpose = "detection") {
  state.inFlight += 1;
  state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
  if (state.maxInFlight > 1) {
    state.inFlight -= 1;
    throw new Error("concurrent raster page processing");
  }
  let raster = null;
  try {
    const cpuStarted = typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
    raster = await renderPage(pageNumber, purpose);
    if (!raster?.imageData?.data) {
      throw new Error("getImageData failure");
    }
    const afterRender = typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
    const result = await fn(raster);
    const cpuMs = (typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now()) - afterRender;
    noteRasterPerf249({
      kind: "page-cpu",
      pageNumber,
      purpose,
      ms: cpuMs,
      extra: { renderWrapMs: afterRender - cpuStarted },
    });
    return result;
  } finally {
    const releaseStarted = typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
    releaseDetectionRaster(raster);
    noteRasterPerf249({
      kind: "page-release",
      pageNumber,
      purpose,
      ms: (typeof performance !== "undefined" && performance.now
        ? performance.now()
        : Date.now()) - releaseStarted,
    });
    state.inFlight -= 1;
  }
}

export async function runSequentialAutoAcquire({
  pageNumbers,
  inspectPage,
  renderPage,
  detectPage,
  analyzeTableGrid = null,
  measureCutPage = null,
  onCutNumberRegion = null,
  onCutTimeRegion = null,
  yieldUi = defaultYield,
  onProgress = null,
  shouldStop = null,
  onDetectRaster = null,
  onSharedRaster = null,
  safety = AUTO_ACQUIRE_SAFETY,
} = {}) {
  const requestedPageNumbers = [...(pageNumbers ?? [])];
  const totalPages = requestedPageNumbers.length;
  let progress = { currentPage: 0, totalPages };
  const report = (pageNumber, phase) => {
    const index = requestedPageNumbers.indexOf(pageNumber);
    progress = {
      currentPage: index >= 0 ? index + 1 : 0,
      pageNumber,
      totalPages,
      phase,
    };
    onProgress?.(progress);
  };
  const renderedPageNumbers = [];
  const stopped = () => typeof shouldStop === "function" && shouldStop() === true;
  const stopNow = () => ({
    ok: false,
    stopped: true,
    persist: false,
    message: "ユーザーによる停止",
    progress,
    requestedPageNumbers,
    renderedPageNumbers,
  });
  const state = { inFlight: 0, maxInFlight: 0 };

  if (totalPages > safety.MAX_PAGE_COUNT) {
    return fail(AUTO_ACQUIRE_GUARD_PAGE_COUNT, { progress });
  }

  let cumulativePixels = 0;
  for (const pageNumber of requestedPageNumbers) {
    if (stopped()) return stopNow();
    report(pageNumber, "inspect");
    let size;
    try {
      size = await inspectPage(pageNumber);
    } catch (error) {
      return fail(AUTO_ACQUIRE_GUARD_RUNTIME, {
        progress,
        maxInFlightRasters: state.maxInFlight,
      });
    }
    const pixels = rasterPixelCount(size);
    if (pixels > safety.MAX_PAGE_PIXELS) {
      return fail(AUTO_ACQUIRE_GUARD_PAGE_PIXELS, { progress });
    }
    cumulativePixels += pixels;
    if (cumulativePixels > safety.MAX_CUMULATIVE_PIXELS) {
      return fail(AUTO_ACQUIRE_GUARD_CUMULATIVE_PIXELS, { progress });
    }
  }

  const compactPages = [];
  const tableAnalyses = [];
  const cutMeasures = [];
  let registrationCaptureFailed = false;
  const reportCapture = (callback, payload) => {
    if (typeof callback !== "function" || registrationCaptureFailed) return;
    try {
      callback(payload);
    } catch {
      registrationCaptureFailed = true;
    }
  };
  let tableGrid = typeof analyzeTableGrid === "function" ? analyzeTableGrid : null;
  try {
    for (const pageNumber of requestedPageNumbers) {
      if (stopped()) return stopNow();
      report(pageNumber, "detect");
      const compact = await withOneRaster(state, renderPage, pageNumber, async (raster) => {
        const detailed = await detectPage(raster.imageData, pageNumber);
        let tableAnalysis = null;
        if (typeof tableGrid === "function") {
          try {
            tableAnalysis = tableGrid(raster.imageData, { pageNumber });
            const structureForHeader = Array.isArray(detailed) ? null : detailed?.structure;
            const headerSpan = pictureSpanForHeader(structureForHeader, tableAnalysis);
            if (headerSpan && tableAnalysis?.boundary?.ok) {
              tableAnalysis.pictureHeader = measurePictureHeader({
                imageData: raster.imageData,
                left: headerSpan.left,
                right: headerSpan.right,
                tableTop: tableAnalysis.boundary.top,
              });
            }
            tableAnalyses.push(tableAnalysis);
          } catch {
            tableAnalyses.length = 0;
            tableGrid = null;
          }
        }
        let cutColumn = null;
        if (typeof measureCutPage === "function") {
          try {
            const structure = Array.isArray(detailed) ? null : detailed?.structure;
            // 100: same-page picture L/R — product structure first, else B fallback bounds only.
            const pictureInputs = resolveMeasurePictureInputs({
              structure,
              tableAnalysis,
              imageData: raster.imageData,
            });
            const measured = measureCutPage({
              imageData: raster.imageData,
              pageNumber,
              pictureLeft: pictureInputs.pictureLeft,
              pictureRight: pictureInputs.pictureRight,
              columns: pictureInputs.columns,
              rows: pictureInputs.rows,
            }) ?? { pageNumber, ok: false, reason: "CUT列を一意に決められない", rows: [] };
            measured.pictureBoundsSource = pictureInputs.source;
            cutColumn = cutColumnHandoffFromMeasure(measured, pictureInputs);
            let readings = [];
            try {
              readings = readCutNumberRegions({ imageData: raster.imageData, measure: measured });
            } catch {
              readings = (measured.rows ?? []).map((row, index) => {
                const meta = {
                  pageNumber,
                  rowNumber: index + 1,
                  reason: "unread",
                  region: null,
                };
                if (row && typeof row === "object") row.numberRegion = meta;
                return meta;
              });
            }
            readings = supplementBankMarkReadings({
              imageData: raster.imageData,
              tableAnalysis,
              readings,
              pageNumber,
            });
            publishCutNumberRegions(readings, onCutNumberRegion);
            measured.numberRegions = readings.map(({ pixels: _pixels, ...meta }) => meta);
            let timeReadings = [];
            try {
              const time = readCutTimeRegions({
                imageData: raster.imageData,
                pageNumber,
                pictureLeft: pictureInputs.pictureLeft,
                pictureRight: pictureInputs.pictureRight,
                columns: pictureInputs.columns,
                rows: measured.rows,
              });
              timeReadings = time.cells;
            } catch {
              timeReadings = (measured.rows ?? []).map((row, index) => {
                const meta = {
                  pageNumber,
                  rowNumber: index + 1,
                  reason: "unread",
                  cell: null,
                  ruleBand: null,
                };
                if (row && typeof row === "object") row.timeRegion = meta;
                return meta;
              });
            }
            publishCutTimeRegions(timeReadings, onCutTimeRegion);
            measured.timeRegions = timeReadings.map(({ cellPixels: _cellPixels, rulePixels: _rulePixels, ...meta }) => meta);
            cutMeasures.push(measured);
          } catch {
            cutColumn = null;
            cutMeasures.push({
              pageNumber,
              ok: false,
              reason: "CUT欄の測定に失敗",
              rows: [],
              numberRegions: [],
              timeRegions: [],
            });
          }
        }
        reportCapture(onDetectRaster, {
          pageNumber,
          imageData: raster.imageData,
          detailed,
          grid: tableAnalysis,
          cutColumn,
        });
        return compactDetectedPage(detailed, pageNumber);
      }, "detect");
      compactPages.push(compact);
      renderedPageNumbers.push(pageNumber);
      await yieldUi();
    }

    const sharedFormat = inferSharedStoryboardFormat(compactPages.map((compact) => sharedFormatPageView(
      compact,
      tableAnalyses.find((item) => item.pageNumber === compact.pageNumber),
    )));
    const pages = [];
    if (!sharedFormat?.ok) {
      for (const compact of compactPages) {
        if (stopped()) return stopNow();
        report(compact.pageNumber, "shared");
        pages.push(resolveSharedPicturePage(compact, sharedFormat));
      }
    } else {
      for (const compact of compactPages) {
        if (stopped()) return stopNow();
        report(compact.pageNumber, "shared");
        const resolved = await withOneRaster(
          state,
          renderPage,
          compact.pageNumber,
          async (raster) => {
            const page = resolveSharedPicturePage(
              { ...compact, imageData: raster.imageData },
              sharedFormat,
            );
            const analysis = tableAnalyses.find((item) => item.pageNumber === compact.pageNumber);
            if (
              analysis?.boundary?.ok
              && sharedFormat.pictureRight - sharedFormat.pictureLeft > 0.12
            ) {
              const header = measurePictureHeader({
                imageData: raster.imageData,
                left: sharedFormat.pictureLeft,
                right: sharedFormat.pictureRight,
                tableTop: analysis.boundary.top,
              });
              if (
                header?.found
                && !header.blocked
                && (!analysis.pictureHeader?.found || analysis.pictureHeader.blocked)
              ) {
                analysis.pictureHeader = header;
              }
            }
            reportCapture(onSharedRaster, {
              pageNumber: compact.pageNumber,
              imageData: raster.imageData,
              resolved: page,
              tableAnalyses,
              sharedFormat,
              boundaryTop: analysis?.boundary?.top ?? null,
              boundaryOk: analysis?.boundary?.ok === true,
            });
            return page;
          },
          "shared",
        );
        pages.push(resolved);
        await yieldUi();
      }
    }

    const cutStartUnionT1 = await collectStrongRunCutComplements({
      tableAnalyses,
      yieldUi,
      withPage: async (pageNumber, fn) => withOneRaster(state, renderPage, pageNumber, async (raster) => {
        const detailed = await detectPage(raster.imageData, pageNumber);
        return fn({ imageData: raster.imageData, detailed });
      }, "t1-union"),
    });

    return {
      ok: true,
      persist: true,
      requestedPageNumbers,
      renderedPageNumbers,
      pages,
      detectedPages: compactPages,
      sharedFormat,
      pageSummaries: pageDetectionSummaries(pages),
      tableAnalyses,
      cutMeasures,
      progress,
      maxInFlightRasters: state.maxInFlight,
      registrationCaptureFailed,
      cutStartUnionT1,
    };
  } catch {
    return fail(AUTO_ACQUIRE_GUARD_RUNTIME, {
      progress,
      maxInFlightRasters: state.maxInFlight,
    });
  }
}
