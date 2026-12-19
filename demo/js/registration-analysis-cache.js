// Completed provisional-frame analysis, kept for cut registration.
// Page bitmaps are not stored. Cut start, end, numbers, and panel membership
// stay in the existing registration functions.

import { detectRowsInPictureColumn } from "./auto-acquire/detect-picture-frames.js";
import { annotateResearchPage } from "./cut-range-registration.js";
import { describeCutColumnSidecar } from "./cut-column-handoff.js";
import { selectShortPictureRows } from "./cut-range-short-rows.js";
import { measurePictureHeader, pictureSpanForHeader } from "./picture-header-frame.js";

export const REGISTRATION_ANALYSIS_REVISION = 1;

const EDGE_EPSILON = 1e-9;

function near(left, right) {
  return left === right
    || (Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= EDGE_EPSILON);
}

function hasPixelBuffer(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 5) return false;
  if (ArrayBuffer.isView(value)) return true;
  if (value.data && Number.isFinite(value.width) && Number.isFinite(value.height) && value.data.length > 64) {
    return true;
  }
  if (Array.isArray(value)) return value.some((item) => hasPixelBuffer(item, depth + 1));
  return Object.values(value).some((item) => hasPixelBuffer(item, depth + 1));
}

export function registrationAnalysisKey({
  pdfIdentity = "",
  researchPageMin = null,
  researchPageMax = null,
  startPageMin = null,
  startPageMax = null,
  renderScale = null,
} = {}) {
  return {
    revision: REGISTRATION_ANALYSIS_REVISION,
    pdfIdentity: String(pdfIdentity ?? ""),
    researchPageMin,
    researchPageMax,
    startPageMin: startPageMin ?? null,
    startPageMax: startPageMax ?? null,
    renderScale,
  };
}

function keysEqual(left, right) {
  if (!left || !right) return false;
  return left.revision === right.revision
    && left.pdfIdentity === right.pdfIdentity
    && left.pdfIdentity !== ""
    && left.researchPageMin === right.researchPageMin
    && left.researchPageMax === right.researchPageMax
    && left.startPageMin === right.startPageMin
    && left.startPageMax === right.startPageMax
    && left.renderScale === right.renderScale;
}

export function topRegistrationDraft(drafts, pageNumber) {
  return (drafts ?? [])
    .filter((draft) => draft?.pageNumber === pageNumber)
    .sort((left, right) => left.y - right.y)[0] ?? null;
}

function pushProbe(probes, probe) {
  if (!probe || !Number.isFinite(probe.left) || !Number.isFinite(probe.right)) return;
  const duplicate = probes.some((item) => (
    near(item.left, probe.left)
    && near(item.right, probe.right)
    && near(item.tableTop, probe.tableTop)
  ));
  if (!duplicate) probes.push(probe);
}

export function captureRegistrationPageFacts({
  imageData,
  pageNumber,
  detailed,
  grid,
  detectRows = detectRowsInPictureColumn,
  cutColumn = null,
} = {}) {
  const structure = Array.isArray(detailed) ? null : detailed?.structure;
  const annotation = annotateResearchPage({ imageData, pageNumber, detailed, grid });
  // Diagnostics only: kept beside annotation so span and registration inputs never see it.
  const cutColumnSidecar = cutColumn
    ? describeCutColumnSidecar({ imageData, pageNumber, annotation, cutColumn })
    : null;
  const left = structure?.pictureLeft;
  const right = structure?.pictureRight;
  let shortRows = [];
  if (Number.isFinite(left) && Number.isFinite(right) && imageData?.height && typeof detectRows === "function") {
    const detected = detectRows(imageData, left, right);
    if (detected?.ok) {
      const pictureRows = (detected.rows ?? []).map((row) => ({
        pageNumber,
        x: left,
        y: row.top / imageData.height,
        width: right - left,
        height: (row.bottom - row.top) / imageData.height,
      }));
      shortRows = selectShortPictureRows(pictureRows, structure?.rows ?? []);
    }
  }
  const span = pictureSpanForHeader(structure, grid);
  const boundaryOk = grid?.boundary?.ok === true;
  const boundaryTop = Number.isFinite(grid?.boundary?.top) ? grid.boundary.top : null;
  let pictureHeader = null;
  const probes = [];
  if (span && boundaryOk && imageData?.height && boundaryTop != null) {
    pictureHeader = measurePictureHeader({
      imageData,
      left: span.left,
      right: span.right,
      tableTop: boundaryTop,
    });
    pushProbe(probes, {
      left: span.left,
      right: span.right,
      tableTop: boundaryTop,
      header: pictureHeader,
    });
  }
  const frames = Array.isArray(detailed) ? detailed : (detailed?.frames ?? []);
  const topFrame = frames
    .filter((frame) => Number.isFinite(frame?.x) && Number.isFinite(frame?.width) && Number.isFinite(frame?.y))
    .sort((leftFrame, rightFrame) => leftFrame.y - rightFrame.y)[0];
  if (topFrame && boundaryOk && imageData?.height && boundaryTop != null) {
    const frameRight = topFrame.x + topFrame.width;
    const header = measurePictureHeader({
      imageData,
      left: topFrame.x,
      right: frameRight,
      tableTop: boundaryTop,
    });
    pushProbe(probes, { left: topFrame.x, right: frameRight, tableTop: boundaryTop, header });
  }
  return {
    pageNumber,
    annotation,
    shortRows,
    boundaryOk,
    boundaryTop,
    measurable: Boolean(imageData?.height),
    pictureHeader,
    probes,
    cutColumnSidecar,
  };
}

export function draftHeaderFromFacts(facts, draft) {
  if (!draft || !facts?.boundaryOk || !facts.measurable) return { status: "skip" };
  const left = draft.x;
  const right = draft.x + draft.width;
  const probe = (facts.probes ?? []).find((item) => (
    near(item.left, left) && near(item.right, right) && near(item.tableTop, facts.boundaryTop)
  ));
  if (!probe) return { status: "missing" };
  if (probe.header?.found && !probe.header.blocked) return { status: "use", header: probe.header };
  return { status: "skip" };
}

export function createRegistrationAnalysisCache() {
  let current = null;
  let lastUse = null;

  function storedPage(pageNumber) {
    return current?.pages.get(pageNumber) ?? null;
  }

  return {
    clear() {
      current = null;
    },
    invalidate() {
      current = null;
    },
    begin(key) {
      current = {
        key,
        pages: new Map(),
        complete: false,
      };
    },
    putPage(pageNumber, facts) {
      if (!current || !Number.isInteger(pageNumber) || !facts) return false;
      if (facts.imageData || hasPixelBuffer(facts)) return false;
      if (current.pages.has(pageNumber)) return true;
      current.pages.set(pageNumber, facts);
      return true;
    },
    putDraftProbe(pageNumber, probe) {
      const facts = storedPage(pageNumber);
      if (!facts || probe?.header?.imageData || (probe && hasPixelBuffer(probe))) return false;
      pushProbe(facts.probes, probe);
      return true;
    },
    finish() {
      if (!current || current.pages.size < 1) {
        current = null;
        return false;
      }
      current.complete = true;
      return true;
    },
    match(key) {
      if (!current?.complete || !keysEqual(current.key, key)) return null;
      return {
        pages: [...current.pages.values()].sort((left, right) => left.pageNumber - right.pageNumber),
      };
    },
    noteUse(timing) {
      lastUse = timing;
    },
    lastUse() {
      return lastUse;
    },
  };
}
