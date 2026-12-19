// Research-only order link between table rows and provisional frames.
// Membership follows page order. Rectangle size is not a membership condition.

import { sourceDraftIdOf } from "./panel-store.js";

function serialOf(id) {
  const match = String(id ?? "").match(/^draft-(\d+)$/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function copyRect(draft) {
  return {
    x: draft?.x ?? null,
    y: draft?.y ?? null,
    width: draft?.width ?? null,
    height: draft?.height ?? null,
  };
}

export function listDraftPages(drafts) {
  const pages = new Map();
  for (const draft of drafts ?? []) {
    if (!Number.isInteger(draft?.pageNumber) || !draft?.id) continue;
    const list = pages.get(draft.pageNumber) ?? [];
    list.push(draft);
    pages.set(draft.pageNumber, list);
  }
  return [...pages.keys()].sort((left, right) => left - right).map((pageNumber) => {
    const ordered = pages.get(pageNumber).slice().sort((left, right) => {
      const y = (left.y ?? 0) - (right.y ?? 0);
      if (y !== 0) return y;
      const x = (left.x ?? 0) - (right.x ?? 0);
      if (x !== 0) return x;
      return serialOf(left.id) - serialOf(right.id);
    });
    const orderStable = ordered.every((draft, index) => index === 0 || draft.y !== ordered[index - 1].y);
    return {
      pageNumber,
      orderStable,
      drafts: ordered.map((draft, index) => ({
        pageOrder: index + 1,
        draftId: draft.id,
        sourceDraftId: sourceDraftIdOf(draft.id),
        rect: copyRect(draft),
        source: draft.source ?? null,
      })),
    };
  });
}

export function alignPageOrders({ rows, drafts } = {}) {
  const draftPages = listDraftPages(drafts);
  const rowPages = new Map();
  for (const row of rows ?? []) {
    if (!Number.isInteger(row?.pageNumber) || !Number.isInteger(row?.rowNumber)) continue;
    const list = rowPages.get(row.pageNumber) ?? [];
    list.push(row);
    rowPages.set(row.pageNumber, list);
  }
  const pageNumbers = [...new Set([
    ...draftPages.map((page) => page.pageNumber),
    ...rowPages.keys(),
  ])].sort((left, right) => left - right);
  return pageNumbers.map((pageNumber) => {
    const draftPage = draftPages.find((page) => page.pageNumber === pageNumber)
      ?? { orderStable: true, drafts: [] };
    const pageRows = (rowPages.get(pageNumber) ?? [])
      .slice()
      .sort((left, right) => left.rowNumber - right.rowNumber);
    const base = {
      pageNumber,
      rowCount: pageRows.length,
      draftCount: draftPage.drafts.length,
      orderStable: draftPage.orderStable,
      drafts: draftPage.drafts,
    };
    if (!draftPage.orderStable) {
      return {
        ...base,
        aligned: false,
        pairs: [],
        note: null,
        reason: "同じ高さの仮Frameがあり、ページ内順が一つに決まらない",
      };
    }
    if (pageRows.length !== draftPage.drafts.length) {
      return {
        ...base,
        aligned: false,
        pairs: [],
        note: null,
        reason: `行数${pageRows.length}と仮Frame数${draftPage.drafts.length}が一致しない`,
      };
    }
    const pairs = pageRows.map((row, index) => {
      const draft = draftPage.drafts[index];
      return {
        pageNumber,
        rowNumber: row.rowNumber,
        pageOrder: draft.pageOrder,
        draftId: draft.draftId,
        sourceDraftId: draft.sourceDraftId,
        rect: { ...draft.rect },
      };
    });
    const offset = pairs.some((pair) => pair.rowNumber !== pair.pageOrder);
    return {
      ...base,
      aligned: true,
      pairs,
      note: offset ? "行番号とページ内順の番号は一致しないが、並びの位置では対応する" : null,
      reason: null,
    };
  });
}

function rowsByPage(rows) {
  const map = new Map();
  for (const row of rows ?? []) {
    if (!Number.isInteger(row?.pageNumber) || !Number.isInteger(row?.rowNumber)) continue;
    const list = map.get(row.pageNumber) ?? [];
    if (!list.includes(row.rowNumber)) list.push(row.rowNumber);
    map.set(row.pageNumber, list);
  }
  return [...map.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([pageNumber, rowNumbers]) => ({ pageNumber, rowNumbers }));
}

function segmentFor(pageNumber, rowNumbers, alignment) {
  const page = alignment.find((item) => item.pageNumber === pageNumber);
  if (!page?.aligned) {
    return {
      pageNumber,
      rowNumbers: [...rowNumbers],
      draftIds: [],
      sourceDraftIds: [],
      pageOrders: [],
      state: "held",
      reason: page?.reason ?? "このページの行と仮Frameの対応がない",
    };
  }
  const pairs = rowNumbers.map((rowNumber) => page.pairs.find((pair) => pair.rowNumber === rowNumber));
  if (pairs.some((pair) => !pair)) {
    return {
      pageNumber,
      rowNumbers: [...rowNumbers],
      draftIds: [],
      sourceDraftIds: [],
      pageOrders: [],
      state: "held",
      reason: "範囲内の行がページの行順に見つからない",
    };
  }
  return {
    pageNumber,
    rowNumbers: [...rowNumbers],
    draftIds: pairs.map((pair) => pair.draftId),
    sourceDraftIds: pairs.map((pair) => pair.sourceDraftId),
    pageOrders: pairs.map((pair) => pair.pageOrder),
    state: "ordered",
    reason: null,
  };
}

function hasOrderGap(links) {
  const byPage = new Map();
  for (const link of links) {
    const orders = byPage.get(link.pageNumber) ?? [];
    orders.push(link.pageOrder);
    byPage.set(link.pageNumber, orders);
  }
  for (const orders of byPage.values()) {
    const sorted = [...orders].sort((left, right) => left - right);
    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index] !== sorted[index - 1] + 1) return true;
    }
  }
  return false;
}

function linksFrom(segments) {
  const links = [];
  for (const segment of segments) {
    if (segment.state !== "ordered") continue;
    segment.draftIds.forEach((draftId, index) => {
      links.push({
        pageNumber: segment.pageNumber,
        pageOrder: segment.pageOrders[index],
        draftId,
        sourceDraftId: segment.sourceDraftIds[index],
      });
    });
  }
  return links;
}

export function orderCutDrafts({ spans, rows, drafts } = {}) {
  const pages = alignPageOrders({ rows, drafts });
  const spannedPages = new Set();
  const linked = (spans ?? []).map((span) => {
    const supportedSegments = rowsByPage(span.supportedRows)
      .map((group) => segmentFor(group.pageNumber, group.rowNumbers, pages));
    const untilNextSegments = rowsByPage(span.gptRows)
      .map((group) => segmentFor(group.pageNumber, group.rowNumbers, pages));
    for (const segment of untilNextSegments) spannedPages.add(segment.pageNumber);
    const draftLinks = linksFrom(supportedSegments);
    const untilNextLinks = linksFrom(untilNextSegments);
    const supportedIds = new Set(draftLinks.map((link) => link.draftId));
    const unconfirmedLinks = untilNextLinks.filter((link) => !supportedIds.has(link.draftId));
    const reasons = [];
    if (span.supportedEndState !== "closed-by-next-start") {
      reasons.push(...(span.endReasons ?? []));
      reasons.push("終了が次の開始で閉じていない");
    }
    if (span.gptAgrees === false) {
      reasons.push("次の開始までの行範囲と、空白のCUT欄で支えた範囲が一致しない");
    }
    if ([...supportedSegments, ...untilNextSegments].some((segment) => segment.state !== "ordered")) {
      reasons.push("行数と仮Frame数が一致しないページを含む");
    }
    if (unconfirmedLinks.length > 0 || hasOrderGap(draftLinks)) {
      reasons.push("開始から次の開始までの間に、並びへ入れない仮Frameがある");
    }
    const unique = [...new Set(reasons.filter(Boolean))];
    return {
      spanId: span.id ?? null,
      start: span.start ?? null,
      supportedEnd: span.supportedEnd ?? null,
      supportedEndState: span.supportedEndState ?? null,
      gptEnd: span.gptEnd ?? null,
      linkState: unique.length === 0 ? "ordered" : "held",
      reasons: unique,
      supportedSegments,
      untilNextSegments,
      draftLinks,
      unconfirmedLinks,
    };
  });
  const excludedPages = pages
    .filter((page) => !spannedPages.has(page.pageNumber) && (page.rowCount > 0 || page.draftCount > 0))
    .map((page) => ({
      pageNumber: page.pageNumber,
      rowCount: page.rowCount,
      draftCount: page.draftCount,
      reason: "開始候補がないため、行番号の対応では本編Cutに登録しない",
    }));
  return { pages, spans: linked, excludedPages };
}

export function assessExistingRegistration(orderResult) {
  return {
    canPassExistingGate: false,
    reason: "順序の対応は番号と尺を持たない。複数の仮Frameと未確定の終了は、既存の登録条件では1Cutにできない。",
    spans: (orderResult?.spans ?? []).map((span) => ({
      spanId: span.spanId,
      draftCount: span.draftLinks.length,
      pass: false,
      reasons: [
        span.linkState === "ordered" ? null : "対応が保留",
        span.draftLinks.length === 1 ? null : "既存の登録条件は1Cutにつき仮Frame1件",
        "番号と尺はこの対応に含まれない",
      ].filter(Boolean),
    })),
  };
}
