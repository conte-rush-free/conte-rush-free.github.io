/**
 * 150.349 research plan.
 * Shared-format panels, starts, and row ranges do not read old frames.
 * A panel stays undetermined until a separate eligibility result says otherwise.
 * Panel existence alone is not eligibility.
 */

export function shapeGateReport(mark, parameters) {
  if (!mark || !parameters) return { shaped: false, failed: ["no-mark"] };
  const checks = [
    ["minWidth", mark.width >= parameters.markMinWidth],
    ["maxWidth", mark.width <= parameters.markMaxWidth],
    ["minHeight", mark.height >= parameters.markMinHeight],
    ["maxHeight", mark.height <= parameters.markMaxHeight],
    ["maxTop", mark.fromTop <= parameters.markMaxTop],
    ["minDark", mark.darkCount >= parameters.markMinDark],
  ];
  return {
    shaped: checks.every(([, ok]) => ok),
    failed: checks.filter(([, ok]) => !ok).map(([name]) => name),
  };
}

export function adoptStarts({ baselineStarts = [], fallbackStarts = [] } = {}) {
  const adopted = [...baselineStarts];
  const added = [];
  for (const start of fallbackStarts) {
    const occupied = adopted.some((existing) => (
      existing.key === start.key
      || (
        Number(existing.pageNumber) === Number(start.pageNumber)
        && Number.isFinite(existing.top)
        && existing.top >= start.top
        && existing.top < start.bottom
      )
    ));
    if (occupied) continue;
    adopted.push(start);
    added.push(start);
  }
  const removed = baselineStarts.filter((start) => !adopted.some((item) => item.key === start.key));
  return { adopted, added, removed };
}

function ordered(starts) {
  return [...starts].sort((left, right) => (
    Number(left.pageNumber) - Number(right.pageNumber)
    || Number(left.top) - Number(right.top)
    || String(left.key).localeCompare(String(right.key))
  ));
}

export function rangeOwner(panel, starts) {
  const list = ordered(starts);
  const inside = list.filter((start) => (
    Number(start.pageNumber) === Number(panel.pageNumber)
    && start.top >= panel.y
    && start.top < panel.y + panel.height
  ));
  if (inside.length) return inside[0];
  let previous = null;
  for (const start of list) {
    const later = Number(start.pageNumber) > Number(panel.pageNumber)
      || (Number(start.pageNumber) === Number(panel.pageNumber) && start.top > panel.y);
    if (later) break;
    previous = start;
  }
  return previous;
}

/**
 * eligibility is an external result: "register", "exclude", or "undetermined".
 * Missing eligibility stays undetermined. Old-frame fields are not read.
 */
export function registrationPlan({ panels = [], starts = [], eligibility = [] } = {}) {
  const decision = new Map(eligibility.map((row) => [row.id, row.state]));
  const list = ordered(starts);
  const panelPlans = panels.map((panel) => {
    const owner = rangeOwner(panel, list);
    const state = decision.get(panel.id) ?? "undetermined";
    const allowed = state === "register" || state === "exclude" || state === "undetermined";
    const eligibilityState = allowed ? state : "undetermined";
    return {
      id: panel.id,
      pageNumber: panel.pageNumber,
      userPosition: panel.userPosition ?? null,
      rangeOwnerKey: owner?.key ?? null,
      rangeOwnerPosition: owner?.userPosition ?? null,
      eligibility: eligibilityState,
      assigned: eligibilityState === "register" && Boolean(owner),
      held: eligibilityState !== "register",
    };
  });
  const cuts = list.map((start, index) => {
    const next = list[index + 1] ?? null;
    const inRange = panelPlans.filter((panel) => panel.rangeOwnerKey === start.key);
    const assigned = inRange.filter((panel) => panel.assigned);
    return {
      startKey: start.key,
      userPosition: start.userPosition ?? null,
      pageNumber: start.pageNumber,
      top: start.top,
      nextKey: next?.key ?? null,
      startKept: true,
      rangeKept: true,
      confirmedRange: true,
      assignedCount: assigned.length,
      undeterminedCount: inRange.filter((panel) => panel.eligibility === "undetermined").length,
      excludedCount: inRange.filter((panel) => panel.eligibility === "exclude").length,
      productCutOpened: false,
      heldBecauseEligibilityOpen: assigned.length === 0,
    };
  });
  return {
    panelPlans,
    cuts,
    assignedPanels: panelPlans.filter((panel) => panel.assigned).length,
    undeterminedPanels: panelPlans.filter((panel) => panel.eligibility === "undetermined").length,
    excludedPanels: panelPlans.filter((panel) => panel.eligibility === "exclude").length,
    productCuts: 0,
  };
}
