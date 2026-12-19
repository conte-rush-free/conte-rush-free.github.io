// Research-only cut ranges built from already detected research starts.
// A constructed span is not a confirmed cut. Nothing here is registered.

function finite(value) {
  return Number.isFinite(value) ? value : null;
}

function orderKey(row) {
  return [
    row?.pageNumber ?? 0,
    finite(row?.top) ?? ((row?.rowNumber ?? 0) / 1000),
    row?.sourceRowNumber ?? row?.rowNumber ?? 0,
    row?.part ?? 0,
    row?.rowNumber ?? 0,
  ];
}

function compareOrder(left, right) {
  const a = orderKey(left);
  const b = orderKey(right);
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

export function orderResearchRows(rows) {
  return [...(rows ?? [])].sort(compareOrder);
}

function locate(row) {
  return {
    pageNumber: row.pageNumber,
    rowNumber: row.rowNumber,
    sourceRowNumber: row.sourceRowNumber ?? row.rowNumber,
    part: row.part ?? 0,
    top: finite(row.top),
    bottom: finite(row.bottom),
    origin: row.researchOrigin ?? row.origin ?? null,
  };
}

export function researchRowClass(row) {
  if (row?.researchCandidate === true) return "start";
  if (row?.strike === true) return "strike";
  if (row?.researchBlank === true || row?.blankCut === true) return "blank";
  return "unresolved";
}

function samePlace(row, expectedPage, expectedRow) {
  return row.pageNumber === expectedPage && row.sourceRowNumber === expectedRow;
}

export function buildRangeHypotheses(rows) {
  const ordered = orderResearchRows(rows);
  const startIndexes = [];
  ordered.forEach((row, index) => {
    if (row.researchCandidate === true || row.nonCutMark === true) startIndexes.push(index);
  });
  return startIndexes.map((startIndex, nth) => {
    const nextIndex = startIndexes[nth + 1];
    const included = ordered.slice(startIndex, nextIndex ?? ordered.length);
    const start = included[0];
    const next = nextIndex == null ? null : ordered[nextIndex];
    const end = included.at(-1);
    const interior = included.slice(1).map((row) => ({ ...locate(row), rowClass: researchRowClass(row) }));
    const strikeRows = interior.filter((row) => row.rowClass === "strike");
    const blankRows = interior.filter((row) => row.rowClass === "blank");
    const unresolvedRows = interior.filter((row) => row.rowClass === "unresolved");
    const pages = [...new Set(included.map((row) => row.pageNumber))];
    const reasons = ["次の開始の直前までを仮の範囲として構築した。この構築は正しい範囲の確認ではない"];
    if (!next) reasons.push("次の開始が無いので、与えられた最後の行まで仮の範囲に入る");
    if (interior.length === 0 && next) reasons.push("直後の行が次の開始である");
    if (blankRows.length) reasons.push("間の空白は、前のCutの継続と開始の見落としを分けられない");
    if (strikeRows.length) reasons.push("間に斜線の行がある。根拠が無いので範囲から外していない");
    if (unresolvedRows.length) reasons.push("間に空白でも斜線でもない行がある。開始の見落としの疑いがある");
    if (pages.length > 1) reasons.push("ページをまたぐ範囲である");
    return {
      constructed: true,
      confirmed: false,
      start: locate(start),
      nextStart: next ? locate(next) : null,
      provisionalEnd: locate(end),
      included: included.map((row) => ({
        ...locate(row),
        rowClass: researchRowClass(row),
        drawn: row.researchDrawn === true,
      })),
      pageNumbers: pages,
      crossPage: pages.length > 1,
      multiRow: included.length > 1,
      immediateNextStart: interior.length === 0 && next != null,
      strikeRows,
      blankRows,
      unresolvedRows,
      absorbedNonStartRows: interior.length,
      absorbedStrikeRows: strikeRows.length,
      missedStartSuspicion: unresolvedRows.length > 0 || blankRows.length > 0,
      suppress: start.nonCutMark === true,
      reasons,
    };
  });
}

export function leadingUnassignedRows(rows) {
  const ordered = orderResearchRows(rows);
  const first = ordered.findIndex((row) => row.researchCandidate === true);
  const leading = first < 0 ? ordered : ordered.slice(0, first);
  return leading.map((row) => ({ ...locate(row), rowClass: researchRowClass(row) }));
}

export function alignRangeHypothesis(hypothesis, expected) {
  if (!hypothesis || !expected) return null;
  const startMatch = samePlace(hypothesis.start, expected.startPage, expected.startRow);
  const endMatch = samePlace(hypothesis.provisionalEnd, expected.endPage, expected.endRow);
  return {
    startMatch,
    endMatch,
    constructed: hypothesis.constructed === true,
    confirmed: false,
    absorbedStrikeRows: hypothesis.absorbedStrikeRows,
    missedStartSuspicion: hypothesis.missedStartSuspicion === true,
    crossPage: hypothesis.crossPage === true,
  };
}

export function summarizeRangeHypotheses(hypotheses) {
  const list = hypotheses ?? [];
  const pageSpan = (item) => (item.pageNumbers?.at(-1) ?? 0) - (item.pageNumbers?.[0] ?? 0);
  return {
    constructed: list.length,
    confirmed: list.filter((item) => item.confirmed === true).length,
    immediateNextStart: list.filter((item) => item.immediateNextStart).length,
    withInteriorRows: list.filter((item) => item.absorbedNonStartRows > 0).length,
    withStrikeRows: list.filter((item) => item.absorbedStrikeRows > 0).length,
    withUnresolvedRows: list.filter((item) => item.unresolvedRows.length > 0).length,
    withBlankRows: list.filter((item) => item.blankRows.length > 0).length,
    missedStartSuspicion: list.filter((item) => item.missedStartSuspicion).length,
    crossPage: list.filter((item) => item.crossPage).length,
    noNextStart: list.filter((item) => item.nextStart == null).length,
    longestPageSpan: list.reduce((best, item) => Math.max(best, pageSpan(item)), 0),
    longestRowCount: list.reduce((best, item) => Math.max(best, item.included.length), 0),
  };
}
