export const TIMESHEET_DETACHED_PROTOCOL = 1;
export const TIMESHEET_DETACHED_WINDOW_NAME = "conte-rush-timesheet";

export const TIMESHEET_DETACHED_MESSAGE = {
  CHILD_READY: "timesheet-child-ready",
  INIT: "timesheet-init",
  COMMAND: "timesheet-command",
  RESULT: "timesheet-result",
  SNAPSHOT: "timesheet-snapshot",
  INVALIDATED: "timesheet-invalidated",
  CHILD_CLOSING: "timesheet-child-closing",
  PREPARE: "timesheet-prepare",
  PREPARED: "timesheet-prepared",
  TRANSIENT_INK: "timesheet-transient-ink",
};

export const TIMESHEET_DETACHED_ORPHAN_MESSAGE =
  "Conte Rush本体との接続が切れました。";

export const TIMESHEET_DETACHED_BLOCKED_MESSAGE =
  "ポップアップを許可してください。";

const MESSAGE_TYPES = new Set(Object.values(TIMESHEET_DETACHED_MESSAGE));

export function createDetachedSessionNonce(now = Date.now, random = Math.random) {
  return `td:${Number(now())}:${random().toString(36).slice(2, 10)}`;
}

export function createDetachedRequestId(now = Date.now, random = Math.random) {
  return `tr:${Number(now())}:${random().toString(36).slice(2, 10)}`;
}

export function timesheetDetachedChildUrl(baseHref = globalThis.location?.href) {
  if (!baseHref) {
    return "timesheet.html";
  }
  return new URL("timesheet.html", baseHref).href;
}

export function isWebTimesheetDetachAvailable(
  globalObj = globalThis,
) {
  return !globalObj?.__TAURI_INTERNALS__;
}

export function isTimesheetDetachedSameOrigin(event, origin) {
  return Boolean(event) && event.origin === origin;
}

export function parseTimesheetDetachedMessage(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }
  if (Number(data.v) !== TIMESHEET_DETACHED_PROTOCOL) {
    return null;
  }
  if (!MESSAGE_TYPES.has(data.type)) {
    return null;
  }
  return data;
}

export function isTimesheetTransientInkMessage(message, nonce) {
  return (
    Boolean(message) &&
    message.type === TIMESHEET_DETACHED_MESSAGE.TRANSIENT_INK &&
    Boolean(nonce) &&
    message.detachedSessionNonce === nonce
  );
}

function hasNoBinary(value) {
  if (value == null || typeof value !== "object") {
    return true;
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    return false;
  }
  if (typeof HTMLCanvasElement !== "undefined" && value instanceof HTMLCanvasElement) {
    return false;
  }
  return true;
}

export function isTimesheetDetachedPayloadSafe(value) {
  try {
    if (!hasNoBinary(value)) {
      return false;
    }
    structuredClone(value);
    return true;
  } catch {
    return false;
  }
}

export function buildTimesheetDetachedMessage(type, extra = {}) {
  return {
    v: TIMESHEET_DETACHED_PROTOCOL,
    type,
    ...extra,
  };
}

export function resolveTimesheetDetachedCommand(
  message,
  { connected, nonce, dispatch, getSnapshot } = {},
) {
  if (!connected || !nonce || !message || message.detachedSessionNonce !== nonce) {
    return { ignore: true };
  }
  if (message.type !== TIMESHEET_DETACHED_MESSAGE.COMMAND) {
    return { ignore: true };
  }
  if (!message.requestId || !message.command || typeof message.command !== "object") {
    return { ignore: true };
  }
  const result = dispatch?.(message.command) ?? {
    ok: false,
    reason: "invalid",
    snapshot: getSnapshot?.() ?? null,
  };
  return {
    ignore: false,
    resultExtra: {
      detachedSessionNonce: nonce,
      requestId: message.requestId,
      ok: Boolean(result.ok),
      reason: result.reason ?? null,
      snapshot: result.snapshot ?? getSnapshot?.() ?? null,
    },
  };
}

export function postTimesheetDetachedMessage(target, origin, message) {
  if (!target?.postMessage || !origin || origin === "*") {
    return false;
  }
  if (!isTimesheetDetachedPayloadSafe(message)) {
    return false;
  }
  target.postMessage(message, origin);
  return true;
}
