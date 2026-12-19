/**
 * Localhost dev handoff. Shared format rectangles become the provisional
 * panels. Cut membership is copied from an old frame that already belongs
 * to a cut. The shared-format acquisition and the cut-start judgment stay
 * where they are.
 */
import { applySharedFormatRows, sharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";
import { inheritFormatPanel } from "../../experiments/shared-format-rows-150-345/inherit.mjs";

export function applySharedFormatPanelHandoff(report, { enabled = false, pages = [], tableAnalyses = [] } = {}) {
  if (!enabled || !report?.enabled) {
    return { applied: false, reason: "flag-off", report, drafts: null };
  }
  const template = sharedFormatRows(tableAnalyses ?? []);
  if (!template.applicable) {
    return { applied: false, reason: template.reason ?? "inapplicable", report, drafts: null };
  }
  const panels = [];
  for (const page of pages ?? []) {
    const grid = (tableAnalyses ?? []).find((item) => item.pageNumber === page.pageNumber);
    const left = page.structure?.pictureLeft;
    const right = page.structure?.pictureRight;
    const local = Number.isFinite(left) && right > left ? { left, right } : null;
    const placed = applySharedFormatRows(grid, template, local);
    const picture = placed.picture;
    if (!picture || !(picture.right > picture.left)) continue;
    placed.bodyRows.forEach((row, index) => {
      const height = row.bottom - row.top;
      if (!(height > 0)) return;
      panels.push({
        id: `fmt-${page.pageNumber}-r${index + 1}`,
        pageNumber: page.pageNumber,
        x: picture.left,
        y: row.top,
        width: picture.right - picture.left,
        height,
        source: "shared-format-provisional",
      });
    });
  }
  const assignments = report.provisionalAssign?.assignments ?? report.rowLockShadow?.assignments ?? [];
  const byId = new Map(assignments.map((row) => [row.panelId, row]));
  const oldDrafts = report.printedFormat?.drafts ?? report.union?.union ?? [];
  const excluded = new Set(report.strike?.excludedDraftIds ?? []);
  const assignedFrames = oldDrafts.flatMap((draft) => {
    const row = byId.get(draft.id);
    if (!row?.assigned || !row.cutKey) return [];
    return [{
      id: draft.id,
      pageNumber: draft.pageNumber,
      x: draft.x,
      y: draft.y,
      width: draft.width,
      height: draft.height,
      cutKey: row.cutKey,
    }];
  });
  const decisions = panels.map((panel) => inheritFormatPanel({ panel, assignedFrames }));
  const nextAssignments = decisions.map((decision) => ({
    panelId: decision.id,
    cutKey: decision.registered ? decision.cutKey : null,
    assigned: decision.registered === true,
    membershipClass: decision.registered ? "A" : "B",
    autoCount: decision.registered ? 1 : 0,
    reason: decision.reason,
  }));
  const unassignedDraftIds = nextAssignments.filter((row) => !row.assigned).map((row) => row.panelId);
  const strikeExcludedIds = decisions
    .filter((decision) => decision.frameIds.some((id) => excluded.has(id)))
    .map((decision) => decision.id);
  const next = {
    ...report,
    union: {
      ...(report.union ?? {}),
      union: panels,
    },
    printedFormat: {
      ...(report.printedFormat ?? {}),
      drafts: panels,
    },
    provisionalAssign: {
      ...(report.provisionalAssign ?? {}),
      assignments: nextAssignments,
      assigned: nextAssignments.filter((row) => row.assigned).length,
      unassigned: unassignedDraftIds.length,
    },
    unassignedDraftIds,
    assigned: nextAssignments.filter((row) => row.assigned).length,
    unassigned: unassignedDraftIds.length,
    strike: report.strike
      ? { ...report.strike, excludedDraftIds: strikeExcludedIds }
      : report.strike,
    sharedFormatPanelHandoff: {
      applied: true,
      formatPanels: panels.length,
      inherited: nextAssignments.filter((row) => row.assigned).length,
      held: unassignedDraftIds.length,
      conflicts: decisions.filter((decision) => decision.membershipClass === "conflict").length,
    },
  };
  return { applied: true, reason: null, report: next, drafts: panels };
}
