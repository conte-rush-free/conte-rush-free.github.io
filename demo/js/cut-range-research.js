// Research cut-range reading. It does not register Panels, Cuts, or Timelines.
// Start marks and row order come from the existing measurement. Thresholds stay there.

const START_EVIDENCE = new Set(["visual-start-candidate", "recognized-start"]);
const CLOSED_ENDS = new Set(["next-start-same-page", "next-page-starts"]);
const STRICT_GAP_PX = 40;

function rowOrder(row) {
  return (row.pageNumber * 100000) + row.rowNumber;
}

function sortedRows(rows) {
  return [...(rows ?? [])].sort((left, right) => rowOrder(left) - rowOrder(right));
}

function isStart(row) {
  return START_EVIDENCE.has(row?.evidence);
}

function readKey(pageNumber, rowNumber) {
  return `${pageNumber}:${rowNumber}`;
}

function numberFromReads(reads) {
  const grouped = new Map();
  for (const read of reads ?? []) {
    const key = readKey(read?.pageNumber, read?.rowNumber);
    const list = grouped.get(key) ?? [];
    list.push(read);
    grouped.set(key, list);
  }
  return grouped;
}

function numberFor(grouped, pageNumber, rowNumber) {
  const matches = grouped.get(readKey(pageNumber, rowNumber)) ?? [];
  if (matches.length === 0) {
    return { value: null, origin: "unread", raw: null, reason: "番号OCRがない" };
  }
  if (matches.length > 1) {
    return { value: null, origin: "unread", raw: null, reason: "番号OCRが複数ある" };
  }
  const match = matches[0];
  if (match.kind === "integer" && Number.isInteger(match.integer) && match.integer >= 1) {
    return {
      value: match.integer,
      origin: "ocr",
      raw: match.raw == null ? String(match.integer) : String(match.raw),
      reason: "開始行の番号OCR",
    };
  }
  return {
    value: null,
    origin: "unread",
    raw: match.raw == null ? null : String(match.raw),
    reason: "番号OCRが整数ではない",
  };
}

export function classifyResearchRows(rows) {
  const classified = [];
  let openPage = null;
  for (const row of sortedRows(rows)) {
    const draftIds = [...(row.draftIds ?? [])];
    const base = {
      pageNumber: row.pageNumber,
      rowNumber: row.rowNumber,
      evidence: row.evidence ?? "unresolved",
      draftIds,
      rawGap: Number.isFinite(row.rawGap) ? row.rawGap : null,
    };
    if (base.evidence === "column-unknown") {
      classified.push({ ...base, role: "layout-unresolved", reason: "CUT列を一意に決められない" });
      openPage = null;
      continue;
    }
    if (isStart(base)) {
      classified.push({ ...base, role: "cut-start", reason: "CUT欄上端の開始印" });
      openPage = base.pageNumber;
      continue;
    }
    if (base.evidence === "no-start-evidence" && openPage === base.pageNumber) {
      classified.push({ ...base, role: "cut-continuation", reason: "同じページで開始印がなく、直前の開始に続いている" });
      continue;
    }
    if (base.evidence === "no-start-evidence" && openPage != null && base.pageNumber !== openPage) {
      classified.push({
        ...base,
        role: "cross-page-unresolved",
        reason: "次ページ先頭に開始印がない。継続と開始の見落としを分けられない",
      });
      openPage = null;
      continue;
    }
    classified.push({ ...base, role: "unresolved", reason: "開始印がなく、続けられるCutもない" });
    openPage = null;
  }
  return classified;
}

function panelOf(rows) {
  const draftIds = [];
  let missing = false;
  let ambiguous = false;
  for (const row of rows) {
    if (row.draftIds.length === 0) missing = true;
    if (row.draftIds.length > 1) ambiguous = true;
    for (const id of row.draftIds) {
      if (!draftIds.includes(id)) draftIds.push(id);
    }
  }
  let status = "matched";
  if (ambiguous) status = "ambiguous";
  else if (missing || draftIds.length === 0) status = "missing";
  return { draftIds, status };
}

function endEvidenceFor(rangeRows, next) {
  if (!next || next.role !== "cut-start") return null;
  const last = rangeRows.at(-1);
  if (next.pageNumber === last.pageNumber) return "next-start-same-page";
  if (next.pageNumber === last.pageNumber + 1 && next.rowNumber === 1) return "next-page-starts";
  return "later-start";
}

function strictMatch(rangeRows, endEvidence, panel) {
  if (rangeRows.length !== 1 || rangeRows[0].role !== "cut-start") return false;
  if (!CLOSED_ENDS.has(endEvidence)) return false;
  if (panel.draftIds.length !== 1 || panel.status !== "matched") return false;
  const gap = rangeRows[0].rawGap;
  return Number.isFinite(gap) && gap < STRICT_GAP_PX;
}

function buildRanges(classified, numberReads) {
  const numbers = numberFromReads(numberReads);
  const ranges = [];
  let index = 0;
  let cursor = 0;
  while (cursor < classified.length) {
    const row = classified[cursor];
    if (row.role === "cut-start") {
      const included = [row];
      let look = cursor + 1;
      while (look < classified.length && classified[look].role === "cut-continuation") {
        included.push(classified[look]);
        look += 1;
      }
      const next = classified[look] ?? null;
      const endEvidence = endEvidenceFor(included, next);
      const panel = panelOf(included);
      const ambiguities = [];
      if (included.length > 1) ambiguities.push("複数行は開始印の不在だけでは継続と確定できない");
      if (!endEvidence) ambiguities.push("次の開始印で終了位置が閉じていない");
      if (endEvidence === "later-start") ambiguities.push("終了が直後の開始ではない");
      if (panel.status === "missing") ambiguities.push("対応する仮Frameが足りない");
      if (panel.status === "ambiguous") ambiguities.push("1行に複数の仮Frameがある");
      const number = numberFor(numbers, included[0].pageNumber, included[0].rowNumber);
      const closed = CLOSED_ENDS.has(endEvidence);
      const independent = closed && included.length === 1 && panel.status === "matched";
      ranges.push({
        id: `research-range-${index + 1}`,
        role: "cut-candidate",
        start: { pageNumber: included[0].pageNumber, rowNumber: included[0].rowNumber },
        end: {
          pageNumber: included.at(-1).pageNumber,
          rowNumber: included.at(-1).rowNumber,
        },
        rows: included.map((item) => ({
          pageNumber: item.pageNumber,
          rowNumber: item.rowNumber,
          role: item.role,
        })),
        draftIds: panel.draftIds,
        panelStatus: panel.status,
        number,
        endEvidence,
        independent,
        matchesStrictBaseline: strictMatch(included, endEvidence, panel),
        grounds: ["CUT欄上端の開始印", included.length > 1 ? "同じページの開始印がない行を継続候補にした" : "内容行は1行"],
        ambiguities,
      });
      index += 1;
      cursor = look;
      continue;
    }
    const included = [row];
    let look = cursor + 1;
    while (look < classified.length && classified[look].role === row.role) {
      included.push(classified[look]);
      look += 1;
    }
    const panel = panelOf(included);
    ranges.push({
      id: `research-range-${index + 1}`,
      role: row.role,
      start: { pageNumber: included[0].pageNumber, rowNumber: included[0].rowNumber },
      end: {
        pageNumber: included.at(-1).pageNumber,
        rowNumber: included.at(-1).rowNumber,
      },
      rows: included.map((item) => ({
        pageNumber: item.pageNumber,
        rowNumber: item.rowNumber,
        role: item.role,
      })),
      draftIds: panel.draftIds,
      panelStatus: panel.status,
      number: { value: null, origin: "unread", raw: null, reason: "Cut範囲ではない" },
      endEvidence: null,
      independent: false,
      matchesStrictBaseline: false,
      grounds: [row.reason],
      ambiguities: [row.reason],
    });
    index += 1;
    cursor = look;
  }
  return ranges;
}

function spansBetween(ranges, left, right) {
  return ranges.slice(ranges.indexOf(left) + 1, ranges.indexOf(right));
}

function inferIndependentNumbers(ranges) {
  const cuts = ranges.filter((range) => range.role === "cut-candidate");
  for (let index = 0; index < cuts.length; index += 1) {
    const current = cuts[index];
    if (current.number.origin === "ocr" || !current.independent) continue;
    const previous = [...cuts.slice(0, index)].reverse().find((range) => range.number.origin === "ocr");
    const next = cuts.slice(index + 1).find((range) => range.number.origin === "ocr");
    if (!previous || !next) continue;
    const between = spansBetween(ranges, previous, next);
    const independentUnread = between.filter((range) => range.independent && range.number.origin === "unread");
    const blocked = between.some((range) => range.role !== "cut-candidate")
      || between.length !== 1
      || independentUnread.length !== 1
      || independentUnread[0] !== current;
    if (blocked) {
      current.ambiguities.push("前後の番号から一意に推定できない");
      continue;
    }
    const expected = previous.number.value + 1;
    if (next.number.value !== expected + 1 || next.number.value <= previous.number.value) {
      current.ambiguities.push("前後の番号が1つ飛ばしの連続ではない");
      continue;
    }
    current.number = {
      value: expected,
      origin: "inferred",
      raw: null,
      reason: `前が${previous.number.value}、後が${next.number.value}で、間の独立したCutが1件`,
    };
    current.grounds.push(current.number.reason);
  }
}

function markNumberConflicts(ranges) {
  const numbered = ranges.filter((range) =>
    (range.number?.origin === "ocr" || range.number?.origin === "inferred")
    && Number.isInteger(range.number.value)
  );
  const counts = new Map();
  for (const range of numbered) {
    counts.set(range.number.value, (counts.get(range.number.value) ?? 0) + 1);
  }
  let previous = null;
  for (const range of numbered) {
    if ((counts.get(range.number.value) ?? 0) > 1) {
      range.ambiguities.push("Cut番号が重複");
    }
    if (previous != null && range.number.value <= previous) {
      range.ambiguities.push("番号順が文書順と一致しない");
    }
    previous = range.number.value;
  }
}

export function analyzeResearchCutRanges({ rows, numberReads } = {}) {
  const classified = classifyResearchRows(rows);
  const ranges = buildRanges(classified, numberReads);
  inferIndependentNumbers(ranges);
  markNumberConflicts(ranges);
  const baseline = ranges.filter((range) => range.matchesStrictBaseline);
  const lostBaseline = baseline.filter((range) => !ranges.some((item) =>
    item.role === "cut-candidate"
    && item.draftIds.length === range.draftIds.length
    && item.draftIds.every((id) => range.draftIds.includes(id))
  ));
  return {
    rows: classified,
    ranges,
    baseline,
    lostBaseline,
    uncoded: [
      "斜線による取り消しは、画素の斜線として測っていない",
      "表紙、BANK、OPかどうかは、レイアウトの意味判断が必要で、CUT列の不在だけでは決められない",
      "ページをまたぐ継続と、次ページで開始印を見落とした別Cutは分けられない",
    ],
  };
}

export function adaptableRegistrationCuts(analysis, { durationFrames = null } = {}) {
  return (analysis?.ranges ?? [])
    .filter((range) =>
      range.role === "cut-candidate"
      && range.independent
      && (range.number.origin === "ocr" || range.number.origin === "inferred")
      && range.draftIds.length >= 1
      && range.panelStatus === "matched"
      && range.ambiguities.length === 0
    )
    .map((range) => ({
      playbackNumber: String(range.number.value),
      draftIds: [...range.draftIds],
      durationFrames,
      numberOrigin: range.number.origin,
      provisional: range.number.origin !== "ocr",
    }));
}
