/**
 * Session-only "add next unused draft" for the Cut form.
 * Reading order is page then geometry. Does not decide Cut membership.
 * Not written to Project JSON.
 */

export const NEXT_PANEL_REASON = Object.freeze({
  empty: "empty",
  none: "none",
  adopted: "adopted",
  ambiguous: "ambiguous",
  invalid: "invalid",
  ok: "ok",
});

export function nextPanelMessage(reason) {
  switch (reason) {
    case NEXT_PANEL_REASON.empty:
      return "基準となるPanelを選択してください。";
    case NEXT_PANEL_REASON.none:
      return "次の仮Panelがありません。";
    case NEXT_PANEL_REASON.adopted:
      return "次の位置はすでにCutに使われています。";
    case NEXT_PANEL_REASON.ambiguous:
      return "次の位置の順序がはっきりしません。";
    case NEXT_PANEL_REASON.invalid:
      return "次の仮Panelの位置情報が足りません。";
    default:
      return "";
  }
}

export function draftHasReadingGeometry(draft) {
  return Boolean(
    draft?.id
    && Number.isInteger(draft.pageNumber)
    && draft.pageNumber >= 1
    && Number.isFinite(draft.x)
    && Number.isFinite(draft.y)
    && Number.isFinite(draft.width)
    && Number.isFinite(draft.height)
    && draft.width > 0
    && draft.height > 0,
  );
}

export function draftsShareRow(left, right) {
  if (!draftHasReadingGeometry(left) || !draftHasReadingGeometry(right)) return false;
  if (left.pageNumber !== right.pageNumber) return false;
  const a0 = left.y;
  const a1 = left.y + left.height;
  const b0 = right.y;
  const b1 = right.y + right.height;
  return a0 < b1 && b0 < a1;
}

export function compareDraftReadingOrder(left, right) {
  const leftPage = Number.isInteger(left?.pageNumber) ? left.pageNumber : Number.POSITIVE_INFINITY;
  const rightPage = Number.isInteger(right?.pageNumber) ? right.pageNumber : Number.POSITIVE_INFINITY;
  if (leftPage !== rightPage) return leftPage - rightPage;
  const leftY = Number.isFinite(left?.y) ? left.y : Number.POSITIVE_INFINITY;
  const rightY = Number.isFinite(right?.y) ? right.y : Number.POSITIVE_INFINITY;
  if (leftY !== rightY) return leftY - rightY;
  const leftX = Number.isFinite(left?.x) ? left.x : Number.POSITIVE_INFINITY;
  const rightX = Number.isFinite(right?.x) ? right.x : Number.POSITIVE_INFINITY;
  if (leftX !== rightX) return leftX - rightX;
  return String(left?.id ?? "").localeCompare(String(right?.id ?? ""));
}

export function sortDraftsByReadingOrder(drafts = []) {
  return [...drafts].sort(compareDraftReadingOrder);
}

export function selectedTailDraft(selectedDrafts = []) {
  const valid = (selectedDrafts ?? []).filter(draftHasReadingGeometry);
  if (valid.length === 0) return null;
  return sortDraftsByReadingOrder(valid).at(-1);
}

export function findNextUnusedDraft({
  drafts = [],
  selectedIds = [],
  adoptedIds = [],
} = {}) {
  const selected = new Set(selectedIds);
  const adopted = new Set(adoptedIds);
  const selectedDrafts = (drafts ?? []).filter((draft) => selected.has(draft?.id));
  if (selectedDrafts.length === 0) {
    return { ok: false, reason: NEXT_PANEL_REASON.empty, draft: null };
  }
  const tail = selectedTailDraft(selectedDrafts);
  if (!tail) {
    return { ok: false, reason: NEXT_PANEL_REASON.invalid, draft: null };
  }
  const ordered = sortDraftsByReadingOrder((drafts ?? []).filter((draft) => draft?.id));
  const index = ordered.findIndex((draft) => draft.id === tail.id);
  if (index < 0) {
    return { ok: false, reason: NEXT_PANEL_REASON.invalid, draft: null };
  }
  const next = ordered[index + 1];
  if (!next) {
    return { ok: false, reason: NEXT_PANEL_REASON.none, draft: null };
  }
  if (!draftHasReadingGeometry(next)) {
    return { ok: false, reason: NEXT_PANEL_REASON.invalid, draft: next };
  }
  if (draftsShareRow(tail, next)) {
    return { ok: false, reason: NEXT_PANEL_REASON.ambiguous, draft: next };
  }
  if (adopted.has(next.id) || selected.has(next.id)) {
    return { ok: false, reason: NEXT_PANEL_REASON.adopted, draft: next };
  }
  return { ok: true, reason: NEXT_PANEL_REASON.ok, draft: next };
}
