/**
 * 150.359 limited range anchor.
 * A start keeps its raw top when that point already lies in its unique
 * format slot. Only a unique slot whose raw top falls outside the row
 * moves to the row top. Non-unique slots are left unchanged.
 * Ground truth is not read. No new numeric threshold.
 */

export function limitStartTops(starts = [], rows = []) {
  const rowByPosition = new Map(rows.map((row) => [`${row.pageNumber}:${row.slot}`, row]));
  const corrected = [];
  const corrections = [];
  for (const start of starts) {
    if (start.slot == null) {
      corrected.push({ ...start, anchor: "raw-top", reason: "slot-not-unique" });
      continue;
    }
    const row = rowByPosition.get(`${start.pageNumber}:${start.slot}`);
    if (!row || !(row.height > 0)) {
      corrected.push({ ...start, anchor: "raw-top", reason: "slot-row-missing" });
      continue;
    }
    const inside = start.top >= row.y && start.top < row.bottom;
    if (inside) {
      corrected.push({ ...start, anchor: "raw-top", reason: "top-inside-slot" });
      continue;
    }
    corrected.push({
      ...start,
      top: row.y,
      bottom: row.bottom,
      rawTop: start.top,
      anchor: "slot-top",
      reason: "top-outside-slot",
    });
    corrections.push({
      key: start.key,
      pageNumber: start.pageNumber,
      slot: start.slot,
      userPosition: start.userPosition ?? null,
      rawTop: start.top,
      rawBottom: start.bottom,
      slotTop: row.y,
      slotBottom: row.bottom,
    });
  }
  return { starts: corrected, corrections };
}
