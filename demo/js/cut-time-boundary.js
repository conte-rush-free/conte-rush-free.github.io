// Research-only end candidates.
// One TIME position may move the candidate. Several positions stay unselected.
// Nothing here is a confirmed end, and nothing is registered.

import { TIME_MARK_MIN_DARK } from "./cut-time-position.js";

function finite(value) {
  return Number.isFinite(value) ? value : null;
}

function rowKey(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}:${row.part ?? 0}`;
}

function byPosition(left, right) {
  return (left.pageNumber - right.pageNumber)
    || ((finite(left.top) ?? 0) - (finite(right.top) ?? 0))
    || ((left.sourceRowNumber ?? left.rowNumber ?? 0) - (right.sourceRowNumber ?? right.rowNumber ?? 0))
    || ((left.part ?? 0) - (right.part ?? 0));
}

function locate(row) {
  if (!row) return null;
  return {
    pageNumber: row.pageNumber,
    rowNumber: row.rowNumber,
    sourceRowNumber: row.sourceRowNumber ?? row.rowNumber,
    part: row.part ?? 0,
    top: finite(row.top),
    bottom: finite(row.bottom),
  };
}

function cancelled(row) {
  return row?.membershipRole === "cancellation-candidate"
    || row?.membershipRole === "multi-row-cancellation-candidate"
    || row?.spanStrike === true
    || row?.rowClass === "strike";
}

export function listTimePositions(rows, marks) {
  const byKey = new Map((marks ?? []).map((mark) => [rowKey(mark), mark]));
  return [...(rows ?? [])].sort(byPosition).map((row) => {
    const mark = byKey.get(rowKey(row));
    const blocked = cancelled(row);
    const state = mark?.state ?? "unreadable";
    const ink = (mark?.top ?? 0) + (mark?.bottom ?? 0);
    return {
      ...locate(row),
      state,
      cancelled: blocked,
      usable: !blocked && state === "mark",
      ink: blocked ? 0 : ink,
    };
  });
}

export function proposeTimeBoundary(span, marks) {
  const memberRows = [...(span?.memberRows ?? [])].sort(byPosition);
  const cancellationRows = [...(span?.cancellationRows ?? [])].sort(byPosition);
  const timeline = listTimePositions([...memberRows, ...cancellationRows], marks);
  const retainedEnd = locate(span?.includedEnd ?? memberRows.at(-1));
  const memberMarks = new Map(timeline.filter((item) => !item.cancelled).map((item) => [rowKey(item), item]));
  const located = memberRows.map((row) => memberMarks.get(rowKey(row)) ?? {
    ...locate(row),
    state: "unreadable",
    cancelled: false,
    usable: false,
  });
  const base = {
    confirmed: false,
    timeline,
    retainedEnd,
    heldRows: [],
  };
  if (located.some((item) => item.state === "no-column" || item.state === "unreadable")) {
    return {
      ...base,
      kind: "undetermined",
      timeCandidates: [],
      comparisonEnd: retainedEnd,
      reason: "TIME欄を切れていない行がある。従来の終了仮説を維持する",
    };
  }
  const timeCandidates = located.filter((item) => item.usable).map(locate);
  if (timeCandidates.length === 0) {
    return {
      ...base,
      kind: "none",
      timeCandidates,
      comparisonEnd: retainedEnd,
      reason: "使える記入が無い。従来の終了仮説を維持する",
    };
  }
  if (timeCandidates.length === 1) {
    const selected = timeCandidates[0];
    const selectedIndex = memberRows.findIndex((row) => rowKey(row) === rowKey(selected));
    let endIndex = selectedIndex;
    for (let index = selectedIndex + 1; index < located.length; index += 1) {
      if (located[index].ink < TIME_MARK_MIN_DARK) break;
      endIndex = index;
    }
    const continued = endIndex > selectedIndex;
    return {
      ...base,
      kind: "single",
      timeCandidates,
      comparisonEnd: continued ? memberRows[endIndex] : selected,
      heldRows: memberRows.slice(endIndex + 1).map(locate),
      reason: continued
        ? "記入1か所の直後にもTIME欄のインクが続く。その行は終了で切らない"
        : "記入が1か所だけなので、そこを終了候補にした。確定ではない",
    };
  }
  return {
    ...base,
    kind: "multiple",
    timeCandidates,
    comparisonEnd: retainedEnd,
    reason: "記入が複数ある。最初も最後も選ばず、従来の終端を維持する",
  };
}
