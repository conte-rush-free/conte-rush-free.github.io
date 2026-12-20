/**
 * Dev-only 150.234: commit 232 ranges + 189 assign into existing Panel/Cut/Timeline
 * stores as reviewState=provisional. Default OFF. Does not change PHASE3, T1–T5,
 * 189, UNION, persist schema, or Rush snapshot rules for confirmed cuts.
 */

import { evenPlacements, isTimelineComplete } from "../timeline-store.js?v=p7-2";
import { classifyRegistration } from "../cut-registration-eligibility.js?v=phase3-cut-003";
import { displayNumberLabel, markNumberEdited } from "./cut-number-dev-ui-shadow.js";
import {
  PROVISIONAL_DURATION_FRAMES,
  physicalDocumentOrder,
  previewCutsFromProvisionalSession,
} from "./cut-order-upstream-shadow.js";
import {
  bankRecordMap,
  classifyBankForSuppression,
  isBankStartSuppressEnabled,
  summarizeBankSuppression,
} from "./cut-bank-start-suppression-shadow.js";
import { traceUnionPanelIntegrity } from "./cut-bank-panel-integrity-shadow.js";

export const CUT_PROVISIONAL_DEV_REGISTER_GLOBAL = "__CONTE_RUSH_CUT_PROVISIONAL_DEV_REGISTER";

export const PROVISIONAL_PIPELINE_OFF = Object.freeze({
  flagOff: "flag-off",
  restored: "restored-frames-pipeline-not-kept",
  error: "pipeline-error",
});

export function inactiveProvisionalDiagnosis({
  reason = PROVISIONAL_PIPELINE_OFF.flagOff,
  frameN = 0,
  pipelineError = null,
} = {}) {
  const report = {
    enabled: false,
    reason,
    productRegister: 0,
    persist: false,
    restoredFrameN: frameN,
    pipelineError,
  };
  report.lines = inactiveProvisionalLines(report);
  return report;
}

export function inactiveProvisionalLines(report) {
  if (report?.reason === PROVISIONAL_PIPELINE_OFF.restored) {
    return [
      `開発用暫定経路: 未保持（仮Frame ${report.restoredFrameN ?? 0}件は復元済み）`,
      "暫定Cut診断はRAMのみで、保存・再読込後は残りません。",
      "同じ検証範囲で自動取得をもう一度実行してください。",
    ];
  }
  if (report?.reason === PROVISIONAL_PIPELINE_OFF.error) {
    return [
      "開発用暫定経路: 診断失敗（仮Frameは保持）",
      String(report.pipelineError || "runProvisionalDevPipeline"),
    ];
  }
  return ["開発用暫定経路: OFF（現行の仮Frame・Cutグループのまま）"];
}

export function provisionalRegisterGateMessage(report, options = {}) {
  if (!isProvisionalDevRegisterEnabled(options)) return null;
  if (report?.enabled) return "";
  if (report?.reason === PROVISIONAL_PIPELINE_OFF.restored) {
    return "暫定Cut診断は保存されていません。自動取得をもう一度実行してください。";
  }
  if (report?.reason === PROVISIONAL_PIPELINE_OFF.error) {
    return "暫定Cut診断に失敗したため登録できません。自動取得をやり直してください。";
  }
  return "暫定診断がありません。";
}

export function isProvisionalDevRegisterEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.enabled === true) return true;
  if (options.enabled === false) return false;
  try {
    return globalThis[CUT_PROVISIONAL_DEV_REGISTER_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function emptyProvisionalSession() {
  return {
    active: false,
    persist: false,
    productRegister: 0,
    playbackEligible: false,
    cutIds: new Set(),
    panelIds: new Set(),
    confirmedCutIds: new Set(),
    metaByCutId: new Map(),
  };
}

function asSet(value) {
  return value instanceof Set ? value : new Set(value ?? []);
}

function isIdentifiedBank(meta) {
  return meta?.bankIdentity === "bank" || meta?.bankIdentity === "identified-bank";
}

function isUnresolvedBank(meta) {
  return meta?.bankIdentity === "unknown" && meta?.startKind === "provisional-plan-c";
}

function recognizedInteger(start) {
  if (start?.numberOrigin !== "recognized" && start?.numberOrigin !== "ocr") return null;
  const value = Number(start.recognizedNumber ?? start.integer ?? start.cutNumber);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Registered cuts receive 1, 2, 3... in PDF order once per plan.
 * A recognized OCR integer stays on recognizedNumber. It is not the cutNumber.
 * A repeated recognized integer is recorded as a conflict and is not registered twice.
 */
export function assignProvisionalCutNumbers(cuts = []) {
  const ordered = [...cuts].sort((left, right) => (
    Number(left?.documentOrder ?? 0) - Number(right?.documentOrder ?? 0)
  ));
  const used = new Set();
  const duplicateRecognized = [];
  for (const cut of ordered) {
    const recognized = recognizedInteger(cut);
    if (recognized == null) continue;
    cut.recognizedNumber = recognized;
    const text = String(recognized);
    if (used.has(text)) {
      duplicateRecognized.push(recognized);
      cut.numberConflict = "duplicate-recognized";
      cut.numberOrigin = "provisional";
      continue;
    }
    cut.numberOrigin = "recognized";
    cut.numberConflict = null;
    used.add(text);
  }
  for (let index = 0; index < ordered.length; index += 1) {
    const cut = ordered[index];
    cut.cutNumber = String(index + 1);
    if (cut.numberOrigin !== "recognized") {
      cut.numberOrigin = "provisional";
    }
    if (!cut.numberConflict) cut.numberConflict = null;
  }
  const numbers = ordered.map((cut) => Number(cut.cutNumber));
  const numberSortMatchesDocumentOrder = numbers.every((value, index) => (
    Number.isInteger(value) && (index === 0 || value > numbers[index - 1])
  ));
  return {
    cuts: ordered,
    numberSortMatchesDocumentOrder,
    duplicateRecognized,
    missing: [],
  };
}

function draftMap(unionDrafts = []) {
  const map = new Map();
  for (const draft of unionDrafts) {
    if (draft?.id) map.set(draft.id, draft);
  }
  return map;
}

function strikeHold(draftIds, options) {
  if (options.strikeExclude !== true) return { kept: draftIds, excluded: [] };
  const held = new Set(options.excludedDraftIds ?? []);
  const kept = [];
  const excluded = [];
  for (const draftId of draftIds) {
    if (held.has(draftId)) excluded.push(draftId);
    else kept.push(draftId);
  }
  return { kept, excluded };
}

export function provisionalDurationFrames(startKey, panelCount, byStartKey) {
  const proposed = typeof byStartKey?.get === "function" ? byStartKey.get(startKey) : undefined;
  const panels = Number.isInteger(panelCount) && panelCount > 0 ? panelCount : 0;
  if (Number.isInteger(proposed) && proposed >= 1 && proposed >= Math.max(panels, 1)) {
    return { durationFrames: proposed, durationFramesSource: "candidate" };
  }
  if (Number.isInteger(proposed) && proposed >= 1) {
    return { durationFrames: PROVISIONAL_DURATION_FRAMES, durationFramesSource: "candidate-too-short" };
  }
  return { durationFrames: PROVISIONAL_DURATION_FRAMES, durationFramesSource: "temporary" };
}

export function planProvisionalDevRegistration(report = {}, options = {}) {
  if (!isProvisionalDevRegisterEnabled(options)) {
    return {
      ok: false,
      enabled: false,
      persist: false,
      productRegister: 0,
      message: "開発用暫定登録フラグがOFFです。",
    };
  }
  if (!report?.enabled) {
    return { ok: false, enabled: true, persist: false, productRegister: 0, message: "暫定診断がありません。" };
  }
  const drafts = draftMap(report.union?.union ?? []);
  const assignments = report.provisionalAssign?.assignments ?? [];
  const assignedByCut = new Map();
  const usedDrafts = new Set();
  for (const row of assignments) {
    if (!row?.assigned || !row.cutKey || !row.panelId) continue;
    if (usedDrafts.has(row.panelId)) {
      return { ok: false, enabled: true, persist: false, productRegister: 0, message: "同じdraftが複数Cutに自動所属しています。" };
    }
    usedDrafts.add(row.panelId);
    const list = assignedByCut.get(row.cutKey) ?? [];
    list.push(row.panelId);
    assignedByCut.set(row.cutKey, list);
  }
  const unassignedDraftIds = (report.unassignedDraftIds ?? []).slice();
  const cuts = [];
  const panels = [];
  let panelSerial = 1;
  const orderedStarts = physicalDocumentOrder(report.merged ?? []);
  const recordsByKey = bankRecordMap(options.bankRecords);
  const suppressEnabled = isBankStartSuppressEnabled(options);
  const bankDecisions = [];
  for (const start of orderedStarts) {
    const draftIds = assignedByCut.get(start.key) ?? [];
    const decision = classifyBankForSuppression(recordsByKey.get(start.key) ?? {
      startKey: start.key,
      bankIdentity: start.bankIdentity ?? null,
      bankReason: start.bankReason ?? null,
      raw: start.raw ?? null,
      integer: start.integer ?? null,
    });
    const row = {
      startKey: start.key,
      startKind: start.startKind,
      documentOrder: start.documentOrder,
      class: decision.class,
      bankIdentity: decision.bankIdentity,
      bankReason: decision.bankReason,
      suppressCut: decision.suppressCut,
      suppressed: false,
      keepStart: true,
      draftIds,
    };
    if (suppressEnabled && decision.suppressCut) {
      row.suppressed = true;
      for (const draftId of draftIds) {
        if (!unassignedDraftIds.includes(draftId)) unassignedDraftIds.push(draftId);
      }
      bankDecisions.push(row);
      continue;
    }
    bankDecisions.push(row);
    const hold = strikeHold(draftIds, options);
    row.excludedByStrike = hold.excluded;
    if (draftIds.length === 0) continue;
    const planByDraft = new Map();
    for (const draftId of draftIds) {
      const draft = drafts.get(draftId);
      if (!draft) {
        return { ok: false, enabled: true, persist: false, productRegister: 0, message: `draft ${draftId} の矩形がありません。` };
      }
      const planId = `prov-panel-${panelSerial}`;
      panelSerial += 1;
      planByDraft.set(draftId, planId);
      panels.push({
        planId,
        draftId,
        pageNumber: draft.pageNumber,
        x: draft.x,
        y: draft.y,
        width: draft.width,
        height: draft.height,
        strikeExcluded: hold.excluded.includes(draftId),
      });
    }
    const planPanelIds = hold.kept.map((draftId) => planByDraft.get(draftId));
    const adopted = provisionalDurationFrames(
      start.key,
      planPanelIds.length,
      options.durationFramesByStartKey,
    );
    const durationFrames = adopted.durationFrames;
    if (planPanelIds.length === 0) {
      cuts.push({
        startKey: start.key,
        startKind: start.startKind,
        rangeKind: start.rangeKind,
        bankIdentity: start.bankIdentity ?? "unknown",
        reviewState: "provisional",
        durationOrigin: "temporary",
        playbackEligible: false,
        documentOrder: start.documentOrder,
        pageNumber: start.pageNumber ?? null,
        rowIndex: Number.isInteger(start.rowIndex) ? start.rowIndex : null,
        numberOrigin: start.numberOrigin === "recognized" || start.numberOrigin === "ocr"
          ? "recognized"
          : "unread",
        recognizedNumber: recognizedInteger(start),
        cutNumber: "",
        durationFrames,
        durationFramesSource: adopted.durationFramesSource,
        planPanelIds: [],
        placements: [],
        withheld: true,
        withholdReason: "strike-span",
        excludedDraftIds: hold.excluded,
      });
      continue;
    }
    const placed = evenPlacements(durationFrames, planPanelIds);
    if (!placed.ok) {
      return { ok: false, enabled: true, persist: false, productRegister: 0, message: placed.message };
    }
    cuts.push({
      startKey: start.key,
      startKind: start.startKind,
      rangeKind: start.rangeKind,
      bankIdentity: start.bankIdentity ?? "unknown",
      reviewState: "provisional",
      durationOrigin: "temporary",
      playbackEligible: false,
      documentOrder: start.documentOrder,
      pageNumber: start.pageNumber ?? null,
      rowIndex: Number.isInteger(start.rowIndex) ? start.rowIndex : null,
      startKey: start.key,
      numberOrigin: start.numberOrigin === "recognized" || start.numberOrigin === "ocr"
        ? "recognized"
        : "unread",
      recognizedNumber: recognizedInteger(start),
      cutNumber: "",
      durationFrames,
      durationFramesSource: adopted.durationFramesSource,
      planPanelIds,
      withheld: false,
      excludedDraftIds: hold.excluded,
      placements: placed.placements.map((item) => ({
        id: item.id,
        planPanelId: item.panelId,
        startFrame: item.startFrame,
        durationFrames: item.durationFrames,
      })),
    });
  }
  const usedDraftIds = new Set(panels.map((panel) => panel.draftId));
  for (const draftId of unassignedDraftIds) {
    if (usedDraftIds.has(draftId)) continue;
    const draft = drafts.get(draftId);
    if (!draft) continue;
    const planId = `prov-panel-${panelSerial}`;
    panelSerial += 1;
    usedDraftIds.add(draftId);
    panels.push({
      planId,
      draftId,
      pool: true,
      pageNumber: draft.pageNumber,
      x: draft.x,
      y: draft.y,
      width: draft.width,
      height: draft.height,
    });
  }
  const withheldCuts = cuts.filter((cut) => cut.withheld === true);
  const numbering = assignProvisionalCutNumbers(
    cuts.filter((cut) => cut.withheld !== true && (cut.planPanelIds?.length ?? 0) > 0),
  );
  const committedCuts = numbering.cuts;
  const strikeExcluded = panels.filter((panel) => panel.strikeExcluded).map((panel) => panel.draftId);
  return {
    ok: true,
    enabled: true,
    persist: false,
    productRegister: 0,
    playbackEligible: false,
    phase3Unchanged: true,
    panels,
    cuts: committedCuts,
    numbering,
    strike: {
      enabled: options.strikeExclude === true,
      excludedDraftIds: strikeExcluded,
      withheldStarts: withheldCuts.map((cut) => ({
        startKey: cut.startKey,
        documentOrder: cut.documentOrder,
        cutNumber: null,
        excludedDraftIds: cut.excludedDraftIds ?? [],
      })),
      provisionalPanelN: panels.length,
      registeredPanelN: panels.length - strikeExcluded.length,
    },
    unassignedDraftIds,
    confirmedBoundaryN: (report.merged ?? []).filter((row) => row.startKind === "confirmed-t5").length,
    planCBoundaryN: (report.merged ?? []).filter((row) => row.startKind === "provisional-plan-c").length,
    registrableConfirmedCuts: 0,
    mergedUnchanged: true,
    bankSuppression: {
      enabled: suppressEnabled,
      ...summarizeBankSuppression(bankDecisions),
      decisions: bankDecisions,
    },
    panelIntegrity: traceUnionPanelIntegrity({
      unionDrafts: report.union?.union ?? [],
      assignments: report.provisionalAssign?.assignments ?? [],
      plan: {
        panels,
        cuts: committedCuts,
        unassignedDraftIds,
        bankSuppression: { decisions: bankDecisions },
      },
    }),
  };
}

export function commitProvisionalDevRegistration(plan, {
  panelStore,
  cutStore,
  timelineStore,
} = {}) {
  if (!plan?.ok) {
    return { ok: false, committed: false, persist: false, message: plan?.message || "暫定登録計画が未完成です。" };
  }
  if (!panelStore || !cutStore || !timelineStore) {
    return { ok: false, committed: false, persist: false, message: "登録先がありません。" };
  }
  const existingPanels = panelStore.listAll?.() ?? [];
  const existingCuts = cutStore.listAll?.() ?? [];
  const panelByDraft = new Map();
  for (const panel of existingPanels) {
    if (panel?.sourceDraftId) panelByDraft.set(panel.sourceDraftId, panel.id);
  }
  const usedNumbers = new Set(existingCuts.map((cut) => String(cut.cutNumber)));
  const usedStartKeys = new Set(existingCuts.map((cut) => cut.startKey).filter(Boolean));
  const ownedPanelIds = new Set(existingCuts.flatMap((cut) => cut.panelIds ?? []));
  let nextNumber = existingCuts.reduce((max, cut) => {
    const value = Number(cut.cutNumber);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);
  const panelIds = [];
  const cutIds = [];
  const metaByCutId = new Map();
  const idMap = new Map();
  try {
    for (const item of plan.panels) {
      const reused = item.draftId ? panelByDraft.get(item.draftId) : null;
      if (reused) {
        idMap.set(item.planId, reused);
        continue;
      }
      const panel = panelStore.add({
        pageNumber: item.pageNumber,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        sourceDraftId: item.draftId,
      });
      if (!panel?.id) throw new Error("Panelを作れませんでした。");
      panelIds.push(panel.id);
      idMap.set(item.planId, panel.id);
      if (item.draftId) panelByDraft.set(item.draftId, panel.id);
    }
    for (const cut of plan.cuts) {
      if (cut.startKey && usedStartKeys.has(cut.startKey)) continue;
      const memberIds = cut.planPanelIds.map((planId) => idMap.get(planId));
      if (memberIds.some((id) => !id)) throw new Error("Panelの対応が欠けています。");
      if (memberIds.length > 0 && memberIds.every((id) => ownedPanelIds.has(id))) continue;
      let cutNumber = String(cut.cutNumber);
      if (existingCuts.length > 0) {
        nextNumber += 1;
        cutNumber = String(nextNumber);
      } else if (usedNumbers.has(cutNumber)) {
        while (usedNumbers.has(cutNumber)) {
          nextNumber += 1;
          cutNumber = String(nextNumber);
        }
      }
      usedNumbers.add(cutNumber);
      const added = cutStore.add({
        cutNumber,
        durationFrames: cut.durationFrames,
        panelIds: memberIds,
        documentOrder: cut.documentOrder,
        pageNumber: cut.pageNumber,
        rowIndex: cut.rowIndex,
        reviewState: cut.reviewState,
        numberOrigin: cut.numberOrigin,
        recognizedNumber: cut.recognizedNumber ?? null,
        numberConflict: cut.numberConflict ?? null,
        startKey: cut.startKey,
      });
      if (!added?.id) throw new Error("Cutを作れませんでした。");
      cutIds.push(added.id);
      for (const id of memberIds) ownedPanelIds.add(id);
      metaByCutId.set(added.id, {
        startKey: cut.startKey,
        startKind: cut.startKind,
        rangeKind: cut.rangeKind,
        bankIdentity: cut.bankIdentity,
        reviewState: "provisional",
        numberOrigin: cut.numberOrigin,
        durationOrigin: "temporary",
        playbackEligible: false,
        documentOrder: cut.documentOrder,
      });
      const placements = cut.placements.map((item) => ({
        id: item.id,
        panelId: idMap.get(item.planPanelId),
        startFrame: item.startFrame,
        durationFrames: item.durationFrames,
      }));
      timelineStore.create(added.id, placements);
      const timeline = timelineStore.getByCutId(added.id);
      if (!isTimelineComplete(added, timeline)) throw new Error("Timeline配置が未完成です。");
    }
  } catch (error) {
    for (const cutId of cutIds) timelineStore.removeByCutId?.(cutId);
    for (const cutId of cutIds) cutStore.remove?.(cutId);
    for (const panelId of panelIds) panelStore.remove?.(panelId);
    return { ok: false, committed: false, persist: false, message: error.message };
  }
  if (cutIds.length === 0) {
    for (const cutId of cutIds) timelineStore.removeByCutId?.(cutId);
    for (const cutId of cutIds) cutStore.remove?.(cutId);
    for (const panelId of panelIds) panelStore.remove?.(panelId);
    return {
      ok: false,
      committed: false,
      persist: false,
      message: "追加できるCutがありません。",
    };
  }
  return {
    ok: true,
    committed: true,
    persist: false,
    productRegister: 0,
    playbackEligible: false,
    panelIds,
    cutIds,
    session: {
      active: true,
      persist: false,
      productRegister: 0,
      playbackEligible: false,
      cutIds: new Set(cutIds),
      panelIds: new Set(panelIds),
      confirmedCutIds: new Set(),
      metaByCutId,
      bankSuppression: plan.bankSuppression ?? null,
    },
  };
}

export function diagnoseProvisionalEvidence({ cut, meta, timeline, group } = {}) {
  const panelCount = cut?.panelIds?.length ?? 0;
  const startKind = meta?.startKind ?? null;
  const start = {
    origin: startKind === "confirmed-t5"
      ? "research-t5"
      : startKind === "provisional-plan-c"
        ? "provisional-plan-c"
        : "unread",
    reason: startKind === "confirmed-t5"
      ? "confirmed-t5は開始研究分類であり正式確定Cutではない"
      : startKind === "provisional-plan-c"
        ? "案Cの暫定開始境界"
        : "開始境界の根拠がない",
  };
  const end = {
    origin: meta?.rangeKind === "confirmed" ? "research-range" : "provisional",
    reason: meta?.rangeKind === "confirmed"
      ? "研究上の範囲ラベルでありPHASE3の1行閉じではない"
      : "終了境界がPHASE3条件で閉じていない",
  };
  const number = {
    origin: meta?.numberOrigin ?? "unread",
    reason: meta?.numberOrigin === "recognized"
      ? null
      : meta?.numberOrigin === "edited"
        ? "編集された番号は認識番号ではない"
        : "番号が未確定",
  };
  const duration = {
    origin: meta?.durationOrigin ?? "unread",
    reason: meta?.durationOrigin === "recognized"
      ? null
      : meta?.durationOrigin === "edited"
        ? "編集された尺は認識尺ではない"
        : "尺が未確定",
  };
  const membership = {
    origin: panelCount > 0 ? "assigned" : "unassigned",
    reason: panelCount > 0 ? null : "PanelのないCutは登録しない",
  };
  const timelineComplete = Boolean(cut && timeline && isTimelineComplete(cut, timeline));
  const evenUnread = Number.isInteger(cut?.durationFrames)
    && cut.durationFrames === panelCount
    && panelCount >= 1;
  const evenTemporary72 = Number.isInteger(cut?.durationFrames)
    && cut.durationFrames === PROVISIONAL_DURATION_FRAMES
    && (meta?.durationOrigin === "temporary" || meta?.durationOrigin === "unread");
  const timelineAxis = {
    origin: timelineComplete ? ((evenUnread || evenTemporary72) ? "even-unread" : "complete") : "incomplete",
    reason: timelineComplete
      ? (evenTemporary72
        ? "未読尺の暫定3+0（72f）均等配置。認識尺ではない"
        : (evenUnread ? "未読尺のためPanel数=総尺の均等配置（1Panelなら1fは意図した暫定表示）" : null))
      : "Timelineが未完成",
  };
  const bank = {
    origin: isIdentifiedBank(meta)
      ? "identified-bank"
      : isUnresolvedBank(meta)
        ? "unknown-suspect"
        : "not-plan-c",
    reason: isIdentifiedBank(meta)
      ? "BANKはCut開始として確定しない"
      : isUnresolvedBank(meta)
        ? "BANKと番号を識別できないため暫定のまま"
        : null,
  };
  const reasons = [];
  if (isIdentifiedBank(meta)) reasons.push(bank.reason);
  if (isUnresolvedBank(meta)) reasons.push(bank.reason);
  if (number.reason) reasons.push(number.reason);
  if (duration.reason) reasons.push(duration.reason);
  if (membership.reason) reasons.push(membership.reason);
  if (timelineAxis.origin === "incomplete") reasons.push(timelineAxis.reason);
  let phase3 = null;
  if (!group) {
    reasons.push("PHASE3グループがない");
  } else {
    phase3 = classifyRegistration(group);
    if (!phase3.registrable) {
      for (const reason of phase3.reasons ?? []) reasons.push(reason);
    }
  }
  const uniqueReasons = [...new Set(reasons.filter(Boolean))];
  const confirmable = uniqueReasons.length === 0
    && phase3?.registrable === true
    && meta?.numberOrigin === "recognized"
    && meta?.durationOrigin === "recognized"
    && !isIdentifiedBank(meta)
    && !isUnresolvedBank(meta);
  return {
    cutId: cut?.id ?? null,
    startKey: meta?.startKey ?? null,
    reviewState: meta?.reviewState ?? "provisional",
    start,
    end,
    number,
    duration,
    membership,
    timeline: timelineAxis,
    bank,
    phase3Registrable: phase3?.registrable === true,
    confirmable,
    reasons: uniqueReasons,
    missingNumberOrDuration: number.origin !== "recognized" || duration.origin !== "recognized",
    missingBoundary: !phase3?.registrable && (number.origin === "recognized" && duration.origin === "recognized"),
  };
}

export function diagnoseProvisionalSession({
  session,
  cuts = [],
  timelines = [],
  groupsByDraftId = new Map(),
} = {}) {
  const metaByCutId = session?.metaByCutId instanceof Map ? session.metaByCutId : new Map();
  const timelineByCut = new Map((timelines ?? []).map((row) => [row.cutId, row]));
  const rows = [];
  for (const cut of cuts) {
    const meta = metaByCutId.get(cut.id);
    if (!meta || meta.reviewState !== "provisional") continue;
    const group = groupsByDraftId.get(cut.panelIds?.[0])
      ?? groupsByDraftId.get(meta.startKey)
      ?? null;
    rows.push(diagnoseProvisionalEvidence({
      cut,
      meta,
      timeline: timelineByCut.get(cut.id),
      group,
    }));
  }
  const confirmable = rows.filter((row) => row.confirmable);
  const unread = rows.filter((row) => row.missingNumberOrDuration);
  const bankHeld = rows.filter((row) => row.bank.origin !== "not-plan-c");
  const byReason = new Map();
  for (const row of rows) {
    for (const reason of row.reasons) {
      byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
    }
  }
  return {
    total: rows.length,
    confirmableN: confirmable.length,
    confirmableIds: confirmable.map((row) => row.cutId),
    needsReviewN: rows.length - confirmable.length,
    unreadNumberOrDurationN: unread.length,
    bankHeldN: bankHeld.length,
    reasonCounts: [...byReason.entries()].map(([reason, n]) => ({ reason, n })),
    rows,
  };
}

export function noteProvisionalEdit(session, cutId, nextDisplay) {
  const meta = session?.metaByCutId?.get?.(cutId);
  if (!meta || meta.reviewState !== "provisional") {
    return { edited: false, promoted: false };
  }
  if (meta.numberOrigin !== "recognized") meta.numberOrigin = "edited";
  if (meta.durationOrigin !== "recognized") meta.durationOrigin = "edited";
  if (meta.numberSidecar) markNumberEdited(session, cutId, nextDisplay);
  return { edited: true, promoted: false, reviewState: "provisional" };
}

export function confirmProvisionalCuts(session, {
  cutIds = [],
  cuts = [],
  timelines = [],
  groupsByDraftId = new Map(),
} = {}) {
  if (!session?.active) {
    return { ok: false, promoted: [], message: "暫定sessionがありません。" };
  }
  const cutById = new Map((cuts ?? []).map((cut) => [cut.id, cut]));
  const timelineByCut = new Map((timelines ?? []).map((row) => [row.cutId, row]));
  const promoted = [];
  const rejected = [];
  for (const cutId of cutIds) {
    const cut = cutById.get(cutId);
    const meta = session.metaByCutId.get(cutId);
    const diagnosis = diagnoseProvisionalEvidence({
      cut,
      meta,
      timeline: timelineByCut.get(cutId),
      group: groupsByDraftId.get(cut?.panelIds?.[0]) ?? groupsByDraftId.get(meta?.startKey) ?? null,
    });
    if (!diagnosis.confirmable) {
      rejected.push({ cutId, reasons: diagnosis.reasons });
      continue;
    }
    session.cutIds.delete(cutId);
    session.confirmedCutIds.add(cutId);
    for (const panelId of cut.panelIds ?? []) session.panelIds.delete(panelId);
    meta.reviewState = "confirmed";
    meta.playbackEligible = true;
    promoted.push(cutId);
  }
  session.playbackEligible = session.confirmedCutIds.size > 0;
  session.persist = session.confirmedCutIds.size > 0;
  return {
    ok: rejected.length === 0,
    promoted,
    rejected,
    persist: session.persist,
    remainingProvisionalN: session.cutIds.size,
  };
}

function referencedPanelIds(cuts) {
  const ids = new Set();
  for (const cut of cuts ?? []) {
    for (const panelId of cut.panelIds ?? []) ids.add(panelId);
  }
  return ids;
}

export function omitProvisionalSessionFromPersist(state, session) {
  if (!session?.active) return state;
  const provisionalCutIds = asSet(session.cutIds);
  const cuts = (state.cuts ?? []).filter((row) => !provisionalCutIds.has(row.id));
  const keepPanels = referencedPanelIds(cuts);
  const panels = (state.panels ?? []).filter((row) => keepPanels.has(row.id));
  const keptPanelIds = new Set(panels.map((row) => row.id));
  const cutsSafe = cuts.filter((cut) => (cut.panelIds ?? []).every((id) => keptPanelIds.has(id)));
  const safeCutIds = new Set(cutsSafe.map((row) => row.id));
  return {
    ...state,
    panels,
    cuts: cutsSafe,
    timelines: (state.timelines ?? []).filter((row) => safeCutIds.has(row.cutId)),
    motions: (state.motions ?? []).filter((row) => safeCutIds.has(row.cutId)),
    researchTrace: (state.researchTrace ?? []).filter((row) => safeCutIds.has(row.cutId)),
  };
}

export function playbackCutsFromProvisionalSession(session, cuts = []) {
  if (!session?.active) return { blocked: false, cuts };
  const provisionalCutIds = asSet(session.cutIds);
  const playable = (cuts ?? []).filter((cut) => !provisionalCutIds.has(cut.id));
  if (playable.length === 0) {
    return {
      blocked: true,
      cuts: [],
      message: "要確認の暫定CutはMP4 / 正式保存に渡しません。",
    };
  }
  return { blocked: false, cuts: playable };
}

export { previewCutsFromProvisionalSession };

export function rushBlockedByProvisionalSession(session, cuts = []) {
  return playbackCutsFromProvisionalSession(session, cuts);
}

const DEV_LABEL = /要確認|prov-|draft-|\d+:\d+/;

export function cutDisplayLabel(cut) {
  const number = String(cut?.cutNumber ?? "").trim();
  if (!number || DEV_LABEL.test(number)) return "";
  return number;
}

export function cutReviewLabel(cut, session) {
  const meta = session?.metaByCutId?.get?.(cut?.id);
  if (cut?.numberOrigin === "provisional" || cut?.numberOrigin === "recognized" || cut?.numberOrigin === "edited") {
    return cutDisplayLabel(cut);
  }
  if ((!meta || meta.reviewState !== "provisional") && cut?.reviewState !== "provisional" && cut?.numberOrigin !== "unread") {
    return cutDisplayLabel(cut) || (cut?.cutNumber ?? "");
  }
  if (meta?.numberSidecar) {
    let label = displayNumberLabel(cut, meta.numberSidecar);
    if (isUnresolvedBank(meta) && meta.numberSidecar.state !== "bank" && !label.includes("BANK")) {
      label += " BANK疑い";
    }
    return label;
  }
  const bank = meta && isUnresolvedBank(meta) ? " BANK疑い" : "";
  const label = cutDisplayLabel(cut);
  return label ? `${label}${bank}` : bank.trim();
}
