export const OPEN_TIMESHEET_WINDOW_COMMAND = "open_timesheet_window";
export const CLOSE_TIMESHEET_WINDOW_COMMAND = "close_timesheet_window";

export const TIMESHEET_LOCAL_WINDOW_FAILED_MESSAGE =
  "タイムシートウィンドウを開けませんでした。";

export function isLocalTimesheetWindowAvailable(globalObj = globalThis) {
  return typeof globalObj?.__TAURI_INTERNALS__?.invoke === "function";
}

export async function openLocalTimesheetWindow({
  invoke = globalThis.__TAURI_INTERNALS__?.invoke,
} = {}) {
  if (typeof invoke !== "function") {
    return { ok: false, status: "failed", error: "no-tauri-ipc" };
  }
  try {
    const result = await invoke(OPEN_TIMESHEET_WINDOW_COMMAND);
    if (result && typeof result === "object") {
      return result;
    }
    return { ok: false, status: "failed", error: "invalid-result" };
  } catch (error) {
    const detail = String(error?.message ?? error ?? "");
    if (/not allowed|denied|Forbidden/i.test(detail)) {
      return { ok: false, status: "failed", error: "invoke_denied" };
    }
    return { ok: false, status: "failed", error: "window_create_failed" };
  }
}

function invokeTimesheetWindowCommand(
  command,
  payload,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return Promise.resolve({ ok: false, status: "failed", error: "no-tauri-ipc" });
  }
  return Promise.resolve(invoke(command, payload))
    .then((result) => {
      if (result && typeof result === "object") {
        return result;
      }
      return { ok: false, status: "failed", error: "invalid-result" };
    })
    .catch((error) => {
      const detail = String(error?.message ?? error ?? "");
      if (/not allowed|denied|Forbidden/i.test(detail)) {
        return { ok: false, status: "failed", error: "invoke_denied" };
      }
      return { ok: false, status: "failed", error: "window_create_failed" };
    });
}

export async function focusLocalTimesheetWindow(options = {}) {
  return invokeTimesheetWindowCommand(
    OPEN_TIMESHEET_WINDOW_COMMAND,
    { create: false },
    options,
  );
}

export async function closeLocalTimesheetWindow(options = {}) {
  return invokeTimesheetWindowCommand(CLOSE_TIMESHEET_WINDOW_COMMAND, undefined, options);
}
