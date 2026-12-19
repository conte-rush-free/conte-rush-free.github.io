/**
 * Append a newly created media Panel to a captured Cut.
 *
 * Rollback path:
 * 1. If add/attach/append throws or append is rejected, the new Panel is discarded.
 * 2. If the new Panel was already appended to the captured Cut, un-append it first.
 * 3. Then remove the new Panel from the store.
 * 4. Never delete a Panel owned by a different Cut.
 * 5. Never delete a pre-existing Panel that already belonged to the captured Cut.
 * 6. Callers must not dirty / persist on this rollback path.
 */

export function rollbackNewCutMediaPanel({
  panelId,
  targetCutId,
  findOwnerCutId,
  removeFromCut,
  removePanel,
} = {}) {
  if (!panelId) {
    return;
  }
  const ownerId = findOwnerCutId?.(panelId) ?? null;
  if (ownerId && ownerId !== targetCutId) {
    return;
  }
  if (ownerId === targetCutId) {
    removeFromCut?.(targetCutId, panelId);
  }
  if (findOwnerCutId?.(panelId)) {
    return;
  }
  removePanel?.(panelId);
}

export function commitMediaPanelToCut({
  targetCutId,
  getCut,
  addPanel,
  attachMedia,
  appendPanel,
  findOwnerCutId,
  removeFromCut,
  removePanel,
} = {}) {
  const cut = getCut?.(targetCutId) ?? null;
  if (!cut) {
    return {
      ok: false,
      message: "対象のCutがありません。",
      panel: null,
    };
  }
  let panel = null;
  try {
    panel = addPanel?.();
    if (!panel?.id) {
      throw new Error("Panelを作れませんでした。");
    }
    attachMedia?.(panel.id);
    const appended = appendPanel?.(targetCutId, panel.id);
    if (appended === false) {
      throw new Error("Cutに追加できませんでした。");
    }
    const after = getCut?.(targetCutId) ?? null;
    if (!after?.panelIds?.includes(panel.id)) {
      throw new Error("Cutに追加できませんでした。");
    }
    return { ok: true, panel, cut: after };
  } catch (error) {
    if (panel?.id) {
      rollbackNewCutMediaPanel({
        panelId: panel.id,
        targetCutId,
        findOwnerCutId,
        removeFromCut,
        removePanel,
      });
    }
    return {
      ok: false,
      message: error?.message || String(error),
      panel: null,
    };
  }
}
