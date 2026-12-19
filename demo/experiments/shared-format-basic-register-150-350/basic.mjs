/**
 * 150.350 research registration.
 * A shared-format panel belongs to the one adopted cut whose row range
 * contains it. Old frames are not read. Drawing, strike, and BANK are not consulted.
 */

function ordered(starts) {
  return [...starts].sort((left, right) => (
    Number(left.pageNumber) - Number(right.pageNumber)
    || Number(left.top) - Number(right.top)
    || String(left.key).localeCompare(String(right.key))
  ));
}

export function basicRegistration({ panels = [], starts = [] } = {}) {
  const list = ordered(starts);
  const seen = new Set();
  const conflicts = [];
  const panelPlans = [];
  for (const panel of panels) {
    if (seen.has(panel.id)) {
      conflicts.push(panel.id);
      continue;
    }
    seen.add(panel.id);
    const inside = list.filter((start) => (
      Number(start.pageNumber) === Number(panel.pageNumber)
      && start.top >= panel.y
      && start.top < panel.y + panel.height
    ));
    let owner = inside[0] ?? null;
    if (!owner) {
      for (const start of list) {
        const later = Number(start.pageNumber) > Number(panel.pageNumber)
          || (Number(start.pageNumber) === Number(panel.pageNumber) && start.top > panel.y);
        if (later) break;
        owner = start;
      }
    }
    const sameSlotKeys = inside.map((start) => start.key);
    panelPlans.push({
      id: panel.id,
      pageNumber: panel.pageNumber,
      userPosition: panel.userPosition ?? null,
      y: panel.y,
      cutKey: owner?.key ?? null,
      cutPosition: owner?.userPosition ?? null,
      assigned: Boolean(owner),
      held: !owner,
      reason: owner ? "inside-adopted-cut-range" : "before-first-adopted-start",
      sameSlotStartKeys: sameSlotKeys,
    });
  }
  const cuts = list.map((start, index) => {
    const next = list[index + 1] ?? null;
    const owned = panelPlans.filter((panel) => panel.cutKey === start.key);
    return {
      startKey: start.key,
      userPosition: start.userPosition ?? null,
      pageNumber: start.pageNumber,
      top: start.top,
      nextKey: next?.key ?? null,
      rangeKept: true,
      panelIds: owned.map((panel) => panel.id),
      panelCount: owned.length,
    };
  });
  const assigned = panelPlans.filter((panel) => panel.assigned);
  const pdfOrder = assigned.every((panel, index) => {
    const previous = assigned[index - 1];
    if (!previous) return true;
    return Number(previous.pageNumber) < Number(panel.pageNumber)
      || (Number(previous.pageNumber) === Number(panel.pageNumber) && previous.y <= panel.y);
  }) && cuts.every((cut, index) => {
    const previous = cuts[index - 1];
    if (!previous) return true;
    return Number(previous.pageNumber) < Number(cut.pageNumber)
      || (Number(previous.pageNumber) === Number(cut.pageNumber) && previous.top <= cut.top);
  });
  return {
    panelPlans,
    cuts,
    provisionalPanels: panelPlans.length,
    adoptedStarts: cuts.length,
    cutRanges: cuts.length,
    assignedPanels: assigned.length,
    unassignedPanels: panelPlans.filter((panel) => panel.held).length,
    duplicatePanels: conflicts.length,
    conflicts: conflicts.length,
    pdfOrder,
    cutsWithoutPanel: cuts.filter((cut) => cut.panelCount === 0).length,
  };
}
