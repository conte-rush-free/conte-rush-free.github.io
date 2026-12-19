/**
 * 150.280. Turn 150.278 spans into draft ids that stay provisional
 * and leave the new Cut. Single-cell and CUT-column lines are kept
 * in the Cut. The caller enables this only on localhost.
 */

import { cellArms, columnPieces, placeCells } from "./cut-strike-place.js?v=cr284=1";
import { resolvePictureBounds } from "./picture-bounds-handoff.js?v=cr280=1";

export const CUT_STRIKE_EXCLUDE_GLOBAL = "__CONTE_RUSH_CUT_STRIKE_EXCLUDE";

export function isStrikeExcludeEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.strikeExclude === true) return true;
  if (options.strikeExclude === false) return false;
  try {
    return globalThis[CUT_STRIKE_EXCLUDE_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function spanRowKeys(groups = []) {
  const keys = [];
  const seen = new Set();
  for (const group of groups) {
    if (group?.kind !== "row" && group?.kind !== "column" && group?.kind !== "both") continue;
    for (const key of group.rows ?? []) {
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

export function pageStrike({ image, analysis, detailed, rows = [] } = {}) {
  const width = image?.width ?? 0;
  const height = image?.height ?? 0;
  if (!width || !height || rows.length === 0) {
    return { spans: [], rowKeys: [], unmeasured: true };
  }
  const bounds = resolvePictureBounds({
    structure: detailed?.structure,
    tableAnalysis: analysis,
  });
  if (bounds?.pictureLeft == null || bounds?.pictureRight == null) {
    return { spans: [], rowKeys: [], unmeasured: true };
  }
  const pictureLeft = bounds.pictureLeft * width;
  const pictureRight = bounds.pictureRight * width;
  const columns = (analysis?.tableRelative?.columns ?? []).map((column) => ({
    left: column.left * width,
    right: column.right * width,
  }));
  const pieces = columns.length
    ? columnPieces(columns, pictureLeft, pictureRight)
    : [{ column: "picture", left: pictureLeft, right: pictureRight }];
  const cells = [];
  rows.forEach((row, index) => {
    const top = row.top * height + 6;
    const bottom = row.bottom * height - 6;
    if (!(bottom > top)) return;
    const rowKey = row.draftId ?? `fmt-${row.pageNumber}-r${row.index ?? index + 1}`;
    for (const piece of pieces) {
      const pad = piece.column === "picture" ? 6 : 4;
      cells.push({
        rowKey,
        rowIndex: index,
        column: piece.column,
        top,
        bottom,
        arms: cellArms(image, {
          left: piece.left + pad,
          right: piece.right - pad,
          top,
          bottom,
        }),
      });
    }
  });
  const groups = placeCells(cells, image);
  const spans = groups
    .filter((group) => group.kind === "row" || group.kind === "column" || group.kind === "both")
    .map((group) => ({
      kind: group.kind,
      shape: group.shape,
      rows: group.rows,
      columns: group.columns,
      gap: group.gap,
      sign: group.sign ?? null,
    }));
  return { spans, rowKeys: spanRowKeys(groups), unmeasured: false };
}

export async function collectStrikeExclusion({
  slots = [],
  tableAnalyses = [],
  withPage,
} = {}) {
  const byPage = new Map();
  for (const slot of slots) {
    if (!Number.isInteger(slot?.pageNumber) || !Number.isInteger(slot?.index)) continue;
    if (!Number.isFinite(slot.top) || !Number.isFinite(slot.bottom)) continue;
    if (!byPage.has(slot.pageNumber)) byPage.set(slot.pageNumber, []);
    byPage.get(slot.pageNumber).push(slot);
  }
  const spans = [];
  const excludedDraftIds = [];
  const unmeasuredPages = [];
  for (const pageNumber of [...byPage.keys()].sort((left, right) => left - right)) {
    const analysis = (tableAnalyses ?? []).find((item) => item.pageNumber === pageNumber) ?? null;
    let result = { spans: [], rowKeys: [], unmeasured: true };
    if (typeof withPage === "function") {
      await withPage(pageNumber, ({ imageData, detailed }) => {
        result = pageStrike({
          image: imageData,
          analysis,
          detailed,
          rows: byPage.get(pageNumber),
        });
      });
    }
    if (result.unmeasured) unmeasuredPages.push(pageNumber);
    spans.push(...(result.spans ?? []).map((span) => ({ pageNumber, ...span })));
    excludedDraftIds.push(...(result.rowKeys ?? []));
  }
  return {
    enabled: true,
    excludedDraftIds,
    spans,
    unmeasuredPages,
    excludedRowN: excludedDraftIds.length,
  };
}
