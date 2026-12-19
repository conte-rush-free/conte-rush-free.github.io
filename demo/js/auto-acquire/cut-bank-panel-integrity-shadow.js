/**
 * Research 150.245: trace UNION draft IDs through 189 assignment and
 * A-method BANK Cut suppression into the provisional register plan.
 * Does not change T1–T5, 189 body, UNION, Rush, or persist. Does not
 * delete candidates or reassign panels.
 */

export const PANEL_INTEGRITY_STATES = Object.freeze({
  registered: "registered",
  unassignedBankSuppressed: "unassigned-bank-suppressed",
  unassignedOriginal: "unassigned-original",
  assignedCutNotRegistered: "assigned-cut-not-registered",
  missing189: "missing-189-row",
  other: "other",
});

export function traceUnionPanelIntegrity({
  unionDrafts = [],
  assignments = [],
  plan = {},
} = {}) {
  const assignById = new Map((assignments ?? []).map((row) => [row.panelId, row]));
  const registeredDrafts = new Set((plan.panels ?? []).map((panel) => panel.draftId));
  const registeredCuts = new Set((plan.cuts ?? []).map((cut) => cut.startKey));
  const suppressedCuts = new Set(
    (plan.bankSuppression?.decisions ?? [])
      .filter((row) => row.suppressed)
      .map((row) => row.startKey),
  );
  const rows = [];
  const counts = {
    registered: 0,
    unassignedBankSuppressed: 0,
    unassignedOriginal: 0,
    assignedCutNotRegistered: 0,
    missing189: 0,
    other: 0,
  };
  for (const draft of unionDrafts ?? []) {
    if (!draft?.id) continue;
    const assigned = assignById.get(draft.id);
    let state = PANEL_INTEGRITY_STATES.other;
    if (registeredDrafts.has(draft.id)) {
      state = PANEL_INTEGRITY_STATES.registered;
    } else if (!assigned) {
      state = PANEL_INTEGRITY_STATES.missing189;
    } else if (!assigned.assigned) {
      state = PANEL_INTEGRITY_STATES.unassignedOriginal;
    } else if (suppressedCuts.has(assigned.cutKey)) {
      state = PANEL_INTEGRITY_STATES.unassignedBankSuppressed;
    } else if (!registeredCuts.has(assigned.cutKey)) {
      state = PANEL_INTEGRITY_STATES.assignedCutNotRegistered;
    }
    if (state === PANEL_INTEGRITY_STATES.registered) counts.registered += 1;
    else if (state === PANEL_INTEGRITY_STATES.unassignedBankSuppressed) counts.unassignedBankSuppressed += 1;
    else if (state === PANEL_INTEGRITY_STATES.unassignedOriginal) counts.unassignedOriginal += 1;
    else if (state === PANEL_INTEGRITY_STATES.assignedCutNotRegistered) counts.assignedCutNotRegistered += 1;
    else if (state === PANEL_INTEGRITY_STATES.missing189) counts.missing189 += 1;
    else counts.other += 1;
    rows.push({
      draftId: draft.id,
      pageNumber: draft.pageNumber ?? null,
      state,
      keepDraft: true,
      assigned189: Boolean(assigned?.assigned),
      cutKey189: assigned?.cutKey ?? null,
      reason189: assigned?.reason ?? null,
      registered: registeredDrafts.has(draft.id),
    });
  }
  const unionN = rows.length;
  const explained = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const unassignedN = unionN - counts.registered;
  return {
    unionN,
    explained,
    complete: explained === unionN && counts.other === 0 && counts.missing189 === 0,
    lost: 0,
    counts,
    unassignedN,
    storePanelN: plan.panels?.length ?? 0,
    storeCutN: plan.cuts?.length ?? 0,
    diagnosisMatchesStore: counts.registered === (plan.panels?.length ?? 0)
      && unassignedN === (plan.unassignedDraftIds?.length ?? 0),
    rows,
  };
}

export function midDocumentBankFixture() {
  return {
    enabled: true,
    unassignedDraftIds: ["draft-before"],
    merged: [
      { key: "10:1", startKind: "confirmed-t5", rangeKind: "confirmed", bankIdentity: "not-plan-c", pageNumber: 10, top: 0.12 },
      {
        key: "prov-12-r1",
        startKind: "provisional-plan-c",
        rangeKind: "provisional",
        bankIdentity: "unknown",
        pageNumber: 12,
        top: 0.12,
      },
      { key: "14:1", startKind: "confirmed-t5", rangeKind: "confirmed", bankIdentity: "not-plan-c", pageNumber: 14, top: 0.12 },
    ],
    union: {
      union: [
        { id: "draft-before", pageNumber: 8, x: 0.1, y: 0.1, width: 0.5, height: 0.14 },
        { id: "draft-10", pageNumber: 10, x: 0.1, y: 0.12, width: 0.5, height: 0.14 },
        { id: "draft-bank", pageNumber: 12, x: 0.1, y: 0.12, width: 0.5, height: 0.14 },
        { id: "draft-14", pageNumber: 14, x: 0.1, y: 0.12, width: 0.5, height: 0.14 },
      ],
    },
    provisionalAssign: {
      assignments: [
        { panelId: "draft-before", cutKey: null, assigned: false, reason: "before-first-independent-start" },
        { panelId: "draft-10", cutKey: "10:1", assigned: true, reason: "unique-auto-assign" },
        { panelId: "draft-bank", cutKey: "prov-12-r1", assigned: true, reason: "unique-auto-assign" },
        { panelId: "draft-14", cutKey: "14:1", assigned: true, reason: "unique-auto-assign" },
      ],
    },
  };
}
