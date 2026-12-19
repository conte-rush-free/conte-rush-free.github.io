/**
 * Dev-only 150.267. Panel rectangles follow the page's printed format rows.
 * A line drawn inside a picture does not become a panel boundary.
 * A different measured row pitch stays that page's own format.
 * Production draft creation does not import this module.
 */

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return null;
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function pictureColumn(drafts) {
  const usable = (drafts ?? []).filter((draft) => (
    Number.isFinite(draft?.x) && Number.isFinite(draft?.width) && draft.width > 0.05
  ));
  if (usable.length === 0) return null;
  const xs = usable.map((draft) => draft.x);
  const widths = usable.map((draft) => draft.width);
  if (Math.max(...xs) - Math.min(...xs) > 0.03) return null;
  if (Math.max(...widths) - Math.min(...widths) > 0.03) return null;
  return { x: median(xs), width: median(widths) };
}

function slotRows(slots, pageNumber) {
  return (slots ?? [])
    .filter((slot) => (
      slot?.pageNumber === pageNumber
      && Number.isInteger(slot.index)
      && Number.isFinite(slot.top)
      && Number.isFinite(slot.bottom)
      && slot.bottom > slot.top
    ))
    .sort((a, b) => a.index - b.index);
}

export function formatSlotForStart(start, slots = []) {
  const y = Number(start?.top);
  if (!Number.isFinite(y)) return null;
  const rows = slotRows(slots, start?.pageNumber);
  let best = null;
  let bestDistance = Infinity;
  for (const row of rows) {
    if (y < row.top - 0.02 || y >= row.bottom) continue;
    const distance = Math.abs(y - row.top);
    if (distance < bestDistance) {
      best = row;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Replace content-following rectangles with that page's printed rows.
 * Pages without a consistent ruling grid keep their drafts.
 * Drafts that match no printed row are kept.
 */
export function alignDraftsToPrintedSlots(drafts = [], slots = []) {
  const pages = new Set((slots ?? []).map((slot) => slot?.pageNumber).filter((page) => Number.isInteger(page)));
  const consumed = new Set();
  const aligned = [];
  const pageNotes = [];
  for (const pageNumber of [...pages].sort((a, b) => a - b)) {
    const rows = slotRows(slots, pageNumber);
    if (rows.length < 3) continue;
    const heights = rows.map((row) => row.bottom - row.top);
    const minHeight = Math.min(...heights);
    const maxHeight = Math.max(...heights);
    if (!(minHeight > 0) || maxHeight / minHeight > 1.8) continue;
    const pageDrafts = (drafts ?? []).filter((draft) => draft?.pageNumber === pageNumber && draft.id);
    const column = pictureColumn(pageDrafts);
    if (!column) {
      pageNotes.push({ pageNumber, applied: false, reason: "picture-column-not-uniform" });
      continue;
    }
    const pitch = median(heights);
    pageNotes.push({
      pageNumber,
      applied: true,
      rows: rows.length,
      pitch: Number(pitch.toFixed(4)),
      column,
    });
    for (const row of rows) {
      const height = row.bottom - row.top;
      const overlapping = pageDrafts.filter((draft) => {
        if (!Number.isFinite(draft.y) || !Number.isFinite(draft.height)) return false;
        const amount = overlap(draft.y, draft.y + draft.height, row.top, row.bottom);
        return amount >= 0.35 * draft.height || amount >= 0.35 * height;
      });
      for (const draft of overlapping) consumed.add(draft.id);
      aligned.push({
        id: `fmt-${pageNumber}-r${row.index}`,
        pageNumber,
        x: column.x,
        y: row.top,
        width: column.width,
        height,
        source: "printed-format",
        keptDraftIds: overlapping.map((draft) => draft.id),
      });
    }
  }
  const kept = [];
  for (const draft of drafts ?? []) {
    if (!draft?.id || consumed.has(draft.id)) continue;
    kept.push(draft);
  }
  return {
    drafts: [...aligned, ...kept],
    consumedIds: [...consumed],
    pageNotes,
  };
}
