import { asciiDigits } from "./ascii-digits.js?v=fw-1";

export const MIN_DURATION_FRAMES = 1;

function isPositiveInt(value) {
  return Number.isInteger(value) && value >= 1;
}

function isNonNegInt(value) {
  return Number.isInteger(value) && value >= 0;
}

function hasPlacementId(id) {
  return typeof id === "string" && id.length > 0;
}

export function comparePlacements(a, b) {
  if (a.startFrame !== b.startFrame) {
    return a.startFrame - b.startFrame;
  }
  return String(a.id ?? "").localeCompare(String(b.id ?? ""));
}

export function sortPlacements(placements) {
  return [...(placements ?? [])].sort(comparePlacements);
}

export function endFrame(placement) {
  return placement.startFrame + placement.durationFrames;
}

export function lastFrameOf(placement) {
  return endFrame(placement) - 1;
}

export function occupiesFrame(placement, frame) {
  return (
    Number.isInteger(frame) &&
    isNonNegInt(placement?.startFrame) &&
    isPositiveInt(placement?.durationFrames) &&
    frame >= placement.startFrame &&
    frame < endFrame(placement)
  );
}

export function rangesOverlap(a, b) {
  if (
    !isNonNegInt(a?.startFrame) ||
    !isPositiveInt(a?.durationFrames) ||
    !isNonNegInt(b?.startFrame) ||
    !isPositiveInt(b?.durationFrames)
  ) {
    return false;
  }
  return a.startFrame < endFrame(b) && b.startFrame < endFrame(a);
}

export function parseFrameCountInput(raw, emptyMessage, integerMessage) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: emptyMessage };
  }
  if (!/^-?[0-9]+$/.test(trimmed)) {
    return { ok: false, message: integerMessage };
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value)) {
    return { ok: false, message: integerMessage };
  }
  return { ok: true, value };
}

export function parseDurationFramesInput(raw) {
  const parsed = parseFrameCountInput(
    raw,
    "尺を入力してください。",
    "尺は整数で入力してください。",
  );
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.value < MIN_DURATION_FRAMES) {
    return { ok: false, message: "尺は 1 フレーム以上にしてください。" };
  }
  return { ok: true, durationFrames: parsed.value };
}

function derivedDurationAt(sorted, index, cutDurationFrames) {
  const startFrame = sorted[index].startFrame;
  const nextStart =
    index + 1 < sorted.length
      ? sorted[index + 1].startFrame
      : cutDurationFrames;
  if (!Number.isInteger(startFrame) || !Number.isInteger(nextStart)) {
    return MIN_DURATION_FRAMES;
  }
  return Math.max(MIN_DURATION_FRAMES, nextStart - startFrame);
}

export function withCanonicalDurations(placements, cutDurationFrames) {
  const sorted = sortPlacements(placements).map((item) => ({ ...item }));
  const allHaveDuration = sorted.every(
    (item) => isPositiveInt(item.durationFrames),
  );
  if (allHaveDuration) {
    return sorted;
  }
  return sorted.map((item, index) => ({
    ...item,
    durationFrames: derivedDurationAt(sorted, index, cutDurationFrames),
  }));
}

export function clampPlacementToCut(placement, cutDurationFrames) {
  if (!isPositiveInt(cutDurationFrames)) {
    return {
      ...placement,
      startFrame: 0,
      durationFrames: MIN_DURATION_FRAMES,
    };
  }
  let startFrame = Number.isInteger(placement.startFrame)
    ? placement.startFrame
    : 0;
  let durationFrames = isPositiveInt(placement.durationFrames)
    ? placement.durationFrames
    : MIN_DURATION_FRAMES;
  if (startFrame >= cutDurationFrames) {
    startFrame = cutDurationFrames - 1;
    durationFrames = MIN_DURATION_FRAMES;
  } else {
    if (startFrame < 0) {
      durationFrames = Math.max(
        MIN_DURATION_FRAMES,
        durationFrames + startFrame,
      );
      startFrame = 0;
    }
    if (startFrame + durationFrames > cutDurationFrames) {
      durationFrames = cutDurationFrames - startFrame;
    }
  }
  if (durationFrames < MIN_DURATION_FRAMES) {
    durationFrames = MIN_DURATION_FRAMES;
  }
  if (startFrame + durationFrames > cutDurationFrames) {
    startFrame = Math.max(0, cutDurationFrames - durationFrames);
    durationFrames = cutDurationFrames - startFrame;
  }
  return {
    ...placement,
    startFrame,
    durationFrames,
  };
}

export function fitPlacementsToCutDuration(placements, cutDurationFrames) {
  // Pack-or-reject: keep every clip, or change nothing.
  // count > duration cannot satisfy duration >= 1 and no overlap.
  if (!isPositiveInt(cutDurationFrames)) {
    return { ok: false, message: "総尺が不正です。" };
  }
  const sorted = sortPlacements(placements ?? []).map((item) => ({ ...item }));
  const count = sorted.length;
  if (count < 1) {
    return { ok: true, placements: [] };
  }
  if (count > cutDurationFrames) {
    return {
      ok: false,
      message: `配置が ${count} 件あるため ${cutDurationFrames}f にできません。`,
    };
  }
  const result = [];
  let cursor = 0;
  for (let index = 0; index < count; index += 1) {
    const item = sorted[index];
    const remaining = count - index;
    const earliestStart = cursor;
    const latestStart = cutDurationFrames - remaining;
    const startFrame = Math.min(
      Math.max(
        Number.isInteger(item.startFrame) ? item.startFrame : 0,
        earliestStart,
      ),
      latestStart,
    );
    const reservedAfter = remaining - 1;
    const maxDuration = cutDurationFrames - startFrame - reservedAfter;
    const requested = isPositiveInt(item.durationFrames)
      ? item.durationFrames
      : MIN_DURATION_FRAMES;
    const durationFrames = Math.min(
      Math.max(MIN_DURATION_FRAMES, requested),
      maxDuration,
    );
    result.push({
      ...item,
      startFrame,
      durationFrames,
    });
    cursor = startFrame + durationFrames;
  }
  return { ok: true, placements: result };
}

export function clampPlacementsForCutDuration(placements, cutDurationFrames) {
  const fitted = fitPlacementsToCutDuration(placements, cutDurationFrames);
  return fitted.ok ? fitted.placements : [];
}

export function findOverlappingPlacement(placements, candidate, exceptId = null) {
  return (placements ?? []).find(
    (item) => item.id !== exceptId && rangesOverlap(item, candidate),
  );
}

export function durationUntilNextStart(placements, startFrame, cutDurationFrames) {
  const next = sortPlacements(placements).find(
    (item) => item.startFrame > startFrame,
  );
  const endExclusive = next ? next.startFrame : cutDurationFrames;
  return Math.max(MIN_DURATION_FRAMES, endExclusive - startFrame);
}

export function shrinkOccupantsBeforeFrame(placements, frame) {
  return (placements ?? []).map((item) => {
    if (!isPositiveInt(item.durationFrames)) {
      return { ...item };
    }
    if (item.startFrame < frame && occupiesFrame(item, frame)) {
      return {
        ...item,
        durationFrames: Math.max(MIN_DURATION_FRAMES, frame - item.startFrame),
      };
    }
    return { ...item };
  });
}

export function prepareInsertAtFrame(placements, startFrame, cutDurationFrames) {
  const canonical = withCanonicalDurations(placements, cutDurationFrames);
  const duplicate = canonical.find((item) => item.startFrame === startFrame);
  if (duplicate) {
    return {
      ok: false,
      message: `開始フレーム ${startFrame}f は他の配置と同じです。`,
    };
  }
  const shrunk = shrinkOccupantsBeforeFrame(canonical, startFrame);
  const durationFrames = durationUntilNextStart(
    shrunk,
    startFrame,
    cutDurationFrames,
  );
  const candidate = { startFrame, durationFrames };
  if (startFrame < 0 || startFrame >= cutDurationFrames) {
    return {
      ok: false,
      message: `開始フレームは総尺（${cutDurationFrames}f）未満にしてください。`,
    };
  }
  const overlap = findOverlappingPlacement(shrunk, candidate);
  if (overlap) {
    return {
      ok: false,
      message: "他の配置とフレームが重なっています。",
    };
  }
  return { ok: true, placements: shrunk, durationFrames };
}

export function movePlacement(placement, nextStart, cutDurationFrames) {
  const durationFrames = isPositiveInt(placement.durationFrames)
    ? placement.durationFrames
    : MIN_DURATION_FRAMES;
  const maxStart = Math.max(0, cutDurationFrames - durationFrames);
  const startFrame = Math.min(Math.max(0, nextStart), maxStart);
  return {
    ...placement,
    startFrame,
    durationFrames,
  };
}

export function resizePlacementEnd(placement, nextExclusiveEnd, cutDurationFrames) {
  const startFrame = placement.startFrame;
  const maxEnd = cutDurationFrames;
  const minEnd = startFrame + MIN_DURATION_FRAMES;
  const endExclusive = Math.min(
    Math.max(minEnd, nextExclusiveEnd),
    maxEnd,
  );
  return {
    ...placement,
    startFrame,
    durationFrames: endExclusive - startFrame,
  };
}

export function resizePlacementStart(placement, nextStart, cutDurationFrames) {
  const endExclusive = endFrame(placement);
  const minStart = 0;
  const maxStart = endExclusive - MIN_DURATION_FRAMES;
  const startFrame = Math.min(Math.max(minStart, nextStart), maxStart);
  if (startFrame + MIN_DURATION_FRAMES > cutDurationFrames) {
    return clampPlacementToCut(
      { ...placement, startFrame, durationFrames: MIN_DURATION_FRAMES },
      cutDurationFrames,
    );
  }
  return {
    ...placement,
    startFrame,
    durationFrames: endExclusive - startFrame,
  };
}

export function validateTiming(placement, cutDurationFrames) {
  if (!Number.isInteger(placement?.startFrame)) {
    return { ok: false, message: "開始フレームは整数で入力してください。" };
  }
  if (placement.startFrame < 0) {
    return { ok: false, message: "開始フレームは 0 以上にしてください。" };
  }
  if (!isPositiveInt(cutDurationFrames)) {
    return { ok: false, message: "総尺が不正です。" };
  }
  if (placement.startFrame >= cutDurationFrames) {
    return {
      ok: false,
      message: `開始フレームは総尺（${cutDurationFrames}f）未満にしてください。`,
    };
  }
  if (!isPositiveInt(placement.durationFrames)) {
    return { ok: false, message: "尺は 1 フレーム以上にしてください。" };
  }
  if (endFrame(placement) > cutDurationFrames) {
    return {
      ok: false,
      message: `終了は総尺（${cutDurationFrames}f）以内にしてください。`,
    };
  }
  return { ok: true };
}

export function resolvePlacementAtFrame(placements, frame) {
  if (!Number.isInteger(frame)) {
    return null;
  }
  const occupying = sortPlacements(placements).filter((item) =>
    occupiesFrame(item, frame),
  );
  if (occupying.length === 0) {
    return null;
  }
  return occupying[occupying.length - 1];
}

export function resolvePanelAtFrame(cut, timeline, frame) {
  if (!cut || !Number.isInteger(frame) || frame < 0 || frame >= cut.durationFrames) {
    return null;
  }
  const placements = withCanonicalDurations(
    timeline?.placements ?? [],
    cut.durationFrames,
  );
  const placement = resolvePlacementAtFrame(placements, frame);
  if (!placement) {
    return null;
  }
  return {
    placementId: hasPlacementId(placement.id) ? placement.id : null,
    panelId: placement.panelId,
    startFrame: placement.startFrame,
    durationFrames: placement.durationFrames,
    endFrame: endFrame(placement),
    lastFrame: lastFrameOf(placement),
  };
}

export function deriveTimedRanges(cut, timeline) {
  if (!cut) {
    return [];
  }
  const placements = withCanonicalDurations(
    timeline?.placements ?? [],
    cut.durationFrames,
  );
  return placements.map((placement) => {
    const endExclusive = endFrame(placement);
    return {
      id: placement.id,
      panelId: placement.panelId,
      startFrame: placement.startFrame,
      durationFrames: placement.durationFrames,
      endExclusive,
      lastFrame: endExclusive - 1,
    };
  });
}

export function rulerTickStep(durationFrames, widthPx) {
  const duration = isPositiveInt(durationFrames) ? durationFrames : 1;
  const width = Number.isFinite(widthPx) && widthPx > 0 ? widthPx : 480;
  const minPx = 56;
  const candidates = [1, 2, 6, 12, 24, 48, 96, 192, 384, 768];
  const framePx = width / duration;
  for (const step of candidates) {
    if (step * framePx >= minPx) {
      return step;
    }
  }
  return candidates[candidates.length - 1];
}

export function rulerTicks(durationFrames, widthPx) {
  const duration = isPositiveInt(durationFrames) ? durationFrames : 1;
  const step = rulerTickStep(duration, widthPx);
  const ticks = [];
  for (let frame = 0; frame < duration; frame += step) {
    ticks.push(frame);
  }
  if (ticks[ticks.length - 1] !== duration) {
    ticks.push(duration);
  }
  return ticks;
}
