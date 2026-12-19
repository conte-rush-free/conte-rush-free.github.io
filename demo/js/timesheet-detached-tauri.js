import {
  isTimesheetDetachedPayloadSafe,
} from "./timesheet-detached-protocol.js?v=p-exp-2";

export const TIMESHEET_FROM_CHILD_COMMAND = "timesheet_from_child";
export const TIMESHEET_TO_CHILD_COMMAND = "timesheet_to_child";
export const TIMESHEET_FROM_CHILD_EVENT = "conte-rush/timesheet/from-child";
export const TIMESHEET_TO_CHILD_EVENT = "conte-rush/timesheet/to-child";
export const TIMESHEET_WINDOW_CLOSED_EVENT = "conte-rush/timesheet/closed";
export const TIMESHEET_CHILD_CLOSE_REQUESTED_EVENT =
  "conte-rush/timesheet/close-requested";
export const CONFIRM_TIMESHEET_CLOSE_COMMAND = "confirm_timesheet_close";
export const TIMESHEET_MAIN_WINDOW_LABEL = "main";
export const TIMESHEET_CHILD_WINDOW_LABEL = "timesheet";

export function isTimesheetTauriTransportAvailable(globalObj = globalThis) {
  return typeof globalObj?.__TAURI_INTERNALS__?.invoke === "function";
}

export function listenTimesheetTauriEvent(
  event,
  handler,
  {
    invoke = globalThis.__TAURI_INTERNALS__?.invoke,
    transformCallback = globalThis.__TAURI_INTERNALS__?.transformCallback,
    target = { kind: "Any" },
  } = {},
) {
  if (typeof invoke !== "function" || typeof transformCallback !== "function") {
    return Promise.resolve(() => {});
  }
  const callbackId = transformCallback((eventData) => {
    handler(eventData?.payload ?? eventData);
  });
  return Promise.resolve(
    invoke("plugin:event|listen", {
      event,
      target,
      handler: callbackId,
    }),
  ).then((eventId) => {
    return () => {
      globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__?.unregisterListener?.(
        event,
        eventId,
      );
      return invoke("plugin:event|unlisten", { event, eventId });
    };
  });
}

export async function sendTimesheetTauriEnvelope(
  command,
  envelope,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return { ok: false, error: "no-tauri-ipc" };
  }
  if (!isTimesheetDetachedPayloadSafe(envelope)) {
    return { ok: false, error: "unsafe-payload" };
  }
  try {
    const result = await invoke(command, { envelope });
    if (result && typeof result === "object") {
      return result;
    }
    return { ok: false, error: "invalid-result" };
  } catch {
    return { ok: false, error: "relay_failed" };
  }
}
