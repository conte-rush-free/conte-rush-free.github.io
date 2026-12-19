// Membership lives only in Cut.panelIds. Adoption reuses confirmed Panel IDs.
export function unassignedPanelPicks(panels, cuts, selectedIds) {
  const owned = new Set(cuts.flatMap(cut => cut.panelIds ?? []));
  return panels.filter(panel => !owned.has(panel.id) && selectedIds.has(panel.id))
    .map(panel => ({ kind: "confirmed", panelId: panel.id }));
}
// Pool visibility is independent of membership and Timeline placement.
export function panelMembershipLabel(panelId, cuts, currentCutId) {
  if (cuts.some(cut => cut.id === currentCutId && cut.panelIds?.includes(panelId))) return "このCutに追加済み";
  if (cuts.some(cut => cut.panelIds?.includes(panelId))) return "別のCutに追加済み";
  return "Cut未所属";
}

export function panelDeleteBlockReason(panelId, { cuts, timelineReferenced, motions }) {
  if (cuts.some(cut => cut.panelIds?.includes(panelId)) ||
      timelineReferenced(panelId) ||
      motions.some(set => set.motions?.some(motion => motion.panelId === panelId))) {
    return "使用中のPanelは削除できません（Cut・Timeline・Motionを確認してください）。";
  }
  return "";
}

export function deleteUnreferencedPanel(panelId, references, remove) {
  const message = panelDeleteBlockReason(panelId, references);
  if (message) return { ok: false, message };
  remove(panelId);
  return { ok: true };
}

// Presentation only: current stores and commands remain in app.js.
export function renderAcquiredPanelCards({
  list, panels, cuts, currentCutId, currentPage, selectedIds, editable, exportable,
  busy, deleteReason, sourceLabel, thumbnail, onSelect, onExport, onReplace, onEdit, onDelete,
}) {
  const doc = list.ownerDocument;
  const owned = new Set(cuts.flatMap(cut => cut.panelIds ?? []));
  const available = new Set(panels.filter(panel => !owned.has(panel.id)).map(panel => panel.id));
  for (const id of selectedIds) if (!available.has(id)) selectedIds.delete(id);
  const fragment = doc.createDocumentFragment();
  for (const [index, panel] of panels.entries()) {
    const row = doc.createElement("li");
    row.className = "acquired-panel-card";
    row.dataset.panelId = panel.id;
    row.classList.toggle("is-current-page", Number.isFinite(panel.pageNumber) && panel.pageNumber === currentPage);
    const label = doc.createElement("label");
    const select = doc.createElement("input");
    select.type = "checkbox";
    select.dataset.poolPanelId = panel.id;
    select.checked = selectedIds.has(panel.id);
    select.disabled = !editable || !available.has(panel.id);
    select.addEventListener("change", () => onSelect(panel.id, select.checked));
    label.append(select, doc.createTextNode(`取得済み · Panel ${index + 1} · ${sourceLabel(panel)} · ${panelMembershipLabel(panel.id, cuts, currentCutId)}`));
    const id = doc.createElement("small");
    id.className = "panel-pool-id";
    id.textContent = panel.id;
    id.title = panel.id;
    const actions = doc.createElement("div");
    actions.className = "panel-pool-actions";
    const exporting = busy(panel.id);
    function button(text, action, disabled, title = "") {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.disabled = disabled;
      button.title = title;
      button.addEventListener("click", action);
      actions.append(button);
    }
    button(exporting ? "書き出し中…" : "PNG", () => onExport(panel.id, "png"), !exportable || exporting);
    button("JPEG", () => onExport(panel.id, "jpeg"), !exportable || exporting);
    if (panel.source === "upload") button("差し替え", () => onReplace(panel.id), !editable || exporting);
    if (panel.source === "drawing") button("再編集", () => onEdit(panel.id), !editable || exporting);
    const reason = deleteReason(panel.id);
    button("削除", () => onDelete(panel.id), !editable || exporting || Boolean(reason), reason || "このPanelと画像を削除（Undo可能）");
    row.append(label, thumbnail(panel), actions, id);
    if (reason) {
      const note = doc.createElement("small");
      note.className = "panel-pool-delete-note";
      note.textContent = "使用中・削除不可";
      note.title = reason;
      row.append(note);
    }
    fragment.append(row);
  }
  list.replaceChildren(fragment);
}
