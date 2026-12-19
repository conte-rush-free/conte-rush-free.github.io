// Research-only cut end judgments. Start candidates are inputs.
// A seam measurement never closes an end, and nothing here is registered.

const DARK_GRAY = 160;
const BAND_PX = 8;
const RULE_GAP_PX = 2;
const CROSS_MARK = 0.2;
const INK_MARK = 0.05;
const EMPTY_MARK = 0.02;

function orderOf(row) {
  return row.pageNumber * 100000 + row.rowNumber;
}

function sorted(rows) {
  return [...(rows ?? [])].sort((left, right) => orderOf(left) - orderOf(right));
}

function grayAt(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return Math.round((image.data[offset] * 299 + image.data[offset + 1] * 587 + image.data[offset + 2] * 114) / 1000);
}

function bandFraction(image, x0, x1, y0, y1) {
  if (x1 <= x0 || y1 <= y0) return null;
  let dark = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      count += 1;
      if (grayAt(image, x, y) < DARK_GRAY) dark += 1;
    }
  }
  return count ? dark / count : null;
}

function crossFraction(image, x0, x1, above0, above1, below0, below1) {
  if (x1 <= x0 || above1 <= above0 || below1 <= below0) return null;
  let hit = 0;
  let count = 0;
  for (let x = x0; x < x1; x += 1) {
    count += 1;
    let above = false;
    let below = false;
    for (let y = above0; y < above1; y += 1) if (grayAt(image, x, y) < DARK_GRAY) above = true;
    for (let y = below0; y < below1; y += 1) if (grayAt(image, x, y) < DARK_GRAY) below = true;
    if (above && below) hit += 1;
  }
  return count ? hit / count : null;
}

function seamState(sample) {
  if (!sample) return "unmeasured";
  if (sample.cross >= CROSS_MARK && sample.above >= INK_MARK && sample.below >= INK_MARK) return "crosses";
  if (sample.cross < EMPTY_MARK && sample.above < INK_MARK && sample.below < INK_MARK) return "separated";
  return "unclear";
}

export function observePictureSeams({ imageData, rows, pictureLeft, pictureRight } = {}) {
  const ordered = sorted(rows);
  const measurable = imageData?.data
    && Number.isFinite(pictureLeft)
    && Number.isFinite(pictureRight)
    && pictureRight > pictureLeft;
  return ordered.map((row, index) => {
    const next = ordered[index + 1];
    if (!next || next.pageNumber !== row.pageNumber) {
      return {
        ...row,
        seam: {
          state: "unmeasured",
          reason: "次の行が同じページに無いため、絵の連続性は測れない",
        },
      };
    }
    if (!measurable || ![row.bottom, next.top].every(Number.isFinite)) {
      return { ...row, seam: { state: "unmeasured", reason: "絵の範囲が無い" } };
    }
    const height = imageData.height;
    const width = imageData.width;
    const boundary = Math.round(row.bottom * height);
    const inset = Math.round((pictureRight - pictureLeft) * width * 0.08);
    const x0 = Math.max(0, Math.round(pictureLeft * width) + inset);
    const x1 = Math.min(width, Math.round(pictureRight * width) - inset);
    const above1 = Math.max(0, boundary - RULE_GAP_PX);
    const above0 = Math.max(0, above1 - BAND_PX);
    const below0 = Math.min(height, boundary + RULE_GAP_PX);
    const below1 = Math.min(height, below0 + BAND_PX);
    const sample = {
      above: bandFraction(imageData, x0, x1, above0, above1),
      below: bandFraction(imageData, x0, x1, below0, below1),
      cross: crossFraction(imageData, x0, x1, above0, above1, below0, below1),
    };
    if (sample.above == null || sample.below == null || sample.cross == null) {
      return { ...row, seam: { state: "unmeasured", reason: "行境界の帯を画像内に取れない" } };
    }
    return {
      ...row,
      seam: {
        state: seamState(sample),
        above: Number(sample.above.toFixed(3)),
        below: Number(sample.below.toFixed(3)),
        cross: Number(sample.cross.toFixed(3)),
        reason: "行境界の上下のインクは終了を確定しない",
      },
    };
  });
}

function place(row) {
  return { pageNumber: row.pageNumber, rowNumber: row.rowNumber };
}

export function judgeCutEnds({ rows } = {}) {
  const ordered = sorted(rows);
  const spans = [];
  let current = null;
  const close = (next) => {
    const gap = current.gap;
    const lastBlank = current.blankRows.at(-1) ?? current.startRow;
    const crossesPage = gap.some((row) => row.pageNumber !== current.startRow.pageNumber);
    const immediate = next && gap.length === 0;
    const reasons = [];
    if (!next) reasons.push("次の開始候補がない");
    if (gap.some((row) => row.blankCut !== true)) {
      reasons.push("空白ではない行が次の開始候補より前にある");
    }
    if (gap.some((row) => row.blankCut === true)) {
      reasons.push("CUT欄が空白の行は、前のCutの継続と開始の見落としを分けられない");
    }
    if (crossesPage) reasons.push("ページをまたぐ絵の連続性は、別のページ画像のため測れない");
    if (gap.some((row) => row.seam?.state === "crosses" || row.seam?.state === "separated")) {
      reasons.push("行境界の絵のインクは、別のCutの境目にも空白の継続にも現れる");
    }
    spans.push({
      start: {
        pageNumber: current.startRow.pageNumber,
        rowNumber: current.startRow.rowNumber,
        origin: current.startRow.origin ?? "unread",
      },
      endJudgment: immediate ? "next-start" : "held",
      judgedEnd: immediate ? place(current.startRow) : null,
      blankSupportedEnd: place(lastBlank),
      provisionalEnd: place(gap.at(-1) ?? current.startRow),
      missedStartRisk: gap.length > 0,
      crossPage: crossesPage,
      seamDecidesEnd: false,
      reasons: immediate ? [] : reasons,
      gapRows: gap.map((row) => ({
        pageNumber: row.pageNumber,
        rowNumber: row.rowNumber,
        blankCut: row.blankCut === true,
        seam: row.seam?.state ?? "unmeasured",
      })),
    });
  };
  for (const row of ordered) {
    if (row.candidate) {
      if (current) close(row);
      current = { startRow: row, gap: [], blankRows: [] };
      continue;
    }
    if (!current) continue;
    current.gap.push(row);
    const previous = current.blankRows.at(-1) ?? current.startRow;
    const samePageBlank = row.blankCut === true && row.pageNumber === previous.pageNumber;
    const nextPageHead = row.blankCut === true
      && row.pageNumber === previous.pageNumber + 1
      && row.rowNumber === 1
      && current.blankRows.every((item) => item.pageNumber === current.startRow.pageNumber || item === previous);
    if (samePageBlank || (nextPageHead && current.gap.filter((item) => item !== row).every((item) => item.blankCut === true))) {
      current.blankRows.push(row);
    }
  }
  if (current) close(null);
  return spans.map((span, index) => ({ id: `end-span-${index + 1}`, ...span }));
}

export function describeEndRows({ rows } = {}) {
  const ordered = sorted(rows);
  const spans = judgeCutEnds({ rows: ordered });
  const roles = new Map();
  for (const span of spans) {
    roles.set(`${span.start.pageNumber}:${span.start.rowNumber}`, {
      role: "start",
      spanId: span.id,
      endJudgment: span.endJudgment,
    });
    for (const row of span.gapRows) {
      roles.set(`${row.pageNumber}:${row.rowNumber}`, {
        role: row.blankCut ? "blank-between-starts" : "unresolved-between-starts",
        spanId: span.id,
        endJudgment: span.endJudgment,
      });
    }
  }
  return {
    spans,
    rows: ordered.map((row) => {
      const role = roles.get(`${row.pageNumber}:${row.rowNumber}`);
      return {
        pageNumber: row.pageNumber,
        rowNumber: row.rowNumber,
        startCandidate: row.candidate === true,
        origin: row.origin ?? "unread",
        role: role?.role ?? "outside-no-start",
        spanId: role?.spanId ?? null,
        endJudgment: role?.endJudgment ?? null,
      };
    }),
  };
}

export function summarizeEndJudgments(spans, { knownMainCuts = null } = {}) {
  const list = spans ?? [];
  const summary = {
    starts: list.length,
    existingMark: list.filter((span) => span.start.origin === "existing-mark").length,
    composite: list.filter((span) => span.start.origin === "composite").length,
    endJudgedByNextStart: list.filter((span) => span.endJudgment === "next-start").length,
    endHeld: list.filter((span) => span.endJudgment === "held").length,
    missedStartRisk: list.filter((span) => span.missedStartRisk).length,
    crossPage: list.filter((span) => span.crossPage).length,
    seamDecidesEnd: list.filter((span) => span.seamDecidesEnd).length,
  };
  if (Number.isInteger(knownMainCuts)) {
    summary.knownMainCuts = knownMainCuts;
    summary.startDifference = knownMainCuts - list.length;
    summary.differenceNote = "開始件数と既知の本編Cut数の差は、見落としや誤検出の可能性を示すだけで、どのCutが足りないかは決めない。";
  }
  return summary;
}
