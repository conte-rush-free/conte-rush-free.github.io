/**
 * 150.338 research path.
 * The shared table comes from 150.337's column gate.
 * Header and body are separated by the existing shared-body rule
 * (a leading interval shorter than the following row pitch, or below
 * the existing minimum row height). The first band is not dropped by position.
 * Format rows are the body rows only. Placement is translation and scale.
 */
import { BOUNDARY_TOLERANCE } from "../../js/auto-acquire/shared-format.js";
import { MIN_ACCEPT_ROWS, MIN_ROW_HEIGHT_FRAC } from "../../js/auto-acquire/detect-page-grid.js";
import { selectSharedBodyRows } from "../../js/auto-acquire/shared-grid-drafts.js";
import { sharedPaperTemplate } from "../shared-format-simple-150-337/template.mjs";

export function distinguishHeader(fractions = []) {
  const clusters = fractions
    .filter((value) => value > 0 && value < 1)
    .map((median) => ({ median, supportRatio: 1 }));
  const body = selectSharedBodyRows(clusters, { mergeFrac: 0, strongRatio: 0 });
  if (!body.ok) {
    return {
      ok: false,
      reason: body.diagnostics?.bodyTopRejectionReason ?? "header and body could not be separated",
    };
  }
  const rows = body.rows.map((row) => ({ top: row.top, bottom: row.bottom }));
  const tail = 1 - rows[rows.length - 1].bottom;
  if (tail >= MIN_ROW_HEIGHT_FRAC) {
    rows.push({ top: rows[rows.length - 1].bottom, bottom: 1 });
  } else if (tail > 1e-4) {
    return { ok: false, reason: "body rows do not reach the table bottom" };
  }
  for (let index = 1; index < rows.length; index += 1) {
    if (rows[index].top - rows[index - 1].bottom > 1e-4) {
      return { ok: false, reason: "a short interval breaks the repeated body rows" };
    }
  }
  if (rows.length < MIN_ACCEPT_ROWS) {
    return { ok: false, reason: "not enough body rows" };
  }
  const headerBottom = rows[0].top;
  const header = headerBottom > 1e-4
    ? {
      top: 0,
      bottom: headerBottom,
      source: body.diagnostics?.bodyTopCandidateSource ?? null,
    }
    : null;
  return {
    ok: true,
    header,
    bodyRows: rows,
    source: body.diagnostics?.bodyTopCandidateSource ?? null,
  };
}

export function sharedFormatRows(analyses = []) {
  const base = sharedPaperTemplate(analyses);
  if (!base.applicable) {
    return {
      ...base,
      header: null,
      bodyRows: [],
      formatRowCount: 0,
      perPageRowBoundaryUsed: true,
      fallback: "per-page-format-rows",
    };
  }
  const split = distinguishHeader(base.rowFractions);
  if (!split.ok) {
    return {
      ...base,
      applicable: false,
      reason: split.reason,
      header: null,
      bodyRows: [],
      formatRowCount: 0,
      perPageRowBoundaryUsed: true,
      fallback: "per-page-format-rows",
    };
  }
  return {
    ...base,
    header: split.header,
    bodyRows: split.bodyRows,
    formatRowCount: split.bodyRows.length,
    headerSource: split.source,
    perPageRowBoundaryUsed: false,
    fallback: null,
  };
}

function nearestAccepted(grid, target) {
  let best = null;
  let bestDistance = Infinity;
  for (const line of grid?.tableRelative?.clusterTable ?? []) {
    if (line?.accepted !== true || !Number.isFinite(line.y)) continue;
    const distance = Math.abs(line.y - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = line.y;
    }
  }
  return bestDistance <= BOUNDARY_TOLERANCE ? best : null;
}

export function applySharedFormatRows(grid, template, localPicture = null) {
  const frame = template.frame;
  const boundary = grid?.boundary;
  const place = (side) => {
    const printed = side === "top" || side === "bottom" ? nearestAccepted(grid, frame[side]) : null;
    if (printed != null) return printed;
    const pageEdge = boundary?.ok === true ? boundary[side] : null;
    if (Number.isFinite(pageEdge) && Math.abs(pageEdge - frame[side]) <= BOUNDARY_TOLERANCE) return pageEdge;
    return frame[side];
  };
  let box = { left: place("left"), right: place("right"), top: place("top"), bottom: place("bottom") };
  if (!(box.bottom > box.top) || !(box.right > box.left)) box = { ...frame };
  const spanY = box.bottom - box.top;
  const spanX = box.right - box.left;
  const templateSpan = frame.right - frame.left;
  const project = (fraction) => box.top + fraction * spanY;
  const bodyRows = template.bodyRows.map((row) => {
    const top = project(row.top);
    const bottom = project(row.bottom);
    return { top, bottom, height: bottom - top };
  });
  const header = template.header
    ? { top: project(template.header.top), bottom: project(template.header.bottom) }
    : null;
  const scaledColumns = template.columns.map((column) => {
    const left = box.left + ((column.left - frame.left) / templateSpan) * spanX;
    const right = box.left + ((column.right - frame.left) / templateSpan) * spanX;
    return { left, right, width: right - left };
  });
  const localColumns = grid?.tableRelative?.columns ?? [];
  const columnsCompatible = localColumns.length === scaledColumns.length && localColumns.every((column, index) => (
    Math.abs(column.left - scaledColumns[index].left) <= template.edgeSpread
    && Math.abs(column.right - scaledColumns[index].right) <= template.edgeSpread
  ));
  const widest = scaledColumns.reduce((best, column) => (
    !best || column.width > best.width ? column : best
  ), null);
  let picture = widest ? { left: widest.left, right: widest.right } : null;
  let pictureSource = "shared-format";
  const localWidth = localPicture ? localPicture.right - localPicture.left : null;
  const sharedWidth = picture ? picture.right - picture.left : null;
  if (picture && Number.isFinite(localWidth) && Math.abs(localWidth - sharedWidth) <= template.edgeSpread) {
    picture = { left: localPicture.left, right: localPicture.right };
    pictureSource = "existing-page-picture";
  }
  return {
    box,
    header,
    bodyRows,
    columns: columnsCompatible ? localColumns : scaledColumns,
    columnSource: columnsCompatible ? "existing-page-columns" : "shared-format",
    picture,
    pictureSource,
    formatRowCount: bodyRows.length,
    perPageRowBoundaryUsed: false,
  };
}
