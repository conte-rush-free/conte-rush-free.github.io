import { FRAMES_PER_SECOND } from "./duration.js";

// Canonical Rush time is a global integer frame: Cuts concatenated in
// cutNumber order (numeric first, then existing non-numeric fallback).
// Valid display frames are 0 .. totalFrames-1. totalFrames itself is not
// a display frame. UI may show formatFrameTime(frame) / Nf; internal code
// stays zero-based.
//
// Playback range is [startFrame, endFrameExclusive). Loop wraps last → start
// and never renders endExclusive. Clock uses elapsed time at 24fps; dropped
// rAF callbacks catch up to the expected integer frame instead of +=1.
// Sequential ticks may skip painted frames under load; source-image prep
// always follows the latest requested frame.

export function shouldAcceptPaint(requestGeneration, liveGeneration) {
  return (
    Number.isInteger(requestGeneration) &&
    requestGeneration === liveGeneration
  );
}

export const PLAYBACK_SCOPE_ALL = "all";
export const PLAYBACK_SCOPE_CUT = "cut";
export const PLAYBACK_SCOPE_RANGE = "range";

export const PLAYBACK_STATUS = Object.freeze({
  IDLE: "idle",
  PREPARING: "preparing",
  PLAYING: "playing",
  PAUSED: "paused",
  ENDED: "ended",
  ERROR: "error",
});

function isInt(value) {
  return Number.isInteger(value);
}

export function clampInt(value, min, max) {
  const n = Number.isInteger(value) ? value : min;
  if (n < min) {
    return min;
  }
  if (n > max) {
    return max;
  }
  return n;
}

export function lastFrameOfRange(range) {
  if (!range || !isInt(range.startFrame) || !isInt(range.endFrameExclusive)) {
    return 0;
  }
  return range.endFrameExclusive - 1;
}

export function rangeLength(range) {
  if (!range || !isInt(range.startFrame) || !isInt(range.endFrameExclusive)) {
    return 0;
  }
  return Math.max(0, range.endFrameExclusive - range.startFrame);
}

export function isValidPlaybackRange(range, totalFrames) {
  if (!range || !isInt(range.startFrame) || !isInt(range.endFrameExclusive)) {
    return false;
  }
  if (!isInt(totalFrames) || totalFrames < 1) {
    return false;
  }
  return (
    range.startFrame >= 0 &&
    range.endFrameExclusive <= totalFrames &&
    range.startFrame < range.endFrameExclusive
  );
}

export function playbackRangeAll(snapshot) {
  const total = snapshot?.totalFrames ?? 0;
  if (!isInt(total) || total < 1) {
    return null;
  }
  return { startFrame: 0, endFrameExclusive: total };
}

export function playbackRangeForCut(snapshot, cutId) {
  if (!snapshot?.segments?.length || !cutId) {
    return null;
  }
  const index = snapshot.segments.findIndex((segment) => segment.cutId === cutId);
  if (index < 0) {
    return null;
  }
  const segment = snapshot.segments[index];
  const range = {
    startFrame: segment.globalStart,
    endFrameExclusive: segment.globalEndExclusive,
    cutId: segment.cutId,
    cutIndex: index,
  };
  return isValidPlaybackRange(range, snapshot.totalFrames) ? range : null;
}

export function playbackCutNumberKey(value) {
  return String(value ?? "").trim();
}

export function playbackRangeForCutNumbers(snapshot, startCutNumber, endCutNumber) {
  const startKey = playbackCutNumberKey(startCutNumber);
  const endKey = playbackCutNumberKey(endCutNumber);
  const segments = snapshot?.segments;
  if (!startKey || !endKey || !segments?.length) {
    return null;
  }
  const startIndex = segments.findIndex(
    (segment) => playbackCutNumberKey(segment.cutNumber) === startKey,
  );
  let endIndex = -1;
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    if (playbackCutNumberKey(segments[i].cutNumber) === endKey) {
      endIndex = i;
      break;
    }
  }
  if (startIndex < 0 || endIndex < 0 || startIndex > endIndex) {
    return null;
  }
  const range = {
    startFrame: segments[startIndex].globalStart,
    endFrameExclusive: segments[endIndex].globalEndExclusive,
    startCutId: segments[startIndex].cutId,
    endCutId: segments[endIndex].cutId,
    startCutIndex: startIndex,
    endCutIndex: endIndex,
  };
  return isValidPlaybackRange(range, snapshot.totalFrames) ? range : null;
}

export function playbackRangeForScope(
  snapshot,
  {
    scope = PLAYBACK_SCOPE_ALL,
    cutId = null,
    startCutNumber = null,
    endCutNumber = null,
  } = {},
) {
  if (scope === PLAYBACK_SCOPE_CUT) {
    return playbackRangeForCut(snapshot, cutId) ?? playbackRangeAll(snapshot);
  }
  if (scope === PLAYBACK_SCOPE_RANGE) {
    return playbackRangeForCutNumbers(snapshot, startCutNumber, endCutNumber);
  }
  return playbackRangeAll(snapshot);
}

export function playbackSegmentsInRange(snapshot, range) {
  if (!isValidPlaybackRange(range, snapshot?.totalFrames ?? 0)) {
    return [];
  }
  const segments = [];
  for (const segment of snapshot.segments ?? []) {
    const startFrame = Math.max(segment.globalStart, range.startFrame);
    const endFrameExclusive = Math.min(
      segment.globalEndExclusive,
      range.endFrameExclusive,
    );
    if (startFrame >= endFrameExclusive) {
      continue;
    }
    segments.push({
      cutId: segment.cutId,
      cutNumber: segment.cutNumber,
      startFrame,
      endFrameExclusive,
      durationFrames: endFrameExclusive - startFrame,
    });
  }
  return segments;
}

export function adjacentCutStartInRange(snapshot, range, currentFrame, direction) {
  const step = direction < 0 ? -1 : 1;
  if (step !== -1 && step !== 1) {
    return null;
  }
  if (!isValidPlaybackRange(range, snapshot?.totalFrames ?? 0)) {
    return null;
  }
  const inRange = [];
  for (const segment of snapshot.segments ?? []) {
    const startFrame = Math.max(segment.globalStart, range.startFrame);
    const endFrameExclusive = Math.min(
      segment.globalEndExclusive,
      range.endFrameExclusive,
    );
    if (startFrame >= endFrameExclusive) {
      continue;
    }
    inRange.push({
      globalStart: segment.globalStart,
      startFrame,
    });
  }
  if (inRange.length < 1) {
    return null;
  }
  const frame = clampFrameToRange(currentFrame, range);
  let index = -1;
  for (let i = 0; i < inRange.length; i += 1) {
    const endFrameExclusive = inRange[i + 1]?.startFrame ?? range.endFrameExclusive;
    if (frame >= inRange[i].startFrame && frame < endFrameExclusive) {
      index = i;
      break;
    }
  }
  const dest = index >= 0 ? inRange[index + step] : null;
  return dest ? dest.startFrame : null;
}

export function isFrameInRange(frame, range) {
  if (!isInt(frame) || !range) {
    return false;
  }
  return frame >= range.startFrame && frame < range.endFrameExclusive;
}

export function clampFrameToRange(frame, range) {
  if (!range) {
    return 0;
  }
  return clampInt(frame, range.startFrame, lastFrameOfRange(range));
}

export function stepFrame(frame, delta, range) {
  const amount = isInt(delta) ? delta : 0;
  return clampFrameToRange((isInt(frame) ? frame : range.startFrame) + amount, range);
}

export function playheadRatio(frame, range) {
  if (!range) {
    return 0;
  }
  const start = range.startFrame;
  const last = lastFrameOfRange(range);
  const span = last - start;
  if (span <= 0) {
    return 0;
  }
  const clamped = clampFrameToRange(frame, range);
  return (clamped - start) / span;
}

export function frameFromPlayheadRatio(ratio, range) {
  if (!range) {
    return 0;
  }
  const start = range.startFrame;
  const last = lastFrameOfRange(range);
  const span = last - start;
  if (span <= 0) {
    return start;
  }
  const t = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return start + Math.round(t * span);
}

export function findSegmentIndex(snapshot, globalFrame) {
  const segments = snapshot?.segments;
  if (!segments?.length || !isInt(snapshot.totalFrames) || snapshot.totalFrames < 1) {
    return -1;
  }
  const frame = clampInt(globalFrame, 0, snapshot.totalFrames - 1);
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const segment = segments[mid];
    if (frame < segment.globalStart) {
      hi = mid - 1;
    } else if (frame >= segment.globalEndExclusive) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return -1;
}

export function resolveGlobalFrame(snapshot, frameIndex) {
  const index = findSegmentIndex(snapshot, frameIndex);
  if (index < 0) {
    return null;
  }
  const segment = snapshot.segments[index];
  const globalFrame = clampInt(frameIndex, 0, snapshot.totalFrames - 1);
  return {
    cut: {
      id: segment.cutId,
      cutNumber: segment.cutNumber,
      durationFrames: segment.durationFrames,
    },
    cutId: segment.cutId,
    cutIndex: index,
    cutNumber: segment.cutNumber,
    cutStartFrame: segment.globalStart,
    cutEndExclusive: segment.globalEndExclusive,
    cutLocalFrame: globalFrame - segment.globalStart,
    globalFrame,
    totalFrames: snapshot.totalFrames,
    durationFrames: segment.durationFrames,
  };
}

export function rangeAfterScopeChange({
  snapshot,
  scope,
  cutId,
  startCutNumber,
  endCutNumber,
  currentFrame,
} = {}) {
  const nextRange = playbackRangeForScope(snapshot, {
    scope,
    cutId,
    startCutNumber,
    endCutNumber,
  });
  if (!nextRange) {
    return { range: null, frame: 0, clamped: false };
  }
  const inside = isFrameInRange(currentFrame, nextRange);
  return {
    range: nextRange,
    frame: inside ? currentFrame : nextRange.startFrame,
    clamped: !inside,
  };
}

export function shouldRestartPlayback(frame, range, ended) {
  if (!range) {
    return false;
  }
  if (ended) {
    return true;
  }
  return isInt(frame) && frame >= lastFrameOfRange(range);
}

export function originMsForFrame(nowMs, frame, range, fps = FRAMES_PER_SECOND) {
  const start = range?.startFrame ?? 0;
  const local = Math.max(0, (isInt(frame) ? frame : start) - start);
  return nowMs - (local * 1000) / fps;
}

export function expectedFrameFromElapsed({
  nowMs,
  originMs,
  range,
  fps = FRAMES_PER_SECOND,
} = {}) {
  const elapsed = Math.floor(((nowMs - originMs) * fps) / 1000);
  return (range?.startFrame ?? 0) + Math.max(0, elapsed);
}

export function advancePlaybackFrame({
  expectedFrame,
  range,
  loop = false,
} = {}) {
  const last = lastFrameOfRange(range);
  if (!range || expectedFrame < range.endFrameExclusive) {
    return {
      frame: clampFrameToRange(expectedFrame, range),
      ended: false,
      wrapped: false,
    };
  }
  if (loop) {
    return {
      frame: range.startFrame,
      ended: false,
      wrapped: true,
    };
  }
  return {
    frame: last,
    ended: true,
    wrapped: false,
  };
}

export function playbackStatus({
  hasSnapshot = false,
  preparing = false,
  error = false,
  playing = false,
  ended = false,
} = {}) {
  if (error) {
    return PLAYBACK_STATUS.ERROR;
  }
  if (preparing) {
    return PLAYBACK_STATUS.PREPARING;
  }
  if (!hasSnapshot) {
    return PLAYBACK_STATUS.IDLE;
  }
  if (playing) {
    return PLAYBACK_STATUS.PLAYING;
  }
  if (ended) {
    return PLAYBACK_STATUS.ENDED;
  }
  return PLAYBACK_STATUS.PAUSED;
}
