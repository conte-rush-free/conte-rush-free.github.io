/**
 * EXP-002 page selection. Invalid ranges fail; they are not clamped.
 */

export function integerPages(start, end) {
  const pages = [];
  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }
  return pages;
}

export function parsePageSelection({ mode, start, end, pageCount } = {}) {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { ok: false, message: "pageCount must be an integer >= 1." };
  }
  if (mode === "all") {
    return {
      ok: true,
      mode: "all",
      start: 1,
      end: pageCount,
      pageNumbers: integerPages(1, pageCount),
    };
  }
  if (mode !== "range") {
    return { ok: false, message: "mode must be all or range." };
  }
  const from = Number(start);
  const to = Number(end);
  if (!Number.isInteger(from) || !Number.isInteger(to)) {
    return { ok: false, message: "range start and end must be integers." };
  }
  if (from < 1) {
    return { ok: false, message: "start must be >= 1." };
  }
  if (to > pageCount) {
    return { ok: false, message: `end must be <= ${pageCount}.` };
  }
  if (from > to) {
    return { ok: false, message: "start must be <= end." };
  }
  return {
    ok: true,
    mode: "range",
    start: from,
    end: to,
    pageNumbers: integerPages(from, to),
  };
}
