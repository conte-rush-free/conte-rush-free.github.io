// Provisional ranges from the existing research modules, registered through the
// existing Panel, Cut, and Timeline path. Ends stay provisional.

import { identifyPictureColumn } from "./auto-acquire/format.js";
import { alignPageOrders, listDraftPages } from "./cut-panel-order.js";
import { buildRangeHypotheses, orderResearchRows } from "./cut-range-hypothesis.js?v=phase3-cut160-reprise-046b";
import { compareCutNumbers } from "./cut-order.js";
import { measureCompositeRows } from "./cut-start-composite.js?v=phase3-cut160-reprise-046b";
import { separateSpanMembership, findMultiRowCancellations } from "./cut-span-strike.js?v=phase3-cut160-reprise-046b";
import { proposeTimeBoundary } from "./cut-time-boundary.js";
import { measureTimeMarks } from "./cut-time-position.js";
import { annotateVisualEvidence, interiorHasDrawing } from "./cut-visual-evidence.js?v=phase3-cut160-reprise-046b&cr284=1";
import { commitPlaybackRegistration, planPlaybackRegistration } from "./playback-registration.js";
import { draftsIncludingShortRows } from "./cut-range-short-rows.js?v=phase3-cut160-reprise-046b";

export const PROVISIONAL_RANGE_FRAMES = 24;

function rowKey(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}:${row.part ?? 0}`;
}

function sourceKey(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}`;
}

function sourceRowNumberOf(row) {
  return row.sourceRowNumber ?? row.rowNumber;
}

export function sourceRowsFromAnnotated(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows ?? []) {
    const sourceRowNumber = sourceRowNumberOf(row);
    if (!Number.isInteger(row?.pageNumber) || !Number.isInteger(sourceRowNumber)) continue;
    const key = `${row.pageNumber}:${sourceRowNumber}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      pageNumber: row.pageNumber,
      rowNumber: sourceRowNumber,
      top: row.top,
      bottom: row.bottom,
    });
  }
  return out;
}

export function annotateResearchPage({ imageData, pageNumber, detailed, grid } = {}) {
  const normColumns = grid?.tableRelative?.columns ?? [];
  const pixelColumns = normColumns.map((item) => ({
    left: item.left * imageData.width,
    right: item.right * imageData.width,
    width: (item.right - item.left) * imageData.width,
    widthFrac: item.right - item.left,
  }));
  const picture = identifyPictureColumn(pixelColumns, { pageWidth: imageData.width });
  const rows = measureCompositeRows({
    imageData,
    pageNumber,
    columns: normColumns,
    rows: (grid?.tableRelative?.rows ?? []).map((row, index) => ({ ...row, rowNumber: index + 1 })),
    pictureLeft: detailed?.structure?.pictureLeft ?? null,
    pictureRight: detailed?.structure?.pictureRight ?? null,
    drafts: [],
    boundaryTop: grid?.boundary?.top,
  }).map((row) => ({
    ...row,
    pageNumber,
    blankCut: row.candidate !== true && (row.reasons ?? []).some((reason) => reason.includes("囲みがない")),
  }));
  const column = normColumns[0] ? { left: normColumns[0].left, right: normColumns[0].right } : null;
  const annotated = annotateVisualEvidence({
    imageData,
    rows,
    column,
    pictureLocated: detailed?.structure?.pictureLeft != null,
    clusters: grid?.tableRelative?.clusterTable ?? [],
      tableRight: grid?.boundary?.right ?? null,
      tableLeft: grid?.boundary?.left ?? null,
      pictureRight: Number.isFinite(detailed?.structure?.pictureRight)
        ? detailed.structure.pictureRight * imageData.width
        : null,
  });
  const tableLeft = column ? column.left * imageData.width : 0;
  const tableRight = (grid?.boundary?.right ?? column?.right ?? 1) * imageData.width;
  const outerLeft = Number.isFinite(grid?.boundary?.left)
    ? grid.boundary.left * imageData.width
    : null;
  const found = findMultiRowCancellations({
    imageData,
    rows: annotated,
    tableLeft,
    tableRight,
    outerLeft,
  });
  const actionColumn = picture.ok
    ? pixelColumns
        .filter((column) => column.left >= picture.pictureRight - 4)
        .sort((left, right) => left.left - right.left)[0]
    : null;
  const drawnRows = annotated.map((row) => {
    const y = row.top * imageData.height;
    const bottom = row.bottom * imageData.height;
    const drawn = picture.ok && (
      interiorHasDrawing(imageData, {
        x: picture.pictureLeft,
        right: picture.pictureRight,
        y,
        bottom,
      })
      || (actionColumn != null && interiorHasDrawing(imageData, {
        x: actionColumn.left,
        right: actionColumn.right,
        y,
        bottom,
      }))
    );
    return { ...row, researchDrawn: drawn === true };
  });
  const marks = measureTimeMarks({
    imageData,
    pictureLeft: picture.ok ? picture.pictureLeft / imageData.width : null,
    pictureRight: picture.ok ? picture.pictureRight / imageData.width : null,
    columns: normColumns,
    rows: drawnRows,
  });
  return { rows: drawnRows, marks, spanKeys: [...found.keys] };
}

function rowIdentity(row) {
  return `${row.pageNumber}:${row.sourceRowNumber ?? row.rowNumber}:${row.part ?? 0}`;
}

export function spansWithoutNonCutRuns(spans, measured) {
  const blocked = new Set();
  let blocking = false;
  for (const row of orderResearchRows(measured)) {
    if (row?.nonCutMark === true) blocking = true;
    else if (row?.researchCandidate === true) blocking = false;
    if (blocking) blocked.add(rowIdentity(row));
  }
  return (spans ?? []).flatMap((span) => {
    if (span?.suppress === true) return [];
    const memberRows = (span.memberRows ?? []).filter((row) => !blocked.has(rowIdentity(row)));
    if (memberRows.length === 0) return [];
    if (memberRows.length === (span.memberRows ?? []).length) return [span];
    return [{ ...span, memberRows, includedEnd: memberRows.at(-1) ?? null }];
  });
}

export function collectAnnotatedSpans(annotations) {
  const measured = [];
  const marks = [];
  const spanKeys = new Set();
  for (const annotated of annotations ?? []) {
    measured.push(...(annotated?.rows ?? []));
    marks.push(...(annotated?.marks ?? []));
    for (const key of annotated?.spanKeys ?? []) spanKeys.add(key);
  }
  const spans = spansWithoutNonCutRuns(
    buildRangeHypotheses(measured).map((item) => separateSpanMembership(item, spanKeys)),
    measured,
  );
  return { spans, marks, measured };
}

export function collectResearchSpans(pages) {
  return collectAnnotatedSpans((pages ?? []).map((page) => annotateResearchPage(page)));
}

function locate(row) {
  if (!row) return null;
  return {
    pageNumber: row.pageNumber,
    rowNumber: sourceRowNumberOf(row),
    part: row.part ?? 0,
    top: Number.isFinite(row.top) ? row.top : null,
    bottom: Number.isFinite(row.bottom) ? row.bottom : null,
  };
}

function includedSources(span, proposed) {
  const held = new Set((proposed?.heldRows ?? []).map(rowKey));
  const seen = new Set();
  const sources = [];
  for (const row of span?.memberRows ?? []) {
    if (held.has(rowKey(row))) continue;
    const key = sourceKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      pageNumber: row.pageNumber,
      rowNumber: sourceRowNumberOf(row),
      top: Number.isFinite(row.top) ? row.top : null,
      bottom: Number.isFinite(row.bottom) ? row.bottom : null,
    });
  }
  return sources;
}

function numberRead(reads, pageNumber, rowNumber) {
  const matches = (reads ?? []).filter((item) => item?.pageNumber === pageNumber && item?.rowNumber === rowNumber);
  if (matches.length === 0) return { integer: null, raw: null, status: "未読" };
  if (matches.length > 1) return { integer: null, raw: null, status: "番号が複数" };
  const match = matches[0];
  if (match.kind === "integer" && Number.isInteger(match.integer)) {
    return { integer: match.integer, raw: match.raw ?? String(match.integer), status: "ok" };
  }
  return { integer: null, raw: match.raw ?? null, status: match.status ?? "未読" };
}

function repeatedHighReadIndices(entries) {
  const reads = [];
  entries.forEach((entry, index) => {
    if (Number.isInteger(entry.read.integer)) reads.push({ index, value: entry.read.integer });
  });
  const isolated = new Set();
  for (const read of reads) {
    const later = reads.find((item) => item.index > read.index && item.value === read.value);
    const previous = [...reads].reverse().find((item) => item.index < read.index && item.value < read.value);
    if (!later || !previous) continue;
    const middle = reads.filter((item) => item.index > read.index && item.index < later.index);
    const increasing = middle.length >= 2 && middle.every((item, index) => (
      item.value > previous.value
      && item.value < read.value
      && (index === 0 || item.value > middle[index - 1].value)
    ));
    if (increasing) isolated.add(read.index);
  }
  return isolated;
}

function numbersFromReads(entries, { continuesDocument = false } = {}) {
  const accepted = new Array(entries.length).fill(null);
  const rejected = new Array(entries.length).fill(null);
  const isolated = repeatedHighReadIndices(entries);
  let previousAccepted = null;
  entries.forEach((entry, index) => {
    const value = entry.read.integer;
    if (value == null) return;
    if (isolated.has(index)) {
      rejected[index] = "同じ番号が後ろにあり、間のOCRはそれより小さい増加列なので、先の読みは基準に使わない";
      return;
    }
    if (previousAccepted != null && value <= previousAccepted) {
      rejected[index] = "文書順と矛盾するOCRは番号に使わない";
      return;
    }
    accepted[index] = value;
    previousAccepted = value;
  });
  const anchors = [];
  accepted.forEach((number, index) => {
    if (number != null) anchors.push({ index, number });
  });
  return entries.map((entry, index) => {
    if (accepted[index] != null) {
      return {
        cutNumber: String(accepted[index]),
        numberOrigin: "ocr",
        numberRaw: entry.read.raw,
        numberReason: null,
      };
    }
    const previous = [...anchors].reverse().find((anchor) => anchor.index < index) ?? null;
    const next = anchors.find((anchor) => anchor.index > index) ?? null;
    const raw = entry.read.raw;
    if (previous && next && next.number - previous.number === next.index - previous.index) {
      return {
        cutNumber: String(previous.number + (index - previous.index)),
        numberOrigin: "estimated",
        numberRaw: raw,
        numberReason: rejected[index]
          ? "矛盾するOCRを外し、前後のOCR番号から一意に推定した"
          : "前後のOCR番号から一意に推定した",
      };
    }
    if (previous && next && next.number - previous.number < next.index - previous.index) {
      return {
        cutNumber: null,
        numberOrigin: "unread",
        numberRaw: raw,
        numberReason: "前後のOCRの間に入る番号が足りない",
      };
    }
    if (previous && next) {
      return {
        cutNumber: String(previous.number + (index - previous.index)),
        numberOrigin: "provisional",
        numberRaw: raw,
        numberReason: "文書順の暫定。次のOCRまでの空きは確定していない",
      };
    }
    if (previous) {
      return {
        cutNumber: String(previous.number + (index - previous.index)),
        numberOrigin: "provisional",
        numberRaw: raw,
        numberReason: "文書順の暫定。後ろの欠番は確定していない",
      };
    }
    if (next) {
      const provisional = next.number - (next.index - index);
      if (provisional < 1) {
        return {
          cutNumber: null,
          numberOrigin: "unread",
          numberRaw: raw,
          numberReason: "正の番号に整合しない",
        };
      }
      return {
        cutNumber: String(provisional),
        numberOrigin: "provisional",
        numberRaw: raw,
        numberReason: "文書順の暫定。前の欠番は確定していない",
      };
    }
    if (continuesDocument) {
      return {
        cutNumber: null,
        numberOrigin: "unread",
        numberRaw: raw,
        numberReason: "前のページを含まないため、番号を1から割り当てない",
      };
    }
    return {
      cutNumber: String(index + 1),
      numberOrigin: "provisional",
      numberRaw: raw,
      numberReason: "文書順の暫定。OCRの基準が無い",
    };
  });
}

export const REVIEW_REASONS = Object.freeze({
  numberSlack: "前後のOCR番号の差が間のCut数より大きく、この区間の開始か番号が欠けている",
  slackClosingAnchor: "前後のOCR番号の差が大きい区間の閉じ開始であり、番号の自動確定を保留する",
  interiorNumber: "範囲内の別の行に番号OCRの整数があり、開始の見落としの疑いがある",
  oneSidedNumber: "暫定番号の基準が片側のOCRにしかない",
  noAnchorNumber: "暫定番号にOCRの基準がない",
});

function leadingInteger(value) {
  const match = /^(\d+)/.exec(String(value ?? ""));
  return match ? Number(match[1]) : null;
}

function ocrNumberAnchors(numbers) {
  const anchors = [];
  numbers.forEach((number, index) => {
    const value = number.numberOrigin === "ocr" ? leadingInteger(number.cutNumber) : null;
    if (value != null) anchors.push({ index, value });
  });
  return anchors;
}

function numberSlackIndices(numbers) {
  const flagged = new Set();
  const anchors = ocrNumberAnchors(numbers);
  for (let i = 1; i < anchors.length; i += 1) {
    const previous = anchors[i - 1];
    const next = anchors[i];
    if (next.value - previous.value > next.index - previous.index) {
      for (let index = previous.index; index < next.index; index += 1) flagged.add(index);
    }
  }
  return flagged;
}

// Right-hand OCR of a slack pair. When leftSlackReviewIndices is set, only
// pairs whose flagged left side already went to numberSlack review count —
// a held left OCR does not create a closer. No closer if the next OCR is
// outside the window. Each pair contributes at most one index.
export function slackClosingAnchorIndices(numbers, leftSlackReviewIndices = null) {
  const closers = new Set();
  const anchors = ocrNumberAnchors(numbers);
  for (let i = 1; i < anchors.length; i += 1) {
    const previous = anchors[i - 1];
    const next = anchors[i];
    if (next.value - previous.value <= next.index - previous.index) continue;
    if (leftSlackReviewIndices) {
      let linked = false;
      for (let index = previous.index; index < next.index; index += 1) {
        if (leftSlackReviewIndices.has(index)) {
          linked = true;
          break;
        }
      }
      if (!linked) continue;
    }
    closers.add(next.index);
  }
  return closers;
}

function interiorIntegerReads(span, start, numberReads) {
  const startKey = start ? sourceKey(start) : null;
  const keys = new Set((span?.memberRows ?? []).map(sourceKey).filter((key) => key !== startKey));
  return (numberReads ?? []).filter((read) => (
    read?.kind === "integer"
    && Number.isInteger(read.integer)
    && keys.has(`${read.pageNumber}:${read.rowNumber}`)
  ));
}

function provisionalNumberReview(number, { leadingFromOne }) {
  if (number.numberOrigin !== "provisional") return null;
  const reason = number.numberReason ?? "";
  if (reason.includes("次のOCRまでの空き")) return null;
  if (reason.includes("前の欠番")) return leadingFromOne ? null : REVIEW_REASONS.oneSidedNumber;
  if (reason.includes("後ろの欠番")) return REVIEW_REASONS.oneSidedNumber;
  return REVIEW_REASONS.noAnchorNumber;
}

function includedBands(span, proposed) {
  const held = new Set((proposed?.heldRows ?? []).map(rowKey));
  return (span?.memberRows ?? []).filter((row) => !held.has(rowKey(row))).map((row) => ({
    pageNumber: row.pageNumber,
    rowNumber: sourceRowNumberOf(row),
    part: row.part ?? 0,
    top: Number.isFinite(row.top) ? row.top : null,
    bottom: Number.isFinite(row.bottom) ? row.bottom : null,
  }));
}

function draftsByBoundary(bands, orderedDrafts) {
  const chosen = [];
  for (const draft of orderedDrafts) {
    const center = (draft.rect?.y ?? 0) + (draft.rect?.height ?? 0) / 2;
    const hits = bands.filter((band) => (
      Number.isFinite(band.top)
      && Number.isFinite(band.bottom)
      && center >= band.top
      && center < band.bottom
    ));
    if (hits.length > 1) {
      return { ok: false, reason: "仮Frameの境界が複数の範囲に当たる" };
    }
    if (hits.length === 1) chosen.push(draft.draftId);
  }
  if (chosen.length === 0) return { ok: false, reason: "範囲の座標に入る仮Frameがない" };
  return { ok: true, draftIds: chosen, note: "行数と仮Frame数が違うため、境界の位置で対応した" };
}

function draftsFor(sources, bands, pages, draftPages) {
  const draftIds = [];
  const notes = [];
  const bandsByPage = new Map();
  for (const band of bands ?? []) {
    const list = bandsByPage.get(band.pageNumber) ?? [];
    list.push(band);
    bandsByPage.set(band.pageNumber, list);
  }
  for (const [pageNumber, pageBands] of bandsByPage) {
    const page = pages.find((item) => item.pageNumber === pageNumber);
    const ordered = draftPages.find((item) => item.pageNumber === pageNumber);
    if (!ordered || ordered.drafts.length === 0) {
      return { ok: false, reason: page?.reason ?? "このページの行と仮Frameの対応がない", notes };
    }
    if (ordered.orderStable === false) {
      return { ok: false, reason: "同じ高さの仮Frameがあり、ページ内順が一つに決まらない", notes };
    }
    if (page?.aligned) {
      const ids = [];
      for (const source of (sources ?? []).filter((item) => item.pageNumber === pageNumber)) {
        const pair = page.pairs.find((item) => item.rowNumber === source.rowNumber);
        if (!pair) return { ok: false, reason: "範囲内の行がページの行順に見つからない", notes };
        ids.push(pair.draftId);
      }
      draftIds.push(...ids);
      continue;
    }
    const matched = draftsByBoundary(pageBands, ordered.drafts);
    if (!matched.ok) return { ...matched, notes };
    if (matched.note) notes.push(matched.note);
    draftIds.push(...matched.draftIds);
  }
  return { ok: true, draftIds, notes };
}

function brief(row) {
  if (!row) return "なし";
  return `${row.pageNumber}ページ${row.rowNumber}行`;
}

export function classifyHoldReason(message) {
  const text = String(message ?? "");
  if (!text) return "その他";
  if (text.includes("一意に決まらない") || text.includes("連続と一致しない")) return "前後の番号から一意に推定できない";
  if (text.includes("未読")) return "番号OCR未読";
  if (text.includes("番号が足りない") || text.includes("正の番号に整合しない") || text.includes("1から割り当てない") || text.includes("Cut番号が重複") || text.includes("番号順")) {
    return "番号OCR誤読・重複・順序不整合";
  }
  if (text.includes("複数のCut")) return "仮Frameの複数Cut間での重複";
  if (text.includes("行数") || text.includes("ページ内順") || text.includes("対応がない")) {
    return "仮Frameの数・順序とCut範囲が合わない";
  }
  if (text.includes("見つからない")) return "対応する仮Frameがない";
  if (text.includes("Panel数より短い") || text.includes("尺")) return "登録ストア上の制約";
  return "その他";
}

export function buildProvisionalRangeRegistration({
  spans,
  marks,
  numberReads,
  drafts,
  sourceRows,
  startPageMin = null,
  startPageMax = null,
  durationFrames = PROVISIONAL_RANGE_FRAMES,
  shortPictureRows = [],
} = {}) {
  const pages = alignPageOrders({ rows: sourceRows, drafts });
  const selected = (spans ?? []).filter((span) => {
    const page = span.outerStart?.pageNumber ?? span.memberRows?.[0]?.pageNumber ?? null;
    if (startPageMin != null && !(page >= startPageMin)) return false;
    if (startPageMax != null && !(page <= startPageMax)) return false;
    return true;
  });
  const entries = selected.map((span) => {
    const proposed = proposeTimeBoundary(span, marks);
    const start = span.outerStart ?? span.memberRows?.[0] ?? null;
    const sources = includedSources(span, proposed);
    return {
      span,
      proposed,
      start,
      sources,
      read: numberRead(numberReads, start?.pageNumber, sourceRowNumberOf(start ?? {})),
    };
  });
  const allBands = entries.flatMap((entry) => includedBands(entry.span, entry.proposed));
  const workingDrafts = draftsIncludingShortRows(drafts, shortPictureRows, allBands);
  const draftPages = listDraftPages(workingDrafts);
  const numbers = numbersFromReads(entries, {
    continuesDocument: startPageMin != null && startPageMin > 1,
  });
  const draftById = new Map((workingDrafts ?? []).map((draft) => [draft.id, draft]));
  const built = entries.map((entry, index) => {
    const number = numbers[index];
    const bands = includedBands(entry.span, entry.proposed);
    const reasons = ["終了は確定していない", entry.proposed.reason];
    if (number.numberReason) reasons.push(number.numberReason);
    const blockers = [];
    if (!number.cutNumber) blockers.push(number.numberReason);
    if (entry.sources.length < 1) blockers.push("範囲に行がない");
    const linked = draftsFor(entry.sources, bands, pages, draftPages);
    if (!linked.ok) blockers.push(linked.reason);
    const draftIds = linked.ok ? linked.draftIds : [];
    if (draftIds.length > durationFrames) blockers.push("暫定尺がPanel数より短い");
    const base = {
      candidateId: index + 1,
      start: locate(entry.start),
      end: locate(entry.proposed.comparisonEnd),
      retainedEnd: locate(entry.proposed.retainedEnd),
      sources: entry.sources,
      bands,
      boundaryKind: entry.proposed.kind,
      numberOrigin: number.numberOrigin,
      numberRaw: number.numberRaw,
      numberReadStatus: entry.read.status,
      durationFrames,
      durationOrigin: "provisional",
      provisional: true,
      reasons,
      blockers,
      draftIds,
      draftPages: draftIds.map((id) => draftById.get(id)?.pageNumber ?? null),
      assignmentNotes: linked.notes ?? [],
    };
    if (blockers.length > 0) {
      return { ...base, cutNumber: number.cutNumber, state: "held", hold: blockers[0] };
    }
    return {
      ...base,
      cutNumber: number.cutNumber,
      state: "registrable",
      hold: null,
    };
  });
  const counts = new Map();
  for (const item of built) {
    if (!item.cutNumber) continue;
    counts.set(item.cutNumber, (counts.get(item.cutNumber) ?? 0) + 1);
  }
  const draftOwners = new Map();
  for (const item of built) {
    if (item.state !== "registrable") continue;
    for (const draftId of item.draftIds) {
      const owners = draftOwners.get(draftId) ?? [];
      owners.push(item);
      draftOwners.set(draftId, owners);
    }
  }
  const shared = new Set();
  for (const owners of draftOwners.values()) {
    if (owners.length > 1) for (const owner of owners) shared.add(owner);
  }
  let previous = null;
  const registrable = [];
  const held = [];
  for (const item of built) {
    if (item.state !== "registrable") {
      held.push(item);
      continue;
    }
    if (counts.get(item.cutNumber) > 1) {
      held.push({
        ...item,
        state: "held",
        hold: "Cut番号が重複",
        blockers: [...item.blockers, "Cut番号が重複"],
      });
      continue;
    }
    if (shared.has(item)) {
      held.push({
        ...item,
        state: "held",
        hold: "同じ仮Frameが複数のCutに入っています。",
        blockers: [...item.blockers, "同じ仮Frameが複数のCutに入っています。"],
      });
      continue;
    }
    if (previous != null && compareCutNumbers(item.cutNumber, previous) <= 0) {
      held.push({
        ...item,
        state: "held",
        hold: "番号順が文書順と一致しない",
        blockers: [...item.blockers, "番号順が文書順と一致しない"],
      });
      continue;
    }
    registrable.push(item);
    previous = item.cutNumber;
  }
  // Review is decided only after every hold condition, so held precedence and the
  // order check above stay exactly as before. A review Cut is never auto-registered.
  const continuesDocument = startPageMin != null && startPageMin > 1;
  const leadingFromOne = !continuesDocument && registrable[0]?.cutNumber === "1";
  const slack = numberSlackIndices(numbers);
  const automatic = [];
  const review = [];
  for (const item of registrable) {
    const index = item.candidateId - 1;
    const entry = entries[index];
    const reviewReasons = [];
    if (slack.has(index)) reviewReasons.push(REVIEW_REASONS.numberSlack);
    if (interiorIntegerReads(entry.span, entry.start, numberReads).length > 0) {
      reviewReasons.push(REVIEW_REASONS.interiorNumber);
    }
    const provisionalReason = provisionalNumberReview(numbers[index], { leadingFromOne });
    if (provisionalReason) reviewReasons.push(provisionalReason);
    if (reviewReasons.length > 0) review.push({ ...item, state: "review", reviewReasons });
    else automatic.push(item);
  }
  const leftSlackReview = new Set(
    review
      .filter((item) => (item.reviewReasons ?? []).includes(REVIEW_REASONS.numberSlack))
      .map((item) => item.candidateId - 1),
  );
  const closingAnchors = slackClosingAnchorIndices(numbers, leftSlackReview);
  const stillAutomatic = [];
  for (const item of automatic) {
    const index = item.candidateId - 1;
    if (!closingAnchors.has(index)) {
      stillAutomatic.push(item);
      continue;
    }
    review.push({ ...item, state: "review", reviewReasons: [REVIEW_REASONS.slackClosingAnchor] });
  }
  for (const item of review) {
    if (!closingAnchors.has(item.candidateId - 1)) continue;
    if ((item.reviewReasons ?? []).includes(REVIEW_REASONS.slackClosingAnchor)) continue;
    item.reviewReasons = [...(item.reviewReasons ?? []), REVIEW_REASONS.slackClosingAnchor];
  }
  review.sort((left, right) => left.candidateId - right.candidateId);
  return {
    registrable: stillAutomatic,
    review,
    held,
    durationFrames,
    durationOrigin: "provisional",
    drafts: workingDrafts,
  };
}

export function diagnoseRangeRegistration(input = {}) {
  const plan = buildProvisionalRangeRegistration(input);
  const records = [...plan.registrable, ...plan.review, ...plan.held].sort((left, right) => left.candidateId - right.candidateId);
  return {
    ...plan,
    records: records.map((item) => ({
      candidateId: item.candidateId,
      start: item.start,
      end: item.end,
      retainedEnd: item.retainedEnd,
      rows: item.sources,
      rowCount: item.sources.length,
      numberRaw: item.numberRaw,
      numberReadStatus: item.numberReadStatus,
      numberOrigin: item.numberOrigin,
      cutNumber: item.cutNumber,
      draftIds: item.draftIds,
      draftPages: item.draftPages,
      panelCount: item.draftIds.length,
      result: item.state === "registrable" ? "成功" : item.state === "review" ? "要確認" : "保留",
      hold: item.hold,
      reviewReasons: item.reviewReasons ?? [],
      blockers: item.blockers,
      firstBlocker: item.hold,
      categories: [...new Set((item.blockers ?? []).map(classifyHoldReason))],
      boundaryKind: item.boundaryKind,
      submitted: item.state === "registrable"
        ? {
          cutNumber: item.cutNumber,
          panelCount: item.draftIds.length,
          durationFrames: item.durationFrames,
        }
        : null,
    })),
  };
}

export function formatRangeHoldSummary(plan) {
  const counts = new Map();
  for (const item of plan?.held ?? []) {
    const category = classifyHoldReason(item.hold);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const reviewCounts = new Map();
  for (const item of plan?.review ?? []) {
    for (const reason of item.reviewReasons ?? []) reviewCounts.set(reason, (reviewCounts.get(reason) ?? 0) + 1);
  }
  const lines = [`範囲研究 登録${plan?.registrable?.length ?? 0} / 要確認${plan?.review?.length ?? 0} / 保留${plan?.held?.length ?? 0}`];
  for (const [reason, count] of reviewCounts) lines.push(`要確認 ${reason} ${count}件`);
  for (const [category, count] of counts) lines.push(`保留 ${category} ${count}件`);
  return lines;
}

export function formatRangeRegistrationLines(plan) {
  const lines = formatRangeHoldSummary(plan);
  for (const item of plan?.registrable ?? []) {
    const panels = item.draftIds.length;
    const origin = item.numberOrigin === "estimated"
      ? "番号推定"
      : item.numberOrigin === "provisional"
        ? "番号暫定"
        : "番号OCR";
    lines.push(`登録候補 ${origin}${item.cutNumber} ${brief(item.start)}–${brief(item.end)} Panel${panels} 尺${item.durationFrames}（暫定）`);
  }
  for (const item of plan?.review ?? []) {
    lines.push(`要確認 番号${item.cutNumber} ${brief(item.start)}–${brief(item.end)} Panel${item.draftIds.length} 自動登録しない: ${(item.reviewReasons ?? []).join(" / ")}`);
  }
  for (const item of plan?.held ?? []) {
    const label = item.cutNumber ? `番号${item.cutNumber}` : "番号なし";
    lines.push(`保留 ${label} ${brief(item.start)} ${item.hold}`);
  }
  return lines;
}

function rollbackProjectRegistration(stores, panelIds, cutIds) {
  for (const cutId of cutIds ?? []) stores?.timelineStore?.removeByCutId?.(cutId);
  for (const cutId of cutIds ?? []) stores?.cutStore?.remove?.(cutId);
  for (const panelId of panelIds ?? []) stores?.panelStore?.remove?.(panelId);
}

export function registerProvisionalRanges({
  plan,
  drafts,
  pageCount,
  pdfReady,
  stores,
  projectId,
  readProjectId,
} = {}) {
  if (!projectId) return { ok: false, message: "登録先プロジェクトが確定していません。" };
  if (typeof readProjectId === "function" && readProjectId() !== projectId) {
    return { ok: false, message: "登録先プロジェクトが変わったため、登録しません。" };
  }
  const existingPanels = stores?.panelStore?.listAll?.() ?? [];
  const existingCuts = stores?.cutStore?.listAll?.() ?? [];
  if (existingPanels.length > 0 || existingCuts.length > 0) {
    return { ok: false, message: "既存のPanelまたはCutがあるため、このプロジェクトには登録しません。" };
  }
  const registrable = plan?.registrable ?? [];
  const review = plan?.review ?? [];
  if (registrable.some((item) => item.state !== "registrable" || (item.reviewReasons ?? []).length > 0)) {
    return { ok: false, message: "要確認のCutは自動登録しません。", held: plan?.held ?? [], review };
  }
  if (registrable.length === 0) {
    const message = review.length > 0
      ? `自動登録できるCutがありません。要確認 ${review.length}件は登録していません。`
      : "登録できるCutがありません。";
    return { ok: false, message, held: plan?.held ?? [], review };
  }
  const wanted = new Set(registrable.flatMap((item) => item.draftIds));
  const playback = planPlaybackRegistration({
    playbackCuts: registrable.map((item) => ({
      playbackNumber: item.cutNumber,
      draftIds: item.draftIds,
      durationFrames: item.durationFrames,
      provisional: true,
    })),
    drafts: (drafts ?? []).filter((draft) => wanted.has(draft.id)),
    pageCount,
    pdfReady,
  });
  if (!playback.ok) return { ok: false, message: playback.message, held: plan?.held ?? [], review };
  const committed = commitPlaybackRegistration(playback, stores);
  if (!committed.ok) return { ok: false, message: committed.message, held: plan?.held ?? [], review };
  if (typeof readProjectId === "function" && readProjectId() !== projectId) {
    rollbackProjectRegistration(stores, committed.panelIds, committed.cutIds);
    return { ok: false, message: "登録先プロジェクトが変わったため、登録を取り消しました。" };
  }
  return {
    ok: true,
    message: null,
    projectId,
    panelIds: committed.panelIds,
    cutIds: committed.cutIds,
    registrable,
    review,
    held: plan?.held ?? [],
  };
}
