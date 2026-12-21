import { orderCutsForPlayback } from "./cut-order.js";
import { buildTimesheetModel } from "./timesheet-model.js?v=p8-0&cr721=1&cr745=1";

export const TIMESHEET_CUT_STATUS_OK = "✓";
export const TIMESHEET_CUT_STATUS_REVIEW = "要確認";

export function timesheetModelForCut(
  cutId,
  {
    getCutById,
    getTimelineByCutId,
    listMotionsByCutId,
    episodeNumber = "",
    title = "",
  } = {},
) {
  if (!cutId) {
    return { ok: false, message: "Cutを選んでください。", cutId: null };
  }
  const cut = getCutById?.(cutId) ?? null;
  if (!cut) {
    return { ok: false, message: "Cutが見つかりません。", cutId };
  }
  const model = buildTimesheetModel({
    cut,
    timeline: getTimelineByCutId?.(cut.id),
    motions: listMotionsByCutId?.(cut.id) ?? [],
    episodeNumber,
    title,
  });
  return {
    ...model,
    cutId: cut.id,
    cutNumber: cut.cutNumber,
  };
}

export function resolveTimesheetCutId({
  timesheetCutId = null,
  selectedCutId = null,
  cuts = [],
} = {}) {
  const ordered = orderCutsForPlayback(cuts);
  const ids = new Set(ordered.map((cut) => cut.id));
  if (selectedCutId && ids.has(selectedCutId)) {
    return selectedCutId;
  }
  if (timesheetCutId && ids.has(timesheetCutId)) {
    return timesheetCutId;
  }
  return ordered[0]?.id ?? null;
}

// One user Cut change is one revision. selectedCutId + timesheetCutId are
// the same operation; increment only when Timesheet identity actually moves
// and the bridge has not already incremented.
export function planTimesheetWorkspaceCutSync({
  selectedCutId = null,
  timesheetCutId = null,
  nextCutId = null,
  hasCut = () => false,
  revisionAlreadyUpdated = false,
} = {}) {
  if (!nextCutId || !hasCut(nextCutId)) {
    return {
      ok: false,
      nextCutId: null,
      setTimesheet: false,
      setWorkspace: false,
      incrementRevision: false,
    };
  }
  const setTimesheet = timesheetCutId !== nextCutId;
  const setWorkspace = selectedCutId !== nextCutId;
  return {
    ok: setTimesheet || setWorkspace,
    nextCutId,
    setTimesheet,
    setWorkspace,
    incrementRevision: setTimesheet && !revisionAlreadyUpdated,
  };
}

export function timesheetCutIndex(cuts, cutId) {
  const ordered = orderCutsForPlayback(cuts);
  return {
    ordered,
    index: ordered.findIndex((cut) => cut.id === cutId),
    total: ordered.length,
  };
}

export function timesheetCutNavState(cuts, cutId) {
  const { index, total } = timesheetCutIndex(cuts, cutId);
  return {
    cutId: index >= 0 ? cutId : null,
    index,
    total,
    prevDisabled: index <= 0,
    nextDisabled: index < 0 || index >= total - 1,
  };
}

export function stepTimesheetCutId(cuts, cutId, delta) {
  const { ordered, index } = timesheetCutIndex(cuts, cutId);
  if (ordered.length === 0) {
    return {
      cutId: null,
      index: -1,
      total: 0,
      prevDisabled: true,
      nextDisabled: true,
    };
  }
  const from = index >= 0 ? index : 0;
  const next = Math.min(Math.max(0, from + Number(delta) || 0), ordered.length - 1);
  return timesheetCutNavState(ordered, ordered[next].id);
}

export function timesheetCutSelectOptions(cuts) {
  return orderCutsForPlayback(cuts).map((cut) => ({
    id: cut.id,
    label: `CUT ${cut.cutNumber}`,
  }));
}

export function timesheetCutStatusLabel(modelOk) {
  return modelOk ? TIMESHEET_CUT_STATUS_OK : TIMESHEET_CUT_STATUS_REVIEW;
}
