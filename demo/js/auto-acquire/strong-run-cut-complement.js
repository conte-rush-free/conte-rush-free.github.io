/**
 * T1 Cut-start row UNION (150.217).
 * Strong-run 5-row geometry complements uncovered local table rows.
 * Diagnostic only. Does not register Cuts/Panels. Does not open shared-grid gates.
 * Does not feed createDraftFrames.
 */

import {
  inspectStrongRunCandidateAnalyses,
  projectStrongRunCandidateToBoundary,
} from "./inspect-strong-run-candidate.js";
import { annotateResearchPage } from "../cut-range-registration.js";
import {
  assessComplementRowOwnership,
  attachRowOwnership,
  cutColumnFromAnalysis,
  isCutStartUnionT2Enabled,
  summarizeRowOwnership,
} from "./strong-run-row-ownership.js";
import {
  assessSameMarkDuplicate,
  attachSameMarkDedup,
  isCutStartUnionT3Enabled,
  localsFromAnnotatedRows,
  summarizeMarkDedup,
} from "./strong-run-mark-dedup.js";
import {
  assessSameCutRelation,
  attachSameCutRelation,
  isCutStartUnionT4Enabled,
  summarizeSameCut,
} from "./strong-run-same-cut.js";
import {
  buildUnionRangeShadow,
  isCutStartUnionT5Enabled,
  summarizeRangeAssign,
} from "./strong-run-range-assign.js";

/** Research UNION cover used in 150.206. Not a new detector threshold. */
export const CUT_START_UNION_T1_COVER = 0.5;

/** Dev-only. Default OFF. Set globalThis.__CONTE_RUSH_CUT_START_UNION_T1 = true to enable. */
export const CUT_START_UNION_T1_GLOBAL = "__CONTE_RUSH_CUT_START_UNION_T1";

const QUIET = { info() {}, table() {} };

export function isCutStartUnionT1Enabled(options = {}) {
  if (options.enabled === true) return true;
  if (options.enabled === false) return false;
  try {
    return globalThis[CUT_START_UNION_T1_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function phase3FitnessForComplement() {
  return {
    fit: "unknown",
    autoRegister: false,
    reason: "complement-not-submitted-to-phase3",
  };
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function coverFrac(row, locals) {
  if (!locals?.length) return 0;
  let covered = 0;
  for (const local of locals) {
    covered += overlap(row.top, row.bottom, local.top, local.bottom);
  }
  return covered / Math.max(1e-9, row.bottom - row.top);
}

export function localTableRows(analysis) {
  return (analysis?.tableRelative?.rows ?? []).map((row, index) => ({
    index: index + 1,
    top: row.top,
    bottom: row.bottom,
  }));
}

export function planComplementSlots(projected, localRows, cover = CUT_START_UNION_T1_COVER) {
  const slots = [];
  if (!projected?.length) return slots;
  for (const [index, row] of projected.entries()) {
    const frac = coverFrac(row, localRows);
    const action = frac >= cover ? "skip-covered" : "complement";
    slots.push({
      projIndex: index + 1,
      top: row.top,
      bottom: row.bottom,
      localCover: frac,
      action,
      partial: frac > 0 && frac < cover,
    });
  }
  return slots;
}

function complementKey(pageNumber, projIndex, splitSuffix) {
  return `${pageNumber}:sr${projIndex}${splitSuffix}`;
}

function describeRow(row, pageNumber, key, projIndex, slot, extras = {}) {
  const origin = row.researchOrigin ?? row.origin ?? "unread";
  const mark = row.cell?.mark ?? row.variantD?.mark ?? null;
  const startCandidate = row.researchCandidate === true;
  const dividedMark = origin === "divided-mark";
  return {
    key,
    pageNumber,
    projIndex,
    source: "strong-run-complement",
    top: row.top,
    bottom: row.bottom,
    localCover: slot?.localCover ?? null,
    origin,
    officialCandidate: row.officialCandidate === true,
    researchCandidate: startCandidate,
    rowComplement: true,
    startCandidate,
    registerEquivalent: startCandidate,
    heldEquivalent: startCandidate !== true && !dividedMark,
    dividedMark,
    phase3: phase3FitnessForComplement(),
    productRegister: false,
    pageWidth: extras.pageWidth ?? null,
    pageHeight: extras.pageHeight ?? null,
    cutCol: extras.cutCol ?? null,
    mark: mark && Number.isFinite(mark.x)
      ? {
        x: mark.x,
        y: mark.y,
        right: mark.right,
        bottom: mark.bottom,
        width: mark.width,
        height: mark.height,
        darkCount: mark.darkCount,
        componentCount: mark.componentCount,
      }
      : null,
  };
}

function withOptionalOwnership(rec, ownershipEnabled) {
  if (!ownershipEnabled) return rec;
  return attachRowOwnership(rec, assessComplementRowOwnership(rec));
}

function withOptionalDedup(rec, dedupEnabled, localMarks) {
  if (!dedupEnabled) return rec;
  return attachSameMarkDedup(rec, assessSameMarkDuplicate(rec, localMarks));
}

function withOptionalSameCut(rec, sameCutEnabled, localMarks) {
  if (!sameCutEnabled) return rec;
  return attachSameCutRelation(rec, assessSameCutRelation(rec, localMarks));
}

export function disabledUnionResult() {
  return {
    enabled: false,
    pagesProjected: 0,
    complementRowsPlanned: 0,
    complementAnnotated: 0,
    startCandidates: 0,
    registerEquivalent: 0,
    heldEquivalent: 0,
    dividedMark: 0,
    productRegister: 0,
    candidates: [],
    pages: [],
    strongRun: null,
    elapsedMs: 0,
  };
}

/**
 * Plan and optionally annotate uncovered strong-run rows.
 * Never mutates tableAnalyses. Never returns product registration records.
 */
export async function collectStrongRunCutComplements({
  tableAnalyses,
  strongRun: givenStrongRun,
  withPage,
  annotatePage = annotateResearchPage,
  enabled,
  cover = CUT_START_UNION_T1_COVER,
  yieldUi = null,
  ownershipEnabled,
  dedupEnabled,
  sameCutEnabled,
  rangeAssignEnabled,
  localCandidates,
  detectLocalPageNumbers,
  onLocalsSource = null,
  drafts,
} = {}) {
  const started = Date.now();
  if (!isCutStartUnionT1Enabled({ enabled })) {
    return disabledUnionResult();
  }
  const t2 = isCutStartUnionT2Enabled({ ownershipEnabled });
  const t3 = t2 && isCutStartUnionT3Enabled({ dedupEnabled });
  const t4 = t3 && isCutStartUnionT4Enabled({ sameCutEnabled });
  const t5 = t4 && isCutStartUnionT5Enabled({ rangeAssignEnabled });
  const analyses = Array.isArray(tableAnalyses) ? tableAnalyses : [];
  const strongRun = givenStrongRun ?? inspectStrongRunCandidateAnalyses(analyses, undefined, undefined, {
    log: QUIET,
  });
  const pages = [];
  const candidates = [];
  const collectedLocals = [];
  let pagesProjected = 0;
  let complementRowsPlanned = 0;

  for (const analysis of analyses) {
    const pageNumber = analysis?.pageNumber;
    const local = localTableRows(analysis);
    const boundary = analysis?.boundary;
    const skip = boundary?.ok !== true
      ? (analysis?.rejectionReason ?? boundary?.rejectionReason ?? "boundary-not-ok")
      : (strongRun?.candidate ? null : "no-strong-run-candidate");
    let projected = null;
    if (!skip && strongRun.candidate) {
      projected = projectStrongRunCandidateToBoundary(strongRun.candidate, boundary);
    }
    if (projected) pagesProjected += 1;
    const slots = planComplementSlots(projected, local, cover);
    const toAnnotate = slots.filter((slot) => slot.action === "complement");
    complementRowsPlanned += toAnnotate.length;
    const columns = analysis?.tableRelative?.columns ?? [];
    let annotated = [];
    const providedLocals = t3
      ? (localCandidates ?? []).filter((row) => row.pageNumber === pageNumber)
      : [];
    const hasDetectLocals = detectLocalPageNumbers instanceof Set
      ? detectLocalPageNumbers.has(pageNumber)
      : false;
    if (toAnnotate.length && columns.length && typeof withPage === "function") {
      onLocalsSource?.({ pageNumber, source: "withPage-complement" });
      const shadowGrid = {
        ...analysis,
        tableRelative: {
          ...(analysis.tableRelative ?? {}),
          rows: toAnnotate.map((slot) => ({ top: slot.top, bottom: slot.bottom })),
        },
      };
      const result = await withPage(pageNumber, ({ imageData, detailed }) => {
        const annotatedPage = annotatePage({
          imageData,
          pageNumber,
          detailed,
          grid: shadowGrid,
        });
        const localPage = t3 && providedLocals.length === 0 && !hasDetectLocals
          ? annotatePage({
            imageData,
            pageNumber,
            detailed,
            grid: analysis,
          })
          : null;
        return {
          rows: annotatedPage?.rows ?? [],
          localRows: localPage?.rows ?? [],
          imageWidth: imageData?.width,
          imageHeight: imageData?.height,
        };
      });
      const rows = result?.rows ?? [];
      const localMarks = t3
        ? (providedLocals.length || hasDetectLocals
          ? providedLocals
          : localsFromAnnotatedRows(pageNumber, result.localRows))
        : [];
      const localsForPage = localMarks.map((row) => ({
        ...row,
        cutCol: row.cutCol ?? cutColumnFromAnalysis(analysis),
        pageWidth: row.pageWidth ?? result?.imageWidth ?? null,
        pageHeight: row.pageHeight ?? result?.imageHeight ?? null,
      }));
      collectedLocals.push(...localsForPage);
      annotated = rows.map((row, idx) => {
        let slot = toAnnotate[idx];
        if (!slot || overlap(row.top, row.bottom, slot.top, slot.bottom) <= 0) {
          slot = toAnnotate.find((item) => overlap(row.top, row.bottom, item.top, item.bottom) > 0)
            ?? toAnnotate[0];
        }
        const projIndex = slot?.projIndex ?? idx + 1;
        const split = slot && idx !== toAnnotate.indexOf(slot) ? `p${idx}` : "";
        const rec = withOptionalSameCut(withOptionalDedup(withOptionalOwnership(describeRow(
          row,
          pageNumber,
          complementKey(pageNumber, projIndex, split),
          projIndex,
          slot,
          {
            pageWidth: result?.imageWidth ?? null,
            pageHeight: result?.imageHeight ?? null,
            cutCol: cutColumnFromAnalysis(analysis),
          },
        ), t2), t3, localsForPage), t4, localsForPage);
        candidates.push(rec);
        return rec;
      });
    } else if (toAnnotate.length && !columns.length) {
      for (const slot of toAnnotate) {
        const rec = withOptionalSameCut(withOptionalDedup(withOptionalOwnership({
          key: complementKey(pageNumber, slot.projIndex, ""),
          pageNumber,
          projIndex: slot.projIndex,
          source: "strong-run-complement",
          top: slot.top,
          bottom: slot.bottom,
          localCover: slot.localCover,
          origin: "unread",
          rowComplement: true,
          startCandidate: false,
          registerEquivalent: false,
          heldEquivalent: true,
          dividedMark: false,
          phase3: phase3FitnessForComplement(),
          productRegister: false,
          mark: null,
          skip: "complement-no-columns",
        }, t2), t3, providedLocals), t4, providedLocals);
        annotated.push(rec);
        candidates.push(rec);
      }
    } else if (t5 && columns.length && (typeof withPage === "function" || hasDetectLocals)) {
      const provided = providedLocals.map((row) => ({
        ...row,
        cutCol: row.cutCol ?? cutColumnFromAnalysis(analysis),
      }));
      if (hasDetectLocals || provided.length) {
        onLocalsSource?.({ pageNumber, source: "detect-reuse" });
        collectedLocals.push(...provided);
      } else if (typeof withPage === "function") {
        onLocalsSource?.({ pageNumber, source: "withPage-fallback" });
        const result = await withPage(pageNumber, ({ imageData, detailed }) => {
          const localPage = annotatePage({
            imageData,
            pageNumber,
            detailed,
            grid: analysis,
          });
          return {
            localRows: localPage?.rows ?? [],
            imageWidth: imageData?.width,
            imageHeight: imageData?.height,
          };
        });
        collectedLocals.push(...localsFromAnnotatedRows(pageNumber, result.localRows).map((row) => ({
          ...row,
          cutCol: row.cutCol ?? cutColumnFromAnalysis(analysis),
          pageWidth: row.pageWidth ?? result?.imageWidth ?? null,
          pageHeight: row.pageHeight ?? result?.imageHeight ?? null,
        })));
      }
    }
    pages.push({
      pageNumber,
      skip,
      localN: local.length,
      projectedN: projected?.length ?? 0,
      complementN: toAnnotate.length,
      annotatedN: annotated.length,
      slots,
      complements: annotated,
    });
    if (typeof yieldUi === "function") await yieldUi();
  }

  const startCandidates = candidates.filter((row) => row.startCandidate === true).length;
  const dividedMark = candidates.filter((row) => row.dividedMark === true).length;
  const t5shadow = t5
    ? buildUnionRangeShadow({
      complements: candidates,
      localStarts: collectedLocals,
      drafts: drafts ?? [],
    })
    : null;
  return {
    enabled: true,
    pagesProjected,
    complementRowsPlanned,
    complementAnnotated: candidates.length,
    startCandidates,
    registerEquivalent: startCandidates,
    heldEquivalent: candidates.filter((row) => row.heldEquivalent === true).length,
    dividedMark,
    productRegister: 0,
    candidateValidIgnored: strongRun?.candidateValid !== true,
    rejectionReason: strongRun?.rejectionReason ?? null,
    rowCount: strongRun?.candidate?.rowCount ?? null,
    candidates,
    pages,
    strongRun: {
      candidateValid: strongRun?.candidateValid === true,
      rejectionReason: strongRun?.rejectionReason ?? null,
      rowCount: strongRun?.candidate?.rowCount ?? null,
    },
    elapsedMs: Date.now() - started,
    ownershipEnabled: t2,
    dedupEnabled: t3,
    sameCutEnabled: t4,
    rangeAssignEnabled: t5,
    t2: t2 ? summarizeRowOwnership(candidates) : { enabled: false },
    t3: t3 ? summarizeMarkDedup(candidates) : { enabled: false },
    t4: t4 ? summarizeSameCut(candidates) : { enabled: false },
    t5: t5 ? summarizeRangeAssign(t5shadow) : { enabled: false },
    t5detail: t5shadow,
    localCandidatesObserved: collectedLocals.length,
  };
}
