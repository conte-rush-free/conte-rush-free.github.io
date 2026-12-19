// Research-only membership inside an already constructed cut span.
// The outer boundary stays the next start. A row can sit inside that
// boundary and still stay out of the playback set. Nothing here is registered.

function roleOf(row) {
  if (row?.rowClass === "start" || row?.researchCandidate === true) return "start";
  if (row?.rowClass === "strike" || row?.strike === true) return "cancellation-candidate";
  if (row?.rowClass === "blank" || row?.researchBlank === true || row?.blankCut === true) return "blank";
  return "unclassified";
}

export function separateCutMembership(hypothesis) {
  const outerRows = hypothesis?.included ?? [];
  const memberRows = [];
  const cancellationRows = [];
  const blankRows = [];
  const unclassifiedRows = [];
  for (const row of outerRows) {
    const membershipRole = roleOf(row);
    const entry = { ...row, membershipRole };
    if (membershipRole === "cancellation-candidate") {
      cancellationRows.push(entry);
      continue;
    }
    memberRows.push(entry);
    if (membershipRole === "blank") blankRows.push(entry);
    if (membershipRole === "unclassified") unclassifiedRows.push(entry);
  }
  const includedEnd = memberRows.at(-1) ?? null;
  const reasons = [
    "外側の境界は次の開始の直前のままである。再生対象の行集合とは別である",
  ];
  if (cancellationRows.length) {
    reasons.push("斜線の行は外側の範囲に残し、再生対象の集合からは外した。取消とは確定していない");
  }
  if (blankRows.length) {
    reasons.push("空白の行は再生対象に残した。絵の濃さでは継続と空行を分けられない");
  }
  if (unclassifiedRows.length) {
    reasons.push("空白でも斜線でもない行は未分類のまま再生対象に残した");
  }
  if (includedEnd?.part > 0) {
    reasons.push("再生対象の終端は、半幅の線で分けた下側の帯である。表の行番号は元の行のままである");
  }
  return {
    constructed: hypothesis?.constructed === true,
    confirmed: false,
    outerStart: hypothesis?.start ?? null,
    outerEnd: hypothesis?.provisionalEnd ?? null,
    nextStart: hypothesis?.nextStart ?? null,
    memberRows,
    includedEnd,
    cancellationRows,
    blankRows,
    unclassifiedRows,
    reasons,
  };
}

export function summarizeMembership(spans) {
  const list = spans ?? [];
  return {
    constructed: list.length,
    confirmed: list.filter((span) => span.confirmed === true).length,
    withCancellation: list.filter((span) => span.cancellationRows.length > 0).length,
    cancellationRows: list.reduce((sum, span) => sum + span.cancellationRows.length, 0),
    withBlank: list.filter((span) => span.blankRows.length > 0).length,
    withUnclassified: list.filter((span) => span.unclassifiedRows.length > 0).length,
    halfSpanEnds: list.filter((span) => (span.includedEnd?.part ?? 0) > 0).length,
  };
}
