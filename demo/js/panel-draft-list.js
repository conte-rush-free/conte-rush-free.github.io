/**
 * Session-only provisional Panel-list items.
 * These are UI representations of PDF Frames, not confirmed Panel records.
 */

export const LIST_KIND_PROVISIONAL = "provisional";
export const LIST_KIND_CONFIRMED = "confirmed";
export const DRAFT_LIST_ID_PREFIX = "draft:";

export function draftListId(draftId) {
  if (!draftId) {
    return null;
  }
  return `${DRAFT_LIST_ID_PREFIX}${draftId}`;
}

export function parseDraftListId(listId) {
  const value = String(listId ?? "");
  if (!value.startsWith(DRAFT_LIST_ID_PREFIX)) {
    return null;
  }
  const draftId = value.slice(DRAFT_LIST_ID_PREFIX.length);
  return draftId || null;
}

export function isProvisionalListId(listId) {
  return Boolean(parseDraftListId(listId));
}

export function draftGeometryKey(draft) {
  if (!draft) {
    return "";
  }
  return [
    draft.pageNumber,
    draft.x,
    draft.y,
    draft.width,
    draft.height,
  ].join(":");
}

export function isDraftThumbnailStale(cached, draft) {
  if (!draft) {
    return true;
  }
  if (!cached?.url) {
    return true;
  }
  return cached.geometryKey !== draftGeometryKey(draft);
}

export function draftToPanelLike(draft) {
  if (!draft?.id || !Number.isInteger(draft.pageNumber)) {
    return null;
  }
  return {
    id: draftListId(draft.id),
    source: "manual",
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
  };
}

export function sortDraftsForList(drafts) {
  const indexed = (drafts ?? []).map((draft, index) => ({ draft, index }));
  indexed.sort((left, right) => {
    const pageDelta = (left.draft.pageNumber ?? 0) - (right.draft.pageNumber ?? 0);
    if (pageDelta !== 0) {
      return pageDelta;
    }
    return left.index - right.index;
  });
  return indexed.map((entry) => entry.draft);
}

function confirmedMaterialItem(panel) {
  return {
    kind: LIST_KIND_CONFIRMED,
    id: panel.id,
    panelId: panel.id,
    pageNumber: Number.isInteger(panel.pageNumber) ? panel.pageNumber : null,
    source: panel.source,
    panel,
  };
}

function isTaillessMediaPanel(panel) {
  const source = panel?.source;
  return source === "drawing" || source === "upload";
}

/**
 * PDF Frames stay in page order. Confirmed PDF snapshots are omitted so Cut
 * registration does not add a second row for the same Frame. Hand-drawn and
 * uploaded Panels, which have no PDF place, append in registration order.
 */
export function composePanelListItems({
  drafts = [],
  tailPanels = [],
} = {}) {
  const draftItems = sortDraftsForList(drafts).map((draft) => ({
    kind: LIST_KIND_PROVISIONAL,
    id: draftListId(draft.id),
    draftId: draft.id,
    pageNumber: draft.pageNumber,
    source: draft.source,
    draft,
    panel: draftToPanelLike(draft),
  }));
  const tailItems = [];
  for (const panel of tailPanels ?? []) {
    if (!panel?.id || !isTaillessMediaPanel(panel)) continue;
    tailItems.push(confirmedMaterialItem(panel));
  }
  return [...draftItems, ...tailItems];
}

export function listItemIndexByDraftId(items, draftId) {
  if (!draftId) {
    return -1;
  }
  return (items ?? []).findIndex(
    (item) => item.kind === LIST_KIND_PROVISIONAL && item.draftId === draftId,
  );
}

export function countListItemsOnPage(items, pageNumber) {
  if (!Number.isInteger(pageNumber)) {
    return 0;
  }
  return (items ?? []).filter((item) => item.pageNumber === pageNumber).length;
}

export function countProvisionalOnPage(items, pageNumber) {
  if (!Number.isInteger(pageNumber)) {
    return 0;
  }
  return (items ?? []).filter(
    (item) =>
      item.kind === LIST_KIND_PROVISIONAL && item.pageNumber === pageNumber,
  ).length;
}

/**
 * After deleting removedId, keep selection on the next remaining list item.
 * If the deleted item was last, select the new last item. Clear if empty.
 * Page-sorted order keeps same-page neighbors contiguous, so this stays
 * on the same page whenever that page still has Frames.
 */
export function selectDraftIdAfterDelete(draftsBeforeDelete, removedId) {
  const ordered = sortDraftsForList(draftsBeforeDelete);
  const remaining = ordered.filter((draft) => draft.id !== removedId);
  if (remaining.length === 0) {
    return null;
  }
  const index = ordered.findIndex((draft) => draft.id === removedId);
  if (index === -1) {
    return remaining[0].id;
  }
  if (index < remaining.length) {
    return remaining[index].id;
  }
  return remaining[remaining.length - 1].id;
}
