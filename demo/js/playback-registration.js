// Register playback cuts into the existing Panel, Cut, and Timeline stores.
// The plan is finished in memory. A failed check writes nothing.

import { orderCutsForPlayback } from "./cut-order.js";
import { evenPlacements, isTimelineComplete } from "./timeline-store.js?v=p7-2";

function fail(message) {
  return { ok: false, message };
}

function finiteCrop(draft) {
  return [draft?.x, draft?.y, draft?.width, draft?.height].every(Number.isFinite)
    && draft.width > 0
    && draft.height > 0;
}

export function planPlaybackRegistration({
  playbackCuts = [],
  drafts = [],
  pageCount = null,
  pdfReady = false,
} = {}) {
  if (!pdfReady) return fail("PDFが読み込まれていません。");
  if (!Array.isArray(playbackCuts) || playbackCuts.length === 0) {
    return fail("登録するCutがありません。");
  }
  const draftById = new Map();
  for (const draft of drafts ?? []) {
    if (!draft?.id || draftById.has(draft.id)) return fail("仮FrameのIDが重複しています。");
    draftById.set(draft.id, draft);
  }
  const seen = new Set();
  const panels = [];
  const cuts = [];
  let panelSerial = 1;
  for (const source of playbackCuts) {
    const draftIds = source?.draftIds ?? [];
    if (draftIds.length < 1) return fail("PanelのないCutがあります。");
    const planPanelIds = [];
    for (const draftId of draftIds) {
      if (seen.has(draftId)) return fail("同じ仮Frameが複数のCutに入っています。");
      const draft = draftById.get(draftId);
      if (!draft) return fail("存在しない仮Frameがあります。");
      if (
        !Number.isInteger(draft.pageNumber)
        || draft.pageNumber < 1
        || (pageCount != null && draft.pageNumber > pageCount)
      ) {
        return fail("仮FrameのページがPDFにありません。");
      }
      if (!finiteCrop(draft)) return fail("仮Frameの矩形が不正です。");
      if ([draft.x, draft.y, draft.width, draft.height].some((value) => value < 0 || value > 1)) {
        return fail("仮Frameの矩形が不正です。");
      }
      const planId = `plan-panel-${panelSerial}`;
      panelSerial += 1;
      seen.add(draftId);
      planPanelIds.push(planId);
      panels.push({
        planId,
        draftId,
        pageNumber: draft.pageNumber,
        x: draft.x,
        y: draft.y,
        width: draft.width,
        height: draft.height,
      });
    }
    const cutNumber = String(source.playbackNumber ?? "").trim();
    if (!cutNumber) return fail("Cut番号がありません。");
    const durationFrames = source.durationFrames;
    if (!Number.isInteger(durationFrames) || durationFrames < 1) {
      return fail("尺が1フレーム未満です。");
    }
    if (durationFrames < draftIds.length) return fail("尺がPanel数より短いです。");
    const placed = evenPlacements(durationFrames, planPanelIds);
    if (!placed.ok) return fail(placed.message);
    const placements = placed.placements.map((item) => ({
      id: item.id,
      planPanelId: item.panelId,
      startFrame: item.startFrame,
      durationFrames: item.durationFrames,
    }));
    const complete = isTimelineComplete(
      { panelIds: planPanelIds, durationFrames },
      {
        placements: placements.map((item) => ({
          id: item.id,
          panelId: item.planPanelId,
          startFrame: item.startFrame,
          durationFrames: item.durationFrames,
        })),
      },
    );
    if (!complete) return fail("Timeline配置が未完成です。");
    cuts.push({
      cutNumber,
      durationFrames,
      planPanelIds,
      placements,
      provisional: source.provisional === true,
    });
  }
  // Callers that keep held drafts must omit them from `drafts`. This check still rejects a mixed list.
  if (seen.size !== draftById.size) return fail("所属していない仮Frameがあります。");
  if (new Set(cuts.map((cut) => cut.cutNumber)).size !== cuts.length) {
    return fail("Cut番号が重複しています。");
  }
  const ordered = orderCutsForPlayback(cuts.map((cut, index) => ({
    id: String(index),
    cutNumber: cut.cutNumber,
  })));
  if (ordered.map((cut) => cut.id).join(",") !== cuts.map((_, index) => String(index)).join(",")) {
    return fail("Cut番号の順が文書順と一致しません。");
  }
  return { ok: true, panels, cuts };
}

function rollbackRegistration({ panelStore, cutStore, timelineStore, panelIds, cutIds }) {
  for (const cutId of cutIds) timelineStore.removeByCutId?.(cutId);
  for (const cutId of cutIds) cutStore.remove?.(cutId);
  for (const panelId of panelIds) panelStore.remove?.(panelId);
}

export function commitPlaybackRegistration(plan, {
  panelStore,
  cutStore,
  timelineStore,
} = {}) {
  if (!plan?.ok) {
    return { ok: false, committed: false, message: plan?.message || "登録計画が未完成です。" };
  }
  if (!panelStore || !cutStore || !timelineStore) {
    return { ok: false, committed: false, message: "登録先がありません。" };
  }
  if ((panelStore.listAll?.() ?? []).length > 0 || (cutStore.listAll?.() ?? []).length > 0) {
    return {
      ok: false,
      committed: false,
      reason: "existing-data",
      message: "既存のPanelまたはCutがあるため、このプロジェクトには登録しません。",
    };
  }
  const panelIds = [];
  const cutIds = [];
  const idMap = new Map();
  try {
    for (const item of plan.panels) {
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
    }
    for (const cut of plan.cuts) {
      const memberIds = cut.planPanelIds.map((planId) => idMap.get(planId));
      if (memberIds.some((id) => !id)) throw new Error("Panelの対応が欠けています。");
      const added = cutStore.add({
        cutNumber: cut.cutNumber,
        durationFrames: cut.durationFrames,
        panelIds: memberIds,
      });
      if (!added?.id) throw new Error("Cutを作れませんでした。");
      cutIds.push(added.id);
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
    return { ok: true, committed: true, panelIds, cutIds };
  } catch (error) {
    rollbackRegistration({ panelStore, cutStore, timelineStore, panelIds, cutIds });
    const panelsLeft = (panelStore.listAll?.() ?? []).length;
    const cutsLeft = (cutStore.listAll?.() ?? []).length;
    return {
      ok: false,
      committed: false,
      rolledBack: panelsLeft === 0 && cutsLeft === 0,
      message: error?.message || "登録に失敗しました。",
    };
  }
}
