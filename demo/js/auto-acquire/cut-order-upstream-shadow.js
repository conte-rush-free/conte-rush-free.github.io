/**
 * Research 150.241: lock Cut playback order at number-assignment time from
 * PDF physical order. Rush must not re-estimate order. Localhost provisional
 * preview only. Official cutNumber sort stays the default.
 */

export const PROVISIONAL_DURATION_FRAMES = 72;

export function physicalDocumentOrder(starts = []) {
  return [...(starts ?? [])]
    .map((start, index) => ({ start, index }))
    .sort((left, right) => {
      const page = Number(left.start?.pageNumber ?? 0) - Number(right.start?.pageNumber ?? 0);
      if (page !== 0) return page;
      const top = Number(left.start?.top ?? 0) - Number(right.start?.top ?? 0);
      if (top !== 0) return top;
      return left.index - right.index;
    })
    .map((row, documentOrder) => ({
      ...row.start,
      documentOrder,
    }));
}

export function documentOrderOf(cut, session, fallback = Number.MAX_SAFE_INTEGER) {
  if (Number.isInteger(cut?.documentOrder)) return cut.documentOrder;
  const meta = session?.metaByCutId?.get?.(cut?.id);
  if (Number.isInteger(meta?.documentOrder)) return meta.documentOrder;
  if (Number.isInteger(meta?.numberSidecar?.documentOrder)) return meta.numberSidecar.documentOrder;
  return fallback;
}

export function orderCutsByDocumentOrder(cuts = [], session) {
  return [...(cuts ?? [])].sort((left, right) => {
    const delta = documentOrderOf(left, session) - documentOrderOf(right, session);
    if (delta !== 0) return delta;
    return String(left?.id ?? "").localeCompare(String(right?.id ?? ""));
  });
}

export function orderUnchangedByNumbers({ before, after }) {
  const left = (before ?? []).map((cut) => cut.id);
  const right = (after ?? []).map((cut) => cut.id);
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

export function previewCutsFromProvisionalSession(session, cuts = []) {
  if (!session?.active) {
    return { preview: false, preserveOrder: false, mp4: false, cuts };
  }
  return {
    preview: true,
    preserveOrder: true,
    persist: false,
    mp4: false,
    reviewState: "provisional",
    cuts: orderCutsByDocumentOrder(cuts, session),
  };
}
