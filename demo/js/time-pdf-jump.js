// Display-only jump from a Project Cut to the PDF TIME column.
// Does not change Cut duration, Timeline, Panel membership, OCR rules, or persistence.

import { detectPageFramesDetailed } from "./auto-acquire/detect-picture-frames.js";
import { analyzeTableGrid } from "./auto-acquire/detect-table-boundary.js";
import { resolveMeasurePictureInputs } from "./auto-acquire/picture-bounds-handoff.js";
import { measureCutPage } from "./cut-boundary.js";
import { locateTimeColumn, timeCellRect } from "./cut-time-region.js";
import { measureTimeMarks } from "./cut-time-position.js";
import { isPdfPanel } from "./panel-store.js";

export const TIME_PDF_JUMP_REVISION = 2;

export const TIME_JUMP_MODE = Object.freeze({
  SINGLE: "single",
  MULTIPLE: "multiple",
  FALLBACK_PANEL: "fallback-panel",
  EMPTY: "empty",
});

export const TIME_JUMP_ORIGIN = Object.freeze({
  IN_RANGE_MARK: "in-range-mark",
  FALLBACK_END_ROW: "fallback-end-row",
  FALLBACK_PANEL: "fallback-panel",
  REFERENCE_ORPHAN: "reference-orphan",
});

export const TIME_JUMP_KIND = Object.freeze({
  NORMAL: "normal",
  REFERENCE: "reference",
  FALLBACK: "fallback",
});

/** Same-page rows after the cut end only — avoids unrelated next-page Cut TIMEs (091). */
export const TIME_JUMP_REFERENCE_MAX_EXTRA_PAGES = 0;

function cmpPos(pageA, rowA, pageB, rowB) {
  if (pageA !== pageB) return pageA - pageB;
  return rowA - rowB;
}

function inRange(page, row, start, end) {
  if (!start || !end) return false;
  if (cmpPos(page, row, start.page, start.row) < 0) return false;
  if (cmpPos(page, row, end.page, end.row) > 0) return false;
  return true;
}

function rowIndexOfPanel(panel, rows) {
  if (!panel || !Array.isArray(rows) || rows.length === 0) return null;
  const cy = Number(panel.y) + Number(panel.height || 0) / 2;
  if (!Number.isFinite(cy)) return null;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const top = Number(row.top);
    const bottom = Number(row.bottom);
    if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) continue;
    const mid = (top + bottom) / 2;
    const dist = Math.abs(mid - cy);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/**
 * Map Project cuts to page/row spans via owned Panel Y → row (same idea as 088; local copy).
 * Does not import the TIME review UI path.
 */
export function mapCutsToRowSpansForJump({ cuts = [], panels = [], rowsByPage = new Map() } = {}) {
  const panelById = new Map((panels ?? []).map((p) => [p.id, p]));
  return (cuts ?? []).map((cut) => {
    const owned = (cut.panelIds ?? [])
      .map((id) => panelById.get(id))
      .filter((p) => p && isPdfPanel(p));
    const anchors = [];
    for (const panel of owned) {
      const rows = rowsByPage.get(panel.pageNumber) ?? [];
      const idx = rowIndexOfPanel(panel, rows);
      if (idx == null) continue;
      anchors.push({
        page: panel.pageNumber,
        row: idx + 1,
        panelId: panel.id,
      });
    }
    anchors.sort((a, b) => cmpPos(a.page, a.row, b.page, b.row));
    const start = anchors[0] ?? null;
    const end = anchors.at(-1) ?? null;
    return {
      cutId: cut.id,
      cutNumber: String(cut.cutNumber ?? ""),
      panelCount: owned.length,
      start,
      end,
      anchors,
    };
  });
}

function yieldToUi() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
      return;
    }
    setTimeout(resolve, 0);
  });
}

/**
 * Convert a TIME cell in detection-image pixels to page-normalized CSS coords.
 */
export function cellToNormalized(cell, width, height) {
  if (!cell || !(width > 0) || !(height > 0)) return null;
  const x0 = Number(cell.x0);
  const y0 = Number(cell.y0);
  const x1 = Number(cell.x1);
  const y1 = Number(cell.y1);
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 < x0 || y1 < y0) return null;
  return {
    x: x0 / width,
    y: y0 / height,
    width: (x1 - x0 + 1) / width,
    height: (y1 - y0 + 1) / height,
  };
}

export function timeJumpCacheKey({ projectId = null, pdfHash = null } = {}) {
  return `${String(projectId ?? "")}::${String(pdfHash ?? "")}`;
}

/**
 * Build a page pack for TIME jump (geometry + marks only; imageData is not retained).
 */
export function buildTimeJumpPagePack({ imageData, pageNumber } = {}) {
  if (!imageData?.data) return null;
  const width = imageData.width;
  const height = imageData.height;
  const detailed = detectPageFramesDetailed(imageData, pageNumber);
  const grid = analyzeTableGrid(imageData, { pageNumber });
  const structure = Array.isArray(detailed) ? null : detailed?.structure;
  const pictureInputs = resolveMeasurePictureInputs({
    structure,
    tableAnalysis: grid,
    imageData,
  });
  const measured = measureCutPage({
    imageData,
    pageNumber,
    pictureLeft: pictureInputs.pictureLeft,
    pictureRight: pictureInputs.pictureRight,
    columns: pictureInputs.columns,
    rows: pictureInputs.rows,
  });
  const rows = (measured?.rows ?? []).map((row, index) => ({
    ...row,
    pageNumber,
    rowNumber: index + 1,
    sourceRowNumber: index + 1,
  }));
  const timeColumn = locateTimeColumn({
    pictureLeft: pictureInputs.pictureLeft,
    pictureRight: pictureInputs.pictureRight,
    columns: pictureInputs.columns,
  });
  const marks = measureTimeMarks({
    imageData,
    pictureLeft: pictureInputs.pictureLeft,
    pictureRight: pictureInputs.pictureRight,
    columns: pictureInputs.columns,
    rows,
  });
  return {
    pageNumber,
    width,
    height,
    rows,
    marks,
    timeColumn,
  };
}

function candidateFromMark({ pageNumber, rowNumber, mark, pack, origin, kind }) {
  const cell = timeCellRect(pack.timeColumn, pack.rows[rowNumber - 1], pack.width, pack.height);
  const normalized = cellToNormalized(cell, pack.width, pack.height);
  const resolvedKind = kind
    ?? (origin === TIME_JUMP_ORIGIN.REFERENCE_ORPHAN
      ? TIME_JUMP_KIND.REFERENCE
      : TIME_JUMP_KIND.NORMAL);
  return {
    pageNumber,
    rowNumber,
    origin,
    kind: resolvedKind,
    markState: mark?.state ?? null,
    markTop: mark?.top ?? null,
    markBottom: mark?.bottom ?? null,
    cell,
    normalized,
    certainty: resolvedKind === TIME_JUMP_KIND.REFERENCE
      ? "reference"
      : origin === TIME_JUMP_ORIGIN.IN_RANGE_MARK
        ? "mark"
        : "uncertain",
  };
}

/**
 * Near-end orphan only: same page as cut end, rows after end.row.
 * Does not claim Cut membership. Does not hard-code any cut number.
 */
export function isNearEndReferenceMark(pageNumber, rowNumber, end, {
  maxExtraPages = TIME_JUMP_REFERENCE_MAX_EXTRA_PAGES,
} = {}) {
  if (!end || !Number.isFinite(end.page) || !Number.isFinite(end.row)) return false;
  if (!Number.isFinite(pageNumber) || !Number.isFinite(rowNumber)) return false;
  if (pageNumber < end.page) return false;
  if (pageNumber === end.page) return rowNumber > end.row;
  if (maxExtraPages <= 0) return false;
  if (pageNumber > end.page + maxExtraPages) return false;
  // Extra pages (if enabled): only early rows, still reference-only.
  return rowNumber <= 2;
}

/**
 * Browse order: in-range normals first, then near-end reference orphans.
 * Reference entries never auto-own the Cut.
 */
export function buildTimeJumpBrowseList(inRangeCandidates = [], referenceCandidates = []) {
  return [
    ...(inRangeCandidates ?? []),
    ...(referenceCandidates ?? []),
  ];
}

export function formatTimeJumpCandidateLabel(candidate, { index = 0, total = 1 } = {}) {
  if (!candidate) return "";
  const n = index + 1;
  const page = candidate.pageNumber;
  const row = candidate.rowNumber;
  const place = row != null ? `${page}ページ${row}段目` : `${page}ページ`;
  if (candidate.kind === TIME_JUMP_KIND.REFERENCE
    || candidate.origin === TIME_JUMP_ORIGIN.REFERENCE_ORPHAN) {
    return `参考 ${n}/${total}：${place}（自動所属なし）`;
  }
  if (candidate.kind === TIME_JUMP_KIND.FALLBACK
    || candidate.origin === TIME_JUMP_ORIGIN.FALLBACK_END_ROW
    || candidate.origin === TIME_JUMP_ORIGIN.FALLBACK_PANEL) {
    return `TIME未特定 · 最終Panelへ · ${place}`;
  }
  return `候補 ${n}/${total}：${place}`;
}

function buildFallbackTarget({ span, lastPanel, pagePacks }) {
  if (span?.end) {
    const pack = pagePacks.get(span.end.page);
    if (pack?.timeColumn && pack.rows?.[span.end.row - 1]) {
      const mark = pack.marks?.[span.end.row - 1] ?? null;
      const fallback = candidateFromMark({
        pageNumber: span.end.page,
        rowNumber: span.end.row,
        mark,
        pack,
        origin: TIME_JUMP_ORIGIN.FALLBACK_END_ROW,
        kind: TIME_JUMP_KIND.FALLBACK,
      });
      fallback.certainty = "uncertain";
      return fallback;
    }
  }
  if (lastPanel) {
    return {
      pageNumber: lastPanel.pageNumber,
      rowNumber: null,
      origin: TIME_JUMP_ORIGIN.FALLBACK_PANEL,
      kind: TIME_JUMP_KIND.FALLBACK,
      markState: null,
      markTop: null,
      markBottom: null,
      cell: null,
      normalized: {
        x: Number(lastPanel.x) || 0,
        y: Number(lastPanel.y) || 0,
        width: Number(lastPanel.width) || 0.1,
        height: Number(lastPanel.height) || 0.1,
      },
      certainty: "uncertain",
      panelId: lastPanel.id,
    };
  }
  return null;
}

/**
 * Resolve jump destinations for one Project cut using already-built page packs.
 * Near-end orphans are browsable as 参考 after normals; never auto-owned.
 */
export function resolveTimeJumpTarget({
  cut = null,
  panels = [],
  pagePacks = new Map(),
  candidateIndex = 0,
} = {}) {
  if (!cut) {
    return {
      mode: TIME_JUMP_MODE.EMPTY,
      candidates: [],
      referenceCandidates: [],
      browseList: [],
      active: null,
      candidateIndex: 0,
      canCycle: false,
      message: "Cutが選択されていません",
      span: null,
    };
  }

  const rowsByPage = new Map();
  for (const [pageNumber, pack] of pagePacks) {
    rowsByPage.set(pageNumber, pack.rows ?? []);
  }
  const [span] = mapCutsToRowSpansForJump({ cuts: [cut], panels, rowsByPage });
  const owned = (cut.panelIds ?? [])
    .map((id) => panels.find((p) => p.id === id))
    .filter((p) => p && isPdfPanel(p));
  owned.sort((a, b) => {
    if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
    return (a.y ?? 0) - (b.y ?? 0);
  });
  const lastPanel = owned.at(-1) ?? null;

  const inRangeCandidates = [];
  const referenceOrphans = [];

  for (const [pageNumber, pack] of pagePacks) {
    for (let i = 0; i < (pack.marks ?? []).length; i += 1) {
      const mark = pack.marks[i];
      const rowNumber = i + 1;
      if (mark.state !== "mark") continue;
      if (span?.start && span?.end && inRange(pageNumber, rowNumber, span.start, span.end)) {
        inRangeCandidates.push(candidateFromMark({
          pageNumber,
          rowNumber,
          mark,
          pack,
          origin: TIME_JUMP_ORIGIN.IN_RANGE_MARK,
          kind: TIME_JUMP_KIND.NORMAL,
        }));
      } else if (span?.end && isNearEndReferenceMark(pageNumber, rowNumber, span.end)) {
        referenceOrphans.push(candidateFromMark({
          pageNumber,
          rowNumber,
          mark,
          pack,
          origin: TIME_JUMP_ORIGIN.REFERENCE_ORPHAN,
          kind: TIME_JUMP_KIND.REFERENCE,
        }));
      }
    }
  }

  inRangeCandidates.sort((a, b) => cmpPos(a.pageNumber, a.rowNumber, b.pageNumber, b.rowNumber));
  referenceOrphans.sort((a, b) => cmpPos(a.pageNumber, a.rowNumber, b.pageNumber, b.rowNumber));

  const browseList = buildTimeJumpBrowseList(inRangeCandidates, referenceOrphans);
  const fallback = buildFallbackTarget({ span, lastPanel, pagePacks });

  // In-range and/or near-end reference: cycle the browse list (refs never auto-picked first
  // when in-range exists — they sit after normals).
  if (inRangeCandidates.length > 0) {
    const total = browseList.length;
    const idx = ((candidateIndex % total) + total) % total;
    const active = browseList[idx];
    const mode = total > 1 ? TIME_JUMP_MODE.MULTIPLE : TIME_JUMP_MODE.SINGLE;
    return {
      mode,
      candidates: inRangeCandidates,
      referenceCandidates: referenceOrphans,
      browseList,
      active,
      candidateIndex: idx,
      canCycle: total > 1,
      message: formatTimeJumpCandidateLabel(active, { index: idx, total }),
      span,
    };
  }

  // No in-range mark: keep 090 fallback on first slot; user cycles into near-end references.
  if (referenceOrphans.length > 0 && fallback) {
    const slots = 1 + referenceOrphans.length;
    const idx = ((candidateIndex % slots) + slots) % slots;
    if (idx === 0) {
      return {
        mode: TIME_JUMP_MODE.FALLBACK_PANEL,
        candidates: [],
        referenceCandidates: referenceOrphans,
        browseList,
        active: fallback,
        candidateIndex: 0,
        canCycle: true,
        message: `${formatTimeJumpCandidateLabel(fallback, { index: 0, total: 1 })} · 参考候補 ${referenceOrphans.length}件あり（次の候補）`,
        span,
      };
    }
    const refIdx = idx - 1;
    const active = referenceOrphans[refIdx];
    return {
      mode: TIME_JUMP_MODE.MULTIPLE,
      candidates: [],
      referenceCandidates: referenceOrphans,
      browseList,
      active,
      candidateIndex: idx,
      canCycle: true,
      message: formatTimeJumpCandidateLabel(active, {
        index: refIdx,
        total: referenceOrphans.length,
      }),
      span,
    };
  }
  if (referenceOrphans.length > 0) {
    const total = referenceOrphans.length;
    const idx = ((candidateIndex % total) + total) % total;
    const active = referenceOrphans[idx];
    return {
      mode: TIME_JUMP_MODE.MULTIPLE,
      candidates: [],
      referenceCandidates: referenceOrphans,
      browseList,
      active,
      candidateIndex: idx,
      canCycle: total > 1,
      message: formatTimeJumpCandidateLabel(active, { index: idx, total }),
      span,
    };
  }

  if (fallback) {
    return {
      mode: TIME_JUMP_MODE.FALLBACK_PANEL,
      candidates: [],
      referenceCandidates: [],
      browseList: [],
      active: fallback,
      candidateIndex: 0,
      canCycle: false,
      message: formatTimeJumpCandidateLabel(fallback, { index: 0, total: 1 }),
      span,
    };
  }

  return {
    mode: TIME_JUMP_MODE.EMPTY,
    candidates: [],
    referenceCandidates: [],
    browseList: [],
    active: null,
    candidateIndex: 0,
    canCycle: false,
    message: "移動先を特定できません",
    span,
  };
}

/**
 * Pages needed for TIME jump. Default: owned Panel pages only (same-page near-end refs).
 * orphanLookaheadPages stays available for research but defaults to 0 (091 noise).
 */
export function pagesNeededForCutJump({
  cut,
  panels = [],
  orphanLookaheadPages = TIME_JUMP_REFERENCE_MAX_EXTRA_PAGES,
} = {}) {
  const pages = new Set();
  for (const panel of panels) {
    if (cut?.panelIds?.includes(panel.id) && isPdfPanel(panel) && Number.isFinite(panel.pageNumber)) {
      pages.add(panel.pageNumber);
    }
  }
  if (pages.size === 0) return [];
  const maxPage = Math.max(...pages);
  for (let p = maxPage + 1; p <= maxPage + orphanLookaheadPages; p += 1) {
    pages.add(p);
  }
  return [...pages].sort((a, b) => a - b);
}

export function createTimePdfJumpCache() {
  let key = null;
  const pagePacks = new Map();
  const timing = {
    ensureMs: 0,
    pagesBuilt: 0,
    lastResolveMs: 0,
    lastJumpMs: 0,
  };

  function bind({ projectId = null, pdfHash = null } = {}) {
    const next = timeJumpCacheKey({ projectId, pdfHash });
    if (key !== next) {
      key = next;
      pagePacks.clear();
      timing.pagesBuilt = 0;
    }
    return key;
  }

  function clear() {
    key = null;
    pagePacks.clear();
    timing.ensureMs = 0;
    timing.pagesBuilt = 0;
    timing.lastResolveMs = 0;
    timing.lastJumpMs = 0;
  }

  async function ensurePages({
    pageNumbers = [],
    pageCount = Infinity,
    renderPage = null,
    onProgress = null,
  } = {}) {
    if (typeof renderPage !== "function") {
      return { ok: false, reason: "renderPageがない", built: [] };
    }
    const t0 = performance.now();
    const built = [];
    const needed = [...new Set(pageNumbers)]
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount)
      .sort((a, b) => a - b);
    for (let i = 0; i < needed.length; i += 1) {
      const pageNumber = needed[i];
      if (pagePacks.has(pageNumber)) continue;
      await onProgress?.({
        phase: "page",
        pageNumber,
        done: i,
        total: needed.length,
        message: `TIME位置を取得中 p.${pageNumber}`,
      });
      await yieldToUi();
      const rendered = await renderPage(pageNumber);
      const pack = buildTimeJumpPagePack({
        imageData: rendered?.imageData,
        pageNumber,
      });
      if (rendered?.canvas) {
        rendered.canvas.width = 0;
        rendered.canvas.height = 0;
      }
      if (!pack) continue;
      pagePacks.set(pageNumber, pack);
      timing.pagesBuilt += 1;
      built.push(pageNumber);
    }
    timing.ensureMs = Math.round(performance.now() - t0);
    return { ok: true, reason: null, built, ensureMs: timing.ensureMs };
  }

  function resolve({ cut, panels, candidateIndex = 0 } = {}) {
    const t0 = performance.now();
    const result = resolveTimeJumpTarget({
      cut,
      panels,
      pagePacks,
      candidateIndex,
    });
    timing.lastResolveMs = Math.round(performance.now() - t0);
    return { ...result, timing: { ...timing } };
  }

  return {
    bind,
    clear,
    ensurePages,
    resolve,
    hasPage: (pageNumber) => pagePacks.has(pageNumber),
    getPack: (pageNumber) => pagePacks.get(pageNumber) ?? null,
    getTiming: () => ({ ...timing }),
    setJumpMs(ms) {
      timing.lastJumpMs = Math.round(ms);
    },
    getKey: () => key,
    pageCount: () => pagePacks.size,
  };
}
