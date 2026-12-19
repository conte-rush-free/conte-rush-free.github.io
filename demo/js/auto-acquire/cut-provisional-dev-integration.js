/**
 * Dev-only 150.232: compose 223 UNION + T5 confirmed starts + Plan C provisional
 * starts + 189 assign, for localhost diagnosis. Does not change T1–T5, 189,
 * UNION, 156, persist, or PHASE3 registration. Default OFF.
 */

import { annotateResearchPage } from "../cut-range-registration.js";
import { unionPanelFormatShadow, formatRowsForPage } from "./panel-format-union.js";
import { collectStrongRunCutComplements, localTableRows } from "./strong-run-cut-complement.js";
import { localsFromAnnotatedRows } from "./strong-run-mark-dedup.js";
import { adoptedIndependentStarts, classifyIndependentStartCoverage } from "./cut-start-independent-coverage.js";
import { diagnosePlanCSlots } from "./cut-start-plan-c-shadow.js";
import { buildProvisionalStarts, previousEndChanges, tagProvisionalRanges } from "./cut-provisional-start-bank-shadow.js";
import { buildUnionRangeShadow } from "./strong-run-range-assign.js";
import { applyRowLockShadow, isRowLockShadowEnabled } from "./cut-row-lock-shadow.js";
import {
  boundaryStartsWithoutPicIntrusion,
  isPicIntrusionHoldEnabled,
  rowPicIntrusion,
} from "./cut-pic-intrusion-hold.js";
import { halfSpanClusterFilter, isHalfSpanFormatEnabled } from "./cut-half-span-format.js";
import { sharedTableTopRepairs, uncoveredSharedRows } from "./cut-shared-table-frame.js";
import { analyzeTableGrid } from "./detect-table-boundary.js";
import { alignDraftsToPrintedSlots, formatSlotForStart } from "./printed-format-panels.js";
import { collectStrikeExclusion } from "./cut-strike-exclude.js?v=cr280=1";
import { recoverUncoveredFormatMarks } from "./uncovered-format-mark.js";
import { existingOwnershipDelta, printedDuplicateSuspects } from "./panel-union-range-assign.js";
import {
  compactLocalsFromDetectRaster,
  isT5DetectLocalsReuseEnabled,
  seedLocalsFromDetectPacks,
} from "./t5-detect-locals-reuse.js";

export const CUT_PROVISIONAL_DEV_INTEGRATION_GLOBAL = "__CONTE_RUSH_CUT_PROVISIONAL_DEV_INTEGRATION";

export const REACH = Object.freeze({
  A_ACQUIRE_ASSIGN: "A",
  B_REGISTER: "B",
  C_TIMELINE: "C",
  D_RUSH: "D",
  E_PERSIST: "E",
});

export function isProvisionalDevIntegrationEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.enabled === true) return true;
  if (options.enabled === false) return false;
  let flag = false;
  try {
    flag = globalThis[CUT_PROVISIONAL_DEV_INTEGRATION_GLOBAL] === true;
  } catch {
    flag = false;
  }
  return flag === true;
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function localOnBand(locals, page, top, bottom) {
  const span = bottom - top;
  if (!(span > 0)) return null;
  return locals
    .filter((row) => Number(row.pageNumber) === Number(page)
      && overlap(top, bottom, row.top, row.bottom) / span >= 0.5)
    .sort((a, b) => overlap(top, bottom, b.top, b.bottom) - overlap(top, bottom, a.top, a.bottom))[0] ?? null;
}

function disabledReport(reason = "flag-off") {
  return {
    enabled: false,
    reason,
    productRegister: 0,
    persist: false,
    usedRejectedBankClassifier: false,
    pageSpecificBankExclusion: false,
    confirmed: [],
    provisional: [],
    merged: [],
    assignments: [],
    reach: {
      [REACH.A_ACQUIRE_ASSIGN]: false,
      [REACH.B_REGISTER]: false,
      [REACH.C_TIMELINE]: false,
      [REACH.D_RUSH]: false,
      [REACH.E_PERSIST]: false,
    },
    stopAt: "flag-off-current-path-unchanged",
  };
}

export function buildFormatSlots({
  pages = [],
  tableAnalyses = [],
  sharedFormat,
  strongRun,
  independentStarts = [],
  capturedLocals = [],
  pageHeights = new Map(),
} = {}) {
  const byAnalysis = new Map((tableAnalyses ?? []).map((item) => [item.pageNumber, item]));
  const orderedStarts = [...independentStarts].sort((a, b) => (
    (a.pageNumber - b.pageNumber) || (a.top - b.top)
  ));
  const slots = [];
  for (const page of pages ?? []) {
    const analysis = byAnalysis.get(page.pageNumber);
    const projected = formatRowsForPage({ analysis, strongRun, sharedFormat, page });
    if (!projected.ok) {
      slots.push({
        pageNumber: page.pageNumber,
        class: "D",
        origin: null,
        mark: null,
        localKey: null,
        index: null,
        reason: projected.reason,
      });
      continue;
    }
    const table = localTableRows(analysis);
    const annotated = capturedLocals.filter((row) => row.pageNumber === page.pageNumber);
    for (const row of projected.rows) {
      const diagnosis = classifyIndependentStartCoverage({
        formatRow: row,
        independentStarts,
        localTable: table,
        localAnnotated: annotated,
      });
      const local = localOnBand(capturedLocals, page.pageNumber, row.top, row.bottom);
      const prev = [...orderedStarts].reverse().find((item) => item.pageNumber < page.pageNumber
        || (item.pageNumber === page.pageNumber && item.top <= row.top));
      const next = orderedStarts.find((item) => item.pageNumber > page.pageNumber
        || (item.pageNumber === page.pageNumber && item.top >= row.bottom));
      slots.push({
        pageNumber: page.pageNumber,
        index: row.index,
        top: row.top,
        bottom: row.bottom,
        class: diagnosis.class,
        localKey: local?.key ?? null,
        origin: local?.origin ?? null,
        researchCandidate: local?.researchCandidate === true,
        mark: local?.mark ?? null,
        evidence: local?.evidence ?? [],
        sameCutClass: local?.sameCutClass,
        prevIndependentKey: prev?.key ?? null,
        nextIndependentKey: next?.key ?? null,
        imageHeight: pageHeights.get(page.pageNumber) ?? local?.pageHeight ?? null,
      });
    }
  }
  return slots;
}

export function classifyOwnerChangeKind(change, provisionalKeys) {
  const toKey = change?.toKey ?? null;
  if (change?.kind === "range-split-by-independent-start" && toKey && provisionalKeys.has(toKey)) {
    return "range-split-by-provisional-start";
  }
  if (toKey && (String(toKey).startsWith("prov-") || provisionalKeys.has(toKey))) {
    return "range-split-by-provisional-start";
  }
  if (change?.splitByComplementStart || change?.kind === "range-split-by-independent-start") {
    return "range-split-by-independent-start";
  }
  return "suspect-owner-change";
}

export const PHASE3_VS_D168 = Object.freeze({
  phase3: [
    "1行で閉じる範囲",
    "番号塊あり（文字列は空でも可）",
    "Draftちょうど1",
    "余白前40px未満",
    "番号と尺が recognized のときだけ制作データへ書く",
    "複数行・未読は仮Frameのまま",
  ],
  d168: [
    "取得数の最大化",
    "判定不能でも暫定候補を残す",
    "暫定と確定を区別する",
    "誤検出の判定・修正は後段",
  ],
});

export function phase3WouldRegister(start) {
  const reasons = [
    "この経路は既存のgroupRows / prepareEligibleRegistrationを置換しない",
    "番号・尺を認識済みに偽装しない",
  ];
  if (start?.startKind === "provisional-plan-c") {
    reasons.unshift("暫定開始は確定Cutとして登録しない");
  }
  if (start?.rangeKind !== "confirmed") {
    reasons.unshift("暫定範囲はPHASE3確定登録の対象外");
  }
  if (start?.bankIdentity === "unknown" && start?.startKind === "provisional-plan-c") {
    reasons.unshift("BANK unknown を正式なCut開始として登録しない");
  }
  return { registrable: false, reasons };
}

export function evaluateKnownBankExamples(report, examples = []) {
  const provisionals = report?.provisional ?? [];
  return (examples ?? []).map((example) => {
    const hit = provisionals.find((row) => row.localKey === example.localKey);
    return {
      ...example,
      presentAsProvisional: Boolean(hit),
      startKey: hit?.key ?? null,
      treatedAsConfirmed: hit?.startKind === "confirmed-t5",
      bankIdentity: "unknown",
      countedAsTrueStart: false,
      visualizedAsKnownFalseStart: Boolean(hit),
      excludedByPageRule: false,
    };
  });
}

function captureAnnotate(capturedLocals, analysisByPage, pageHeights, picIntrusionHold) {
  const hold = isPicIntrusionHoldEnabled({ picIntrusionHold });
  return (opts) => {
    const height = opts.imageData?.height;
    if (Number.isInteger(opts.pageNumber) && Number.isFinite(height) && height > 0) {
      pageHeights.set(opts.pageNumber, height);
    }
    const result = annotateResearchPage(opts);
    if (opts.grid === analysisByPage.get(opts.pageNumber)) {
      capturedLocals.push(...localsFromAnnotatedRows(opts.pageNumber, result.rows).map((row, index) => ({
        ...row,
        mark: result.rows[index]?.cell?.mark ?? row.mark,
        researchCandidate: result.rows[index]?.researchCandidate === true,
        origin: result.rows[index]?.researchOrigin ?? row.origin,
        officialCandidate: result.rows[index]?.officialCandidate === true,
        evidence: result.rows[index]?.evidence ?? [],
        sameCutClass: result.rows[index]?.sameCutClass,
        pageHeight: height ?? row.pageHeight,
        ...(hold ? { picIntrusion: rowPicIntrusion(result.rows[index], opts.imageData) } : {}),
      })));
    }
    return result;
  };
}

/**
 * In-memory pipeline. Does not write stores or persist.
 * BANK 231 classifier is not used for exclusion.
 */
export async function runProvisionalDevPipeline({
  pages = [],
  tableAnalyses = [],
  sharedFormat,
  strongRun,
  baselineDrafts = [],
  withPage,
  yieldUi = null,
  enabled,
  hostAllowed,
  detectLocalAnnotations = null,
  reuseDetectLocals,
  rowLock: rowLockOption,
  strikeExclude = false,
  picIntrusionHold,
  halfSpanFormat,
  sharedTableFrame = true,
} = {}) {
  if (!isProvisionalDevIntegrationEnabled({ enabled, hostAllowed })) {
    return disabledReport(hostAllowed === false ? "host-not-dev" : "flag-off");
  }

  const halfSpan = isHalfSpanFormatEnabled({ hostAllowed, halfSpanFormat });
  let analysesForPlan = [...(tableAnalyses ?? [])];
  let packsForPlan = detectLocalAnnotations;
  let halfSpanSuppressedLines = 0;
  let halfSpanAnnotationRows = null;
  const repairedPages = [];
  const columnRepairedPages = [];
  if (withPage && sharedTableFrame !== false) {
    const repair = sharedTableTopRepairs(analysesForPlan);
    for (const item of repair.repairs) {
      await withPage(item.pageNumber, ({ imageData }) => {
        const next = analyzeTableGrid(imageData, {
          pageNumber: item.pageNumber,
          fixedTop: item.fixedTop,
          fixedBottom: item.fixedBottom,
        });
        const before = analysesForPlan.find((grid) => grid.pageNumber === item.pageNumber);
        const nextCount = next?.tableRelative?.columns?.length ?? 0;
        const beforeCount = before?.tableRelative?.columns?.length ?? 0;
        if (next?.boundary?.ok === true && nextCount > beforeCount) {
          const page = (pages ?? []).find((entry) => entry.pageNumber === item.pageNumber);
          const projected = formatRowsForPage({
            analysis: next,
            strongRun,
            sharedFormat,
            page,
          });
          const missing = uncoveredSharedRows(next.tableRelative?.rows ?? [], projected.rows ?? []);
          if (missing.length && next.tableRelative) {
            next.tableRelative.rows = [...missing, ...(next.tableRelative.rows ?? [])]
              .sort((left, right) => left.top - right.top);
            next.tableRelative.rowCount = next.tableRelative.rows.length;
          }
          const index = analysesForPlan.findIndex((grid) => grid.pageNumber === item.pageNumber);
          if (index >= 0) analysesForPlan[index] = next;
          repairedPages.push(item.pageNumber);
          columnRepairedPages.push(item.pageNumber);
        }
      });
    }
  }
  if (halfSpan) {
    const pageSize = new Map();
    for (const pack of detectLocalAnnotations ?? []) {
      if (pack?.pageWidth > 0 && pack?.pageHeight > 0) {
        pageSize.set(pack.pageNumber, { width: pack.pageWidth, height: pack.pageHeight });
      }
    }
    if (withPage) {
      for (const grid of analysesForPlan) {
        if (pageSize.has(grid.pageNumber)) continue;
        await withPage(grid.pageNumber, ({ imageData }) => {
          if (imageData?.width > 0 && imageData?.height > 0) {
            pageSize.set(grid.pageNumber, { width: imageData.width, height: imageData.height });
          }
        });
      }
    }
    const filtered = halfSpanClusterFilter({
      analyses: analysesForPlan,
      pages,
      strongRun,
      sharedFormat,
      pageSize,
    });
    analysesForPlan = filtered.analyses;
    halfSpanSuppressedLines = filtered.suppressedLines;
    for (const pageNumber of filtered.droppedPages) {
      if (!repairedPages.includes(pageNumber)) repairedPages.push(pageNumber);
    }
  }
  const sharedWidth = Number(sharedFormat?.pictureRight) - Number(sharedFormat?.pictureLeft);
  const pagesForPlan = (pages ?? []).map((page) => {
    if (!repairedPages.includes(page.pageNumber) || !(sharedWidth > 0)) return page;
    const localWidth = Number(page.structure?.pictureRight) - Number(page.structure?.pictureLeft);
    if (!Number.isFinite(localWidth) || Math.abs(localWidth - sharedWidth) <= 0.03) return page;
    return {
      ...page,
      structure: {
        ...page.structure,
        sharedPictureLeft: sharedFormat.pictureLeft,
        sharedPictureRight: sharedFormat.pictureRight,
      },
    };
  });
  if (repairedPages.length && withPage) {
    const byPage = new Map((packsForPlan ?? []).map((pack) => [pack.pageNumber, pack]));
    const tagIntrusion = isPicIntrusionHoldEnabled({ hostAllowed, picIntrusionHold });
    for (const pageNumber of repairedPages) {
      const grid = analysesForPlan.find((item) => item.pageNumber === pageNumber);
      const page = pagesForPlan.find((item) => item.pageNumber === pageNumber);
      await withPage(pageNumber, ({ imageData, detailed }) => {
        const structure = page?.structure?.sharedPictureLeft != null
          ? {
            ...page.structure,
            pictureLeft: page.structure.sharedPictureLeft,
            pictureRight: page.structure.sharedPictureRight,
          }
          : page?.structure;
        const pack = compactLocalsFromDetectRaster({
          imageData,
          pageNumber,
          detailed: structure
            ? { structure, frames: page.frames ?? detailed?.frames }
            : detailed,
          grid,
          picIntrusionHold: tagIntrusion,
        });
        if (pack) byPage.set(pageNumber, pack);
      });
    }
    packsForPlan = [...byPage.values()].sort((a, b) => a.pageNumber - b.pageNumber);
    if (halfSpan) {
      halfSpanAnnotationRows = packsForPlan.reduce((sum, pack) => sum + (pack.locals?.length ?? 0), 0);
    }
  }

  const union = unionPanelFormatShadow({
    enabled: true,
    pages: pagesForPlan,
    tableAnalyses: analysesForPlan,
    sharedFormat,
    strongRun,
    baselineDrafts,
  });
  const analysisByPage = new Map(analysesForPlan.map((item) => [item.pageNumber, item]));
  const reuseLocals = isT5DetectLocalsReuseEnabled({ reuseDetectLocals, hostAllowed });
  const seeded = reuseLocals
    ? seedLocalsFromDetectPacks(packsForPlan)
    : { capturedLocals: [], pageHeights: new Map(), detectLocalPageNumbers: new Set() };
  const capturedLocals = seeded.capturedLocals;
  const pageHeights = seeded.pageHeights;
  const localsSource = { reuse: 0, complement: 0, fallback: 0 };
  const t5 = await collectStrongRunCutComplements({
    tableAnalyses: analysesForPlan,
    strongRun,
    drafts: union.union,
    enabled: true,
    ownershipEnabled: true,
    dedupEnabled: true,
    sameCutEnabled: true,
    rangeAssignEnabled: true,
    yieldUi,
    annotatePage: captureAnnotate(capturedLocals, analysisByPage, pageHeights, picIntrusionHold),
    withPage,
    localCandidates: reuseLocals ? capturedLocals : undefined,
    detectLocalPageNumbers: reuseLocals ? seeded.detectLocalPageNumbers : undefined,
    onLocalsSource: (info) => {
      if (info?.source === "detect-reuse") localsSource.reuse += 1;
      else if (info?.source === "withPage-complement") localsSource.complement += 1;
      else if (info?.source === "withPage-fallback") localsSource.fallback += 1;
    },
  });
  const independent = adoptedIndependentStarts({
    localStarts: capturedLocals,
    cutComplements: t5.candidates,
  });
  const slots = buildFormatSlots({
    pages: pagesForPlan,
    tableAnalyses: analysesForPlan,
    sharedFormat,
    strongRun,
    independentStarts: independent,
    capturedLocals,
    pageHeights,
  });
  const planC = diagnosePlanCSlots(slots, {
    planCEnabled: true,
    imageHeightOf: (slot) => pageHeights.get(slot.pageNumber) ?? slot.imageHeight,
  });
  const built = buildProvisionalStarts({
    independentStarts: independent,
    planCEligible: planC.eligible,
  });
  const tagged = tagProvisionalRanges(built.merged, new Set());
  const taggedByKey = new Map(tagged.map((row) => [row.startKey, row]));
  const mergedTagged = built.merged.map((row) => ({
    ...row,
    rangeKind: taggedByKey.get(row.key)?.rangeKind ?? (row.startKind === "confirmed-t5" ? "confirmed" : "provisional"),
    bankIdentity: row.startKind === "provisional-plan-c" ? "unknown" : "not-plan-c",
    numberOrigin: "unresolved",
    durationOrigin: "unresolved",
  }));
  const baselineAssign = buildUnionRangeShadow({
    localStarts: capturedLocals,
    complements: t5.candidates,
    drafts: union.union,
  });
  let provisionalAssign = buildUnionRangeShadow({
    localStarts: capturedLocals,
    complements: [...t5.candidates, ...built.provisional],
    drafts: union.union,
  });
  const rowLock = isRowLockShadowEnabled({ hostAllowed: true, rowLock: rowLockOption });
  let printedFormat = null;
  if (rowLock) {
    const recovered = await recoverUncoveredFormatMarks({
      slots,
      existingKeys: mergedTagged.map((start) => start.key),
      withPage,
      analyses: analysesForPlan,
    });
    mergedTagged.push(...recovered);
    const sharedPictureWidth = Number(sharedFormat?.pictureRight) - Number(sharedFormat?.pictureLeft);
    if (sharedPictureWidth > 0) {
      for (const draft of union.union ?? []) {
        if (!columnRepairedPages.includes(draft.pageNumber)) continue;
        if (!Number.isFinite(draft.width) || Math.abs(draft.width - sharedPictureWidth) <= 0.03) continue;
        draft.x = sharedFormat.pictureLeft;
        draft.width = sharedPictureWidth;
      }
    }
    printedFormat = alignDraftsToPrintedSlots(union.union, slots);
    union.union = printedFormat.drafts;
    for (const start of mergedTagged) {
      const slot = formatSlotForStart(start, slots);
      if (!slot) continue;
      start.rowIndex = slot.index;
      if (!Number.isInteger(start.pageNumber)) start.pageNumber = slot.pageNumber;
    }
  }
  let rowLockShadow = null;
  if (rowLock) {
    const localsByKey = new Map(capturedLocals.map((row) => [row.key, row]));
    const identityStarts = mergedTagged.map((start) => {
      const local = localsByKey.get(start.key);
      if (!local) return start;
      return {
        ...start,
        origin: start.origin ?? local.origin,
        officialCandidate: start.officialCandidate ?? local.officialCandidate,
        marginGrowth: start.marginGrowth ?? local.marginGrowth ?? null,
      };
    });
    const hold = isPicIntrusionHoldEnabled({ hostAllowed, picIntrusionHold });
    const { boundary, withheld } = boundaryStartsWithoutPicIntrusion(identityStarts, capturedLocals, hold);
    rowLockShadow = applyRowLockShadow({
      starts: boundary,
      drafts: union.union,
    });
    rowLockShadow.picIntrusionHold = hold;
    rowLockShadow.picIntrusionWithheld = withheld.map((start) => start.key);
    provisionalAssign = {
      ...provisionalAssign,
      assignments: rowLockShadow.assignments,
      assigned: rowLockShadow.assigned,
      unassigned: rowLockShadow.unassigned,
      duplicateMembership: 0,
    };
  }
  let strike = { enabled: false, excludedDraftIds: [], spans: [], unmeasuredPages: [] };
  if (strikeExclude === true && hostAllowed !== false) {
    strike = await collectStrikeExclusion({ slots, tableAnalyses: analysesForPlan, withPage });
  }
  const ownership = existingOwnershipDelta(baselineAssign, provisionalAssign, union.baseline ?? []);
  const provisionalKeys = new Set(built.provisional.map((row) => row.key));
  const ownerKinds = ownership.changes.map((change) => ({
    ...change,
    kind: classifyOwnerChangeKind(change, provisionalKeys),
  }));
  const printed = printedDuplicateSuspects({
    complements: union.complements ?? [],
    baselineDrafts: union.baseline ?? [],
    unionAssign: provisionalAssign,
  });
  const assignById = new Map((provisionalAssign.assignments ?? []).map((row) => [row.panelId, row]));
  const autoCounts = new Map();
  for (const row of provisionalAssign.assignments ?? []) {
    if (row.assigned && row.panelId) {
      autoCounts.set(row.panelId, (autoCounts.get(row.panelId) ?? 0) + 1);
    }
  }
  const duplicateAuto = [...autoCounts.values()].filter((count) => count > 1).length;
  const unassignedDrafts = (union.union ?? []).filter((draft) => !assignById.get(draft.id)?.assigned);
  const existingKeys = baselineAssign.independentStartKeys ?? [];
  const nextKeys = provisionalAssign.independentStartKeys ?? [];
  const existingStartsLost = existingKeys.filter((key) => !nextKeys.includes(key));
  const baselineIds = new Set((union.baseline ?? []).map((row) => row.id));
  const unionIds = new Set((union.union ?? []).map((row) => row.id));
  const keptByFormat = new Set(printedFormat?.consumedIds ?? []);
  const draftsLost = [...baselineIds].filter((id) => !unionIds.has(id) && !keptByFormat.has(id));
  const sourceDraftIds = (union.union ?? []).map((row) => row.id).filter(Boolean);
  const endChanges = previousEndChanges(built.confirmed, built.merged);
  const phase3 = mergedTagged.map((start) => ({
    key: start.key,
    startKind: start.startKind,
    rangeKind: start.rangeKind,
    ...phase3WouldRegister({
      ...start,
      draftIds: (provisionalAssign.assignments ?? [])
        .filter((row) => row.assigned && row.cutKey === start.key)
        .map((row) => row.panelId),
    }),
  }));
  const registrableN = phase3.filter((row) => row.registrable).length;

  return {
    enabled: true,
    productRegister: 0,
    halfSpanFormat: halfSpan,
    sharedTableRepairedPages: columnRepairedPages,
    halfSpanSuppressedLines,
    halfSpanAnnotationRows,
    rowLockShadow,
    printedFormat,
    strike,
    persist: false,
    usedRejectedBankClassifier: false,
    pageSpecificBankExclusion: false,
    unionEnabled: union.enabled,
    reused189: true,
    confirmed: built.confirmed,
    provisional: built.provisional,
    merged: mergedTagged,
    confirmedN: built.confirmed.length,
    provisionalN: built.provisional.length,
    ranges: tagged,
    provisionalRangeN: tagged.filter((row) => row.rangeKind === "provisional").length,
    confirmedRangeN: tagged.filter((row) => row.rangeKind === "confirmed").length,
    endChanges,
    endChangeN: endChanges.length,
    unionN: (union.union ?? []).length,
    baselineN: (union.baseline ?? []).length,
    complementN: (union.complements ?? []).length,
    assigned: provisionalAssign.assigned,
    unassigned: provisionalAssign.unassigned,
    unassignedDraftIds: unassignedDrafts.map((row) => row.id),
    duplicateAuto,
    existingLost: draftsLost.length + existingStartsLost.length,
    draftsLost,
    existingStartsLost,
    ownerChangedN: ownerKinds.length,
    splitByProvisionalN: ownerKinds.filter((row) => row.kind === "range-split-by-provisional-start").length,
    splitByIndependentN: ownerKinds.filter((row) => row.kind === "range-split-by-independent-start").length,
    suspectOwnerN: ownerKinds.filter((row) => row.kind === "suspect-owner-change").length,
    ownerKinds,
    printedDuplicateSuspects: printed.printedDuplicateSuspects,
    sourceDraftIdsKept: sourceDraftIds.length,
    baselineAssign,
    provisionalAssign,
    planCEligibleN: planC.eligible.length,
    slots,
    independentN: independent.length,
    phase3,
    phase3RegistrableN: registrableN,
    bankNote: "BANK identity remains unknown. Plan C provisionals are kept, not confirmed, not deleted.",
    reach: {
      [REACH.A_ACQUIRE_ASSIGN]: true,
      [REACH.B_REGISTER]: false,
      [REACH.C_TIMELINE]: false,
      [REACH.D_RUSH]: false,
      [REACH.E_PERSIST]: false,
    },
    stopAt: "phase3-eligibility-and-stores-have-no-needs-review-cut",
    stopReasons: [
      "PHASE3 still requires a closed 1-row range plus recognized number and duration",
      "stores have no startKind / rangeKind distinct from a playback Cut",
      "provisional starts must not be saved or played as confirmed Cuts",
      "unread numbers and unread durations are not faked",
    ],
    t5,
    union,
    t5LocalsReuse: reuseLocals,
    t5LocalsSource: localsSource,
  };
}

export function formatProvisionalDevLines(report) {
  if (!report?.enabled) {
    return ["開発用暫定経路: OFF（現行の仮Frame・Cutグループのまま）"];
  }
  const lines = [
    `開発用暫定経路 ON / 製品登録 ${report.productRegister} / 保存 ${report.persist ? 1 : 0}`,
    report.rowLockShadow
      ? `所属: 絵の段ごとに境界一つ / margin-circle保留 ${report.rowLockShadow.marginKept.length} / 同段保持 ${report.rowLockShadow.sameRowHeld.length} / 絵欄侵入の境界保留 ${report.rowLockShadow.picIntrusionWithheld?.length ?? 0} / localKey不一致 ${report.rowLockShadow.localKeyMismatches.length}（別キーのまま）`
      : "所属: 上端（現行）",
    report.halfSpanFormat
      ? `半幅線の書式段維持 ${report.halfSpanSuppressedLines}`
      : "半幅線の書式段維持: OFF",
    report.sharedFormatPanelHandoff?.applied
      ? `共通書式Panel ${report.sharedFormatPanelHandoff.formatPanels} / 既存Cutへ引継ぎ ${report.sharedFormatPanelHandoff.inherited} / 仮Panelのまま ${report.sharedFormatPanelHandoff.held} / 競合 ${report.sharedFormatPanelHandoff.conflicts}`
      : "共通書式Panel: OFF",
    report.sharedFormatRange?.applied
      ? `共通書式の行範囲 境界${report.sharedFormatRange.boundaries} / 保留${report.sharedFormatRange.held} / 侵入保留${report.sharedFormatRange.picIntrusionWithheld?.length ?? 0} / 所属${report.sharedFormatRange.assigned} / 未所属${report.sharedFormatRange.unassigned} / Panel0 ${report.sharedFormatRange.rangesWithoutPanels}`
      : "共通書式の行範囲: OFF",
    report.strike?.enabled
      ? `取り消し線除外 ${report.strike.excludedDraftIds?.length ?? 0} / 所属後 ${report.sharedFormatRange?.assignedAfterStrike ?? "-"} / 未所属後 ${report.sharedFormatRange?.unassignedAfterStrike ?? "-"} / 空Cut ${report.sharedFormatRange?.emptiedByStrike?.length ?? 0} / 未計測 ${report.strike.unmeasuredPages?.length ?? 0}`
      : "取り消し線除外: OFF",
    `到達 A取得所属=${report.reach.A} B通常登録=${report.reach.B} C Timeline=${report.reach.C} D Rush=${report.reach.D} E保存=${report.reach.E}`,
    `停止: ${report.stopAt}`,
    `確定開始 T5 ${report.confirmedN} / 案C暫定 ${report.provisionalN} / 暫定範囲 ${report.provisionalRangeN} / 確定範囲 ${report.confirmedRangeN}`,
    `UNION ${report.unionN}（baseline ${report.baselineN} + 補完 ${report.complementN}）`,
    `189所属 ${report.assigned} / 未所属 ${report.unassigned}（保持）/ 二重自動 ${report.duplicateAuto}`,
    `既存開始・draft喪失 ${report.existingLost} / 所属変更 ${report.ownerChangedN}（暫定分割 ${report.splitByProvisionalN} / 独立開始分割 ${report.splitByIndependentN} / 疑い ${report.suspectOwnerN}）`,
    `印刷Panel重複疑い ${report.printedDuplicateSuspects} / PHASE3登録可 ${report.phase3RegistrableN}`,
    report.bankNote,
  ];
  for (const start of report.merged ?? []) {
    lines.push(
      `${start.startKind} ${start.key} p${start.pageNumber} range=${start.rangeKind} bank=${start.bankIdentity} y=${Number(start.top).toFixed(3)}`,
    );
  }
  for (const id of report.unassignedDraftIds ?? []) {
    lines.push(`未所属 ${id}`);
  }
  return lines;
}

export function focusPageStarts(report, pageNumber) {
  return (report?.merged ?? []).filter((row) => Number(row.pageNumber) === Number(pageNumber));
}

export function assignmentOf(report, draftId) {
  return (report?.provisionalAssign?.assignments ?? []).find((row) => row.panelId === draftId) ?? null;
}
