// Research assignment only. A picture-column row that the sheet structure
// drops for height can still be a ruled picture cell. This adds that cell
// when a cut band has no provisional frame, and trims a frame that had
// swallowed the whole cell. It does not change draft generation.

import { PICTURE_COLUMN_MIN_ROW_HEIGHT_FRAC } from "./auto-acquire/detect-picture-frames.js?v=phase3-cut160-reprise-046b";
import { DEFAULT_ROW_HEIGHT_MIN_FRAC } from "./auto-acquire/format.js?v=phase3-cut160-reprise-046b";

const ROW_MATCH = 0.012;

function centerOf(draft) {
  return (draft?.y ?? 0) + (draft?.height ?? 0) / 2;
}

function bandsContaining(bands, pageNumber, y) {
  return (bands ?? []).filter((band) => (
    band.pageNumber === pageNumber
    && Number.isFinite(band.top)
    && Number.isFinite(band.bottom)
    && y >= band.top
    && y < band.bottom
  ));
}

export function selectShortPictureRows(pictureRows, structureRows) {
  const structure = structureRows ?? [];
  return (pictureRows ?? []).filter((row) => {
    if (!Number.isFinite(row?.y) || !Number.isFinite(row?.height)) return false;
    if (row.height < PICTURE_COLUMN_MIN_ROW_HEIGHT_FRAC) return false;
    if (row.height >= DEFAULT_ROW_HEIGHT_MIN_FRAC) return false;
    const bottom = row.y + row.height;
    const covered = structure.some((item) => (
      Number.isFinite(item?.top)
      && Number.isFinite(item?.bottom)
      && Math.abs(item.top - row.y) <= ROW_MATCH
      && Math.abs(item.bottom - bottom) <= ROW_MATCH
    ));
    return !covered;
  });
}

export function draftsIncludingShortRows(drafts, shortRows, bands) {
  const next = (drafts ?? []).map((draft) => ({ ...draft }));
  let serial = 1;
  let changed = false;
  for (const row of shortRows ?? []) {
    if (!Number.isInteger(row?.pageNumber) || !Number.isFinite(row.y) || !Number.isFinite(row.height)) {
      continue;
    }
    const rowBottom = row.y + row.height;
    const hits = bandsContaining(bands, row.pageNumber, row.y + row.height / 2);
    if (hits.length !== 1) continue;
    const band = hits[0];
    const occupied = next.some((draft) => (
      draft.pageNumber === row.pageNumber
      && bandsContaining([band], row.pageNumber, centerOf(draft)).length === 1
    ));
    if (occupied) continue;
    const shrinks = [];
    let blocked = false;
    for (const draft of next) {
      if (draft.pageNumber !== row.pageNumber) continue;
      const draftBottom = draft.y + draft.height;
      const contains = draft.y <= row.y + 1e-6 && draftBottom >= rowBottom - 1e-6;
      if (!contains) continue;
      const mid = centerOf(draft);
      const own = bandsContaining(bands, draft.pageNumber, mid);
      if (own.length !== 1 || (mid >= row.y && mid < rowBottom)) {
        blocked = true;
        break;
      }
      const y = mid < row.y ? draft.y : rowBottom;
      const height = mid < row.y ? row.y - draft.y : draftBottom - rowBottom;
      const nextMid = y + height / 2;
      if (
        height < PICTURE_COLUMN_MIN_ROW_HEIGHT_FRAC
        || bandsContaining(own, draft.pageNumber, nextMid).length !== 1
      ) {
        blocked = true;
        break;
      }
      shrinks.push({ draft, y, height });
    }
    if (blocked) continue;
    for (const item of shrinks) {
      item.draft.y = item.y;
      item.draft.height = item.height;
    }
    next.push({
      id: `draft-picture-row-${row.pageNumber}-${serial}`,
      pageNumber: row.pageNumber,
      x: row.x,
      y: row.y,
      width: row.width,
      height: row.height,
      source: "picture-column-short-row",
    });
    serial += 1;
    changed = true;
  }
  return changed ? next : (drafts ?? []);
}
