import { isLocalTimesheetWindowAvailable } from "./timesheet-detached-local.js?v=ts-th-7";
import { normalizeTimesheetExportFormat } from "./timesheet-export.js?v=p-integrity-1";

export const SAVE_TIMESHEET_EXPORT_COMMAND = "save_timesheet_export";

export const TIMESHEET_EXPORT_SAVE_STATUS = {
  DOWNLOADED: "downloaded",
  SAVED: "saved",
  CANCELLED: "cancelled",
  FAILED: "failed",
};

const CHUNK = 0x8000;

export function uint8ToBase64(bytes) {
  const source = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  let binary = "";
  for (let offset = 0; offset < source.length; offset += CHUNK) {
    binary += String.fromCharCode(...source.subarray(offset, offset + CHUNK));
  }
  return btoa(binary);
}

export async function blobToTimesheetExportBytes(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    throw new Error("export-bytes-missing");
  }
  return uint8ToBase64(new Uint8Array(await blob.arrayBuffer()));
}

export function buildTimesheetExportSavePayload(files, format) {
  return {
    files: (files ?? []).map((file) => ({
      fileName: String(file?.fileName ?? ""),
      bytes: String(file?.bytes ?? ""),
    })),
    format: normalizeTimesheetExportFormat(format),
  };
}

export function timesheetExportSaveMessage(result) {
  const status = String(result?.status ?? "");
  if (status === TIMESHEET_EXPORT_SAVE_STATUS.DOWNLOADED) {
    return "";
  }
  if (status === TIMESHEET_EXPORT_SAVE_STATUS.CANCELLED) {
    return "書き出しをキャンセルしました。";
  }
  if (status === TIMESHEET_EXPORT_SAVE_STATUS.SAVED) {
    const fileName = String(result?.fileName ?? "").trim();
    return fileName ? `書き出しました: ${fileName}` : "書き出しました。";
  }
  const detail = String(result?.message ?? "").trim();
  return detail
    ? `タイムシートを保存できませんでした。${detail}`
    : "タイムシートを保存できませんでした。";
}

function normalizeSaveResult(result) {
  if (result && typeof result === "object") {
    const status = String(result.status ?? "");
    if (status === TIMESHEET_EXPORT_SAVE_STATUS.CANCELLED) {
      return {
        status: TIMESHEET_EXPORT_SAVE_STATUS.CANCELLED,
        fileName: "",
        message: result.message ?? "",
      };
    }
    if (status === TIMESHEET_EXPORT_SAVE_STATUS.SAVED && result.ok !== false) {
      return {
        status: TIMESHEET_EXPORT_SAVE_STATUS.SAVED,
        fileName: String(result.fileName ?? ""),
        message: result.message ?? "",
      };
    }
    if (status === TIMESHEET_EXPORT_SAVE_STATUS.FAILED || result.ok === false) {
      return {
        status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
        fileName: "",
        message: String(result.message ?? ""),
      };
    }
  }
  return {
    status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
    fileName: "",
    message: "invalid-result",
  };
}

export async function saveTimesheetExportFiles(
  files,
  {
    format,
    invoke = globalThis.__TAURI_INTERNALS__?.invoke,
  } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: "no-tauri-ipc",
    };
  }
  const payloadFiles = [];
  try {
    for (const file of files ?? []) {
      payloadFiles.push({
        fileName: String(file?.fileName ?? ""),
        bytes: await blobToTimesheetExportBytes(file?.blob),
      });
    }
  } catch (error) {
    return {
      status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
  try {
    const result = await invoke(SAVE_TIMESHEET_EXPORT_COMMAND, {
      payload: buildTimesheetExportSavePayload(payloadFiles, format),
    });
    return normalizeSaveResult(result);
  } catch (error) {
    const detail = String(error?.message ?? error ?? "");
    if (/not allowed|denied|Forbidden/i.test(detail)) {
      return {
        status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
        fileName: "",
        message: "invoke_denied",
      };
    }
    return {
      status: TIMESHEET_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: detail,
    };
  }
}

export async function deliverTimesheetExportFiles(
  files,
  {
    format,
    downloadBlob,
    invoke = globalThis.__TAURI_INTERNALS__?.invoke,
    isLocal = isLocalTimesheetWindowAvailable(),
    pause = (ms) =>
      new Promise((resolve) => {
        globalThis.setTimeout(resolve, ms);
      }),
  } = {},
) {
  const list = Array.isArray(files) ? files : [];
  if (!isLocal) {
    for (let index = 0; index < list.length; index += 1) {
      downloadBlob?.(list[index].blob, list[index].fileName);
      if (index < list.length - 1) {
        await pause(80);
      }
    }
    return {
      status: TIMESHEET_EXPORT_SAVE_STATUS.DOWNLOADED,
      fileName: String(list[0]?.fileName ?? ""),
    };
  }
  return saveTimesheetExportFiles(list, { format, invoke });
}
