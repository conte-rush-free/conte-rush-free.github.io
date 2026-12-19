/**
 * Single production permission policy.
 * Web and Tauri debug keep full production access.
 * Tauri Local uses the Rust license_status DTO as the only authority.
 * Production modules must import this file, not Tauri/license internals.
 */

import { productionPermissionsFromLicense } from "./local-license-client.js?v=p15-0";

export const PERMISSION_SOURCE = Object.freeze({
  UNBOUND: "unbound",
  WEB: "web",
  TAURI_DEBUG: "tauri-debug",
  TAURI_LICENSE: "tauri-license",
});

export const APPLICATION_SESSION_MODE = Object.freeze({
  PRODUCTION: "production",
  DEMO: "demo",
});

export const READ_ONLY_PRODUCTION = "READ_ONLY_PRODUCTION";
export const EXPORT_BLOCKED_PRODUCTION = "EXPORT_BLOCKED_PRODUCTION";
export const PERSIST_BLOCKED_PRODUCTION = "PERSIST_BLOCKED_PRODUCTION";
export const PROJECT_ACCESS_BLOCKED_PRODUCTION = "PROJECT_ACCESS_BLOCKED_PRODUCTION";

const WEB_LOCKED_GATE_STATES = new Set([
  "denied",
  "network_error",
  "checking_access",
  "unauthenticated",
  "loading",
  "unconfigured",
  "needs_activation",
]);

const FULL_PERMISSIONS = Object.freeze({
  state: "web_allowed",
  canOpenExisting: true,
  canEdit: true,
  canPersist: true,
  canExport: true,
  needsActivation: false,
  shouldWarn: false,
  messageCode: "web_allowed",
  lastVerifiedAt: null,
  graceRemainingDays: null,
  userId: null,
  access: null,
});

const DEBUG_PERMISSIONS = Object.freeze({
  ...FULL_PERMISSIONS,
  state: "tauri_debug",
  messageCode: "tauri_debug",
});

const LOCKED_WEB_PERMISSIONS = Object.freeze({
  ...FULL_PERMISSIONS,
  state: "web_locked",
  canOpenExisting: false,
  canEdit: false,
  canPersist: false,
  canExport: false,
  messageCode: "web_locked",
});

const DEMO_PERMISSIONS = Object.freeze({
  ...FULL_PERMISSIONS,
  state: "demo_session",
  canOpenExisting: false,
  canEdit: true,
  canPersist: false,
  canExport: true,
  messageCode: "demo_session",
});

let source = PERMISSION_SOURCE.UNBOUND;
let live = { ...FULL_PERMISSIONS };
let sessionCanEdit = true;
let writeBypass = 0;
let fixture = null;
let sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
let webGateLocked = false;

function clonePermissions(value) {
  return {
    state: value?.state ?? "never_activated",
    canOpenExisting: Boolean(value?.canOpenExisting),
    canEdit: Boolean(value?.canEdit),
    canPersist: value?.canPersist == null ? Boolean(value?.canEdit) : Boolean(value.canPersist),
    canExport: Boolean(value?.canExport),
    needsActivation: Boolean(value?.needsActivation),
    shouldWarn: Boolean(value?.shouldWarn),
    messageCode: value?.messageCode ?? "never_activated",
    lastVerifiedAt: value?.lastVerifiedAt ?? null,
    graceRemainingDays:
      typeof value?.graceRemainingDays === "number" ? value.graceRemainingDays : null,
    userId: value?.userId ?? null,
    access: value?.access ?? null,
  };
}

function fullForSource(nextSource) {
  if (nextSource === PERMISSION_SOURCE.TAURI_DEBUG) {
    return { ...DEBUG_PERMISSIONS };
  }
  return { ...FULL_PERMISSIONS };
}

export function resetProductionPermissions() {
  source = PERMISSION_SOURCE.UNBOUND;
  live = { ...FULL_PERMISSIONS };
  sessionCanEdit = true;
  fixture = null;
  sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
  webGateLocked = false;
}

/** Test/research adapter only. Not a demo Gate. */
export function setProductionPermissionFixture(next = null) {
  fixture = next
    ? {
        canEdit: next.canEdit,
        canPersist: next.canPersist,
        canExport: next.canExport,
      }
    : null;
  return permissionSnapshot();
}

export function bindProductionPermissions({
  nextSource = PERMISSION_SOURCE.WEB,
  licenseStatus = null,
} = {}) {
  if (nextSource === PERMISSION_SOURCE.TAURI_LICENSE) {
    sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
    webGateLocked = false;
    source = PERMISSION_SOURCE.TAURI_LICENSE;
    live = clonePermissions(productionPermissionsFromLicense(licenseStatus));
    sessionCanEdit = live.canEdit;
    return permissionSnapshot();
  }
  sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
  webGateLocked = false;
  source = nextSource;
  live = fullForSource(nextSource);
  sessionCanEdit = true;
  return permissionSnapshot();
}

export function applicationSessionMode() {
  return sessionMode;
}

export function isDemoSession() {
  return sessionMode === APPLICATION_SESSION_MODE.DEMO;
}

/** Isolated tab-memory demo. Does not mark Gate allowed/paid/internal. */
export function enterDemoSession() {
  if (source === PERMISSION_SOURCE.TAURI_LICENSE) {
    return permissionSnapshot();
  }
  sessionMode = APPLICATION_SESSION_MODE.DEMO;
  webGateLocked = false;
  return permissionSnapshot();
}

export function exitDemoSession() {
  sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
  return permissionSnapshot();
}

/**
 * Connect Web Gate authState to persist/edit/export without treating demo as allowed.
 * Local License is unchanged.
 */
export function observeWebGateState(authState, { access = null } = {}) {
  if (source === PERMISSION_SOURCE.TAURI_LICENSE || source === PERMISSION_SOURCE.TAURI_DEBUG) {
    return permissionSnapshot();
  }
  const locked =
    WEB_LOCKED_GATE_STATES.has(authState) || (authState === "allowed" && access === "none");
  if (locked) {
    sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
    webGateLocked = true;
    source = PERMISSION_SOURCE.WEB;
    live = {
      ...LOCKED_WEB_PERMISSIONS,
      state: authState || "web_locked",
      messageCode: authState || "web_locked",
      access: access ?? "none",
    };
    sessionCanEdit = false;
    return permissionSnapshot();
  }
  if (authState === "allowed") {
    sessionMode = APPLICATION_SESSION_MODE.PRODUCTION;
    webGateLocked = false;
    source = PERMISSION_SOURCE.WEB;
    live = { ...FULL_PERMISSIONS, access: access ?? live.access };
    sessionCanEdit = true;
  }
  return permissionSnapshot();
}

/**
 * Mid-session license change: update live status/warnings/export,
 * but keep the current session's edit lock until an explicit refresh.
 */
export function observeProductionPermissions(licenseStatus) {
  if (source !== PERMISSION_SOURCE.TAURI_LICENSE) {
    return permissionSnapshot();
  }
  live = clonePermissions(productionPermissionsFromLicense(licenseStatus));
  return permissionSnapshot();
}

/** Next launch / explicit refresh applies the live canEdit lock. */
export function refreshProductionPermissions(licenseStatus) {
  if (source !== PERMISSION_SOURCE.TAURI_LICENSE) {
    return permissionSnapshot();
  }
  live = clonePermissions(productionPermissionsFromLicense(licenseStatus));
  sessionCanEdit = live.canEdit;
  return permissionSnapshot();
}

export function permissionSource() {
  return source;
}

export function permissionSnapshot() {
  const local = source === PERMISSION_SOURCE.TAURI_LICENSE;
  const demo = sessionMode === APPLICATION_SESSION_MODE.DEMO;
  const locked = webGateLocked && source === PERMISSION_SOURCE.WEB && !demo;
  const snapshot = {
    source,
    sessionMode,
    state: demo ? DEMO_PERMISSIONS.state : locked ? live.state : live.state,
    canOpenExisting: demo
      ? false
      : locked
        ? false
        : local
          ? live.canOpenExisting
          : true,
    canEdit: demo ? true : locked ? false : local ? sessionCanEdit : true,
    canPersist: demo ? false : locked ? false : local ? sessionCanEdit : true,
    canExport: demo ? true : locked ? false : local ? live.canExport : true,
    needsActivation: local ? live.needsActivation : false,
    shouldWarn: local ? live.shouldWarn : false,
    messageCode: demo
      ? DEMO_PERMISSIONS.messageCode
      : local
        ? live.messageCode
        : live.messageCode,
    lastVerifiedAt: local ? live.lastVerifiedAt : null,
    graceRemainingDays: local ? live.graceRemainingDays : null,
    userId: local ? live.userId : null,
    access: local ? live.access : live.access ?? null,
    liveCanEdit: demo ? true : locked ? false : local ? live.canEdit : true,
    sessionCanEdit: demo ? true : locked ? false : local ? sessionCanEdit : true,
  };
  if (fixture) {
    if (typeof fixture.canEdit === "boolean") snapshot.canEdit = fixture.canEdit;
    if (typeof fixture.canPersist === "boolean") snapshot.canPersist = fixture.canPersist;
    if (typeof fixture.canExport === "boolean") snapshot.canExport = fixture.canExport;
    if (typeof fixture.canOpenExisting === "boolean") {
      snapshot.canOpenExisting = fixture.canOpenExisting;
    }
  }
  return snapshot;
}

export function canOpenExisting() {
  return permissionSnapshot().canOpenExisting;
}

export function canEdit() {
  return permissionSnapshot().canEdit;
}

export function canExport() {
  return permissionSnapshot().canExport;
}

export function canPersist() {
  return permissionSnapshot().canPersist;
}

export function needsActivation() {
  return permissionSnapshot().needsActivation;
}

export function shouldWarn() {
  return permissionSnapshot().shouldWarn;
}

export function messageCode() {
  return permissionSnapshot().messageCode;
}

export function shouldShowLocalLicenseUi() {
  return source === PERMISSION_SOURCE.TAURI_LICENSE;
}

export function createReadOnlyError() {
  const error = new Error("制作データは閲覧専用です。");
  error.code = READ_ONLY_PRODUCTION;
  return error;
}

export function createExportBlockedError() {
  const error = new Error("書き出しできません。");
  error.code = EXPORT_BLOCKED_PRODUCTION;
  return error;
}

export function createPersistBlockedError() {
  const error = new Error("この利用状態では作業を端末に保存できません。");
  error.code = PERSIST_BLOCKED_PRODUCTION;
  return error;
}

export function createProjectAccessBlockedError() {
  const error = new Error("この利用状態では保存済みプロジェクトにアクセスできません。");
  error.code = PROJECT_ACCESS_BLOCKED_PRODUCTION;
  return error;
}

export function assertCanOpenExisting() {
  if (isDemoSession() || !canOpenExisting()) {
    throw createProjectAccessBlockedError();
  }
}

export function persistBlockedMessage() {
  return createPersistBlockedError().message;
}

export function assertCanEdit() {
  if (!canEdit()) {
    throw createReadOnlyError();
  }
}

export function assertCanExport() {
  if (!canExport()) {
    throw createExportBlockedError();
  }
}

export function assertCanPersist() {
  if (!canPersist()) {
    throw createPersistBlockedError();
  }
}

export function withProductionWriteBypass(fn) {
  writeBypass += 1;
  try {
    return fn();
  } finally {
    writeBypass -= 1;
  }
}

export async function withProductionWriteBypassAsync(fn) {
  writeBypass += 1;
  try {
    return await fn();
  } finally {
    writeBypass -= 1;
  }
}

export function isProductionWriteAllowed() {
  return writeBypass > 0 || canEdit();
}

export function isProductionPersistAllowed() {
  return canPersist();
}

export function guardMutatingMethods(store, methodNames) {
  for (const name of methodNames) {
    const original = store[name];
    if (typeof original !== "function") {
      continue;
    }
    store[name] = (...args) => {
      if (!isProductionWriteAllowed()) {
        throw createReadOnlyError();
      }
      return original.apply(store, args);
    };
  }
  return store;
}

export const PRODUCTION_EDIT_ACTIONS = Object.freeze([
  "pdf-add-or-replace",
  "panel-add",
  "panel-move-resize",
  "panel-delete",
  "cut-add-delete-change",
  "cut-number-change",
  "duration-change",
  "timeline-change",
  "motion-change",
  "drawing-change",
  "undo-redo",
]);

export const PRODUCTION_PERSIST_ACTIONS = Object.freeze([
  "project-create",
  "project-rename",
  "project-duplicate",
  "project-delete",
  "project-import",
  "save",
]);

export const PRODUCTION_EXPORT_ACTIONS = Object.freeze([
  "conterush",
  "mp4",
  "timesheet-pdf",
  "xdts-timesheet-pdf",
  "panel-image",
]);

export const PRODUCTION_OPEN_ACTIONS = Object.freeze([
  "app-start",
  "projects-list",
  "open-project",
  "view-pdf-panel-cut",
  "view-timeline",
  "view-motion",
  "view-rush",
]);
