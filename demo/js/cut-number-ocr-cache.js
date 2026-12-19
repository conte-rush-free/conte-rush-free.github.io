// Memory-only reuse of cut-number OCR reads.
// Keys are the PDF identity, page, region pixels, content digest, scale, and
// recognition revision. Bitmaps are not stored. Adoption and number estimation
// stay in the existing registration path.

export const CUT_NUMBER_OCR_CACHE_REVISION = 1;
export const CUT_NUMBER_OCR_CACHE_MAX_ENTRIES = 2000;

export function digestRgba(rgba) {
  if (!rgba || rgba.length < 1) return "";
  let hash = 2166136261;
  for (let index = 0; index < rgba.length; index += 1) {
    hash ^= rgba[index];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function regionKey(region) {
  if (!region) return null;
  const x0 = region.x0;
  const y0 = region.y0;
  const x1 = region.x1;
  const y1 = region.y1;
  if (![x0, y0, x1, y1].every(Number.isInteger)) return null;
  if (!(x1 >= x0) || !(y1 >= y0)) return null;
  return `${x0},${y0},${x1},${y1}`;
}

export function cutNumberOcrCacheKey(image, context = {}) {
  const pdfIdentity = String(context.pdfIdentity ?? "");
  if (!pdfIdentity) return null;
  if (!Number.isInteger(image?.pageNumber) || image.pageNumber < 1) return null;
  if (!Number.isInteger(image?.width) || !Number.isInteger(image?.height)) return null;
  if (!(image.width > 0) || !(image.height > 0)) return null;
  const region = regionKey(image.region);
  if (!region) return null;
  const digest = digestRgba(image.rgba);
  if (!digest) return null;
  const scale = context.renderScale;
  if (!Number.isFinite(scale)) return null;
  return [
    CUT_NUMBER_OCR_CACHE_REVISION,
    pdfIdentity,
    image.pageNumber,
    region,
    image.width,
    image.height,
    digest,
    scale,
  ].join("|");
}

function cloneRead(result, image) {
  return {
    pageNumber: image.pageNumber,
    rowNumber: image.rowNumber,
    raw: result.raw,
    confidence: result.confidence,
    integer: result.integer,
    kind: result.kind,
    status: result.status,
  };
}

function isCacheableRead(result) {
  if (!result || typeof result !== "object") return false;
  if (result.kind === "failed") return false;
  if (result.status === "認識失敗" || result.status === "モデルなし") return false;
  return true;
}

export function createCutNumberOcrCache({
  maxEntries = CUT_NUMBER_OCR_CACHE_MAX_ENTRIES,
} = {}) {
  const entries = new Map();
  const inflight = new Map();
  let hits = 0;
  let misses = 0;
  let stores = 0;
  let checkMs = 0;
  let lastFinish = null;

  function trim() {
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      entries.delete(oldest);
    }
  }

  return {
    clear() {
      entries.clear();
      inflight.clear();
      hits = 0;
      misses = 0;
      stores = 0;
      checkMs = 0;
      lastFinish = null;
    },
    size() {
      return entries.size;
    },
    stats() {
      return {
        hits,
        misses,
        stores,
        size: entries.size,
        checkMs,
        lastFinish,
      };
    },
    noteFinish(timing) {
      lastFinish = timing;
    },
    lookup(image, context) {
      const started = performance.now();
      const key = cutNumberOcrCacheKey(image, context);
      checkMs += performance.now() - started;
      if (!key) {
        misses += 1;
        return { hit: false, key: null };
      }
      const stored = entries.get(key);
      if (!stored) {
        misses += 1;
        return { hit: false, key };
      }
      hits += 1;
      entries.delete(key);
      entries.set(key, stored);
      return { hit: true, key, read: cloneRead(stored, image) };
    },
    store(image, context, result) {
      if (!isCacheableRead(result)) return false;
      const key = cutNumberOcrCacheKey(image, context);
      if (!key) return false;
      entries.delete(key);
      entries.set(key, {
        raw: result.raw ?? null,
        confidence: Number.isFinite(result.confidence) ? result.confidence : null,
        integer: result.integer ?? null,
        kind: result.kind,
        status: result.status,
      });
      stores += 1;
      trim();
      return true;
    },
    async share(image, context, run) {
      const key = cutNumberOcrCacheKey(image, context);
      if (!key) return run();
      const existing = entries.get(key);
      if (existing) return cloneRead(existing, image);
      if (inflight.has(key)) return cloneRead(await inflight.get(key), image);
      const pending = Promise.resolve()
        .then(run)
        .finally(() => {
          inflight.delete(key);
        });
      inflight.set(key, pending);
      return cloneRead(await pending, image);
    },
  };
}
