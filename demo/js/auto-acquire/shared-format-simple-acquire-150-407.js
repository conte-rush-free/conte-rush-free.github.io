/**
 * 150.407 isolated simple acquire.
 * Shared format is the only position source for rows and CUT/PIC/TIME.
 * Existing cut-start mark inspection is reused. No page-table re-decision,
 * seeds, fallback, strike, plan C, or count-matching adjustments.
 */
import { parametersForRaster } from "../cut-boundary.js";
import { inspectCutColumnPiece } from "../cut-start-composite.js";
import { applySharedFormatRows, sharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";
import { basicRegistration } from "../../experiments/shared-format-basic-register-150-350/basic.mjs";

export const SIMPLE_SHARED_FORMAT_ACQUIRE = "__CONTE_RUSH_SIMPLE_SHARED_FORMAT_ACQUIRE";

export const SIMPLE_ACQUIRE_DETACHED = Object.freeze([
  {
    name: "runProvisionalDevPipeline locals / Plan C / strong-run",
    reason: "ページ表の行・列で開始を増やしていた。位置は共通フォーマットだけにする。",
  },
  {
    name: "leadingNarrowColumns / recoverFusedCutColumn",
    reason: "ページ表の先頭細列と融合列復元。CUT欄は共通列0を使う。",
  },
  {
    name: "halfSpanFormat",
    reason: "ページ罫で段を再分割する。共通5段を再決定しない。",
  },
  {
    name: "sharedTableTopRepairs",
    reason: "列が空のページで表検出をやり直す。投影済みの共通列を使う。",
  },
  {
    name: "rowLock recoverUncoveredFormatMarks",
    reason: "未被覆の印を補完開始にする。根拠のない開始を確定しない。",
  },
  {
    name: "applySharedFormatRangeHandoff seeds / fallback / combineSupplies / limitStartTops",
    reason: "空slotへのseedとfallbackは取得数を増やす補完。最小構成では不要。",
  },
  {
    name: "picIntrusionHold",
    reason: "開始の抑制補正。今回は印検出の結果だけを使う。",
  },
  {
    name: "strikeExclude",
    reason: "範囲確定の後工程。今回の最小Cut範囲には入れない。",
  },
  {
    name: "BANK suppress / unique OCR cut numbers",
    reason: "表示番号はPDF順の仮番号。認識番号は表示しない。",
  },
]);

function localPicture(page) {
  const structure = page?.structure;
  if (structure?.pictureLeft == null) return null;
  return {
    left: structure.pictureLeft,
    right: structure.pictureRight,
    top: structure.pictureTop,
    bottom: structure.pictureBottom,
  };
}

function labelColumns(columns = []) {
  if (!columns.length) return { cut: null, picture: null, time: null };
  const cut = columns[0] ?? null;
  const picture = columns.reduce((best, column) => (
    !best || (column.right - column.left) > (best.right - best.left) ? column : best
  ), null);
  const time = columns.length > 2 ? columns[columns.length - 1] : null;
  return { cut, picture, time };
}

export function isSimpleSharedFormatAcquireEnabled(options = {}) {
  if (options.simpleSharedFormat === false) return false;
  if (options.simpleSharedFormat === true) return true;
  try {
    return globalThis[SIMPLE_SHARED_FORMAT_ACQUIRE] === true;
  } catch {
    return false;
  }
}

export async function runSimpleSharedFormatAcquire({
  pages = [],
  tableAnalyses = [],
  withPage,
  sharedFormat = null,
} = {}) {
  const template = sharedFormatRows(tableAnalyses);
  if (!template?.applicable) {
    return {
      applied: false,
      reason: template?.reason ?? "shared-format-inapplicable",
      report: { enabled: false, reason: template?.reason ?? "shared-format-inapplicable", productRegister: 0, persist: false },
      drafts: [],
    };
  }
  if (typeof withPage !== "function") {
    return {
      applied: false,
      reason: "page-render-missing",
      report: { enabled: false, reason: "page-render-missing", productRegister: 0, persist: false },
      drafts: [],
    };
  }
  const panels = [];
  const starts = [];
  const held = [];
  const layout = [];
  for (const page of pages) {
    const grid = tableAnalyses.find((item) => item.pageNumber === page.pageNumber);
    const placed = applySharedFormatRows(grid, template, null);
    const pictured = applySharedFormatRows(grid, template, localPicture(page));
    const picture = pictured.picture ?? placed.picture;
    const named = labelColumns(placed.columns);
    layout.push({
      pageNumber: page.pageNumber,
      box: placed.box,
      columnSource: placed.columnSource,
      pictureSource: pictured.pictureSource,
      cut: named.cut,
      picture,
      time: named.time,
      slots: (placed.bodyRows ?? []).length,
    });
    (placed.bodyRows ?? []).forEach((row, index) => {
      const height = row.bottom - row.top;
      const slot = index + 1;
      if (!(height > 0) || !(picture?.right > picture?.left)) return;
      panels.push({
        id: `fmt-${page.pageNumber}-r${slot}`,
        pageNumber: page.pageNumber,
        userPosition: `p${page.pageNumber}:r${slot}`,
        slot,
        x: picture.left,
        y: row.top,
        width: picture.right - picture.left,
        height,
        bottom: row.bottom,
        source: "shared-grid-baseline",
      });
    });
    await withPage(page.pageNumber, ({ imageData }) => {
      const column = named.cut;
      if (!imageData?.data || !column || !(column.right > column.left)) return;
      const parameters = parametersForRaster(imageData.width);
      const pictureLocated = Number.isFinite(picture?.left);
      (placed.bodyRows ?? []).forEach((row, index) => {
        const slot = index + 1;
        const cell = {
          x: column.left * imageData.width,
          right: column.right * imageData.width,
          y: row.top * imageData.height,
          bottom: row.bottom * imageData.height,
        };
        const inspected = inspectCutColumnPiece({
          imageData,
          cell,
          parameters,
          pictureLocated,
        });
        const userPosition = `p${page.pageNumber}:r${slot}`;
        const observation = {
          userPosition,
          pageNumber: page.pageNumber,
          slot,
          top: row.top,
          bottom: row.bottom,
          candidate: inspected.candidate === true,
          origin: inspected.origin ?? null,
          shaped: inspected.shaped === true,
          reasons: inspected.reasons ?? [],
        };
        if (inspected.candidate === true && inspected.shaped === true) {
          starts.push({
            key: `sf-${page.pageNumber}-r${slot}`,
            userPosition,
            pageNumber: page.pageNumber,
            slot,
            top: row.top,
            startKind: "confirmed-t5",
            rangeKind: "confirmed",
            origin: inspected.origin,
            officialCandidate: true,
            bankIdentity: "not-plan-c",
            numberOrigin: "unresolved",
          });
        } else if (inspected.origin && inspected.origin !== "unread") {
          held.push(observation);
        }
      });
    });
  }
  const plan = basicRegistration({ panels, starts });
  const assignments = plan.panelPlans.map((row) => ({
    panelId: row.id,
    cutKey: row.cutKey,
    assigned: row.assigned === true,
    membershipClass: row.assigned === true ? "range" : "unassigned",
    userPosition: row.userPosition ?? null,
  }));
  const unassignedDraftIds = assignments.filter((row) => !row.assigned).map((row) => row.panelId);
  const merged = plan.cuts.map((cut, documentOrder) => {
    const start = starts.find((row) => row.key === cut.startKey);
    return {
      ...start,
      key: cut.startKey,
      documentOrder,
      rangeKind: "confirmed",
      startKind: start?.startKind ?? "confirmed-t5",
    };
  });
  const report = {
    enabled: true,
    productRegister: 0,
    persist: false,
    simpleSharedFormat: true,
    detached: SIMPLE_ACQUIRE_DETACHED,
    template: {
      applicable: true,
      columnCount: (template.columns ?? []).length,
      bodyRows: (template.bodyRows ?? []).length,
      picture: template.picture ?? null,
    },
    sharedPicture: {
      pictureLeft: sharedFormat?.pictureLeft ?? null,
      pictureRight: sharedFormat?.pictureRight ?? null,
    },
    layout,
    heldStarts: held.filter((row) => row.candidate !== true),
    heldN: held.length,
    confirmed: merged,
    provisional: [],
    merged,
    confirmedN: merged.length,
    provisionalN: 0,
    assigned: plan.assignedPanels,
    unassigned: plan.unassignedPanels,
    unassignedDraftIds,
    unionN: panels.length,
    union: { union: panels, baseline: [], complements: [] },
    printedFormat: { drafts: panels },
    provisionalAssign: {
      assignments,
      assigned: plan.assignedPanels,
      unassigned: plan.unassignedPanels,
    },
    rowLockShadow: {
      assignments,
      assigned: plan.assignedPanels,
      unassigned: plan.unassignedPanels,
      simple: true,
      marginKept: [],
      sameRowHeld: [],
      picIntrusionWithheld: [],
      localKeyMismatches: [],
    },
    reach: { A: true, B: false, C: false, D: false, E: false },
    stopAt: "simple-shared-format-acquire",
    stopReasons: ["共通フォーマットのCUT欄印から範囲を作った"],
    existingLost: 0,
    ownerChangedN: 0,
    splitByProvisionalN: 0,
    splitByIndependentN: 0,
    suspectOwnerN: 0,
    printedDuplicateSuspects: 0,
    phase3RegistrableN: merged.length,
    baselineN: 0,
    complementN: 0,
    duplicateAuto: 0,
    provisionalRangeN: 0,
    confirmedRangeN: merged.length,
    bankNote: "BANK未使用。表示番号はPDF順の仮番号。",
    strike: { enabled: false, excludedDraftIds: [], spans: [], unmeasuredPages: [] },
    sharedFormatRange: {
      applied: true,
      simple: true,
      oldFrameMembership: false,
      provisionalPanels: panels.length,
      boundaries: merged.length,
      held: held.length,
      addedSeeds: 0,
      ranges: plan.cutRanges,
      assigned: plan.assignedPanels,
      unassigned: plan.unassignedPanels,
      pdfOrder: plan.pdfOrder === true,
    },
    usedRejectedBankClassifier: false,
    pageSpecificBankExclusion: false,
  };
  return { applied: true, reason: null, report, drafts: panels };
}
