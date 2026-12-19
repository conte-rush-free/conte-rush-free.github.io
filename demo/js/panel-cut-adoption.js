/**
 * Adopt session-only provisional Frames into Cuts as confirmed Panel snapshots.
 * Cut stores ordinary panelIds only. Draft ids never persist.
 */

import { LIST_KIND_CONFIRMED, LIST_KIND_PROVISIONAL } from "./panel-draft-list.js";

export const CUT_PICK_CONFIRMED = "confirmed";
export const CUT_PICK_PROVISIONAL = "provisional";

function collectionHas(collection, value) {
  if (!collection || value == null) {
    return false;
  }
  if (typeof collection.has === "function") {
    return collection.has(value);
  }
  if (Array.isArray(collection)) {
    return collection.includes(value);
  }
  return false;
}

export function selectedCutPicksInListOrder({
  listItems = [],
  selectedPanelIds,
  selectedDraftIds,
} = {}) {
  const picks = [];
  for (const item of listItems ?? []) {
    if (item.kind === LIST_KIND_PROVISIONAL) {
      if (collectionHas(selectedDraftIds, item.draftId)) {
        picks.push({
          kind: CUT_PICK_PROVISIONAL,
          draftId: item.draftId,
        });
      }
      continue;
    }
    if (item.kind === LIST_KIND_CONFIRMED && collectionHas(selectedPanelIds, item.panelId)) {
      picks.push({
        kind: CUT_PICK_CONFIRMED,
        panelId: item.panelId,
      });
    }
  }
  return picks;
}

export function filterPicksForCreate(picks, findOwnerCutId) {
  const owned = [];
  const toAdd = [];
  for (const pick of picks ?? []) {
    if (pick.kind === CUT_PICK_PROVISIONAL) {
      toAdd.push(pick);
      continue;
    }
    const ownerId = findOwnerCutId?.(pick.panelId) ?? null;
    if (ownerId) {
      owned.push({ ...pick, ownerId });
      continue;
    }
    toAdd.push(pick);
  }
  return { toAdd, owned };
}

export function filterPicksForAppend(picks, cutId, findOwnerCutId) {
  const ownedByOther = [];
  const alreadyInCut = [];
  const toAdd = [];
  for (const pick of picks ?? []) {
    if (pick.kind === CUT_PICK_PROVISIONAL) {
      toAdd.push(pick);
      continue;
    }
    const ownerId = findOwnerCutId?.(pick.panelId) ?? null;
    if (ownerId === cutId) {
      alreadyInCut.push(pick);
      continue;
    }
    if (ownerId) {
      ownedByOther.push({ ...pick, ownerId });
      continue;
    }
    toAdd.push(pick);
  }
  return { toAdd, alreadyInCut, ownedByOther };
}

export function adoptPicksToPanelIds({
  picks = [],
  drafts = [],
  findDraft,
  addPanelFromDraft,
} = {}) {
  const createdIds = [];
  const panelIds = [];
  try {
    for (const pick of picks) {
      if (pick.kind === CUT_PICK_CONFIRMED) {
        if (!pick.panelId) {
          throw new Error("確定Panelがありません。");
        }
        panelIds.push(pick.panelId);
        continue;
      }
      if (pick.kind !== CUT_PICK_PROVISIONAL) {
        throw new Error("未対応の選択です。");
      }
      const draft = findDraft?.(drafts, pick.draftId) ?? null;
      const panel = addPanelFromDraft?.(draft);
      if (!panel?.id) {
        throw new Error("仮FrameからPanelを作れませんでした。");
      }
      createdIds.push(panel.id);
      panelIds.push(panel.id);
    }
    return { ok: true, panelIds, createdIds };
  } catch (error) {
    return {
      ok: false,
      panelIds: [],
      createdIds,
      message: error?.message || String(error),
    };
  }
}

export function adoptAndCommitCutMembership({
  picks,
  drafts,
  findDraft,
  addPanelFromDraft,
  commit,
  rollbackPanels,
} = {}) {
  const adopted = adoptPicksToPanelIds({
    picks,
    drafts,
    findDraft,
    addPanelFromDraft,
  });
  if (!adopted.ok) {
    rollbackPanels?.(adopted.createdIds);
    return {
      ok: false,
      message: adopted.message,
      createdIds: [],
      panelIds: [],
    };
  }
  try {
    const result = commit?.(adopted.panelIds);
    if (result && result.ok === false) {
      rollbackPanels?.(adopted.createdIds);
      return {
        ok: false,
        message: result.message || "Cutを作成できませんでした。",
        createdIds: [],
        panelIds: [],
      };
    }
    return {
      ok: true,
      panelIds: adopted.panelIds,
      createdIds: adopted.createdIds,
      result,
    };
  } catch (error) {
    rollbackPanels?.(adopted.createdIds);
    return {
      ok: false,
      message: error?.message || String(error),
      createdIds: [],
      panelIds: [],
    };
  }
}
