/**
 * 150.249 timing only. Does not change detection, OCR, BANK, T5, or 189.
 * Events never store pixels or ImageData.
 */

export const RASTER_PERF_249_GLOBAL = "__CONTE_RUSH_RASTER_249";
export const RASTER_PERF_249_MAX_EVENTS = 2500;

function nowMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function wallMs() {
  return Date.now();
}

export function getRasterPerf249() {
  try {
    return globalThis[RASTER_PERF_249_GLOBAL] ?? null;
  } catch {
    return null;
  }
}

export function resetRasterPerf249(extra = {}) {
  const log = {
    task: "150.249",
    startedAt: wallMs(),
    events: [],
    dropped: 0,
    ...extra,
  };
  try {
    globalThis[RASTER_PERF_249_GLOBAL] = log;
  } catch {
    /* ignore */
  }
  return log;
}

export function noteRasterPerf249(event = {}) {
  const log = getRasterPerf249();
  if (!log || !Array.isArray(log.events)) return null;
  if (log.events.length >= RASTER_PERF_249_MAX_EVENTS) {
    log.dropped += 1;
    return log;
  }
  log.events.push({
    t: wallMs(),
    elapsedMs: wallMs() - log.startedAt,
    perfMs: nowMs(),
    kind: event.kind ?? "page-render",
    pageNumber: event.pageNumber ?? null,
    purpose: event.purpose ?? null,
    scale: event.scale ?? null,
    ms: Number.isFinite(event.ms) ? Math.round(event.ms) : null,
    cache: event.cache ?? "n/a",
    width: event.width ?? null,
    height: event.height ?? null,
    n: event.n ?? null,
    extra: event.extra ?? null,
    phase: event.phase ?? null,
  });
  return log;
}

export function summarizeRasterPerf249(log = getRasterPerf249()) {
  const events = log?.events ?? [];
  const renders = events.filter((row) => row.kind === "page-render");
  const byPurpose = {};
  const byPage = {};
  for (const row of renders) {
    const purpose = row.purpose ?? "unknown";
    const bucket = byPurpose[purpose] ?? { n: 0, ms: 0 };
    bucket.n += 1;
    bucket.ms += Number(row.ms) || 0;
    byPurpose[purpose] = bucket;
    if (Number.isInteger(row.pageNumber)) {
      const page = byPage[row.pageNumber] ?? { n: 0, ms: 0, purposes: [] };
      page.n += 1;
      page.ms += Number(row.ms) || 0;
      page.purposes.push(purpose);
      byPage[row.pageNumber] = page;
    }
  }
  const duplicatePages = Object.entries(byPage)
    .filter(([, value]) => value.n > 1)
    .map(([pageNumber, value]) => ({ pageNumber: Number(pageNumber), ...value }));
  const ocr = events.filter((row) => row.kind === "ocr");
  const register = events.filter((row) => String(row.kind).startsWith("register"));
  return {
    eventN: events.length,
    dropped: log?.dropped ?? 0,
    renderN: renders.length,
    renderMs: renders.reduce((sum, row) => sum + (Number(row.ms) || 0), 0),
    byPurpose,
    duplicatePageN: duplicatePages.length,
    maxRendersOnOnePage: duplicatePages.reduce((max, row) => Math.max(max, row.n), renders.length ? 1 : 0),
    ocr,
    register,
    firstRenderMs: renders[0]?.ms ?? null,
    lastRenderMs: renders.at(-1)?.ms ?? null,
  };
}
