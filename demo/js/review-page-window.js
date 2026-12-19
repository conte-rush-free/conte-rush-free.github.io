/**
 * Dev-only page window for one continuous cut-start range.
 * The following page is a reference for an open end. The previous page, when the
 * range does not begin at page 1, is a reference for a cut that is still open.
 * Full-document mode stays available.
 */

export const RANGE_REVIEW_START_PAGES = 20;

export function reviewAcquireWindow({
  pageCount,
  limited = false,
  startPage = 1,
  endPage = RANGE_REVIEW_START_PAGES,
} = {}) {
  const count = Number(pageCount);
  if (!Number.isInteger(count) || count < 1) {
    return { ok: false, message: "pageCount must be an integer >= 1." };
  }
  if (!limited) {
    return {
      ok: true,
      limited: false,
      selection: { mode: "all", pageCount: count },
      ocrPageMin: 1,
      ocrPageMax: count,
      researchPageMin: 1,
      researchPageMax: count,
      startPageMin: null,
      startPageMax: null,
    };
  }
  const start = Number(startPage);
  const end = Number(endPage);
  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    return { ok: false, message: "検証範囲は整数で指定してください。" };
  }
  if (start < 1) return { ok: false, message: "検証範囲の開始は1以上にしてください。" };
  if (start > end) return { ok: false, message: "検証範囲の開始は終了以下にしてください。" };
  if (start > count) return { ok: false, message: "検証範囲の開始がPDFのページ数を超えています。" };
  const lastStart = Math.min(end, count);
  const researchPageMin = start > 1 ? start - 1 : 1;
  const researchPageMax = Math.min(count, lastStart + 1);
  return {
    ok: true,
    limited: true,
    selection: { mode: "range", start, end: researchPageMax, pageCount: count },
    ocrPageMin: start,
    ocrPageMax: lastStart,
    researchPageMin,
    researchPageMax,
    startPageMin: start,
    startPageMax: lastStart,
  };
}

export function acceptCutNumberPage(pageNumber, ocrPageMax, ocrPageMin = 1) {
  return Number.isInteger(pageNumber)
    && pageNumber >= ocrPageMin
    && pageNumber <= ocrPageMax;
}
