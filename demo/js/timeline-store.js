import {
  fitPlacementsToCutDuration,
  comparePlacements as compareTimingPlacements,
  deriveTimedRanges,
  findOverlappingPlacement,
  parseDurationFramesInput,
  prepareInsertAtFrame,
  sortPlacements as sortTimedPlacements,
  validateTiming,
  withCanonicalDurations,
} from "./timeline-timing.js?v=fw-1";
import { asciiDigits } from "./ascii-digits.js?v=fw-1";

export { parseDurationFramesInput };

let placementSerial = 0;

export function createPlacementId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  placementSerial += 1;
  return `placement-${placementSerial}`;
}

function hasPlacementId(id) {
  return typeof id === "string" && id.length > 0;
}

function clonePlacement(placement) {
  const cloned = {
    id: hasPlacementId(placement?.id) ? placement.id : createPlacementId(),
    panelId: placement.panelId,
    startFrame: placement.startFrame,
  };
  if (Number.isInteger(placement?.durationFrames) && placement.durationFrames >= 1) {
    cloned.durationFrames = placement.durationFrames;
  }
  return cloned;
}

function cloneTimeline(timeline) {
  return {
    cutId: timeline.cutId,
    placements: timeline.placements.map(clonePlacement),
  };
}

function comparePlacements(a, b) {
  return compareTimingPlacements(a, b);
}

function sortPlacements(placements) {
  return placements.map(clonePlacement).sort(comparePlacements);
}

function canonicalForCut(cut, placements) {
  return withCanonicalDurations(
    (placements ?? []).map(clonePlacement),
    cut?.durationFrames,
  );
}

export function parseStartFrameInput(raw) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: "開始フレームを入力してください。" };
  }
  if (!/^-?[0-9]+$/.test(trimmed)) {
    return { ok: false, message: "開始フレームは整数で入力してください。" };
  }
  const startFrame = Number(trimmed);
  if (!Number.isInteger(startFrame)) {
    return { ok: false, message: "開始フレームは整数で入力してください。" };
  }
  return { ok: true, startFrame };
}

const EVEN_PLACE_FAIL_MESSAGE = "総尺が短いためPanelを均等配置できません";

export function evenPlacements(durationFrames, panelIds) {
  const count = panelIds.length;
  if (count < 1 || !Number.isInteger(durationFrames) || durationFrames < 1) {
    return { ok: false, message: EVEN_PLACE_FAIL_MESSAGE };
  }
  if (durationFrames < count) {
    return { ok: false, message: EVEN_PLACE_FAIL_MESSAGE };
  }

  const starts = panelIds.map((_, index) =>
    Math.floor((durationFrames * index) / count),
  );
  const placements = panelIds.map((panelId, index) => {
    const startFrame = starts[index];
    const endExclusive =
      index + 1 < count ? starts[index + 1] : durationFrames;
    return {
      id: createPlacementId(),
      panelId,
      startFrame,
      durationFrames: endExclusive - startFrame,
    };
  });
  const used = new Set();
  for (const item of placements) {
    if (
      !Number.isInteger(item.startFrame) ||
      item.startFrame < 0 ||
      item.startFrame >= durationFrames ||
      !Number.isInteger(item.durationFrames) ||
      item.durationFrames < 1 ||
      item.startFrame + item.durationFrames > durationFrames ||
      used.has(item.startFrame)
    ) {
      return { ok: false, message: EVEN_PLACE_FAIL_MESSAGE };
    }
    used.add(item.startFrame);
  }
  return { ok: true, placements };
}

export function validatePlacement({
  cut,
  timeline,
  panelId,
  startFrame,
  durationFrames,
  exceptPlacementId = null,
}) {
  if (!cut) {
    return { ok: false, message: "Cutが見つかりません。" };
  }
  if (!cut.panelIds.includes(panelId)) {
    return { ok: false, message: "このCutに所属していないPanelです。" };
  }

  const others = canonicalForCut(cut, timeline?.placements ?? []).filter(
    (item) => item.id !== exceptPlacementId,
  );
  let nextDuration = durationFrames;
  if (!Number.isInteger(nextDuration) || nextDuration < 1) {
    const prepared = prepareInsertAtFrame(others, startFrame, cut.durationFrames);
    if (!prepared.ok) {
      return prepared;
    }
    nextDuration = prepared.durationFrames;
  }
  const candidate = {
    id: exceptPlacementId ?? "candidate",
    panelId,
    startFrame,
    durationFrames: nextDuration,
  };
  const timing = validateTiming(candidate, cut.durationFrames);
  if (!timing.ok) {
    return timing;
  }
  const overlap = findOverlappingPlacement(others, candidate, exceptPlacementId);
  if (overlap) {
    return {
      ok: false,
      message: "他の配置とフレームが重なっています。",
    };
  }

  return { ok: true, durationFrames: nextDuration };
}

export function validatePlacements(cut, placements) {
  const normalized = [];
  const seenIds = new Set();
  const canonical = canonicalForCut(cut, placements);
  for (const item of canonical) {
    if (!hasPlacementId(item.id)) {
      return { ok: false, message: "placementにidがありません。" };
    }
    if (seenIds.has(item.id)) {
      return { ok: false, message: "placement idが重複しています。" };
    }
    seenIds.add(item.id);
    const result = validatePlacement({
      cut,
      timeline: { placements: normalized },
      panelId: item.panelId,
      startFrame: item.startFrame,
      durationFrames: item.durationFrames,
      exceptPlacementId: item.id,
    });
    if (!result.ok) {
      return result;
    }
    normalized.push({
      ...item,
      durationFrames: result.durationFrames,
    });
  }
  return { ok: true, placements: sortPlacements(normalized) };
}

export function neighborsAroundFrame(cut, timeline, frame) {
  if (!cut || !Number.isInteger(frame)) {
    return { prev: null, next: null };
  }
  const sorted = sortTimedPlacements(
    canonicalForCut(cut, timeline?.placements ?? []),
  );
  let previous = null;
  let following = null;
  for (const placement of sorted) {
    if (placement.startFrame < frame) {
      previous = placement;
      continue;
    }
    if (placement.startFrame > frame) {
      following = placement;
      break;
    }
  }
  return {
    prev: previous
      ? {
          placementId: previous.id,
          panelId: previous.panelId,
          startFrame: previous.startFrame,
        }
      : null,
    next: following
      ? {
          placementId: following.id,
          panelId: following.panelId,
          startFrame: following.startFrame,
        }
      : null,
  };
}

export function onionNeighbors(cut, timeline, placementId) {
  if (!placementId) {
    return { prev: null, next: null };
  }
  const ranges = deriveRanges(cut, timeline);
  const index = ranges.findIndex((item) => item.id === placementId);
  if (index < 0) {
    return { prev: null, next: null };
  }
  const previous = ranges[index - 1] ?? null;
  const following = ranges[index + 1] ?? null;
  return {
    prev: previous
      ? { placementId: previous.id, panelId: previous.panelId }
      : null,
    next: following
      ? { placementId: following.id, panelId: following.panelId }
      : null,
  };
}

export function deriveRanges(cut, timeline) {
  return deriveTimedRanges(cut, timeline);
}

export function isTimelineComplete(cut, timeline) {
  if (!cut || !timeline) {
    return false;
  }

  const { panelIds, durationFrames } = cut;
  const placements = canonicalForCut(cut, timeline.placements);

  if (placements.length < 1) {
    return false;
  }

  const startFrames = new Set();
  let hasZero = false;

  for (const placement of placements) {
    if (!hasPlacementId(placement.id)) {
      return false;
    }
    if (!panelIds.includes(placement.panelId)) {
      return false;
    }
    const timing = validateTiming(placement, durationFrames);
    if (!timing.ok) {
      return false;
    }
    if (startFrames.has(placement.startFrame)) {
      return false;
    }
    startFrames.add(placement.startFrame);
    if (placement.startFrame === 0) {
      hasZero = true;
    }
  }

  for (let index = 0; index < placements.length; index += 1) {
    const overlap = findOverlappingPlacement(
      placements,
      placements[index],
      placements[index].id,
    );
    if (overlap) {
      return false;
    }
  }

  return hasZero;
}

export function createTimelineStore() {
  const timelines = new Map();

  function getByCutId(cutId) {
    const timeline = timelines.get(cutId);
    return timeline ? cloneTimeline(timeline) : null;
  }

  function ensureTimeline(cutId) {
    const current = timelines.get(cutId);
    if (current) {
      return current;
    }
    const created = { cutId, placements: [] };
    timelines.set(cutId, created);
    return created;
  }

  function create(cutId, placements = []) {
    if (timelines.has(cutId)) {
      return cloneTimeline(timelines.get(cutId));
    }
    const timeline = {
      cutId,
      placements: sortPlacements(placements),
    };
    timelines.set(cutId, timeline);
    return cloneTimeline(timeline);
  }

  function clear() {
    timelines.clear();
  }

  function removeByCutId(cutId) {
    return timelines.delete(cutId);
  }

  function getPlacementById(cutId, placementId) {
    const current = timelines.get(cutId);
    const found = current?.placements.find((item) => item.id === placementId);
    return found ? clonePlacement(found) : null;
  }

  function addPlacement(cutId, { id, panelId, startFrame, durationFrames }, cut) {
    const current = ensureTimeline(cutId);
    if (id && current.placements.some((item) => item.id === id)) {
      return { ok: false, message: "placement idが重複しています。" };
    }
    const existing = canonicalForCut(cut, current.placements);
    const prepared = Number.isInteger(durationFrames) && durationFrames >= 1
      ? {
          ok: true,
          placements: existing,
          durationFrames,
        }
      : prepareInsertAtFrame(existing, startFrame, cut?.durationFrames);
    if (!prepared.ok) {
      return prepared;
    }
    const placement = clonePlacement({
      id,
      panelId,
      startFrame,
      durationFrames: prepared.durationFrames,
    });
    const result = validatePlacement({
      cut,
      timeline: { placements: prepared.placements },
      panelId: placement.panelId,
      startFrame: placement.startFrame,
      durationFrames: placement.durationFrames,
      exceptPlacementId: placement.id,
    });
    if (!result.ok) {
      return result;
    }
    placement.durationFrames = result.durationFrames;
    current.placements = sortPlacements([...prepared.placements, placement]);
    timelines.set(cutId, current);
    return {
      ok: true,
      placement: clonePlacement(placement),
      timeline: cloneTimeline(current),
    };
  }

  function updatePlacement(cutId, placementId, patch, cut) {
    const current = timelines.get(cutId);
    if (!current) {
      return { ok: false, message: "Timelineがありません。" };
    }
    const existing = current.placements.find((item) => item.id === placementId);
    if (!existing) {
      return { ok: false, message: "この配置がありません。" };
    }
    const canonical = canonicalForCut(cut, current.placements);
    const currentItem = canonical.find((item) => item.id === placementId);
    const nextPatch =
      patch && typeof patch === "object" && !Array.isArray(patch)
        ? patch
        : { startFrame: patch };
    const next = {
      ...currentItem,
      startFrame:
        nextPatch.startFrame !== undefined
          ? nextPatch.startFrame
          : currentItem.startFrame,
      durationFrames:
        nextPatch.durationFrames !== undefined
          ? nextPatch.durationFrames
          : currentItem.durationFrames,
    };
    const result = validatePlacement({
      cut,
      timeline: { placements: canonical },
      panelId: existing.panelId,
      startFrame: next.startFrame,
      durationFrames: next.durationFrames,
      exceptPlacementId: placementId,
    });
    if (!result.ok) {
      return result;
    }
    current.placements = sortPlacements(
      canonical.map((item) =>
        item.id === placementId
          ? {
              ...item,
              startFrame: next.startFrame,
              durationFrames: result.durationFrames,
            }
          : item,
      ),
    );
    return { ok: true, timeline: cloneTimeline(current) };
  }

  function removePlacement(cutId, placementId) {
    const current = timelines.get(cutId);
    if (!current) {
      return { ok: false, message: "Timelineがありません。" };
    }
    const index = current.placements.findIndex((item) => item.id === placementId);
    if (index === -1) {
      return { ok: false, message: "この配置がありません。" };
    }
    const [removed] = current.placements.splice(index, 1);
    return { ok: true, placement: clonePlacement(removed) };
  }

  function removePlacementsByPanelId(cutId, panelId) {
    const current = timelines.get(cutId);
    if (!current) {
      return [];
    }
    const removed = current.placements.filter((item) => item.panelId === panelId);
    current.placements = current.placements.filter(
      (item) => item.panelId !== panelId,
    );
    return removed.map(clonePlacement);
  }

  function replacePlacements(cutId, placements, cut) {
    const validated = validatePlacements(cut, placements);
    if (!validated.ok) {
      return validated;
    }
    const current = ensureTimeline(cutId);
    current.placements = validated.placements;
    timelines.set(cutId, current);
    return { ok: true, timeline: cloneTimeline(current) };
  }

  function restorePlacements(cutId, placements, cut) {
    const canonical = canonicalForCut(cut, placements);
    const seenIds = new Set();
    const restored = [];
    for (const item of canonical) {
      if (!hasPlacementId(item.id) || seenIds.has(item.id)) {
        return { ok: false, message: "placement idが不正です。" };
      }
      seenIds.add(item.id);
      if (!cut?.panelIds?.includes(item.panelId)) {
        return { ok: false, message: "このCutに所属していないPanelです。" };
      }
      const timing = validateTiming(item, cut.durationFrames);
      if (!timing.ok) {
        return timing;
      }
      restored.push(clonePlacement(item));
    }
    const current = ensureTimeline(cutId);
    current.placements = sortPlacements(restored);
    timelines.set(cutId, current);
    return { ok: true, timeline: cloneTimeline(current) };
  }

  function removePanelFromAll(panelId) {
    for (const timeline of timelines.values()) {
      timeline.placements = timeline.placements.filter(
        (item) => item.panelId !== panelId,
      );
    }
  }

  function listPlacements(cutId) {
    const timeline = timelines.get(cutId);
    if (!timeline) {
      return [];
    }
    return sortPlacements(timeline.placements);
  }

  function isComplete(cut) {
    if (!cut) {
      return false;
    }
    return isTimelineComplete(cut, getByCutId(cut.id));
  }

  function rangesFor(cut) {
    if (!cut) {
      return [];
    }
    return deriveRanges(cut, getByCutId(cut.id));
  }

  function placementsBlockingDuration(cutId, durationFrames) {
    const timeline = timelines.get(cutId);
    if (!timeline) {
      return [];
    }
    return timeline.placements
      .filter((item) => item.startFrame >= durationFrames)
      .map(clonePlacement)
      .sort(comparePlacements);
  }

  function clampToDuration(cutId, durationFrames, cut) {
    const current = timelines.get(cutId);
    if (!current) {
      return { ok: true, timeline: null };
    }
    const snapshot = sortPlacements(current.placements);
    const fitted = fitPlacementsToCutDuration(
      canonicalForCut(cut ?? { durationFrames }, snapshot),
      durationFrames,
    );
    if (!fitted.ok) {
      return fitted;
    }
    const host = cut ?? {
      durationFrames,
      panelIds: fitted.placements.map((item) => item.panelId),
    };
    const validated = validatePlacements(
      {
        ...host,
        durationFrames,
        panelIds: host.panelIds,
      },
      fitted.placements,
    );
    if (!validated.ok) {
      return validated;
    }
    current.placements = validated.placements;
    timelines.set(cutId, current);
    return { ok: true, timeline: cloneTimeline(current) };
  }

  // Includes timelines whose Cut is absent; deletion must not miss orphan references.
  function hasPanelReference(panelId) {
    return [...timelines.values()].some(timeline =>
      timeline.placements.some(placement => placement.panelId === panelId));
  }

  return {
    hasPanelReference,
    getByCutId,
    getPlacementById,
    create,
    clear,
    removeByCutId,
    addPlacement,
    updatePlacement,
    removePlacement,
    removePlacementsByPanelId,
    replacePlacements,
    restorePlacements,
    removePanelFromAll,
    listPlacements,
    isComplete,
    rangesFor,
    placementsBlockingDuration,
    clampToDuration,
  };
}
