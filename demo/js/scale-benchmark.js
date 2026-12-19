import { orderCutsForPlayback } from "./cut-order.js";
import { serializeProjectState } from "./project-persistence.js?v=web-stable-1";
import { buildSnapshot } from "./rush-player.js";
import { createSyntheticProjectState } from "./scale-fixture.js";
import {
  CUT_ROW_HEIGHT_PX,
  estimateNaiveRowDomCount,
  visibleRange,
} from "./virtual-list.js";

export function measureScaleProject(cutCount, options = {}) {
  const state = createSyntheticProjectState({
    cutCount,
    panelsPerCut: options.panelsPerCut ?? 1,
    durationFrames: options.durationFrames ?? 24,
  });
  const now = options.now ?? (() => performance.now());
  const viewportHeight = options.viewportHeight ?? 224;

  const tOrder = now();
  const ordered = orderCutsForPlayback(state.cuts);
  const orderMs = now() - tOrder;

  const tSnap = now();
  const timelinesByCutId = new Map(
    state.timelines.map((timeline) => [timeline.cutId, timeline]),
  );
  const snapshot = buildSnapshot(
    state.cuts,
    (cutId) => timelinesByCutId.get(cutId) ?? null,
  );
  const snapshotMs = now() - tSnap;

  const tSer = now();
  const serialized = serializeProjectState({
    userId: "user-1",
    projectId: "project-scale",
    currentPage: 1,
    panels: state.panels,
    cuts: state.cuts,
    timelines: state.timelines,
    motions: state.motions,
    metadata: state.metadata,
  });
  const serializeMs = now() - tSer;
  const stateJsonBytes = JSON.stringify(serialized).length;

  const window = visibleRange({
    scrollTop: 0,
    viewportHeight,
    itemCount: cutCount,
    itemHeight: CUT_ROW_HEIGHT_PX,
  });

  return {
    cutCount: ordered.length,
    panelCount: state.panels.length,
    orderMs,
    snapshotMs,
    serializeMs,
    stateJsonBytes,
    totalFrames: snapshot.totalFrames,
    naiveCutDomNodes: estimateNaiveRowDomCount(cutCount, 6),
    virtualCutRows: window.end - window.start,
  };
}

export function measureScaleLadder(counts = [100, 500, 1000], options = {}) {
  return counts.map((cutCount) => measureScaleProject(cutCount, options));
}
