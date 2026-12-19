export const DEV_BYPASS_USER_ID = "dev-local-user";

export const DEV_GATE_SOURCE = Object.freeze({
  WEB_LOCALHOST: "web-localhost",
  TAURI_DEBUG: "tauri-debug",
  TAURI_LICENSE: "tauri-license",
});

export const TAURI_DEV_GATE_KIND = "tauri-debug";
export const TAURI_DEV_GATE_SOURCE = "tauri-command";

/* @web-production:false isLocalDevHost */
/* @web-dev:start */
export function isLocalDevHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/* @web-dev:end */

export function isAutoAcquireHost(locationLike = {}) {
  try {
    if (globalThis.__CONTE_RUSH_WEB_DEMO === true) {
      return false;
    }
  } catch {
    /* demo flag is optional */
  }
  return (
    isLocalDevHost(locationLike.hostname) &&
    locationLike.protocol !== "tauri:"
  );
}

export function isPublicWebHost(hostname) {
  const host = String(hostname ?? "");
  return host.endsWith(".github.io");
}

/**
 * Temporary Phase 1 desktop gate.
 * Replace this with a Local license check. Do not reuse hostname.
 * Production GitHub Pages must never accept this path.
 */
export function canAcceptTauriDevGate({ hostname, protocol } = {}) {
  if (isPublicWebHost(hostname)) {
    return false;
  }
  if (protocol === "https:" && hostname !== "tauri.localhost") {
    return false;
  }
  return true;
}

export function isTrustedTauriDevGate(status, locationLike = {}) {
  if (!canAcceptTauriDevGate(locationLike)) {
    return false;
  }
  return (
    status?.allowed === true &&
    status?.kind === TAURI_DEV_GATE_KIND &&
    status?.source === TAURI_DEV_GATE_SOURCE
  );
}

export async function probeTauriDevGate(
  invokeImpl,
  locationLike = {},
) {
  try {
    const invoke =
      invokeImpl ??
      (typeof globalThis !== "undefined"
        ? globalThis.__TAURI_INTERNALS__?.invoke
        : undefined);
    if (typeof invoke !== "function") {
      return { allowed: false, reason: "no-tauri-ipc" };
    }
    const status = await invoke("local_dev_gate_status");
    if (!isTrustedTauriDevGate(status, locationLike)) {
      return { allowed: false, reason: "untrusted-status", status };
    }
    return status;
  } catch {
    return { allowed: false, reason: "invoke-failed" };
  }
}

export function hasTauriIpc(invokeImpl) {
  const invoke =
    invokeImpl ??
    (typeof globalThis !== "undefined"
      ? globalThis.__TAURI_INTERNALS__?.invoke
      : undefined);
  return typeof invoke === "function";
}

/**
 * Probe the Rust license gate. JS does not verify signatures.
 * GitHub Pages must never take this path even if invoke is spoofed.
 */
export async function probeLocalLicense(invokeImpl, locationLike = {}) {
  if (isPublicWebHost(locationLike.hostname)) {
    return { ok: false, reason: "public-web" };
  }
  const invoke =
    invokeImpl ??
    (typeof globalThis !== "undefined"
      ? globalThis.__TAURI_INTERNALS__?.invoke
      : undefined);
  if (typeof invoke !== "function") {
    return { ok: false, reason: "no-tauri-ipc" };
  }
  try {
    const status = await invoke("license_status");
    if (!status || typeof status !== "object") {
      return { ok: false, reason: "invalid-status" };
    }
    return { ok: true, status };
  } catch {
    return { ok: false, reason: "invoke-failed" };
  }
}

export function shouldUseWebLocalhostBypass({ hostname, search } = {}, invokeImpl) {
  if (hasTauriIpc(invokeImpl)) {
    return false;
  }
  return isLocalDevBypassEnabled({ hostname, search });
}

export function readCachedDevGate(runtime) {
  const source = runtime?.source;
  return (
    runtime?.devGate === true &&
    (source === DEV_GATE_SOURCE.WEB_LOCALHOST ||
      source === DEV_GATE_SOURCE.TAURI_DEBUG)
  );
}

/* @web-production:false isTemporaryDevGateEnabled */
/* @web-dev:start */
export function isTemporaryDevGateEnabled({
  hostname,
  search,
  runtime,
} = {}) {
  if (readCachedDevGate(runtime)) {
    return true;
  }
  return isLocalDevBypassEnabled({ hostname, search });
}

/* @web-dev:end */

export function hasDevBypassQuery(search) {
  const raw = String(search ?? "");
  const query = raw.startsWith("?") ? raw.slice(1) : raw;
  return new URLSearchParams(query).get("devBypass") === "1";
}

export function isLocalDevBypassEnabled({ hostname, search } = {}) {
  return isLocalDevHost(hostname) && hasDevBypassQuery(search);
}

export function parseDevScaleCutCount(search) {
  const raw = String(search ?? "");
  const query = raw.startsWith("?") ? raw.slice(1) : raw;
  const value = Number(new URLSearchParams(query).get("devScale"));
  if (value === 100 || value === 500 || value === 1000) {
    return value;
  }
  return 0;
}

export function isSilentAuthRecheck({
  event,
  appInitialized,
  authState,
  initializedUserId,
  sessionUserId,
} = {}) {
  if (!appInitialized || !sessionUserId) {
    return false;
  }
  if (event === "TOKEN_REFRESHED") {
    return true;
  }
  if (event !== "SIGNED_IN") {
    return false;
  }
  return authState === "allowed" && initializedUserId === sessionUserId;
}

export function shouldClearIndexedDbDraft() {
  return false;
}

export function shouldClearIndexedDbForLicenseState(_state) {
  return false;
}

export function hasLocalLicenseModeQuery(search) {
  const raw = String(search ?? "");
  const query = raw.startsWith("?") ? raw.slice(1) : raw;
  return new URLSearchParams(query).get("localLicense") === "1";
}

export function shouldUseLocalLicenseMode({ hostname, search } = {}, invokeImpl) {
  if (isPublicWebHost(hostname)) {
    return false;
  }
  if (!hasLocalLicenseModeQuery(search)) {
    return false;
  }
  return hasTauriIpc(invokeImpl);
}

export function shouldShowLocalLicenseDebugUi(
  { hostname, search, protocol } = {},
  tauriGate = null,
  invokeImpl,
) {
  if (!shouldUseLocalLicenseMode({ hostname, search }, invokeImpl)) {
    return false;
  }
  return isTrustedTauriDevGate(tauriGate, { hostname, search, protocol });
}
