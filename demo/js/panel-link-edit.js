// Commit one provisional-frame crop change.
// A linked Panel and its owning Cut's Motion are updated in the same history entry.
// Drag display stays outside this module. Live Rush playback is not rebuilt here.

import { cloneDraft, findDraft, updateDraftGeometry } from "./auto-acquire-panels.js";
import { rectsEqual } from "./panel-overlay.js";
import { sourceDraftIdOf } from "./panel-store.js";

export const PANEL_LINK_HISTORY_LABEL = "取得範囲を変更";
export const PANEL_LINK_PLAYBACK_REFLECTION = "next-prepare";

const UNLINKED_REASON = "対応する登録済みPanelがありません。";
const AMBIGUOUS_REASON = "同じ仮Frameから複数のPanelが採用されています。";
const UNCHANGED_REASON = "座標が変わっていません。";
const MULTI_CUT_REASON = "このPanelが複数のCutに所属しているため、範囲とMotionは変更しません。";
const STRAY_MOTION_REASON = "このPanelの所属Cutではないため、Motionは変更しません。";
const NO_MEMBERSHIP_REASON = "このPanelはCutに所属していないため、Motionは変更しません。";

function rectOf(item) {
  if (!item) return null;
  return {
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
  };
}

function cloneDraftList(drafts) {
  return (drafts ?? []).map(cloneDraft).filter(Boolean);
}

function cutIdsContaining(cutStore, panelId) {
  const ids = [];
  for (const cut of cutStore?.listAll?.() ?? []) {
    if (cut?.panelIds?.includes(panelId)) ids.push(cut.id);
  }
  return ids;
}

function motionsTouchingPanel(motionStore, panelId) {
  const found = [];
  for (const set of motionStore?.listAll?.() ?? []) {
    const motion = (set?.motions ?? []).find((item) => item.panelId === panelId);
    if (motion) found.push({ cutId: set.cutId, motion });
  }
  return found;
}

export function resolvePanelLink(panels, draftId) {
  const sourceDraftId = sourceDraftIdOf(draftId);
  if (!sourceDraftId) {
    return {
      status: "unlinked",
      sourceDraftId: null,
      panel: null,
      panelIds: [],
      reason: UNLINKED_REASON,
    };
  }
  const matches = (panels ?? []).filter((panel) => panel?.sourceDraftId === sourceDraftId);
  if (matches.length === 0) {
    return {
      status: "unlinked",
      sourceDraftId,
      panel: null,
      panelIds: [],
      reason: UNLINKED_REASON,
    };
  }
  if (matches.length > 1) {
    return {
      status: "ambiguous",
      sourceDraftId,
      panel: null,
      panelIds: matches.map((panel) => panel.id),
      reason: AMBIGUOUS_REASON,
    };
  }
  return {
    status: "linked",
    sourceDraftId,
    panel: matches[0],
    panelIds: [matches[0].id],
    reason: null,
  };
}

function motionPlan(cutStore, motionStore, panelId) {
  const membership = cutIdsContaining(cutStore, panelId);
  const records = motionsTouchingPanel(motionStore, panelId);
  if (membership.length > 1) {
    return {
      ok: false,
      reason: MULTI_CUT_REASON,
      cutId: null,
      targetMotion: null,
      untouchedMotions: records.map((record) => ({
        cutId: record.cutId,
        panelId,
        reason: MULTI_CUT_REASON,
      })),
    };
  }
  const cutId = membership[0] ?? null;
  let targetMotion = null;
  const untouchedMotions = [];
  for (const record of records) {
    if (cutId && record.cutId === cutId) {
      targetMotion = record.motion;
      continue;
    }
    untouchedMotions.push({
      cutId: record.cutId,
      panelId,
      reason: cutId ? STRAY_MOTION_REASON : NO_MEMBERSHIP_REASON,
    });
  }
  return { ok: true, reason: null, cutId, targetMotion, untouchedMotions };
}

export function beginPanelLinkEdit({ drafts, draftId, panels, cutStore, motionStore } = {}) {
  const draft = findDraft(drafts, draftId);
  if (!draft) {
    return { ok: false, reason: "仮Frameがありません。" };
  }
  const link = resolvePanelLink(panels, draft.id);
  const session = {
    ok: true,
    status: link.status,
    reason: link.reason,
    sourceDraftId: link.sourceDraftId,
    draftId: draft.id,
    drafts: cloneDraftList(drafts),
    beforeDraft: rectOf(draft),
    panelId: null,
    panelIds: link.panelIds,
    cutId: null,
    beforePanel: null,
    targetMotion: null,
    untouchedMotions: [],
  };
  if (link.status !== "linked") return session;
  const plan = motionPlan(cutStore, motionStore, link.panel.id);
  session.panelId = link.panel.id;
  session.cutId = plan.cutId;
  session.beforePanel = rectOf(link.panel);
  session.targetMotion = plan.targetMotion;
  session.untouchedMotions = plan.untouchedMotions;
  if (!plan.ok) {
    session.ok = false;
    session.reason = plan.reason;
  }
  return session;
}

export function previewPanelLinkRect(session, nextRect) {
  if (!session?.ok) {
    return { ok: false, writes: false, reason: session?.reason || "範囲変更を開始できません。" };
  }
  const drafts = updateDraftGeometry(session.drafts, session.draftId, nextRect);
  const draft = findDraft(drafts, session.draftId);
  return {
    ok: Boolean(draft),
    writes: false,
    reason: draft ? null : "仮Frameがありません。",
    rect: rectOf(draft),
    drafts,
  };
}

function fail(reason, drafts) {
  return {
    ok: false,
    committed: false,
    historyAdded: false,
    motionCleared: false,
    panelUpdated: false,
    reason,
    drafts,
    playbackReflection: null,
  };
}

function restoreMotion(motionStore, cutId, motion) {
  if (!motion) return true;
  const restored = motionStore.upsert(cutId, motion);
  return restored?.ok === true;
}

export function commitPanelLinkEdit(session, {
  nextRect,
  panelStore,
  motionStore,
  history,
  setDrafts,
  afterApply,
} = {}) {
  const beforeDrafts = session?.drafts ?? [];
  if (!session?.ok) return fail(session?.reason || "範囲変更を開始できません。", beforeDrafts);
  const afterDrafts = updateDraftGeometry(beforeDrafts, session.draftId, nextRect);
  const afterDraft = findDraft(afterDrafts, session.draftId);
  if (!afterDraft) return fail("仮Frameがありません。", beforeDrafts);
  const afterRect = rectOf(afterDraft);
  if (rectsEqual(session.beforeDraft, afterRect)) {
    return {
      ok: true,
      committed: false,
      historyAdded: false,
      motionCleared: false,
      panelUpdated: false,
      status: session.status,
      reason: UNCHANGED_REASON,
      drafts: beforeDrafts,
      playbackReflection: null,
      untouchedMotions: session.untouchedMotions ?? [],
    };
  }
  if (session.status !== "linked") {
    if (typeof setDrafts !== "function" || typeof history?.push !== "function") {
      return fail("Undo/Redoを記録できません。", beforeDrafts);
    }
    try {
      setDrafts(afterDrafts);
    } catch (error) {
      return fail(error?.message || "仮Frameを更新できませんでした。", beforeDrafts);
    }
    history.push({
      label: PANEL_LINK_HISTORY_LABEL,
      undo() {
        setDrafts(beforeDrafts);
        afterApply?.();
      },
      redo() {
        setDrafts(afterDrafts);
        afterApply?.();
      },
    });
    afterApply?.();
    return {
      ok: true,
      committed: true,
      historyAdded: true,
      motionCleared: false,
      panelUpdated: false,
      status: session.status,
      reason: session.reason,
      draftId: session.draftId,
      drafts: afterDrafts,
      playbackReflection: null,
      untouchedMotions: [],
    };
  }
  if (typeof setDrafts !== "function" || typeof history?.push !== "function") {
    return fail("Undo/Redoを記録できません。", beforeDrafts);
  }
  const panel = panelStore?.getById?.(session.panelId);
  if (!panel || panel.sourceDraftId !== session.sourceDraftId) {
    return fail("対応する登録済みPanelがありません。", beforeDrafts);
  }
  const updated = panelStore.updateGeometry(session.panelId, afterRect);
  if (!updated || !rectsEqual(rectOf(updated), afterRect)) {
    if (updated && session.beforePanel) {
      panelStore.updateGeometry(session.panelId, session.beforePanel);
    }
    return fail("登録済みPanelの座標を更新できませんでした。", beforeDrafts);
  }
  let motionCleared = false;
  if (session.targetMotion) {
    motionCleared = motionStore.remove(session.cutId, session.panelId) === true;
    if (!motionCleared) {
      panelStore.updateGeometry(session.panelId, session.beforePanel);
      return fail("Motionを解除できませんでした。", beforeDrafts);
    }
  }
  try {
    setDrafts(afterDrafts);
  } catch (error) {
    if (motionCleared) restoreMotion(motionStore, session.cutId, session.targetMotion);
    panelStore.updateGeometry(session.panelId, session.beforePanel);
    return fail(error?.message || "仮Frameを更新できませんでした。", beforeDrafts);
  }
  const beforePanel = session.beforePanel;
  const targetMotion = session.targetMotion;
  const cutId = session.cutId;
  const panelId = session.panelId;
  history.push({
    label: PANEL_LINK_HISTORY_LABEL,
    undo() {
      setDrafts(beforeDrafts);
      panelStore.updateGeometry(panelId, beforePanel);
      if (targetMotion) motionStore.upsert(cutId, targetMotion);
      afterApply?.();
    },
    redo() {
      setDrafts(afterDrafts);
      panelStore.updateGeometry(panelId, afterRect);
      if (targetMotion) motionStore.remove(cutId, panelId);
      afterApply?.();
    },
  });
  afterApply?.();
  return {
    ok: true,
    committed: true,
    historyAdded: true,
    motionCleared,
    panelUpdated: true,
    status: "linked",
    reason: null,
    draftId: session.draftId,
    panelId,
    cutId,
    drafts: afterDrafts,
    playbackReflection: PANEL_LINK_PLAYBACK_REFLECTION,
    untouchedMotions: session.untouchedMotions ?? [],
  };
}

export function createPanelLinkGesture({
  getDrafts,
  getPanels,
  cutStore,
  motionStore,
  panelStore,
  history,
  setDrafts,
  afterApply,
} = {}) {
  let session = null;

  function start(draftId) {
    session = beginPanelLinkEdit({
      drafts: getDrafts?.() ?? [],
      draftId,
      panels: getPanels?.() ?? [],
      cutStore,
      motionStore,
    });
    return session;
  }

  function preview(draftId, rect) {
    if (!session || session.draftId !== draftId) {
      return { ok: false, writes: false, rect, reason: "範囲変更を開始できません。" };
    }
    const shown = previewPanelLinkRect(session, rect);
    if (!shown.ok) return { ...shown, rect };
    return shown;
  }

  function commit(draftId, rect) {
    const current = session;
    session = null;
    if (!current || current.draftId !== draftId) {
      return fail("範囲変更を開始できません。", getDrafts?.() ?? []);
    }
    return commitPanelLinkEdit(current, {
      nextRect: rect,
      panelStore,
      motionStore,
      history,
      setDrafts,
      afterApply: () => afterApply?.(current),
    });
  }

  function cancel() {
    const current = session;
    session = null;
    return current;
  }

  return { start, preview, commit, cancel };
}
