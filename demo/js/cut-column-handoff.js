// PHASE3-CUT-COLUMN-HANDOFF-112
// Hands the CUT column fixed by measureCutPage to the start-annotation side as
// diagnostics only. The sidecar is never read by researchCandidate, span
// construction, number OCR adoption, registration, or Project persistence.

import { parametersForRaster } from "./cut-boundary.js";
import { inspectCutColumnPiece } from "./cut-start-composite.js";
import { PAGE_NORMALIZED_COORDINATE_SPACE } from "./auto-acquire/picture-bounds-handoff.js";

const SAME_EDGE = 1e-4;

function validColumn(column) {
  return Number.isFinite(column?.left)
    && Number.isFinite(column?.right)
    && column.left >= 0
    && column.right <= 1
    && column.right > column.left;
}

export function cutColumnHandoffFromMeasure(measured, pictureInputs) {
  if (measured?.ok !== true || !validColumn(measured.cutColumn)) return null;
  return {
    pageNumber: measured.pageNumber ?? null,
    left: measured.cutColumn.left,
    right: measured.cutColumn.right,
    coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
    source: pictureInputs?.cutColumnSource ?? null,
    pictureBoundsSource: pictureInputs?.source ?? null,
  };
}

function startCutColumn(rows) {
  for (const row of rows ?? []) {
    const observed = (row?.observations ?? []).find((item) => item?.columnRole === "cut-column");
    if (validColumn(observed?.column)) return { left: observed.column.left, right: observed.column.right };
  }
  return null;
}

function columnRelation(shared, start) {
  if (!start) return "start-missing";
  const same = Math.abs(shared.left - start.left) <= SAME_EDGE
    && Math.abs(shared.right - start.right) <= SAME_EDGE;
  return same ? "same" : "lr-differs";
}

export function describeCutColumnSidecar({ imageData, pageNumber, annotation, cutColumn } = {}) {
  if (!validColumn(cutColumn) || cutColumn.pageNumber !== pageNumber) return null;
  const shared = { left: cutColumn.left, right: cutColumn.right };
  const start = startCutColumn(annotation?.rows);
  const relation = columnRelation(shared, start);
  const sidecar = {
    pageNumber,
    coordinateSpace: PAGE_NORMALIZED_COORDINATE_SPACE,
    sharedColumn: shared,
    sharedColumnSource: cutColumn.source ?? null,
    pictureBoundsSource: cutColumn.pictureBoundsSource ?? null,
    startColumn: start,
    relation,
    candidates: [],
  };
  if (relation === "same" || !imageData?.data || !imageData.width || !imageData.height) return sidecar;
  const parameters = parametersForRaster(imageData.width);
  for (const row of annotation?.rows ?? []) {
    if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom) || row.bottom <= row.top) continue;
    const piece = inspectCutColumnPiece({
      imageData,
      cell: {
        x: shared.left * imageData.width,
        right: shared.right * imageData.width,
        y: row.top * imageData.height,
        bottom: row.bottom * imageData.height,
      },
      parameters,
      pictureLocated: row.pictureLocated === true,
    });
    if (piece.candidate !== true) continue;
    sidecar.candidates.push({
      pageNumber,
      rowNumber: row.sourceRowNumber ?? row.rowNumber ?? null,
      part: row.part ?? 0,
      top: row.top,
      bottom: row.bottom,
      origin: piece.origin,
      reasons: piece.reasons ?? [],
      mark: piece.mark ? {
        fromTop: piece.mark.fromTop,
        width: piece.mark.width,
        height: piece.mark.height,
        darkCount: piece.mark.darkCount,
        rasterWidth: imageData.width,
      } : null,
      existingResearchCandidate: row.researchCandidate === true,
      adopted: false,
    });
  }
  return sidecar;
}
