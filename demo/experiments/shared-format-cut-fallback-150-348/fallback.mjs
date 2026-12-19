/**
 * 150.348 research path.
 * When a page has no table boundary and the document shares a format,
 * the shared CUT column and the shared body rows are given to the
 * existing mark inspector. Pages that already have a table keep the
 * existing start path. Nothing here is copied into the annotation rows.
 */
import { inspectCutColumnPiece } from "../../js/cut-start-composite.js";
import { parametersForRaster } from "../../js/cut-boundary.js";
import { applySharedFormatRows } from "../shared-format-rows-150-338/template.mjs";

export function sharedCutColumnFallback({
  grid,
  template,
  imageData = null,
  pageNumber,
  pictureLocated = false,
  inspect = inspectCutColumnPiece,
} = {}) {
  if (grid?.boundary?.ok === true) {
    return { applied: false, reason: "page-boundary-ok", starts: [] };
  }
  if (!template?.applicable) {
    return { applied: false, reason: template?.reason ?? "shared-format-inapplicable", starts: [] };
  }
  const placed = applySharedFormatRows(grid, template, null);
  const column = placed.columns?.[0];
  if (!column || !(column.right > column.left) || !imageData?.data) {
    return { applied: false, reason: "no-shared-cut-column", starts: [] };
  }
  const parameters = parametersForRaster(imageData.width);
  const rows = [];
  placed.bodyRows.forEach((row, index) => {
    const height = row.bottom - row.top;
    if (!(height > 0)) return;
    const slot = index + 1;
    const inspected = inspect({
      imageData,
      cell: {
        x: column.left * imageData.width,
        right: column.right * imageData.width,
        y: row.top * imageData.height,
        bottom: row.bottom * imageData.height,
      },
      parameters,
      pictureLocated: pictureLocated === true,
    });
    rows.push({
      key: `fallback-${pageNumber}-r${slot}`,
      pageNumber,
      top: row.top,
      bottom: row.bottom,
      rowIndex: slot,
      userPosition: `p${pageNumber}:r${slot}`,
      candidate: inspected?.candidate === true,
      origin: inspected?.origin ?? null,
      reasons: inspected?.reasons ?? [],
      startKind: "shared-cut-column-fallback",
      source: "shared-cut-column-fallback",
      numberOrigin: "unresolved",
      officialCandidate: false,
      mark: inspected?.mark
        ? {
          darkCount: inspected.mark.darkCount ?? null,
          width: inspected.mark.width ?? null,
          height: inspected.mark.height ?? null,
        }
        : null,
    });
  });
  return {
    applied: true,
    reason: null,
    columnSource: placed.columnSource,
    rows,
    starts: rows.filter((row) => row.candidate),
  };
}

export function combineFallbackStarts(baselineStarts = [], fallbackStarts = []) {
  const baseline = [...baselineStarts];
  const occupied = (start) => baseline.some((existing) => (
    Number(existing.pageNumber) === Number(start.pageNumber)
    && Number.isFinite(existing.top)
    && existing.top >= start.top
    && existing.top < start.bottom
  ));
  const added = [];
  const keptExisting = [];
  for (const start of fallbackStarts) {
    if (baseline.some((existing) => existing.key === start.key) || occupied(start)) {
      keptExisting.push(start.userPosition ?? start.key);
      continue;
    }
    added.push(start);
  }
  return {
    starts: [...baseline, ...added],
    added,
    removed: [],
    keptExisting,
  };
}
