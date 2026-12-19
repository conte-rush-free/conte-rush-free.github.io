// Dev-only page freshness. The page query string is not a revision.
// A revision is the bytes currently served for the app shell and the
// analysis modules, read with cache: "no-store".

export const DEV_REVISION_PATHS = Object.freeze([
  "/index.html",
  "/css/style.css",
  "/js/app.js",
  "/js/cut-range-registration.js",
  "/js/cut-cancelled-rows.js",
  "/js/cut-range-hypothesis.js",
  "/js/cut-visual-evidence.js",
  "/js/cut-span-strike.js",
  "/js/cut-time-boundary.js",
  "/js/cut-panel-order.js",
  "/js/auto-acquire/detect-page-grid.js",
  "/js/auto-acquire/format.js",
]);

export const DEV_REVISION_RELOAD_KEY = "conte-rush-dev-revision";
export const DEV_REVISION_RETURN_KEY = "conte-rush-dev-return";

export function decideDevProjectReload({
  enabled = false,
  loaded = null,
  latest = null,
  cached = null,
  alreadyReloadedFor = null,
} = {}) {
  if (enabled !== true) return "pick";
  if (typeof latest !== "string" || latest.length === 0) return "pick";
  const diskChanged = typeof loaded === "string" && loaded.length > 0 && loaded !== latest;
  const cacheStale = typeof cached === "string" && cached.length > 0 && cached !== latest;
  if (!diskChanged && !cacheStale) return "pick";
  if (alreadyReloadedFor === latest) return "pick";
  return "reload";
}

export async function applyDevProjectReload({
  decision,
  latest,
  persist,
  remember,
  reload,
} = {}) {
  if (decision !== "reload") return "pick";
  try {
    await persist();
  } catch {
    return "stay";
  }
  remember?.(latest);
  reload?.();
  return "reload";
}

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function readDevRevision(fetchImpl = globalThis.fetch, { cache = "no-store" } = {}) {
  if (typeof fetchImpl !== "function" || !globalThis.crypto?.subtle) return null;
  const parts = [];
  for (const path of DEV_REVISION_PATHS) {
    let response;
    try {
      response = await fetchImpl(path, { cache });
    } catch {
      return null;
    }
    if (!response?.ok || typeof response.arrayBuffer !== "function") return null;
    let bytes;
    try {
      bytes = new Uint8Array(await response.arrayBuffer());
    } catch {
      return null;
    }
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    parts.push(hex(digest));
  }
  return parts.join(".");
}
