// Estimate a cut span from start candidates. This does not register Panels or Cuts.
// A frame that overlaps more than one span stays unresolved.

function orderOf(row) {
  return row.pageNumber * 100000 + row.rowNumber;
}

function sorted(rows) {
  return [...(rows ?? [])].sort((left, right) => orderOf(left) - orderOf(right));
}

function overlapAmount(row, draft) {
  if (draft.pageNumber !== row.pageNumber) return 0;
  if (![row.top, row.bottom, draft.y, draft.height].every(Number.isFinite)) return 0;
  return Math.max(0, Math.min(row.bottom, draft.y + draft.height) - Math.max(row.top, draft.y));
}

export function estimateCutBoundaries({ rows } = {}) {
  const ordered = sorted(rows);
  const spans = [];
  let current = null;
  const closeSupported = (next) => {
    const last = current.supportedRows.at(-1);
    const crossesPage = current.supportedRows.some((row) => row.pageNumber !== current.start.pageNumber);
    const immediate = next
      && !crossesPage
      && ordered[ordered.indexOf(last) + 1] === next;
    current.supportedEnd = { pageNumber: last.pageNumber, rowNumber: last.rowNumber };
    current.supportedEndState = immediate ? "closed-by-next-start" : "held";
    if (!immediate && !next) current.endReasons.push("次の開始候補がない");
    else if (!immediate && !crossesPage) {
      current.endReasons.push("空白ではない行が次の開始候補より前にある");
    }
  };
  for (const row of ordered) {
    if (row.candidate) {
      if (current) {
        closeSupported(row);
        current.gptEnd = {
          pageNumber: ordered[ordered.indexOf(row) - 1].pageNumber,
          rowNumber: ordered[ordered.indexOf(row) - 1].rowNumber,
        };
        spans.push(current);
      }
      current = {
        start: {
          pageNumber: row.pageNumber,
          rowNumber: row.rowNumber,
          origin: row.origin ?? "unread",
        },
        supportedRows: [row],
        gptRows: [row],
        endReasons: [],
      };
      continue;
    }
    if (!current) continue;
    current.gptRows.push(row);
    if (row.blankCut === true && row.pageNumber === current.supportedRows.at(-1).pageNumber) {
      current.supportedRows.push(row);
      continue;
    }
    if (row.blankCut === true && row.pageNumber === current.supportedRows.at(-1).pageNumber + 1 && row.rowNumber === 1) {
      current.supportedRows.push(row);
      current.endReasons.push("次ページ先頭は空白だが、見落とした開始と継続は分けられない");
    }
  }
  if (current) {
    closeSupported(null);
    const last = ordered.at(-1);
    current.gptEnd = { pageNumber: last.pageNumber, rowNumber: last.rowNumber };
    spans.push(current);
  }
  return spans.map((span, index) => {
    const supportedEnd = span.supportedEnd;
    const gptEnd = span.gptEnd;
    const sameEnd = supportedEnd.pageNumber === gptEnd.pageNumber && supportedEnd.rowNumber === gptEnd.rowNumber;
    return {
      id: `boundary-span-${index + 1}`,
      start: span.start,
      supportedEnd,
      supportedEndState: span.supportedEndState,
      supportedRows: span.supportedRows.map((row) => ({
        pageNumber: row.pageNumber,
        rowNumber: row.rowNumber,
        top: row.top,
        bottom: row.bottom,
      })),
      gptEnd,
      gptRows: span.gptRows.map((row) => ({
        pageNumber: row.pageNumber,
        rowNumber: row.rowNumber,
      })),
      gptAgrees: sameEnd,
      endReasons: span.endReasons,
    };
  });
}

export function frameMembership({ spans, drafts } = {}) {
  return (drafts ?? []).map((draft) => {
    const hits = [];
    for (const span of spans ?? []) {
      let amount = 0;
      for (const row of span.supportedRows ?? []) amount += overlapAmount(row, draft);
      if (amount > 0) hits.push({ spanId: span.id, overlap: amount, endState: span.supportedEndState });
    }
    const height = Number.isFinite(draft.height) && draft.height > 0 ? draft.height : null;
    const relations = hits.map((hit) => ({
      ...hit,
      overlapRatio: height ? Number((hit.overlap / height).toFixed(3)) : null,
    }));
    let status = "missing";
    if (relations.length > 1) status = "ambiguous";
    else if (relations.length === 1) {
      const covered = relations[0].overlapRatio != null && relations[0].overlapRatio >= 0.5;
      status = relations[0].endState === "closed-by-next-start" && covered ? "candidate" : "held";
    }
    return {
      draftId: draft.id,
      pageNumber: draft.pageNumber,
      rect: { x: draft.x, y: draft.y, width: draft.width, height: draft.height },
      status,
      relations,
    };
  });
}
