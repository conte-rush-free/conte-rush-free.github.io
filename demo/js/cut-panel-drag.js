/**
 * Pointer-session helper for confirmed Panel drag.
 * Payload is Panel identity only. Destination decides the operation:
 * list drop reorders Cut.panelIds; Timeline drop adds a placement.
 */

import { occupiesFrame } from "./timeline-timing.js?v=fw-1";
import { moveConfirmedPanelToInsertIndex } from "./cut-panel-reorder.js";

export const CONFIRMED_PANEL_DRAG_KIND = "confirmed-panel";
export const CONFIRMED_PANEL_DROP_LIST = "list";
export const CONFIRMED_PANEL_DROP_TIMELINE = "timeline";
export const CONFIRMED_PANEL_DROP_NONE = "none";
export const CONFIRMED_PANEL_DRAG_SOURCE_SELECTOR =
  ".cut-member-drag, .cut-member-thumb";
export const CONFIRMED_PANEL_DRAG_THRESHOLD_PX = 6;
export const CONFIRMED_PANEL_DRAG_GHOST_OFFSET_X = 12;
export const CONFIRMED_PANEL_DRAG_GHOST_OFFSET_Y = 8;

export function createConfirmedPanelDragPayload({ cutId, panelId } = {}) {
  return {
    kind: CONFIRMED_PANEL_DRAG_KIND,
    cutId: cutId ?? null,
    panelId: panelId ?? null,
  };
}

export function isConfirmedPanelDragSource(el) {
  return Boolean(el?.closest?.(CONFIRMED_PANEL_DRAG_SOURCE_SELECTOR));
}

export function hasConfirmedPanelDragMoved(
  fromX,
  fromY,
  clientX,
  clientY,
  threshold = CONFIRMED_PANEL_DRAG_THRESHOLD_PX,
) {
  if (
    !Number.isFinite(fromX) ||
    !Number.isFinite(fromY) ||
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    !Number.isFinite(threshold)
  ) {
    return false;
  }
  const dx = clientX - fromX;
  const dy = clientY - fromY;
  return dx * dx + dy * dy >= threshold * threshold;
}

export function applyConfirmedPanelDragGhostPosition(
  styleTarget,
  clientX,
  clientY,
  offsetX = CONFIRMED_PANEL_DRAG_GHOST_OFFSET_X,
  offsetY = CONFIRMED_PANEL_DRAG_GHOST_OFFSET_Y,
) {
  if (!styleTarget || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return null;
  }
  const left = clientX + offsetX;
  const top = clientY + offsetY;
  styleTarget.left = `${left}px`;
  styleTarget.top = `${top}px`;
  return { left, top };
}

export function insertIndexFromRowCenters(centers, pointerY) {
  if (!Array.isArray(centers) || centers.length === 0 || !Number.isFinite(pointerY)) {
    return 0;
  }
  for (let index = 0; index < centers.length; index += 1) {
    if (pointerY < centers[index]) {
      return index;
    }
  }
  return centers.length;
}

export const CONFIRMED_PANEL_DROP_LIST_SELECTOR = ".cut-members, .cut-member";
export const CONFIRMED_PANEL_DROP_TIMELINE_SELECTOR = [
  "[data-role='track']",
  "[data-role='scroll']",
  ".cut-timeline-ruler",
  ".cut-timeline-marker",
  ".cut-timeline-ranges",
].join(", ");

export function pointInClientRect(clientX, clientY, rect) {
  if (!rect || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return false;
  }
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

function isIgnoredHit(node, ignoreEl) {
  if (!node || !ignoreEl) {
    return false;
  }
  return node === ignoreEl || (typeof ignoreEl.contains === "function" && ignoreEl.contains(node));
}

export function hitElementFromPoint(
  clientX,
  clientY,
  { ignoreEl = null, elementFromPoint, elementsFromPoint } = {},
) {
  let stack = [];
  if (typeof elementsFromPoint === "function") {
    try {
      stack = [...(elementsFromPoint(clientX, clientY) ?? [])];
    } catch {
      stack = [];
    }
  }
  if (stack.length === 0 && typeof elementFromPoint === "function") {
    const one = elementFromPoint(clientX, clientY);
    if (one) {
      stack = [one];
    }
  }
  for (const node of stack) {
    if (!node) {
      continue;
    }
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) {
      continue;
    }
    if (isIgnoredHit(el, ignoreEl)) {
      continue;
    }
    if (
      typeof el.closest === "function" &&
      el.closest(".cut-timeline-drop-preview, .cut-member-drag-ghost")
    ) {
      continue;
    }
    return el;
  }
  return null;
}

export function resolveConfirmedPanelDropDestination(
  clientX,
  clientY,
  {
    hitEl = null,
    ignoreEl = null,
    listRect = null,
    timelineRect = null,
    trackRect = null,
  } = {},
) {
  const hit =
    hitEl && isIgnoredHit(hitEl, ignoreEl)
      ? null
      : hitEl;
  if (hit && typeof hit.closest === "function") {
    if (hit.closest(CONFIRMED_PANEL_DROP_LIST_SELECTOR)) {
      return CONFIRMED_PANEL_DROP_LIST;
    }
    if (hit.closest(CONFIRMED_PANEL_DROP_TIMELINE_SELECTOR)) {
      return CONFIRMED_PANEL_DROP_TIMELINE;
    }
  }
  if (pointInClientRect(clientX, clientY, listRect)) {
    return CONFIRMED_PANEL_DROP_LIST;
  }
  if (pointInClientRect(clientX, clientY, timelineRect || trackRect)) {
    return CONFIRMED_PANEL_DROP_TIMELINE;
  }
  return CONFIRMED_PANEL_DROP_NONE;
}

export function isConfirmedPanelTimelineFrameOccupied(placements, frame) {
  return (placements ?? []).some((item) => occupiesFrame(item, frame));
}

export function createConfirmedPanelDragSession({
  cutId,
  panelId,
  fromIndex,
  panelIds,
} = {}) {
  const ids = Array.isArray(panelIds) ? panelIds.slice() : [];
  return {
    payload: createConfirmedPanelDragPayload({ cutId, panelId }),
    cutId: cutId ?? null,
    panelId: panelId ?? null,
    fromIndex,
    panelIds: ids,
    insertIndex: fromIndex,
  };
}

export function resolveConfirmedPanelDrag(
  session,
  { insertIndex = session?.insertIndex, selectedCutId } = {},
) {
  if (!session) {
    return { ok: false, reason: "no-session" };
  }
  if (selectedCutId !== undefined && selectedCutId !== session.cutId) {
    return { ok: false, reason: "cut-changed" };
  }
  if (
    !session.panelId ||
    session.panelIds.indexOf(session.panelId) !== session.fromIndex
  ) {
    return { ok: false, reason: "source-invalid" };
  }
  const next = moveConfirmedPanelToInsertIndex(
    session.panelIds,
    session.panelId,
    insertIndex,
  );
  if (!next) {
    return { ok: false, reason: "no-op" };
  }
  return {
    ok: true,
    cutId: session.cutId,
    panelId: session.panelId,
    insertIndex,
    next,
    payload: session.payload,
  };
}

export function resolveConfirmedPanelTimelineDrop(
  session,
  { selectedCutId, startFrame, occupied = false } = {},
) {
  if (!session) {
    return { ok: false, reason: "no-session" };
  }
  if (selectedCutId !== undefined && selectedCutId !== session.cutId) {
    return { ok: false, reason: "cut-changed" };
  }
  if (
    !session.panelId ||
    session.panelIds.indexOf(session.panelId) !== session.fromIndex
  ) {
    return { ok: false, reason: "source-invalid" };
  }
  if (!Number.isInteger(startFrame)) {
    return { ok: false, reason: "no-frame" };
  }
  if (occupied) {
    return { ok: false, reason: "occupied" };
  }
  return {
    ok: true,
    cutId: session.cutId,
    panelId: session.panelId,
    startFrame,
    payload: session.payload,
  };
}

export function createConfirmedPanelDragController() {
  let session = null;

  return {
    start(init) {
      session = createConfirmedPanelDragSession(init);
      return session;
    },
    pointerMove(centers, pointerY) {
      if (!session) {
        return null;
      }
      session.insertIndex = insertIndexFromRowCenters(centers, pointerY);
      return session.insertIndex;
    },
    pointerUp(options) {
      const current = session;
      session = null;
      return resolveConfirmedPanelDrag(current, options);
    },
    pointerCancel() {
      session = null;
      return { ok: false, reason: "cancelled" };
    },
    escape() {
      session = null;
      return { ok: false, reason: "cancelled" };
    },
    cutChanged() {
      session = null;
      return { ok: false, reason: "cut-changed" };
    },
    isActive() {
      return session !== null;
    },
    peek() {
      return session;
    },
  };
}
