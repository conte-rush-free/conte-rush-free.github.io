/**
 * Research shadow: re-inspect format rows that lack an independent Cut start (150.226).
 * Does not change T1 skip-covered, T2–T5, 189, UNION, dividedInterior, or product register.
 */

import { formatRowsForPage } from "./panel-format-union.js";
import {
  CUT_START_UNION_T1_COVER,
  coverFrac,
  localTableRows,
  phase3FitnessForComplement,
} from "./strong-run-cut-complement.js";
import {
  assessComplementRowOwnership,
  attachRowOwnership,
  cutColumnFromAnalysis,
} from "./strong-run-row-ownership.js";
import {
  assessSameMarkDuplicate,
  attachSameMarkDedup,
} from "./strong-run-mark-dedup.js";
import {
  assessSameCutRelation,
  attachSameCutRelation,
} from "./strong-run-same-cut.js";
import { buildUnionRangeShadow } from "./strong-run-range-assign.js";

export const CUT_START_INDEPENDENT_COVERAGE_GLOBAL = "__CONTE_RUSH_CUT_START_INDEPENDENT_COVERAGE";

export function isCutStartIndependentCoverageEnabled(options = {}) {
  if (options.coverageEnabled === true) return true;
  if (options.coverageEnabled === false) return false;
  try {
    return globalThis[CUT_START_INDEPENDENT_COVERAGE_GLOBAL] === true;
  } catch {
    return false;
  }
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function startCoverOnRow(row, starts) {
  return coverFrac(row, (starts ?? []).filter((item) => Number(item.pageNumber) === Number(row.pageNumber)));
}

/**
 * A: independent start already covers the format row.
 * B: local table or local annotated row covers it, but no independent start.
 * C: no local cover and no independent start.
 * D: format not applicable (caller).
 */
export function classifyIndependentStartCoverage({
  formatRow,
  independentStarts = [],
  localTable = [],
  localAnnotated = [],
  cover = CUT_START_UNION_T1_COVER,
} = {}) {
  if (!formatRow) return { class: "D", reason: "no-format-row", startCover: 0, tableCover: 0, localCover: 0 };
  const startCover = startCoverOnRow(formatRow, independentStarts);
  const tableCover = coverFrac(formatRow, localTable);
  const localCover = coverFrac(formatRow, localAnnotated);
  if (startCover >= cover) {
    return { class: "A", reason: "independent-start-covers-format-row", startCover, tableCover, localCover };
  }
  if (tableCover >= cover || localCover >= cover) {
    return {
      class: "B",
      reason: "local-geometry-without-independent-start",
      startCover,
      tableCover,
      localCover,
    };
  }
  return { class: "C", reason: "no-independent-start-and-no-local-cover", startCover, tableCover, localCover };
}

function describeInspectedRow(row, pageNumber, key, projIndex, slot, extras = {}) {
  const origin = row.researchOrigin ?? row.origin ?? "unread";
  const mark = row.cell?.mark ?? row.variantD?.mark ?? null;
  const startCandidate = row.researchCandidate === true;
  const dividedMark = origin === "divided-mark";
  return {
    key,
    pageNumber,
    projIndex,
    source: "strong-run-complement",
    inspectSource: "independent-start-coverage",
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

export function adoptedIndependentStarts({ localStarts = [], cutComplements = [] } = {}) {
  const locals = (localStarts ?? [])
    .filter((row) => row.researchCandidate === true || row.startCandidate === true)
    .map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      top: row.top,
      bottom: row.bottom,
      source: "local",
    }));
  const extra = (cutComplements ?? [])
    .filter((row) => row.independentCutStart === true && row.sameCutClass === "C")
    .map((row) => ({
      key: row.key,
      pageNumber: row.pageNumber,
      top: row.top,
      bottom: row.bottom,
      source: "strong-run-complement",
    }));
  return [...locals, ...extra];
}

/**
 * OFF: classify A/B/C/D only. Does not annotate. Does not add starts.
 * ON: re-annotate B/C format rows with the existing research annotator + T2–T4.
 * Existing T1 skip-covered is not modified. Candidates are not deleted.
 */
export async function collectIndependentStartCoverage({
  pages = [],
  tableAnalyses = [],
  sharedFormat,
  strongRun,
  localStarts = [],
  cutComplements = [],
  drafts = [],
  withPage,
  annotatePage,
  coverageEnabled,
} = {}) {
  const enabled = isCutStartIndependentCoverageEnabled({ coverageEnabled });
  const independent = adoptedIndependentStarts({ localStarts, cutComplements });
  const byAnalysis = new Map((tableAnalyses ?? []).map((item) => [item.pageNumber, item]));
  const slots = [];
  const inspected = [];

  for (const page of pages ?? []) {
    const analysis = byAnalysis.get(page.pageNumber);
    const projected = formatRowsForPage({ analysis, strongRun, sharedFormat, page });
    if (!projected.ok) {
      slots.push({
        pageNumber: page.pageNumber,
        class: "D",
        reason: projected.reason,
        formatSlots: 0,
      });
      continue;
    }
    const table = localTableRows(analysis);
    const annotated = (localStarts ?? []).filter((row) => Number(row.pageNumber) === Number(page.pageNumber));
    for (const row of projected.rows) {
      const diagnosis = classifyIndependentStartCoverage({
        formatRow: row,
        independentStarts: independent,
        localTable: table,
        localAnnotated: annotated,
      });
      const t1TableCover = coverFrac(row, table);
      slots.push({
        pageNumber: page.pageNumber,
        index: row.index,
        top: row.top,
        bottom: row.bottom,
        class: diagnosis.class,
        reason: diagnosis.reason,
        startCover: diagnosis.startCover,
        tableCover: diagnosis.tableCover,
        localCover: diagnosis.localCover,
        t1WouldSkip: t1TableCover >= CUT_START_UNION_T1_COVER,
        reinspect: diagnosis.class === "B" || diagnosis.class === "C",
      });
    }
  }

  const toInspect = enabled
    ? slots.filter((row) => row.reinspect === true)
    : [];

  if (enabled && typeof withPage === "function" && typeof annotatePage === "function") {
    const byInspectPage = new Map();
    for (const slot of toInspect) {
      const list = byInspectPage.get(slot.pageNumber) ?? [];
      list.push(slot);
      byInspectPage.set(slot.pageNumber, list);
    }
    for (const [pageNumber, pageSlots] of byInspectPage) {
      const analysis = byAnalysis.get(pageNumber);
      const columns = analysis?.tableRelative?.columns ?? [];
      if (!columns.length) {
        for (const slot of pageSlots) {
          inspected.push({
            key: `${pageNumber}:ic${slot.index}`,
            pageNumber,
            projIndex: slot.index,
            source: "strong-run-complement",
            inspectSource: "independent-start-coverage",
            top: slot.top,
            bottom: slot.bottom,
            startCandidate: false,
            researchCandidate: false,
            skip: "coverage-no-columns",
            productRegister: false,
            coverageClass: slot.class,
          });
        }
        continue;
      }
      const localsForPage = (localStarts ?? []).filter((row) => Number(row.pageNumber) === Number(pageNumber));
      const shadowGrid = {
        ...analysis,
        tableRelative: {
          ...(analysis.tableRelative ?? {}),
          rows: pageSlots.map((slot) => ({ top: slot.top, bottom: slot.bottom })),
        },
      };
      const result = await withPage(pageNumber, ({ imageData, detailed }) => {
        const annotatedPage = annotatePage({
          imageData,
          pageNumber,
          detailed,
          grid: shadowGrid,
        });
        return {
          rows: annotatedPage?.rows ?? [],
          imageWidth: imageData?.width,
          imageHeight: imageData?.height,
        };
      });
      const cutCol = cutColumnFromAnalysis(analysis);
      for (const [idx, slot] of pageSlots.entries()) {
        let row = result.rows[idx];
        if (!row || overlap(row.top, row.bottom, slot.top, slot.bottom) <= 0) {
          row = result.rows.find((item) => overlap(item.top, item.bottom, slot.top, slot.bottom) > 0) ?? {
            top: slot.top,
            bottom: slot.bottom,
            researchCandidate: false,
            origin: "unread",
          };
        }
        const base = describeInspectedRow(
          row,
          pageNumber,
          `${pageNumber}:ic${slot.index}`,
          slot.index,
          { localCover: slot.tableCover },
          {
            pageWidth: result.imageWidth,
            pageHeight: result.imageHeight,
            cutCol,
          },
        );
        const withT2 = attachRowOwnership(base, assessComplementRowOwnership(base));
        const withT3 = attachSameMarkDedup(withT2, assessSameMarkDuplicate(withT2, localsForPage));
        const withT4 = attachSameCutRelation(withT3, assessSameCutRelation(withT3, localsForPage));
        inspected.push({
          ...withT4,
          coverageClass: slot.class,
          t1WouldSkip: slot.t1WouldSkip,
          productRegister: false,
        });
      }
    }
  }

  const shadowIndependents = inspected.filter((row) => (
    row.independentCutStart === true && row.sameCutClass === "C"
  ));
  const baselineAssign = buildUnionRangeShadow({
    localStarts,
    complements: cutComplements,
    drafts,
  });
  const unionAssign = enabled
    ? buildUnionRangeShadow({
      localStarts,
      complements: [...cutComplements, ...shadowIndependents],
      drafts,
    })
    : baselineAssign;

  const counts = {
    A: slots.filter((row) => row.class === "A").length,
    B: slots.filter((row) => row.class === "B").length,
    C: slots.filter((row) => row.class === "C").length,
    D: slots.filter((row) => row.class === "D").length,
  };

  return {
    enabled,
    productRegister: 0,
    persist: false,
    cover: CUT_START_UNION_T1_COVER,
    independentStartN: independent.length,
    slots,
    counts,
    reinspectTargets: slots.filter((row) => row.reinspect).length,
    inspected: enabled ? inspected : [],
    shadowIndependents,
    shadowIndependentN: shadowIndependents.length,
    existingStartsLost: (baselineAssign.independentStartKeys ?? []).filter((key) => !(unionAssign.independentStartKeys ?? []).includes(key)).length,
    baselineAssign,
    unionAssign,
    addedStartKeys: (unionAssign.independentStartKeys ?? []).filter((key) => !(baselineAssign.independentStartKeys ?? []).includes(key)),
    manualReuseConstrained: false,
  };
}
