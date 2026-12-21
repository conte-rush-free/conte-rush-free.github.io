import { deriveRanges } from "./timeline-store.js?v=p7-2";
import {
  cutMotionOf,
  isLegacyMotionSet,
  resolveMotionAtFrame,
} from "./motion-store.js?v=p8-0&cr721=1";

function rangesFromSegment(segment) {
  if (!segment) {
    return [];
  }
  return deriveRanges(
    {
      durationFrames: segment.durationFrames,
      panelIds: segment.placements.map((item) => item.panelId),
    },
    { placements: segment.placements },
  );
}

function findSet(motions, cutId) {
  return motions?.find((item) => item.cutId === cutId) ?? null;
}

function findMotion(motions, cutId, panelId) {
  const set = findSet(motions, cutId);
  return set?.motions.find((item) => item.panelId === panelId) ?? null;
}

function rangeContainsFrame(range, localFrame) {
  return (
    Number.isInteger(localFrame) &&
    localFrame >= range.startFrame &&
    localFrame <= range.lastFrame
  );
}

function rangeForView(ranges, view) {
  if (view.placementId) {
    const byId = ranges.find((item) => item.id === view.placementId);
    if (byId) {
      return byId;
    }
  }
  const containing = ranges.find((item) =>
    rangeContainsFrame(item, view.localFrame),
  );
  if (containing) {
    return containing;
  }
  return (
    ranges.find(
      (item) =>
        item.panelId === view.panelId &&
        rangeContainsFrame(item, view.localFrame),
    ) ?? null
  );
}

export function poseForResolvedFrame(snapshot, motions, view) {
  if (!view) {
    return null;
  }
  const segment = snapshot?.segments.find((item) => item.cutId === view.cutId);
  if (!segment) {
    return null;
  }
  const set = findSet(motions, view.cutId);
  const cutMotion = cutMotionOf(set);
  if (cutMotion) {
    if (!view.panelId) {
      return null;
    }
    const lastFrame = Number.isInteger(segment.durationFrames)
      ? segment.durationFrames - 1
      : null;
    return resolveMotionAtFrame({
      motion: cutMotion,
      localFrame: view.localFrame,
      startFrame: 0,
      lastFrame,
    });
  }
  if (set && !isLegacyMotionSet(set)) {
    return null;
  }
  const motion = findMotion(motions, view.cutId, view.panelId);
  if (!motion) {
    return null;
  }
  const range = rangeForView(rangesFromSegment(segment), view);
  if (!range) {
    return null;
  }
  return resolveMotionAtFrame({
    motion,
    localFrame: view.localFrame,
    startFrame: range.startFrame,
    lastFrame: range.lastFrame,
  });
}
