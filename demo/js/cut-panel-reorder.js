/**
 * Confirmed Panel order is Cut.panelIds only.
 * Reorder never writes Timeline, Motion, media, or Panel identity.
 */

export const CONFIRMED_PANEL_MOVE_EARLIER = -1;
export const CONFIRMED_PANEL_MOVE_LATER = 1;

function isMoveDelta(delta) {
  return delta === CONFIRMED_PANEL_MOVE_EARLIER || delta === CONFIRMED_PANEL_MOVE_LATER;
}

export function canMoveConfirmedPanel(panelIds, panelId, delta) {
  return moveConfirmedPanelIds(panelIds, panelId, delta) !== null;
}

export function moveConfirmedPanelIds(panelIds, panelId, delta) {
  if (!Array.isArray(panelIds) || !panelId || !isMoveDelta(delta)) {
    return null;
  }
  const from = panelIds.indexOf(panelId);
  if (from < 0) {
    return null;
  }
  const to = from + delta;
  if (to < 0 || to >= panelIds.length) {
    return null;
  }
  const next = panelIds.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function isNoOpConfirmedPanelInsert(fromIndex, insertIndex) {
  return insertIndex === fromIndex || insertIndex === fromIndex + 1;
}

export function moveConfirmedPanelToInsertIndex(panelIds, panelId, insertIndex) {
  if (!Array.isArray(panelIds) || !panelId || !Number.isInteger(insertIndex)) {
    return null;
  }
  if (insertIndex < 0 || insertIndex > panelIds.length) {
    return null;
  }
  const from = panelIds.indexOf(panelId);
  if (from < 0) {
    return null;
  }
  if (isNoOpConfirmedPanelInsert(from, insertIndex)) {
    return null;
  }
  const next = panelIds.slice();
  const [moved] = next.splice(from, 1);
  const to = insertIndex > from ? insertIndex - 1 : insertIndex;
  next.splice(to, 0, moved);
  return next;
}

function samePanelIds(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

export function applyConfirmedPanelReorder({
  cutStore,
  cutId,
  panelId,
  delta,
  insertIndex,
  selectedCutId,
} = {}) {
  if (!cutStore || !cutId || !panelId || selectedCutId !== cutId) {
    return { ok: false, reason: "wrong-cut" };
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return { ok: false, reason: "missing-cut" };
  }
  if (!Array.isArray(cut.panelIds) || !cut.panelIds.includes(panelId)) {
    return { ok: false, reason: "non-member" };
  }
  const previous = cut.panelIds.slice();
  const next = Number.isInteger(insertIndex)
    ? moveConfirmedPanelToInsertIndex(previous, panelId, insertIndex)
    : moveConfirmedPanelIds(previous, panelId, delta);
  if (!next) {
    return {
      ok: false,
      reason: Number.isInteger(insertIndex) &&
        isNoOpConfirmedPanelInsert(previous.indexOf(panelId), insertIndex)
        ? "no-op"
        : "invalid-move",
    };
  }
  if (samePanelIds(previous, next)) {
    return { ok: false, reason: "no-op" };
  }
  const updated = cutStore.update(cutId, { panelIds: next });
  if (!updated) {
    return { ok: false, reason: "update-failed" };
  }
  return { ok: true, previous, next, cut: updated };
}

export function commitConfirmedPanelReorder({
  cutStore,
  cutId,
  panelId,
  delta,
  insertIndex,
  selectedCutId,
  history,
  onChange,
} = {}) {
  const result = applyConfirmedPanelReorder({
    cutStore,
    cutId,
    panelId,
    delta,
    insertIndex,
    selectedCutId,
  });
  if (!result.ok) {
    return result;
  }
  history?.push({
    label: "確定Panelを並べ替え",
    undo() {
      if (!cutStore.getById(cutId)) {
        return;
      }
      cutStore.update(cutId, { panelIds: result.previous });
      onChange?.({
        cutId,
        panelId,
        panelIds: result.previous,
        direction: "undo",
      });
    },
    redo() {
      if (!cutStore.getById(cutId)) {
        return;
      }
      cutStore.update(cutId, { panelIds: result.next });
      onChange?.({
        cutId,
        panelId,
        panelIds: result.next,
        direction: "redo",
      });
    },
  });
  onChange?.({
    cutId,
    panelId,
    panelIds: result.next,
    direction: "commit",
  });
  return result;
}
