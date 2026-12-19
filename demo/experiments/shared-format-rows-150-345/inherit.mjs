/**
 * 150.345. Reuse an old frame's cut and keep the shared format rectangle.
 * The 0.35 overlap is the existing printed-slot alignment, not a new threshold.
 * X must intersect so a different column is not the same panel.
 */

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function samePhysicalRow(panel, frame) {
  if (Number(panel.pageNumber) !== Number(frame.pageNumber)) return false;
  const y = overlap(panel.y, panel.y + panel.height, frame.y, frame.y + frame.height);
  const x = overlap(panel.x, panel.x + panel.width, frame.x, frame.x + frame.width);
  if (!(x > 0) || !(panel.height > 0) || !(frame.height > 0)) return false;
  return y >= 0.35 * frame.height || y >= 0.35 * panel.height;
}

export function inheritFormatPanel({ panel, assignedFrames = [] } = {}) {
  const hits = assignedFrames.filter((frame) => samePhysicalRow(panel, frame));
  const cutKeys = [...new Set(hits.map((frame) => frame.cutKey))];
  const base = {
    id: panel.id,
    held: true,
    deleted: false,
    rect: { x: panel.x, y: panel.y, width: panel.width, height: panel.height },
    frameIds: hits.map((frame) => frame.id),
  };
  if (cutKeys.length > 1) {
    return { ...base, registered: false, membershipClass: "conflict", reason: "old-frames-belong-to-different-cuts", cutKey: null, cutKeys };
  }
  if (cutKeys.length === 1) {
    return { ...base, registered: true, membershipClass: "inherited", reason: "existing-cut-reused", cutKey: cutKeys[0], cutKeys };
  }
  return { ...base, registered: false, membershipClass: "not-inherited", reason: "no-assigned-old-frame", cutKey: null, cutKeys };
}
