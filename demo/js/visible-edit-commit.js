export function createVisibleProductionCommit({
  commitTimesheetFields,
  commitCutDetail,
  commitTimelineNumeric,
  commitTimelineDrag,
  commitMotionInputs,
  commitMotionDrag,
  finalizeTimesheetInk,
  prepareDetachedTimesheet,
  finalizePanelDrawing,
} = {}) {
  let inFlight = null;
  let runs = 0;

  async function commitVisibleProductionEdits() {
    if (inFlight) {
      return inFlight;
    }
    inFlight = (async () => {
      runs += 1;
      commitTimesheetFields?.();
      commitCutDetail?.();
      commitTimelineNumeric?.();
      commitTimelineDrag?.();
      commitMotionInputs?.();
      commitMotionDrag?.();
      finalizeTimesheetInk?.();
      await prepareDetachedTimesheet?.();
      await finalizePanelDrawing?.();
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    commitVisibleProductionEdits,
    getRunCount() {
      return runs;
    },
  };
}
