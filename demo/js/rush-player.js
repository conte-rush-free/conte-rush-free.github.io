import { FRAMES_PER_SECOND } from "./duration.js";
import { compareCutNumbers, orderCutsForPlayback } from "./cut-order.js";
import { isTimelineComplete } from "./timeline-store.js?v=p7-2";
import {
  resolvePanelAtFrame,
  withCanonicalDurations,
} from "./timeline-timing.js?v=p7-2";
import {
  advancePlaybackFrame,
  clampFrameToRange,
  expectedFrameFromElapsed,
  findSegmentIndex,
  isValidPlaybackRange,
  lastFrameOfRange,
  originMsForFrame,
  playbackRangeAll,
  playbackStatus,
  shouldRestartPlayback,
  stepFrame,
} from "./rush-playback.js?v=p9-0";

export { compareCutNumbers, orderCutsForPlayback };

function hasPlacementId(id) {
  return typeof id === "string" && id.length > 0;
}

function clonePlacement(placement) {
  const cloned = {
    id: placement.id,
    panelId: placement.panelId,
    startFrame: placement.startFrame,
  };
  if (Number.isInteger(placement?.durationFrames) && placement.durationFrames >= 1) {
    cloned.durationFrames = placement.durationFrames;
  }
  return cloned;
}

function sortPlacements(placements, durationFrames) {
  return withCanonicalDurations(
    placements.map(clonePlacement),
    durationFrames,
  );
}

export function describeIncomplete(cut, timeline) {
  if (!cut) {
    return "Cutが見つかりません。";
  }
  if (cut.panelIds.length === 0) {
    return "所属Panelがありません。";
  }
  if (!timeline) {
    return "Timelineが未作成です。";
  }
  if (timeline.placements.length < 1) {
    return "配置がありません。";
  }
  if (timeline.placements.some((item) => !hasPlacementId(item.id))) {
    return "placementにidがありません。";
  }
  if (timeline.placements.some((item) => !cut.panelIds.includes(item.panelId))) {
    return "所属外のPanelが配置されています。";
  }
  if (!timeline.placements.some((item) => item.startFrame === 0)) {
    return "0fの配置がありません。";
  }
  if (!isTimelineComplete(cut, timeline)) {
    return "Timelineが未完成です。";
  }
  return null;
}

function orderedCutsForSnapshot(cuts, options = {}) {
  if (options.preserveOrder === true) return [...(cuts ?? [])];
  return orderCutsForPlayback(cuts);
}

export function inspectCuts(cuts, getTimelineByCutId, options = {}) {
  const ordered = orderedCutsForSnapshot(cuts, options);
  if (ordered.length === 0) {
    return {
      ok: false,
      issues: [{ cutNumber: null, reason: "Cutがありません。" }],
    };
  }

  const issues = [];
  for (const cut of ordered) {
    const timeline = getTimelineByCutId(cut.id);
    if (isTimelineComplete(cut, timeline)) {
      continue;
    }
    issues.push({
      cutId: cut.id,
      cutNumber: cut.cutNumber,
      reason: describeIncomplete(cut, timeline) ?? "Timelineが未完成です。",
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, issues: [] };
}

export function buildSnapshot(cuts, getTimelineByCutId, options = {}) {
  let globalStart = 0;
  const segments = [];

  const ordered = orderedCutsForSnapshot(cuts, options);
  for (const cut of ordered) {
    const timeline = getTimelineByCutId(cut.id);
    const durationFrames = cut.durationFrames;
    segments.push({
      cutId: cut.id,
      cutNumber: cut.cutNumber,
      durationFrames,
      globalStart,
      globalEndExclusive: globalStart + durationFrames,
      placements: sortPlacements(timeline?.placements ?? [], durationFrames),
    });
    globalStart += durationFrames;
  }

  return {
    totalFrames: globalStart,
    segments,
  };
}

export function uniquePanelIds(snapshot) {
  const ids = [];
  const seen = new Set();
  if (!snapshot) {
    return ids;
  }
  for (const segment of snapshot.segments) {
    for (const placement of segment.placements) {
      if (seen.has(placement.panelId)) {
        continue;
      }
      seen.add(placement.panelId);
      ids.push(placement.panelId);
    }
  }
  return ids;
}

export const RUSH_LOOKAHEAD_SEGMENTS = 3;
export const RUSH_LOOKBEHIND_SEGMENTS = 1;
export const RUSH_LOOKAHEAD_PLACEMENTS = 4;
export const RUSH_LOOKBEHIND_PLACEMENTS = 1;

export function flattenPlaybackPlacements(snapshot) {
  const rows = [];
  for (const segment of snapshot?.segments ?? []) {
    for (const placement of segment.placements ?? []) {
      const startFrame = Number.isInteger(placement.startFrame) ? placement.startFrame : 0;
      const durationFrames = Number.isInteger(placement.durationFrames) && placement.durationFrames >= 1
        ? placement.durationFrames
        : 1;
      rows.push({
        panelId: placement.panelId,
        cutId: segment.cutId,
        globalStart: segment.globalStart + startFrame,
        durationFrames,
      });
    }
  }
  return rows;
}

export function panelIdsNearPlacements(
  snapshot,
  globalFrame = 0,
  {
    aheadPlacements = RUSH_LOOKAHEAD_PLACEMENTS,
    behindPlacements = RUSH_LOOKBEHIND_PLACEMENTS,
  } = {},
) {
  const rows = flattenPlaybackPlacements(snapshot);
  if (rows.length === 0) return [];
  let index = rows.findIndex((row) => (
    globalFrame >= row.globalStart && globalFrame < row.globalStart + row.durationFrames
  ));
  if (index < 0) {
    index = 0;
    for (let i = 0; i < rows.length; i += 1) {
      if (globalFrame >= rows[i].globalStart) index = i;
    }
  }
  const from = Math.max(0, index - Math.max(0, behindPlacements));
  const to = Math.min(rows.length, index + 1 + Math.max(0, aheadPlacements));
  const ids = [];
  const seen = new Set();
  for (let i = from; i < to; i += 1) {
    const panelId = rows[i].panelId;
    if (!panelId || seen.has(panelId)) continue;
    seen.add(panelId);
    ids.push(panelId);
  }
  return ids;
}

export function panelIdsNearFrame(
  snapshot,
  globalFrame = 0,
  {
    aheadSegments = RUSH_LOOKAHEAD_SEGMENTS,
    behindSegments = RUSH_LOOKBEHIND_SEGMENTS,
  } = {},
) {
  const ids = [];
  const seen = new Set();
  if (!snapshot?.segments?.length) {
    return ids;
  }
  const indexRaw = findSegmentIndex(snapshot, globalFrame);
  const index = indexRaw >= 0 ? indexRaw : 0;
  const from = Math.max(0, index - Math.max(0, behindSegments));
  const to = Math.min(
    snapshot.segments.length,
    index + 1 + Math.max(0, aheadSegments),
  );
  for (let i = from; i < to; i += 1) {
    for (const placement of snapshot.segments[i].placements) {
      if (seen.has(placement.panelId)) {
        continue;
      }
      seen.add(placement.panelId);
      ids.push(placement.panelId);
    }
  }
  return ids;
}

export function cutNumberForPanel(snapshot, panelId) {
  if (!snapshot) {
    return null;
  }
  const segment = snapshot.segments.find((item) =>
    item.placements.some((placement) => placement.panelId === panelId),
  );
  return segment?.cutNumber ?? null;
}

export function resolveFrame(snapshot, globalFrame) {
  if (!snapshot || snapshot.totalFrames < 1 || snapshot.segments.length === 0) {
    return null;
  }

  const index = findSegmentIndex(snapshot, globalFrame);
  const segment = index >= 0 ? snapshot.segments[index] : null;
  if (!segment) {
    return null;
  }

  const clamped = Math.min(
    Math.max(0, globalFrame),
    snapshot.totalFrames - 1,
  );
  const localFrame = clamped - segment.globalStart;
  const resolved = resolvePanelAtFrame(
    { durationFrames: segment.durationFrames },
    { placements: segment.placements },
    localFrame,
  );

  return {
    globalFrame: clamped,
    localFrame,
    totalFrames: snapshot.totalFrames,
    cutId: segment.cutId,
    cutIndex: index,
    cutStartFrame: segment.globalStart,
    cutNumber: segment.cutNumber,
    durationFrames: segment.durationFrames,
    placementId: resolved?.placementId ?? null,
    panelId: resolved?.panelId ?? null,
  };
}

export function createRushPlayer({
  onFrame,
  now,
  requestFrame,
  cancelFrame,
} = {}) {
  let snapshot = null;
  let currentFrame = 0;
  let playing = false;
  let dirty = false;
  let ended = false;
  let loop = false;
  let range = null;
  let originMs = 0;
  let rafId = 0;
  let generation = 0;

  const nowFn = typeof now === "function" ? now : () => performance.now();
  const raf =
    typeof requestFrame === "function"
      ? requestFrame
      : typeof requestAnimationFrame === "function"
        ? (callback) => requestAnimationFrame(callback)
        : () => 0;
  const caf =
    typeof cancelFrame === "function"
      ? cancelFrame
      : typeof cancelAnimationFrame === "function"
        ? (id) => cancelAnimationFrame(id)
        : () => {};

  function bumpGeneration() {
    generation += 1;
    return generation;
  }

  function emit() {
    if (typeof onFrame !== "function") {
      return;
    }
    onFrame(resolveFrame(snapshot, currentFrame), {
      generation,
      frame: currentFrame,
    });
  }

  function stopClock() {
    playing = false;
    if (rafId) {
      caf(rafId);
      rafId = 0;
    }
  }

  function activeRange() {
    if (range && snapshot && isValidPlaybackRange(range, snapshot.totalFrames)) {
      return range;
    }
    return playbackRangeAll(snapshot);
  }

  function syncRange(nextRange) {
    const fallback = playbackRangeAll(snapshot);
    range =
      nextRange && snapshot && isValidPlaybackRange(nextRange, snapshot.totalFrames)
        ? {
            startFrame: nextRange.startFrame,
            endFrameExclusive: nextRange.endFrameExclusive,
            cutId: nextRange.cutId ?? null,
            cutIndex: nextRange.cutIndex ?? null,
          }
        : fallback;
    return range;
  }

  function originFromFrame(frame) {
    return originMsForFrame(nowFn(), frame, activeRange(), FRAMES_PER_SECOND);
  }

  function tick(nowMs) {
    if (!playing || !snapshot) {
      return;
    }
    const currentRange = activeRange();
    if (!currentRange) {
      stopClock();
      return;
    }
    const expected = expectedFrameFromElapsed({
      nowMs,
      originMs,
      range: currentRange,
      fps: FRAMES_PER_SECOND,
    });
    const advanced = advancePlaybackFrame({
      expectedFrame: expected,
      range: currentRange,
      loop,
    });
    if (advanced.ended) {
      currentFrame = advanced.frame;
      ended = true;
      stopClock();
      bumpGeneration();
      emit();
      return;
    }
    if (advanced.wrapped) {
      currentFrame = advanced.frame;
      originMs = originFromFrame(currentFrame);
      bumpGeneration();
      emit();
    } else if (advanced.frame !== currentFrame) {
      currentFrame = advanced.frame;
      bumpGeneration();
      emit();
    }
    rafId = raf(tick);
  }

  function replaceSnapshot(nextSnapshot) {
    stopClock();
    snapshot = nextSnapshot;
    syncRange(playbackRangeAll(snapshot));
    currentFrame = range ? range.startFrame : 0;
    dirty = false;
    ended = false;
    bumpGeneration();
  }

  function markDirty() {
    dirty = true;
  }

  function pause() {
    stopClock();
  }

  function seek(frame, { continuePlaying = true } = {}) {
    const currentRange = activeRange();
    if (!snapshot || !currentRange) {
      return false;
    }
    const wasPlaying = playing;
    currentFrame = clampFrameToRange(frame, currentRange);
    ended = false;
    bumpGeneration();
    if (wasPlaying && continuePlaying !== false) {
      originMs = originFromFrame(currentFrame);
      emit();
      if (!rafId) {
        playing = true;
        rafId = raf(tick);
      }
      return true;
    }
    stopClock();
    emit();
    return true;
  }

  function step(delta) {
    const currentRange = activeRange();
    if (!snapshot || !currentRange) {
      return false;
    }
    stopClock();
    ended = false;
    currentFrame = stepFrame(currentFrame, delta, currentRange);
    bumpGeneration();
    emit();
    return true;
  }

  function goHome() {
    const currentRange = activeRange();
    if (!currentRange) {
      return false;
    }
    return seek(currentRange.startFrame, { continuePlaying: false });
  }

  function goEnd() {
    const currentRange = activeRange();
    if (!currentRange) {
      return false;
    }
    return seek(lastFrameOfRange(currentRange), { continuePlaying: false });
  }

  function resume() {
    if (!snapshot || snapshot.totalFrames < 1 || dirty) {
      return false;
    }
    const currentRange = activeRange();
    if (!currentRange) {
      return false;
    }
    if (shouldRestartPlayback(currentFrame, currentRange, ended)) {
      currentFrame = currentRange.startFrame;
      ended = false;
    }
    if (playing && rafId) {
      originMs = originFromFrame(currentFrame);
      emit();
      return true;
    }
    playing = true;
    ended = false;
    originMs = originFromFrame(currentFrame);
    bumpGeneration();
    emit();
    rafId = raf(tick);
    return true;
  }

  function reset() {
    const currentRange = activeRange();
    stopClock();
    ended = false;
    currentFrame = currentRange ? currentRange.startFrame : 0;
    bumpGeneration();
    if (snapshot) {
      emit();
    }
  }

  function discard() {
    stopClock();
    snapshot = null;
    range = null;
    currentFrame = 0;
    dirty = false;
    ended = false;
    loop = false;
    bumpGeneration();
  }

  function setLoop(nextLoop) {
    loop = Boolean(nextLoop);
    if (loop) {
      ended = false;
    }
    return loop;
  }

  function setRange(nextRange, { keepFrame = true } = {}) {
    const previous = currentFrame;
    const next = syncRange(nextRange);
    if (!next) {
      currentFrame = 0;
      return { range: null, frame: 0, clamped: false };
    }
    const inside =
      keepFrame && previous >= next.startFrame && previous < next.endFrameExclusive;
    const clamped = !inside;
    if (clamped) {
      stopClock();
      ended = false;
      currentFrame = next.startFrame;
    } else {
      currentFrame = previous;
      if (playing && rafId) {
        originMs = originFromFrame(currentFrame);
      }
    }
    bumpGeneration();
    if (snapshot) {
      emit();
    }
    return { range: next, frame: currentFrame, clamped };
  }

  return {
    replaceSnapshot,
    markDirty,
    pause,
    resume,
    reset,
    discard,
    seek,
    step,
    goHome,
    goEnd,
    setLoop,
    setRange,
    getSnapshot: () => snapshot,
    getCurrentFrame: () => currentFrame,
    getRange: () => (range ? { ...range } : null),
    getLoop: () => loop,
    getStatus: () =>
      playbackStatus({
        hasSnapshot: Boolean(snapshot),
        playing,
        ended,
      }),
    generation: () => generation,
    isPlaying: () => playing,
    isDirty: () => dirty,
    hasEnded: () => ended,
    hasSnapshot: () => Boolean(snapshot),
  };
}
