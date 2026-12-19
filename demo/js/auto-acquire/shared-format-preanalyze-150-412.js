/**
 * 150.412 pre-analysis. Shared-format positions first.
 * Page rasters are read once. Cut ranges are not built here.
 */
import { applySharedFormatRows, sharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";
import { sharedCutColumnFallback } from "../../experiments/shared-format-cut-fallback-150-348/fallback.mjs";
import { inspectSharedFormatPage } from "./shared-format-slot-supply.js";
import { sharedFormatPanelDrafts } from "./shared-format-range-handoff.js";
import { isPicRightIntrusion } from "./cut-pic-intrusion-hold.js";
import {
  classifySharedPicIntrusion,
  independentCutMarkAfterContinuity,
  measureCutPicContinuity,
} from "./cut-pic-boundary-continuity-150-411.js";
import { pageStrike } from "./cut-strike-exclude.js";
import {
  captureSharedCutNumberSlot,
  mergeNumberRead,
  planCTimeSlot,
  recognizePlanCDurationSlot,
  searchCutOneNumberOcr,
  skippedCutNumberRead,
} from "./shared-format-ocr-150-413.js";
import { resolveAdoptedStarts } from "./shared-format-assemble-150-412.js";

function traceOf(start, extra = {}) {
  return {
    supply: start.supply ?? extra.supply ?? null,
    origin: start.origin ?? extra.origin ?? null,
    startKind: start.startKind ?? extra.startKind ?? null,
    picIntrusion: extra.picIntrusion === true,
    picIntrusionKind: extra.picIntrusionKind ?? null,
    withheldReason: extra.withheldReason ?? null,
    userPosition: start.userPosition ?? extra.userPosition ?? null,
  };
}

function dropTimeCaptures(slot) {
  const { captures, ...rest } = slot;
  return rest;
}

export async function preanalyzeSharedFormat({
  pages = [],
  tableAnalyses = [],
  withPage,
  sharedFormat = null,
  recognizeCutNumber = null,
  cutNumberCache = null,
  cutNumberCacheContext = null,
  invokeTimeOcr = null,
  onOcrProgress = null,
  onPageProgress = null,
} = {}) {
  const template = sharedFormatRows(tableAnalyses);
  if (!template?.applicable) {
    return {
      applied: false,
      reason: template?.reason ?? "shared-format-inapplicable",
      report: { enabled: false, reason: template?.reason ?? "shared-format-inapplicable", productRegister: 0, persist: false },
      drafts: [],
    };
  }
  if (typeof withPage !== "function") {
    return {
      applied: false,
      reason: "page-render-missing",
      report: { enabled: false, reason: "page-render-missing", productRegister: 0, persist: false },
      drafts: [],
    };
  }
  const { panels, rowsByPage } = sharedFormatPanelDrafts(pages, tableAnalyses, template);
  const observations = [];
  const fallbackStarts = [];
  const inspectStarts = [];
  const intrusionKeys = [];
  const traces = [];
  const strikeSpans = [];
  const unmeasuredPages = [];
  const timeSlots = [];
  const numberReads = [];
  const numberCaptures = [];
  const copyOcrImages = typeof invokeTimeOcr === "function";
  let prePagesDone = 0;
  for (const page of pages) {
    const grid = tableAnalyses.find((item) => item.pageNumber === page.pageNumber);
    const placed = applySharedFormatRows(grid, template, null);
    const namedCut = placed.columns?.[0];
    const picture = placed.picture;
    await withPage(page.pageNumber, ({ imageData, detailed }) => {
      for (const [index, row] of (placed.bodyRows ?? []).entries()) {
        const slot = index + 1;
        const timeSlot = planCTimeSlot({
          placed,
          imageData,
          pageNumber: page.pageNumber,
          row,
          slot,
          copyOcrImages,
        });
        timeSlots.push(timeSlot);
      }
      const inspected = inspectSharedFormatPage({
        imageData,
        grid,
        template,
        pageNumber: page.pageNumber,
        pictureLocated: Number.isFinite(picture?.left) || page?.structure?.pictureLeft != null,
      });
      observations.push(...(inspected.observations ?? []));
      for (const observation of inspected.observations ?? []) {
        const userPosition = `p${observation.pageNumber}:r${observation.slot}`;
        const bodyRow = placed.bodyRows?.[observation.slot - 1];
        const maybeNumberOcr = observation.inspectCandidate === true
          || (observation.passingSeeds?.length > 0);
        const capturedNumber = captureSharedCutNumberSlot({
          imageData,
          cutColumn: namedCut,
          row: bodyRow,
          mark: observation.inspectMark,
          pageNumber: observation.pageNumber,
          slot: observation.slot,
        });
        numberReads.push(capturedNumber.read);
        if (capturedNumber.capture && maybeNumberOcr) numberCaptures.push(capturedNumber.capture);
        if (observation.inspectCandidate === true) {
          const start = {
            key: `sf-${observation.pageNumber}-r${observation.slot}`,
            pageNumber: observation.pageNumber,
            slot: observation.slot,
            userPosition,
            top: observation.top,
            bottom: observation.bottom,
            origin: observation.inspectOrigin,
            startKind: "confirmed-t5",
            supply: "shared-cut-column",
            officialCandidate: true,
            bankIdentity: "not-plan-c",
            numberOrigin: "unresolved",
            mark: observation.inspectMark,
          };
          const cell = namedCut && imageData?.width
            ? {
              x: namedCut.left * imageData.width,
              right: namedCut.right * imageData.width,
              y: observation.top * imageData.height,
              bottom: observation.bottom * imageData.height,
            }
            : null;
          const geometric = cell && observation.inspectMark
            ? isPicRightIntrusion(cell, observation.inspectMark) === true
            : false;
          const continuity = cell
            ? measureCutPicContinuity({
              imageData,
              cutColumn: namedCut,
              picture,
              top: observation.top,
              bottom: observation.bottom,
            })
            : { crosses: false, reason: "no-cell" };
          const independentInspect = cell && (continuity.crosses === true || geometric)
            ? independentCutMarkAfterContinuity({
              imageData,
              cell,
              pictureLocated: Number.isFinite(picture?.left) || page?.structure?.pictureLeft != null,
              continuity,
              geometric,
            })
            : { candidate: observation.inspectCandidate };
          const classified = classifySharedPicIntrusion({
            inspectCandidate: true,
            inspectMark: observation.inspectMark,
            cutCell: cell,
            continuity,
            independentCandidate: independentInspect.candidate === true,
          });
          inspectStarts.push({
            ...start,
            picIntrusionKind: classified.kind,
            picContinuity: continuity.crosses === true,
            withheldReason: classified.withholdStart ? "pic-intrusion-only" : null,
          });
          if (classified.withholdStart) {
            intrusionKeys.push(start.key);
            traces.push(traceOf(start, {
              picIntrusion: true,
              withheldReason: classified.kind === "B" ? "pic-intrusion-only" : "pic-right-intrusion",
              picIntrusionKind: classified.kind,
            }));
          } else {
            traces.push(traceOf(start, {
              picIntrusion: classified.crosses || classified.geometric,
              picIntrusionKind: classified.kind,
            }));
          }
        } else if (observation.inspectOrigin && observation.inspectOrigin !== "unread") {
          traces.push(traceOf(observation, {
            supply: "shared-cut-column",
            withheldReason: "not-candidate",
            userPosition,
          }));
        }
      }
      if (grid?.boundary?.ok !== true) {
        const addedFallback = sharedCutColumnFallback({
          grid,
          template,
          imageData,
          pageNumber: page.pageNumber,
          pictureLocated: Number.isFinite(picture?.left),
        }).starts ?? [];
        fallbackStarts.push(...addedFallback);
        for (const start of addedFallback) {
          const slot = start.slot;
          const userPosition = start.userPosition ?? `p${page.pageNumber}:r${slot}`;
          if (numberCaptures.some((row) => `p${row.pageNumber}:r${row.rowNumber}` === userPosition)) continue;
          const bodyRow = placed.bodyRows?.[slot - 1];
          const capturedNumber = captureSharedCutNumberSlot({
            imageData,
            cutColumn: namedCut,
            row: bodyRow,
            mark: start.mark ?? null,
            pageNumber: page.pageNumber,
            slot,
          });
          if (!numberReads.some((row) => row.userPosition === userPosition)) {
            numberReads.push(capturedNumber.read);
          }
          if (capturedNumber.capture) numberCaptures.push(capturedNumber.capture);
        }
      }
      const strikeRows = (rowsByPage.get(page.pageNumber) ?? []).map((row) => ({
        top: row.top,
        bottom: row.bottom,
        pageNumber: page.pageNumber,
        index: row.slot,
        draftId: `fmt-${page.pageNumber}-r${row.slot}`,
      }));
      const strikeAnalysis = {
        ...grid,
        tableRelative: {
          ...(grid?.tableRelative ?? {}),
          columns: placed.columns ?? [],
          rows: placed.bodyRows ?? [],
        },
      };
      const strikeDetailed = {
        structure: {
          ...(detailed?.structure ?? page.structure ?? {}),
          pictureLeft: picture?.left ?? detailed?.structure?.pictureLeft,
          pictureRight: picture?.right ?? detailed?.structure?.pictureRight,
        },
      };
      const measured = pageStrike({
        image: imageData,
        analysis: strikeAnalysis,
        detailed: strikeDetailed,
        rows: strikeRows,
      });
      if (measured.unmeasured) {
        unmeasuredPages.push({ pageNumber: page.pageNumber, reason: "picture-bounds-unavailable" });
      } else {
        strikeSpans.push(...(measured.spans ?? []).map((span) => ({
          pageNumber: page.pageNumber,
          ...span,
        })));
      }
    });
    prePagesDone += 1;
    if (typeof onPageProgress === "function") {
      onPageProgress({
        phase: "preanalyze",
        done: prePagesDone,
        total: pages.length,
        pageNumber: page.pageNumber,
      });
    }
  }
  const adoptedForOcr = resolveAdoptedStarts({
    inspectStarts,
    fallbackStarts,
    observations,
    rowsByPage,
    intrusionKeys,
    panels,
  }).starts;
  const ocrStarted = performance.now();
  const cutOneSearch = await searchCutOneNumberOcr({
    starts: adoptedForOcr,
    captures: numberCaptures,
    recognize: recognizeCutNumber,
    cache: cutNumberCache,
    cacheContext: cutNumberCacheContext,
    onProgress: onOcrProgress,
    totalPages: pages.length,
  });
  const ocrFinishMs = performance.now() - ocrStarted;
  const ranSet = new Set(cutOneSearch.ranPositions ?? []);
  const resolvedNumbers = numberReads.map((pending) => {
    if (pending?.reason === "unique" && !ranSet.has(pending.userPosition)) {
      const pageNumber = Number(pending.pageNumber);
      let why = "cut-1-search-not-run";
      if (Number.isFinite(pageNumber) && pageNumber > cutOneSearch.pageLimit) why = "beyond-cut-1-search-pages";
      else if (cutOneSearch.stoppedAt) why = "after-cut-1-found";
      else why = "not-in-cut-1-search";
      return skippedCutNumberRead({
        pageNumber: pending.pageNumber,
        slot: pending.slot,
        userPosition: pending.userPosition,
        region: pending.region,
        why,
      });
    }
    return mergeNumberRead(
      pending,
      cutOneSearch.ocrReads.get(pending.userPosition) ?? null,
    );
  });
  for (const slot of timeSlots) {
    slot.durationRead = await recognizePlanCDurationSlot(slot, invokeTimeOcr);
    slot.captures = null;
  }
  return {
    applied: true,
    reason: null,
    template,
    sharedFormat,
    panels,
    rowsByPage,
    observations,
    inspectStarts,
    fallbackStarts,
    intrusionKeys,
    traces,
    strikeSpans,
    unmeasuredPages,
    timeSlots: timeSlots.map(dropTimeCaptures),
    numberReads: resolvedNumbers,
    ocr: {
      cutNumber: typeof recognizeCutNumber === "function",
      duration: typeof invokeTimeOcr === "function",
      numberCaptures: cutOneSearch.ran,
      capturedCandidates: numberCaptures.length,
      skippedUnique: resolvedNumbers.filter((row) => row.ocrSkipped === true).length,
      adoptedStarts: adoptedForOcr.length,
      cutOneSearch: {
        ran: cutOneSearch.ran,
        searchedStarts: cutOneSearch.searchedStarts,
        pageLimit: cutOneSearch.pageLimit,
        stoppedAt: cutOneSearch.stoppedAt,
        stopReason: cutOneSearch.stopReason,
      },
      timeSlots: timeSlots.length,
      timeImageCopy: copyOcrImages,
      ocrFinishMs: Math.round(ocrFinishMs),
      pass: 1,
    },
    drafts: panels,
  };
}
