/**
 * Planned confirmed-Panel insertion for a NEW Panel.
 *
 * Cut.panelIds is the confirmed order. Timeline placements are timing only.
 * Existing panelIds are never reordered. Onion is derived from the planned
 * insert index in panelIds, not from live Timeline adjacency after open.
 */

export function onionNeighborsAtInsertIndex(panelIds, insertIndex) {
  const ids = Array.isArray(panelIds) ? panelIds : [];
  if (!Number.isInteger(insertIndex)) {
    return {
      insertIndex: ids.length,
      prevPanelId: ids.length ? ids[ids.length - 1] : null,
      nextPanelId: null,
    };
  }
  const at = Math.min(Math.max(0, insertIndex), ids.length);
  return {
    insertIndex: at,
    prevPanelId: at > 0 ? ids[at - 1] ?? null : null,
    nextPanelId: at < ids.length ? ids[at] ?? null : null,
  };
}

export function appendCreateInsertPlan(panelIds) {
  const ids = Array.isArray(panelIds) ? panelIds : [];
  return onionNeighborsAtInsertIndex(ids, ids.length);
}

export function appendCreateOnionPrevId(panelIds) {
  return appendCreateInsertPlan(panelIds).prevPanelId;
}

function sortPlacementsByStart(placements) {
  return (Array.isArray(placements) ? placements : [])
    .filter((item) => item && Number.isInteger(item.startFrame))
    .slice()
    .sort((left, right) => left.startFrame - right.startFrame);
}

/**
 * Timeline click frame → planned Cut.panelIds insert index.
 *
 * prev = last placement with startFrame < clickFrame
 * next = first placement with startFrame > clickFrame
 *
 * If prev.panelId is a confirmed member, insert immediately after it.
 * Else if next.panelId is a confirmed member, insert immediately before it.
 * Else append.
 *
 * This locates NEW in confirmed order from time, without rewriting
 * existing panelIds or Timeline.
 */
export function plannedInsertFromTimelineClick(panelIds, placements, clickFrame) {
  const ids = Array.isArray(panelIds) ? panelIds : [];
  if (!Number.isInteger(clickFrame)) {
    return onionNeighborsAtInsertIndex(ids, ids.length);
  }
  const sorted = sortPlacementsByStart(placements);
  let prev = null;
  let next = null;
  for (const placement of sorted) {
    if (placement.startFrame < clickFrame) {
      prev = placement;
      continue;
    }
    if (placement.startFrame > clickFrame) {
      next = placement;
      break;
    }
  }
  const prevIndex = prev?.panelId ? ids.indexOf(prev.panelId) : -1;
  const nextIndex = next?.panelId ? ids.indexOf(next.panelId) : -1;
  let insertIndex = ids.length;
  if (prevIndex >= 0) {
    insertIndex = prevIndex + 1;
  } else if (nextIndex >= 0) {
    insertIndex = nextIndex;
  }
  return onionNeighborsAtInsertIndex(ids, insertIndex);
}

/**
 * Commit-time insert index from editor-open identity anchors.
 * Prefer prevPanelId, then nextPanelId, then the snapped index, then append.
 */
export function resolveInsertIndexFromAnchors(
  panelIds,
  { prevPanelId = null, nextPanelId = null, insertIndex = null } = {},
) {
  const ids = Array.isArray(panelIds) ? panelIds : [];
  if (prevPanelId && ids.includes(prevPanelId)) {
    return ids.lastIndexOf(prevPanelId) + 1;
  }
  if (nextPanelId && ids.includes(nextPanelId)) {
    return ids.indexOf(nextPanelId);
  }
  if (Number.isInteger(insertIndex)) {
    return Math.min(Math.max(0, insertIndex), ids.length);
  }
  return ids.length;
}

export function isTimelinePlacementDeleteKey(event) {
  return event?.key === "Delete" || event?.key === "Backspace";
}
