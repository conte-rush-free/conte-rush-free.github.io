/**
 * Demo session identifiers only. Not a Gate. Not paid/internal.
 * Demo work lives in tab memory and must not share persist keys with paid projects.
 */

export const DEMO_SESSION_USER_ID = "demo-session";
export const DEMO_PROJECT_ID_PREFIX = "demo:";

export function isDemoProjectId(projectId) {
  return String(projectId ?? "").startsWith(DEMO_PROJECT_ID_PREFIX);
}

export function isDemoSessionUserId(userId) {
  return userId === DEMO_SESSION_USER_ID;
}

export function isDemoPersistTarget(userId, projectId) {
  return isDemoSessionUserId(userId) || isDemoProjectId(projectId);
}

export function isExcludedDesktopShell(locationLike = {}) {
  const protocol = String(locationLike.protocol ?? "");
  const hostname = String(locationLike.hostname ?? "");
  return protocol === "tauri:" || hostname === "tauri.localhost";
}

/** Web-only explicit demo entry. Local/Tauri never show it. Does not auto-start. */
export function shouldShowWebDemoEntry(locationLike = {}, { hasTauriIpc = false } = {}) {
  if (hasTauriIpc) {
    return false;
  }
  return !isExcludedDesktopShell(locationLike);
}

export function createDemoProjectId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${DEMO_PROJECT_ID_PREFIX}${crypto.randomUUID()}`;
  }
  return `${DEMO_PROJECT_ID_PREFIX}${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}
