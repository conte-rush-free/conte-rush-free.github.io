/**
 * Research shadow: UNION local product drafts with projected paper-format rows (150.223).
 * Does not change createDraftFrames, gates, or product registration.
 * Cover 0.5 is the 150.206 / T1 research cover, not a new detector.
 */

import { adoptedPictureColumnRows } from "./picture-bounds-handoff.js";
import { projectStrongRunCandidateToBoundary } from "./inspect-strong-run-candidate.js";

export const PANEL_FORMAT_UNION_GLOBAL = "__CONTE_RUSH_PANEL_FORMAT_UNION";
/** Same cover as 150.206 / T1 row UNION. Not a new detector threshold. */
export const PANEL_FORMAT_UNION_COVER = 0.5;

export function isPanelFormatUnionEnabled(options = {}) {
  if (options.enabled === true) return true;
  if (options.enabled === false) return false;
  try {
    return globalThis[PANEL_FORMAT_UNION_GLOBAL] === true;
  } catch {
    return false;
  }
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function rowCoverByDrafts(row, drafts) {
  if (!drafts?.length) return 0;
  let best = 0;
  const span = row.bottom - row.top;
  if (!(span > 0)) return 0;
  for (const draft of drafts) {
    const top = draft.y;
    const bottom = Number.isFinite(draft.height) ? draft.y + draft.height : null;
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) continue;
    if (Number(draft.pageNumber) !== Number(row.pageNumber)) continue;
    best = Math.max(best, overlap(row.top, row.bottom, top, bottom) / span);
  }
  return best;
}

export function pictureColumnForUnion(page, sharedFormat) {
  const left = Number.isFinite(page?.structure?.sharedPictureLeft)
    ? page.structure.sharedPictureLeft
    : Number.isFinite(page?.structure?.pictureLeft)
      ? page.structure.pictureLeft
      : sharedFormat?.pictureLeft;
  const right = Number.isFinite(page?.structure?.sharedPictureRight)
    ? page.structure.sharedPictureRight
    : Number.isFinite(page?.structure?.pictureRight)
      ? page.structure.pictureRight
      : sharedFormat?.pictureRight;
  if (!(right > left)) return null;
  return { pictureLeft: left, pictureRight: right };
}

function cloneBaseline(drafts) {
  return (drafts ?? []).map((draft, index) => ({
    id: draft.id,
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
    source: draft.source,
    order: index + 1,
    unionRole: "baseline",
    productRegister: false,
  }));
}

/**
 * Project strong-run candidate geometry even when candidateValid is false.
 * Does not open the shared-grid safety gate. Does not force 5 rows onto other forms.
 */
export function formatRowsForPage({ analysis, strongRun, sharedFormat, page }) {
  const pageNumber = page?.pageNumber ?? analysis?.pageNumber;
  const adopted = adoptedPictureColumnRows(analysis);
  if (adopted) {
    const rows = adopted.rows.map((row, index) => ({
      pageNumber,
      index: index + 1,
      top: row.top,
      bottom: row.bottom,
      x: adopted.pictureLeft,
      width: adopted.pictureRight - adopted.pictureLeft,
      height: row.bottom - row.top,
    }));
    return {
      ok: true,
      reason: null,
      rowStructure: adopted.reason,
      pageSpanRowCount: adopted.pageSpanRowCount,
      rowCount: rows.length,
      candidateValid: false,
      rows,
    };
  }
  if (!strongRun?.candidate) {
    return { ok: false, reason: "no-strong-run-candidate", rows: [] };
  }
  const rowCount = strongRun.candidate.rowCount;
  if (!(Number.isInteger(rowCount) && rowCount >= 2)) {
    return { ok: false, reason: "format-row-count-not-applicable", rows: [], rowCount };
  }
  const boundary = analysis?.boundary;
  if (boundary?.ok !== true) {
    return { ok: false, reason: "boundary-not-ok", rows: [] };
  }
  const picture = pictureColumnForUnion(page, sharedFormat);
  if (!picture) {
    return { ok: false, reason: "picture-column-missing", rows: [] };
  }
  const projected = projectStrongRunCandidateToBoundary(strongRun.candidate, boundary);
  if (!projected?.length) {
    return { ok: false, reason: "projection-failed", rows: [] };
  }
  const rows = projected.map((row, index) => ({
    pageNumber,
    index: index + 1,
    top: row.top,
    bottom: row.bottom,
    x: picture.pictureLeft,
    width: picture.pictureRight - picture.pictureLeft,
    height: row.bottom - row.top,
  }));
  return {
    ok: true,
    reason: null,
    rowCount: rows.length,
    candidateValid: strongRun.candidateValid === true,
    rows,
  };
}

function classifyCover(cover) {
  if (cover >= PANEL_FORMAT_UNION_COVER) return "A";
  if (cover > 0) return "B";
  return "C";
}

export function unionPanelFormatShadow({
  pages = [],
  tableAnalyses = [],
  sharedFormat,
  strongRun,
  baselineDrafts = [],
  enabled,
} = {}) {
  if (!isPanelFormatUnionEnabled({ enabled })) {
    return {
      enabled: false,
      productRegister: 0,
      baseline: cloneBaseline(baselineDrafts),
      complements: [],
      union: cloneBaseline(baselineDrafts),
    };
  }
  const baseline = cloneBaseline(baselineDrafts);
  const byPageAnalysis = new Map((tableAnalyses ?? []).map((item) => [item.pageNumber, item]));
  const byPageCompact = new Map((pages ?? []).map((item) => [item.pageNumber, item]));
  const pageNumbers = [...new Set([
    ...byPageAnalysis.keys(),
    ...byPageCompact.keys(),
    ...baseline.map((row) => row.pageNumber),
  ])].filter(Number.isInteger).sort((a, b) => a - b);

  const complements = [];
  const pageReports = [];
  let formatSlots = 0;
  let coveredSlots = 0;
  let missingSlots = 0;
  let partialSlots = 0;
  let inapplicable = 0;

  for (const pageNumber of pageNumbers) {
    const analysis = byPageAnalysis.get(pageNumber);
    const page = byPageCompact.get(pageNumber) ?? { pageNumber };
    const localDrafts = baseline.filter((row) => row.pageNumber === pageNumber);
    const projected = formatRowsForPage({ analysis, strongRun, sharedFormat, page });
    if (!projected.ok) {
      inapplicable += 1;
      pageReports.push({
        pageNumber,
        applicable: false,
        reason: projected.reason,
        formatSlots: 0,
        complements: 0,
        baseline: localDrafts.length,
      });
      continue;
    }
    formatSlots += projected.rows.length;
    let pageAdded = 0;
    for (const row of projected.rows) {
      const cover = rowCoverByDrafts(row, localDrafts);
      const coverClass = classifyCover(cover);
      if (coverClass === "A") {
        coveredSlots += 1;
        continue;
      }
      if (coverClass === "B") partialSlots += 1;
      else missingSlots += 1;
      pageAdded += 1;
      complements.push({
        id: `fmt-${pageNumber}-r${row.index}`,
        pageNumber,
        x: row.x,
        y: row.top,
        width: row.width,
        height: row.height,
        source: "format-union-complement",
        unionRole: "complement",
        formatIndex: row.index,
        baselineCover: cover,
        coverClass,
        productRegister: false,
      });
    }
    pageReports.push({
      pageNumber,
      applicable: true,
      reason: null,
      formatSlots: projected.rows.length,
      complements: pageAdded,
      baseline: localDrafts.length,
      candidateValid: projected.candidateValid,
    });
  }

  const union = [
    ...baseline,
    ...complements.map((row, index) => ({ ...row, order: baseline.length + index + 1 })),
  ];
  const lost = baseline.filter((row) => !union.some((item) => item.id === row.id && item.unionRole === "baseline"));

  return {
    enabled: true,
    productRegister: 0,
    cover: PANEL_FORMAT_UNION_COVER,
    baseline,
    complements,
    union,
    pageReports,
    formatSlots,
    baselineN: baseline.length,
    complementN: complements.length,
    unionN: union.length,
    coveredSlots,
    missingSlots,
    partialSlots,
    inapplicablePages: inapplicable,
    applicablePages: pageReports.filter((row) => row.applicable).length,
    existingLost: lost.length,
    lostIds: lost.map((row) => row.id),
    pages: pageNumbers.length,
  };
}

export function startBandCoverage(band, drafts) {
  return rowCoverByDrafts({
    pageNumber: band.pageNumber,
    top: band.top,
    bottom: band.bottom,
  }, drafts);
}
