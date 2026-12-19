/**
 * 150.594: existing 295 complement + 143 maximize-d + 301 fragment align
 * + 156/C4 adoption + applyRowLockShadow. Inapplicable path only.
 * Does not add detectors or change thresholds. Unknown stays unknown.
 */

import { locateCutColumn } from "../cut-boundary.js";
import { resolveMeasurePictureInputs } from "./picture-bounds-handoff.js";
import { annotateResearchPage } from "../cut-range-registration.js";
import { localsFromAnnotatedRows } from "./strong-run-mark-dedup.js";
import { applyMaximizeDStarts } from "./cut-acquire-confidence-143.js";
import { applyRowLockShadow } from "./cut-row-lock-shadow.js";

const HELD_ORIGINS = new Set(["strike-held", "divided-mark", "struck-circle", "colored-cross"]);
const BAND_EPS = 0.004;

export function overlapFrac(column, span) {
  const width = span.right - span.left;
  if (!(width > 0)) return 0;
  return Math.max(0, Math.min(column.right, span.right) - Math.max(column.left, span.left)) / width;
}

export function covered(columns, span) {
  return (columns ?? []).some((column) => overlapFrac(column, span) >= 0.8);
}

export function complementColumns(grid, image, detailed) {
  const inputs = resolveMeasurePictureInputs({
    structure: detailed?.structure ?? null,
    tableAnalysis: grid,
    imageData: image,
  });
  const located = locateCutColumn({
    pictureLeft: inputs.pictureLeft,
    pictureRight: inputs.pictureRight,
    columns: inputs.columns,
  });
  const columns = (grid?.tableRelative?.columns ?? []).map((column) => ({ ...column }));
  const added = [];
  if (located && !covered(columns, located)) {
    columns.push({ left: located.left, right: located.right });
    added.push("cut-column");
  }
  if (
    Number.isFinite(inputs.pictureLeft)
    && Number.isFinite(inputs.pictureRight)
    && inputs.pictureRight > inputs.pictureLeft
  ) {
    const picture = { left: inputs.pictureLeft, right: inputs.pictureRight };
    if (!covered(columns, picture)) {
      columns.push(picture);
      added.push("picture-column");
    }
  }
  columns.sort((left, right) => left.left - right.left);
  return { columns, added, located, inputs };
}

export function withColumns(grid, columns) {
  return { ...grid, tableRelative: { ...(grid.tableRelative ?? {}), columns } };
}

export function boolOrUnknown(value) {
  if (value === true || value === false) return value;
  return undefined;
}

export function judge156(row) {
  if (!row || row.conflict) {
    return { decision: "unknown", missing: ["origin", "officialCandidate", "residual", "failDarkShape"], held: false };
  }
  if (typeof row.origin === "string" && row.origin !== "maximize-d") {
    return { decision: "unchanged", missing: [], held: false };
  }
  if (row.officialCandidate === true || row.residual === true || row.failDarkShape === true) {
    return { decision: "unchanged", missing: [], held: false };
  }
  const missing = [];
  if (typeof row.origin !== "string") missing.push("origin");
  if (row.officialCandidate !== false) missing.push("officialCandidate");
  if (row.residual !== false) missing.push("residual");
  if (row.failDarkShape !== false) missing.push("failDarkShape");
  if (missing.length > 0) return { decision: "unknown", missing, held: false };
  return { decision: "held", missing: [], held: true };
}

export function judgeC4(row) {
  if (typeof row?.origin !== "string") return { decision: "unknown", held: false };
  return {
    decision: row.origin === "residual-interior" ? "held" : "unchanged",
    held: row.origin === "residual-interior",
  };
}

function bandOverlap(left, right) {
  return Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
}

function evidenceOf(row) {
  const evidence = row?.acquireEvidence;
  return {
    promote: row?.researchCandidate === true ? row.researchOrigin : null,
    residual: boolOrUnknown(evidence?.residual),
    failDarkShape: boolOrUnknown(evidence?.failDarkShape),
    variantD: evidence?.variantD === true,
  };
}

function alignFragment(fragment, measured, fragments) {
  const sourceRowNumber = Number.isInteger(fragment.sourceRowNumber) ? fragment.sourceRowNumber : null;
  const base = { sourceRowNumber, rowNumber: fragment.rowNumber ?? null };
  const height = fragment.bottom - fragment.top;
  if (!(height > 0) || !measured.length) {
    return { ...base, relation: "D", status: "unknown", reason: measured.length ? "empty-fragment" : "no-measured-row" };
  }
  const hits = measured.filter((row) => bandOverlap(fragment, row) / height > 0.05);
  if (hits.length !== 1) {
    return {
      ...base,
      relation: "D",
      status: "unknown",
      reason: hits.length === 0 ? "no-measured-row" : "multiple-measured-rows",
    };
  }
  const parent = hits[0];
  const same = Math.abs(fragment.top - parent.top) <= BAND_EPS
    && Math.abs(fragment.bottom - parent.bottom) <= BAND_EPS;
  if (same) {
    return { ...base, relation: "A", status: "matched", parentIndex: parent.index, ...parent.evidence };
  }
  const inside = fragment.top >= parent.top - BAND_EPS && fragment.bottom <= parent.bottom + BAND_EPS;
  if (!inside) {
    return { ...base, relation: "D", status: "unknown", reason: "partial-overlap", parentIndex: parent.index };
  }
  const siblings = fragments.filter((other) => other !== fragment && other.sourceRowNumber === fragment.sourceRowNumber);
  return {
    ...base,
    relation: siblings.length > 0 ? "C" : "B",
    status: "needs-remeasure",
    parentIndex: parent.index,
    parent,
  };
}

export function measureFragments(image, column, pictureRows, fragments) {
  const measured = [];
  if (column && pictureRows.length) {
    const seeded = pictureRows.map((row) => ({
      top: row.top,
      bottom: row.bottom,
      part: 0,
      researchCandidate: false,
    }));
    applyMaximizeDStarts({ imageData: image, rows: seeded, column }).forEach((row, index) => {
      measured.push({
        index: index + 1,
        top: pictureRows[index].top,
        bottom: pictureRows[index].bottom,
        evidence: evidenceOf(row),
      });
    });
  }
  return fragments.map((fragment) => {
    const aligned = alignFragment(fragment, measured, fragments);
    if (aligned.status !== "needs-remeasure") return aligned;
    if (!column) return { ...aligned, status: "unknown", reason: "no-column" };
    const [remeasured] = applyMaximizeDStarts({
      imageData: image,
      column,
      rows: [{ top: fragment.top, bottom: fragment.bottom, part: 0, researchCandidate: false }],
    });
    if (!remeasured?.acquireEvidence) {
      return { ...aligned, status: "unknown", reason: "remeasure-failed" };
    }
    return { ...aligned, status: "remeasured", parent: undefined, ...evidenceOf(remeasured) };
  });
}

export function promote(annotated, aligned, mode) {
  let variantPromoted = 0;
  let residualPromoted = 0;
  const rows = annotated.map((row, index) => {
    const copy = { ...row };
    const measured = aligned[index];
    if (measured) {
      copy.residual = measured.residual;
      copy.failDarkShape = measured.failDarkShape;
      copy.measureStatus = measured.status;
      copy.measureRelation = measured.relation;
    }
    if (!measured || measured.status === "unknown" || !measured.promote) return copy;
    if (copy.researchCandidate === true) return copy;
    if (HELD_ORIGINS.has(copy.researchOrigin)) return copy;
    if (measured.promote === "maximize-d" && (mode === "C" || mode === "D")) {
      copy.researchCandidate = true;
      copy.researchOrigin = "maximize-d";
      variantPromoted += 1;
      return copy;
    }
    if (measured.promote === "residual-interior" && mode === "D") {
      copy.researchCandidate = true;
      copy.researchOrigin = "residual-interior";
      residualPromoted += 1;
    }
    return copy;
  });
  return { rows, variantPromoted, residualPromoted };
}

export function packFromRows(pageNumber, image, rows) {
  const locals = localsFromAnnotatedRows(pageNumber, rows).map((row, index) => ({
    ...row,
    mark: rows[index]?.cell?.mark ?? row.mark,
    researchCandidate: rows[index]?.researchCandidate === true,
    origin: rows[index]?.researchOrigin ?? row.origin,
    officialCandidate: rows[index]?.officialCandidate === true,
    evidence: rows[index]?.evidence ?? [],
    sameCutClass: rows[index]?.sameCutClass,
    marginGrowth: rows[index]?.marginGrowth ?? null,
    residual: rows[index]?.residual,
    failDarkShape: rows[index]?.failDarkShape,
    measureStatus: rows[index]?.measureStatus,
    measureRelation: rows[index]?.measureRelation,
    pageWidth: image.width,
    pageHeight: image.height,
  }));
  return { pageNumber, pageWidth: image.width, pageHeight: image.height, locals };
}

function countStarts(packs) {
  let n = 0;
  for (const pack of packs ?? []) {
    for (const row of pack?.locals ?? []) {
      if (row?.researchCandidate === true || row?.startCandidate === true) n += 1;
    }
  }
  return n;
}

export async function rebuildInapplicablePacks({
  withPage,
  tableAnalyses = [],
  pages = [],
  yieldUi = null,
} = {}) {
  const bPacks = [];
  const cPacks = [];
  const complementedPages = [];
  let variantPromoted = 0;
  const analysesByPage = new Map((tableAnalyses ?? []).map((item) => [item.pageNumber, item]));
  const pageByNumber = new Map((pages ?? []).map((page) => [page.pageNumber, page]));
  for (const grid of tableAnalyses ?? []) {
    const pageNumber = grid.pageNumber;
    if (!Number.isInteger(pageNumber) || !withPage) continue;
    await withPage(pageNumber, ({ imageData, detailed: rasterDetailed }) => {
      const page = pageByNumber.get(pageNumber);
      const detailed = rasterDetailed
        ?? (page?.structure
          ? { structure: page.structure, frames: page.frames }
          : page);
      const complement = complementColumns(grid, imageData, detailed);
      const nextGrid = complement.added.length ? withColumns(grid, complement.columns) : grid;
      if (complement.added.length) complementedPages.push(pageNumber);
      const annotated = annotateResearchPage({
        imageData,
        pageNumber,
        detailed,
        grid: nextGrid,
      });
      const bRows = annotated?.rows ?? [];
      bPacks.push(packFromRows(pageNumber, imageData, bRows));
      const pictureRows = nextGrid.tableRelative?.rows ?? [];
      const aligned = measureFragments(imageData, complement.located, pictureRows, bRows);
      const promoted = promote(bRows, aligned, "C");
      variantPromoted += promoted.variantPromoted;
      cPacks.push(packFromRows(pageNumber, imageData, promoted.rows));
    });
    if (typeof yieldUi === "function") await yieldUi();
  }
  return {
    bPacks,
    cPacks,
    complementedPages,
    variantPromoted,
    bStartN: countStarts(bPacks),
    cStartN: countStarts(cPacks),
  };
}

export function classifyStart(start, hold156 = true, holdC4 = true) {
  const evidence = {
    origin: typeof start?.origin === "string" ? start.origin : undefined,
    officialCandidate: start?.officialCandidate === true || start?.officialCandidate === false
      ? start.officialCandidate
      : undefined,
    residual: boolOrUnknown(start?.residual),
    failDarkShape: boolOrUnknown(start?.failDarkShape),
    conflict: start?.conflict === true,
  };
  const weak = judge156(evidence);
  const residual = judgeC4(evidence);
  let state = "adopted";
  let by = null;
  if (hold156 && weak.held) {
    state = "held";
    by = "156";
  } else if (holdC4 && residual.held) {
    state = "held";
    by = "c4";
  } else if (
    weak.decision === "unknown"
    || (holdC4 && residual.decision === "unknown" && weak.decision !== "unchanged")
  ) {
    state = "unknown";
  }
  return { key: start?.key, state, by, evidence, weak, residual };
}

export function applyC156C4ToReport(report, rebuilt) {
  const locals = [];
  for (const pack of rebuilt?.cPacks ?? []) locals.push(...(pack.locals ?? []));
  const byKey = new Map(locals.map((row) => [row.key, row]));
  const merged = (report?.merged ?? []).map((start) => {
    const local = byKey.get(start.key);
    if (!local) return start;
    return {
      ...start,
      origin: start.origin ?? local.origin,
      officialCandidate: start.officialCandidate ?? local.officialCandidate,
      residual: local.residual,
      failDarkShape: local.failDarkShape,
      marginGrowth: start.marginGrowth ?? local.marginGrowth ?? null,
    };
  });
  const classes = merged.map((start) => ({ start, ...classifyStart(start, true, true) }));
  const heldKeys = classes.filter((row) => row.state === "held").map((row) => row.key);
  const adopted = classes.filter((row) => row.state !== "held").map((row) => row.start);
  const shadow = applyRowLockShadow({
    starts: adopted,
    drafts: report?.union?.union ?? [],
  });
  const next = {
    ...report,
    merged,
    provisionalAssign: {
      ...(report?.provisionalAssign ?? {}),
      assignments: shadow.assignments,
      assigned: shadow.assigned,
      unassigned: shadow.unassigned,
      duplicateMembership: 0,
    },
    assigned: shadow.assigned,
    unassigned: shadow.unassigned,
    unassignedDraftIds: (shadow.assignments ?? []).filter((row) => !row.assigned).map((row) => row.panelId),
    rowLockShadow: shadow,
    ranges: report?.ranges,
  };
  return {
    report: next,
    classes,
    heldN: heldKeys.length,
    adoptedN: adopted.length,
    candidateN: merged.length,
    heldKeys,
  };
}
