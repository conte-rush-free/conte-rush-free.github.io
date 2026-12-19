/**
 * Debug-window measurement for 150.386.
 * Runs the shared-format registration functions and recognize_time_images.
 * Does not call commit, and does not write Cut or Timeline stores.
 */
import { loadPdfFromFile } from "./pdf-loader.js";
import { AUTO_ACQUIRE_RENDER_SCALE } from "./auto-acquire-panels.js";
import { createDraftFrames } from "./auto-acquire-panels.js";
import { runSequentialAutoAcquire } from "./auto-acquire-runtime.js";
import { analyzeTableGrid } from "./auto-acquire/detect-table-boundary.js";
import { buildAdoptableSharedGrid } from "./auto-acquire/shared-grid-drafts.js";
import { inspectStrongRunCandidateAnalyses } from "./auto-acquire/inspect-strong-run-candidate.js";
import { compactLocalsFromDetectRaster } from "./auto-acquire/t5-detect-locals-reuse.js";
import { measureCutPage } from "./cut-boundary.js";
import { runProvisionalDevPipeline } from "./auto-acquire/cut-provisional-dev-integration.js";
import { applySharedFormatRangeHandoff } from "./auto-acquire/shared-format-range-handoff.js";
import { durationFramesByStartKey, readSharedFormatTimeCandidates } from "./auto-acquire/shared-format-time-candidates.js";
import {
  commitProvisionalDevRegistration,
  planProvisionalDevRegistration,
} from "./auto-acquire/cut-provisional-dev-registration.js";
import { createPanelStore } from "./panel-store.js";
import { createCutStore } from "./cut-store.js";
import { createTimelineStore } from "./timeline-store.js";
import { buildSnapshot } from "./rush-player.js";
import { formatDuration } from "./duration.js";
import {
  applyDraftToStores,
  createProjectId,
  readProject,
  serializeProjectState,
  writeProjectState,
} from "./project-persistence.js";

const PROBE_PDF = "/dev-probe/third-162.pdf";
const PROBE_USER = "time-390-isolated";

function invoke() {
  return globalThis.__TAURI_INTERNALS__?.invoke;
}

async function report(payload) {
  const call = invoke();
  if (typeof call !== "function") return;
  try {
    await call("local_dev_smoke_report", { payload });
  } catch {
    /* the debug command is absent on a release binary */
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function renderPage(pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    await page.render({ canvasContext: context, viewport }).promise;
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    return { imageData, canvas, page, width: canvas.width, height: canvas.height };
  } catch (error) {
    page.cleanup?.();
    throw error;
  }
}

async function main() {
  const started = Date.now();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (globalThis.__conteRushRuntime?.source === "tauri-debug"
      && globalThis.__CONTE_RUSH_SHARED_FORMAT_RANGE === true) break;
    await wait(500);
  }
  const ready = globalThis.__conteRushRuntime?.source === "tauri-debug"
    && globalThis.__CONTE_RUSH_SHARED_FORMAT_RANGE === true;
  await report({
    kind: "time-386",
    phase: "flags",
    href: String(location.href),
    runtime: globalThis.__conteRushRuntime ?? null,
    sharedFormatRange: globalThis.__CONTE_RUSH_SHARED_FORMAT_RANGE === true,
    ready,
  });
  if (!ready) return;
  const response = await fetch(PROBE_PDF);
  if (!response.ok) {
    await report({ kind: "time-386", phase: "pdf-missing", status: response.status });
    return;
  }
  const file = new File([await response.arrayBuffer()], "third-162.pdf", { type: "application/pdf" });
  const loaded = await loadPdfFromFile(file);
  const detectMod = await import("./auto-acquire/detect-picture-frames.js");
  const pageNumbers = Array.from({ length: loaded.pageCount }, (_, index) => index + 1);
  const detectLocals = [];
  const outcome = await runSequentialAutoAcquire({
    pageNumbers,
    inspectPage: async (pageNumber) => {
      const page = await loaded.document.getPage(pageNumber);
      try {
        const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
        return { width: Math.floor(viewport.width), height: Math.floor(viewport.height) };
      } finally {
        page.cleanup?.();
      }
    },
    renderPage: (pageNumber) => renderPage(loaded.document, pageNumber),
    detectPage: detectMod.detectPageFramesDetailed,
    analyzeTableGrid,
    measureCutPage,
    yieldUi: () => wait(0),
    onDetectRaster(payload) {
      try {
        const pack = compactLocalsFromDetectRaster({
          imageData: payload.imageData,
          pageNumber: payload.pageNumber,
          detailed: payload.detailed,
          grid: payload.grid,
        });
        if (pack) detectLocals.push(pack);
      } catch {
        /* the pipeline can fall back to withPage */
      }
    },
  });
  if (!outcome?.ok) {
    await report({ kind: "time-386", phase: "acquire-failed", message: outcome?.message ?? "" });
    return;
  }
  const sharedGrid = {
    ...buildAdoptableSharedGrid(outcome.tableAnalyses ?? []),
    strongRun: inspectStrongRunCandidateAnalyses(outcome.tableAnalyses ?? []),
  };
  const baselineDrafts = createDraftFrames(outcome.pages, outcome.sharedFormat, sharedGrid);
  const readPage = async (pageNumber, fn) => {
    const raster = await renderPage(loaded.document, pageNumber);
    try {
      const detailed = detectMod.detectPageFramesDetailed(raster.imageData, pageNumber);
      return await fn({ imageData: raster.imageData, detailed });
    } finally {
      raster.canvas.width = 0;
      raster.canvas.height = 0;
      raster.page?.cleanup?.();
    }
  };
  let reportIn = await runProvisionalDevPipeline({
    enabled: true,
    hostAllowed: true,
    rowLock: globalThis.__CONTE_RUSH_CUT_ROW_LOCK_SHADOW === true,
    strikeExclude: false,
    picIntrusionHold: globalThis.__CONTE_RUSH_CUT_PIC_INTRUSION_HOLD === true,
    halfSpanFormat: globalThis.__CONTE_RUSH_CUT_HALF_SPAN_FORMAT === true,
    pages: outcome.pages,
    tableAnalyses: outcome.tableAnalyses,
    sharedFormat: outcome.sharedFormat,
    strongRun: sharedGrid.strongRun,
    baselineDrafts,
    detectLocalAnnotations: detectLocals,
    reuseDetectLocals: true,
    yieldUi: () => wait(0),
    withPage: readPage,
  });
  const handoff = await applySharedFormatRangeHandoff(reportIn, {
    enabled: true,
    strikeExclude: globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
    pages: outcome.pages,
    tableAnalyses: outcome.tableAnalyses,
    withPage: readPage,
  });
  if (handoff.applied) reportIn = handoff.report;
  let visionCalls = 0;
  let visionErrors = 0;
  let visionMs = 0;
  const visionStarted = Date.now();
  const timeRead = await readSharedFormatTimeCandidates({
    report: reportIn,
    tableAnalyses: outcome.tableAnalyses,
    withPage: readPage,
    invoke: async (command, args) => {
      visionCalls += 1;
      if (command !== "recognize_time_images") {
        throw new Error(`unexpected command ${command}`);
      }
      const callStarted = Date.now();
      try {
        const recognized = await invoke()(command, args);
        visionMs += Date.now() - callStarted;
        if (recognized?.availability !== "supported") visionErrors += 1;
        if (visionCalls === 1 || visionCalls % 40 === 0) {
          await report({
            kind: "time-390",
            phase: "vision",
            visionCalls,
            visionErrors,
            visionMs,
          });
        }
        return recognized;
      } catch (error) {
        visionMs += Date.now() - callStarted;
        visionErrors += 1;
        throw error;
      }
    },
    planOptions: {
      enabled: true,
      hostAllowed: true,
      suppressIdentifiedBank: globalThis.__CONTE_RUSH_CUT_BANK_START_SUPPRESS !== false,
      bankRecords: [],
      strikeExclude: globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
      excludedDraftIds: reportIn?.strike?.excludedDraftIds ?? [],
    },
  });
  const rows = (timeRead.rows ?? []).map((row) => ({
    at: row.at,
    startKey: row.startKey,
    outcome: row.outcome,
    frames: row.frames,
    durationFrames: row.durationFrames,
    markCount: row.markCount,
    reads: row.reads,
  }));
  const durationByStart = durationFramesByStartKey(timeRead);
  const planOptions = {
    enabled: true,
    hostAllowed: true,
    suppressIdentifiedBank: globalThis.__CONTE_RUSH_CUT_BANK_START_SUPPRESS !== false,
    bankRecords: [],
    strikeExclude: globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
    excludedDraftIds: reportIn?.strike?.excludedDraftIds ?? [],
  };
  const baseline = planProvisionalDevRegistration(reportIn, planOptions);
  const planned = planProvisionalDevRegistration(reportIn, {
    ...planOptions,
    durationFramesByStartKey: durationByStart,
  });
  if (planned.ok) {
    const panelStore = createPanelStore();
    const cutStore = createCutStore();
    const timelineStore = createTimelineStore();
    const committed = commitProvisionalDevRegistration(planned, { panelStore, cutStore, timelineStore });
    const state = serializeProjectState({
      userId: PROBE_USER,
      projectId: "pending",
      currentPage: 1,
      panels: panelStore.listAll(),
      cuts: cutStore.listAll(),
      timelines: cutStore.listAll().map((cut) => timelineStore.getByCutId(cut.id)).filter(Boolean),
      motions: [],
      metadata: {},
    });
    const projectId = createProjectId();
    state.projectId = projectId;
    let restored = null;
    let persistError = null;
    try {
      await writeProjectState(PROBE_USER, projectId, state);
      const loaded = await readProject(PROBE_USER, projectId);
      const restoredPanels = createPanelStore();
      const restoredCuts = createCutStore();
      const restoredTimelines = createTimelineStore();
      applyDraftToStores(
        { state: loaded.state, mediaByPanelId: new Map() },
        {
          panelStore: restoredPanels,
          panelMediaStore: { set() { return true; } },
          cutStore: restoredCuts,
          timelineStore: restoredTimelines,
          motionStore: { upsert() { return { ok: true }; } },
        },
      );
      const snapshot = buildSnapshot(restoredCuts.listAll(), (cutId) => restoredTimelines.getByCutId(cutId));
      restored = {
        projectId,
        userId: PROBE_USER,
        schemaVersion: loaded.state?.schemaVersion ?? null,
        cutCount: restoredCuts.listAll().length,
        panelCount: restoredPanels.listAll().length,
        snapshotFrames: snapshot.totalFrames,
      };
      const byStart = new Map(restoredCuts.listAll().map((cut) => [cut.startKey, cut]));
      let durationMismatch = 0;
      let panelMismatch = 0;
      let placementMismatch = 0;
      let rushMismatch = 0;
      let blankLabel = 0;
      let extraField = 0;
      for (const cut of planned.cuts) {
        const saved = byStart.get(cut.startKey);
        const segment = snapshot.segments.find((item) => item.cutId === saved?.id);
        const placementSum = (segment?.placements ?? []).reduce((sum, item) => sum + item.durationFrames, 0);
        if (!saved || saved.durationFrames !== cut.durationFrames) durationMismatch += 1;
        if (!saved || saved.panelIds.length !== cut.planPanelIds.length) panelMismatch += 1;
        if (placementSum !== cut.durationFrames) placementMismatch += 1;
        if (segment?.durationFrames !== cut.durationFrames) rushMismatch += 1;
        if (!formatDuration(saved?.durationFrames)) blankLabel += 1;
        if (saved && (saved.durationOrigin != null || saved.durationFramesSource != null)) extraField += 1;
      }
      restored = {
        ...restored,
        durationMismatch,
        panelMismatch,
        placementMismatch,
        rushMismatch,
        blankLabel,
        extraField,
      };
    } catch (error) {
      persistError = error?.message || String(error);
    }
    const candidates = rows.filter((row) => row.outcome === "one-candidate" && Number.isInteger(row.frames));
    const ordered = [...candidates].sort((left, right) => left.frames - right.frames || String(left.at).localeCompare(String(right.at)));
    const histogram = {};
    for (const row of candidates) histogram[row.frames] = (histogram[row.frames] ?? 0) + 1;
    const describe = (row) => ({
      at: row.at,
      startKey: row.startKey,
      outcome: row.outcome,
      frames: row.frames,
      reads: row.reads,
    });
    const membershipDrift = baseline.ok
      ? planned.cuts.filter((cut) => {
        const before = baseline.cuts.find((item) => item.startKey === cut.startKey);
        return !before || before.planPanelIds.length !== cut.planPanelIds.length;
      }).length
      : null;
    const focusAt = new Set(["p88:r4", "p106:r3", "p29:r1", "p49:r1", "p34:r3", "p102:r1", "p110:r1"]);
    await report({
      kind: "time-390",
      phase: "done",
      elapsedMs: Date.now() - started,
      visionMs,
      visionWallMs: Date.now() - visionStarted,
      sha256: loaded.sourcePdfSha256,
      pageCount: loaded.pageCount,
      handoffApplied: handoff.applied === true,
      mergedStarts: reportIn?.merged?.length ?? null,
      planCuts: planned.cuts.length,
      baselineCuts: baseline.ok ? baseline.cuts.length : null,
      panels: planned.panels.length,
      availability: timeRead.availability,
      visionCalls,
      visionErrors,
      measuredCuts: rows.length,
      cutsWithMarks: rows.filter((row) => row.markCount > 0).length,
      markCells: rows.reduce((sum, row) => sum + row.markCount, 0),
      oneCandidate: rows.filter((row) => row.outcome === "one-candidate").length,
      regionUnknown: rows.filter((row) => row.outcome === "region-unknown").length,
      baselineAdopted: rows.filter((row) => row.outcome === "one-candidate" && row.readKind === "baseline").length,
      stackedUnread: rows.filter((row) => row.outcome === "unread" && (row.reads?.[0]?.bandCount ?? 0) >= 2).length,
      conflict: rows.filter((row) => row.outcome === "conflict").length,
      unread: rows.filter((row) => row.outcome === "unread").length,
      visionUnavailable: rows.filter((row) => row.outcome === "vision-unavailable").length,
      candidate72: candidates.filter((row) => row.frames === 72).length,
      candidateN: planned.cuts.filter((cut) => cut.durationFramesSource === "candidate").length,
      temporaryN: planned.cuts.filter((cut) => cut.durationFramesSource === "temporary").length,
      tooShortN: planned.cuts.filter((cut) => cut.durationFramesSource === "candidate-too-short").length,
      membershipDrift,
      committed: committed.ok === true,
      persistError,
      restored,
      histogram,
      shortest: ordered.slice(0, 8).map(describe),
      longest: ordered.slice(-8).reverse().map(describe),
      focus: rows.filter((row) => focusAt.has(row.at)).map(describe),
      conflicts: rows.filter((row) => row.outcome === "conflict").slice(0, 20).map(describe),
      tooShort: planned.cuts.filter((cut) => cut.durationFramesSource === "candidate-too-short").map((cut) => ({
        startKey: cut.startKey,
        panels: cut.planPanelIds.length,
        kept: cut.durationFrames,
      })),
    });
  } else {
    await report({
      kind: "time-390",
      phase: "plan-failed",
      message: planned.message ?? "",
      planCuts: timeRead.planCuts ?? null,
      panels: timeRead.panels ?? null,
    });
  }
}

main().catch(async (error) => {
  await report({
    kind: "time-386",
    phase: "error",
    message: error?.message || String(error),
  });
});
