import { boundaryAssignmentsFromMeasures, matchDraftsToCutRows } from "./cut-boundary.js?v=phase3-cut-006";
import { buildCutGroups } from "./cut-groups.js?v=phase3-cut-003";
import { prepareEligibleRegistration } from "./cut-registration-eligibility.js?v=phase3-cut-003";

function rowIdentity(pageNumber, rowNumber) {
  return `${pageNumber}:${rowNumber}`;
}

function durationFor(candidates, pageNumber, rowNumber) {
  const matches = (candidates ?? []).filter((item) => item?.pageNumber === pageNumber && item?.rowNumber === rowNumber);
  if (matches.length === 0) {
    return { durationCandidate: null, durationReason: "尺候補なし" };
  }
  if (matches.length > 1) {
    return { durationCandidate: null, durationReason: "尺候補が複数" };
  }
  const match = matches[0];
  return {
    durationCandidate: match.candidate?.durationFrames > 0 ? { durationFrames: match.candidate.durationFrames } : null,
    durationReason: match.reason ?? "尺候補なし",
  };
}

export function joinCutAnalysis({ measures, drafts, durationCandidates } = {}) {
  const assignments = boundaryAssignmentsFromMeasures(drafts, measures);
  const grouped = buildCutGroups(drafts, assignments);
  const decision = prepareEligibleRegistration(grouped.groups);
  const byDraft = new Map();
  grouped.groups.forEach((group, index) => {
    const assessed = decision.assessed[index];
    for (const draftId of group.draftIds ?? []) {
      const existing = byDraft.get(draftId);
      if (existing) {
        existing.conflict = true;
        continue;
      }
      byDraft.set(draftId, { group, assessed, conflict: false });
    }
  });
  const matched = matchDraftsToCutRows(drafts, measures);
  const draftByRow = new Map();
  for (const pair of matched) {
    draftByRow.set(`${pair.row.pageNumber}:${pair.row.top}:${pair.row.bottom}`, pair.draft.id);
  }
  const rows = [];
  for (const measure of measures ?? []) {
    if (!measure?.ok || !Number.isInteger(measure.pageNumber)) continue;
    (measure.rows ?? []).forEach((row, index) => {
      const rowNumber = index + 1;
      const draftId = draftByRow.get(`${measure.pageNumber}:${row.top}:${row.bottom}`) ?? null;
      const linked = draftId ? byDraft.get(draftId) : null;
      const conflict = linked?.conflict === true;
      const assessed = conflict ? null : linked?.assessed;
      const duration = durationFor(durationCandidates, measure.pageNumber, rowNumber);
      const holdReasons = conflict
        ? ["同じ仮Frameが複数のCutに入っています。"]
        : (assessed?.reasons ?? ["範囲が未確定"]);
      rows.push({
        pageNumber: measure.pageNumber,
        rowNumber,
        draftId,
        rangeState: conflict ? "unknown" : (linked?.group.rangeState ?? "unknown"),
        rangeCandidate: !conflict && assessed?.range.origin === "recognized",
        startEvidence: linked?.group.startEvidence ?? null,
        endEvidence: linked?.group.endEvidence ?? null,
        rawGap: linked?.group.rawGap ?? null,
        contentRowCount: linked?.group.contentRowCount ?? null,
        numberRegion: row.numberRegion?.reason === "unique",
        number: null,
        numberUnread: true,
        durationCandidate: duration.durationCandidate,
        durationReason: duration.durationReason,
        registrable: !conflict && assessed?.registrable === true,
        holdReasons,
      });
    });
  }
  return {
    rows,
    registrableCount: decision.registrable.length,
  };
}

export function formatCutAnalysisSummary(analysis) {
  const rows = analysis?.rows ?? [];
  let rangeCandidates = 0;
  let numberRegions = 0;
  for (const row of rows) {
    if (row.rangeCandidate) rangeCandidates += 1;
    if (row.numberRegion) numberRegions += 1;
  }
  return `解析結果 ${rows.length}行 / 範囲確定候補 ${rangeCandidates} / 範囲保留 ${rows.length - rangeCandidates} / 番号領域 ${numberRegions}`;
}

export function formatCutAnalysisLines(analysis) {
  return (analysis?.rows ?? []).map((row) => {
    const range = row.rangeCandidate ? "範囲確定候補" : "範囲保留";
    const region = row.numberRegion ? "番号領域あり" : "番号領域なし";
    const duration = row.durationCandidate
      ? `尺候補${row.durationCandidate.durationFrames}（${row.durationReason}）`
      : `尺候補なし（${row.durationReason}）`;
    const registration = row.registrable ? "登録可能" : `保留: ${row.holdReasons.join(" / ")}`;
    return `p${row.pageNumber} r${row.rowNumber} ${row.draftId ?? "draftなし"} ${range} ${region} 番号未読 ${duration} ${registration}`;
  });
}
