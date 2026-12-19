/**
 * Research 150.244: compare 243 register-time BANK skip (A) vs excluding
 * high-confidence BANK from the start set then reusing tagProvisionalRanges
 * and 189 (B). Does not change T1–T5, 189 body, Rush, persist, or product.
 * GT is score-only. Candidates are not deleted.
 */

import { planProvisionalDevRegistration } from "./cut-provisional-dev-registration.js";
import { tagProvisionalRanges } from "./cut-provisional-start-bank-shadow.js";
import { buildUnionRangeShadow } from "./strong-run-range-assign.js";
import { classifyBankForSuppression } from "./cut-bank-start-suppression-shadow.js";
import { parseStartRow } from "./cut-number-prediction-shadow.js";

export function highConfidenceBankKeys(records = []) {
  return (records ?? [])
    .filter((record) => classifyBankForSuppression(record).suppressCut)
    .map((record) => record.startKey)
    .filter(Boolean);
}

export function readsWithRowFromRecords(records = []) {
  return (records ?? []).map((record) => {
    const parsed = parseStartRow(record.startKey ?? record.key);
    return {
      ...record,
      pageNumber: record.pageNumber ?? parsed.pageNumber,
      rowNumber: record.rowNumber ?? parsed.startRow,
    };
  });
}

function assignmentStats(rows = []) {
  const assigned = (rows ?? []).filter((row) => row.assigned);
  const unassigned = (rows ?? []).filter((row) => !row.assigned);
  const byCut = new Map();
  const autoCounts = new Map();
  for (const row of assigned) {
    byCut.set(row.cutKey, (byCut.get(row.cutKey) ?? 0) + 1);
    autoCounts.set(row.panelId, (autoCounts.get(row.panelId) ?? 0) + 1);
  }
  return {
    total: (rows ?? []).length,
    assigned: assigned.length,
    unassigned: unassigned.length,
    cutsWithPanels: byCut.size,
    duplicateAuto: [...autoCounts.values()].filter((count) => count > 1).length,
  };
}

function destOf(rows, panelIds) {
  const byId = new Map((rows ?? []).map((row) => [row.panelId, row]));
  const dest = {};
  for (const id of panelIds) {
    const row = byId.get(id);
    const key = row?.assigned ? row.cutKey : `unassigned:${row?.reason ?? "missing"}`;
    dest[key] = (dest[key] ?? 0) + 1;
  }
  return dest;
}

export function compareBankExclusionModes(report = {}, records = []) {
  const bankKeys = highConfidenceBankKeys(records);
  const bankKeySet = new Set(bankKeys);
  const originalAssign = report.provisionalAssign?.assignments ?? [];
  const unionDrafts = report.union?.union ?? [];
  const p3Ids = originalAssign
    .filter((row) => row.cutKey === "prov-3-r1" && row.assigned)
    .map((row) => row.panelId);

  const planOff = planProvisionalDevRegistration(report, {
    enabled: true,
    hostAllowed: true,
    suppressIdentifiedBank: false,
    bankRecords: records,
  });
  const planA = planProvisionalDevRegistration(report, {
    enabled: true,
    hostAllowed: true,
    suppressIdentifiedBank: true,
    bankRecords: records,
  });

  const keptStarts = (report.merged ?? []).map((start) => ({
    key: start.key,
    pageNumber: start.pageNumber,
    startKind: start.startKind,
  }));
  const effectiveStarts = (report.merged ?? []).filter((start) => !bankKeySet.has(start.key));
  const rangesA = report.ranges ?? tagProvisionalRanges(report.merged ?? [], new Set());
  const rangesB = tagProvisionalRanges(effectiveStarts, new Set());
  const rangeMissingFromB = rangesA
    .filter((row) => !rangesB.some((item) => item.startKey === row.startKey))
    .map((row) => row.startKey);
  const rangeNextChanged = [];
  const byA = new Map(rangesA.map((row) => [row.startKey, row]));
  for (const row of rangesB) {
    const before = byA.get(row.startKey);
    if (before && before.nextKey !== row.nextKey) {
      rangeNextChanged.push({
        startKey: row.startKey,
        aNext: before.nextKey,
        bNext: row.nextKey,
        aPage: before.startPage,
        bPage: row.startPage,
      });
    }
  }

  const assignB = buildUnionRangeShadow({
    complements: effectiveStarts.map((start) => ({
      ...start,
      independentCutStart: true,
      sameCutClass: "C",
    })),
    drafts: unionDrafts,
  });

  const origBy = new Map(originalAssign.map((row) => [row.panelId, row]));
  const bBy = new Map((assignB.assignments ?? []).map((row) => [row.panelId, row]));
  let ownerChanged = 0;
  let lost = 0;
  for (const draft of unionDrafts) {
    const after = bBy.get(draft.id);
    const before = origBy.get(draft.id);
    if (!after) {
      lost += 1;
      continue;
    }
    if ((before?.cutKey ?? null) !== (after.cutKey ?? null) || Boolean(before?.assigned) !== Boolean(after.assigned)) {
      ownerChanged += 1;
    }
  }

  return {
    productRegister: 0,
    persist: false,
    gtAsInput: false,
    bankKeys,
    keptStartN: keptStarts.length,
    pathA: {
      cuts: planA.cuts?.length ?? 0,
      panels: planA.panels?.length ?? 0,
      unassignedDrafts: planA.unassignedDraftIds?.length ?? 0,
      firstCut: planA.cuts?.[0]?.startKey ?? null,
      suppressN: planA.bankSuppression?.suppressN ?? 0,
      heldDraftN: planA.bankSuppression?.heldDraftN ?? 0,
      mergedUnchanged: planA.mergedUnchanged === true,
      rangesN: rangesA.length,
      firstRange: rangesA[0] ?? null,
    },
    pathB: {
      effectiveStartN: effectiveStarts.length,
      rangesN: rangesB.length,
      firstRange: rangesB[0] ?? null,
      assigned: assignB.assigned,
      unassigned: assignB.unassigned,
      duplicateMembership: assignB.duplicateMembership ?? 0,
      independentStartKeys: assignB.independentStartKeys?.length ?? 0,
      cutsWithPanels: assignmentStats(assignB.assignments).cutsWithPanels,
    },
    pathOff: {
      cuts: planOff.cuts?.length ?? 0,
      firstCut: planOff.cuts?.[0]?.startKey ?? null,
    },
    range: {
      missingFromB: rangeMissingFromB,
      nextChanged: rangeNextChanged,
      p3A: rangesA.find((row) => row.startKey === "prov-3-r1") ?? null,
      cut16A: rangesA.find((row) => row.startKey === "16:1") ?? null,
      cut16B: rangesB.find((row) => row.startKey === "16:1") ?? null,
    },
    panels: {
      unionN: unionDrafts.length,
      original: assignmentStats(originalAssign),
      pathA: {
        registered: planA.panels?.length ?? 0,
        unassignedDrafts: planA.unassignedDraftIds?.length ?? 0,
        p3Dest: "unassigned-held-from-189",
        heldFromBank: planA.bankSuppression?.heldDraftN ?? 0,
      },
      pathB: {
        ...assignmentStats(assignB.assignments),
        p3Dest: destOf(assignB.assignments, p3Ids),
        ownerChanged,
        lost,
      },
      p3OriginalN: p3Ids.length,
    },
  };
}
