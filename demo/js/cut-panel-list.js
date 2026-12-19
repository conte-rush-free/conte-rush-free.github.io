/**
 * View model for the Cut-side confirmed Panel list.
 * Derived only from Cut.panelIds + panelStore. No new ownership.
 */

export function cutPanelListItems(panelIds, getPanelById) {
  return (panelIds ?? []).map((panelId) => {
    const panel = getPanelById?.(panelId) ?? null;
    return {
      panelId,
      panel,
      missing: !panel,
    };
  });
}

export function cutPanelListForCut(cut, getPanelById) {
  if (!cut) {
    return [];
  }
  return cutPanelListItems(cut.panelIds, getPanelById);
}

export function isCutMemberUnplaced(cut, panelId, placements) {
  if (!cut || !panelId || !cut.panelIds?.includes(panelId)) {
    return false;
  }
  return !(placements ?? []).some((item) => item.panelId === panelId);
}
