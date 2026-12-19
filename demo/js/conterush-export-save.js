import { isLocalTimesheetWindowAvailable } from "./timesheet-detached-local.js?v=p-as-m31";

export const SAVE_CONTERUSH_EXPORT_COMMAND = "save_conterush_export";
export const CONTERUSH_EXPORT_CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_CONTERUSH_EXPORT_BYTES = 512 * 1024 * 1024;

export const CONTERUSH_EXPORT_SAVE_STATUS = {
  DOWNLOADED: "downloaded",
  SAVED: "saved",
  CANCELLED: "cancelled",
  FAILED: "failed",
};

const BINARY_CHUNK = 0x8000;

export function uint8ToBase64(bytes) {
  const source = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  let binary = "";
  for (let offset = 0; offset < source.length; offset += BINARY_CHUNK) {
    binary += String.fromCharCode(...source.subarray(offset, offset + BINARY_CHUNK));
  }
  return btoa(binary);
}

export async function blobToConterushExportBytes(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    throw new Error("export-bytes-missing");
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export function buildConterushExportBeginPayload(fileName, totalBytes) {
  return {
    op: "begin",
    fileName: String(fileName ?? ""),
    totalBytes: Number(totalBytes) || 0,
  };
}

export function buildConterushExportAppendPayload(sessionId, index, chunk) {
  return {
    op: "append",
    sessionId: String(sessionId ?? ""),
    index: Number(index) || 0,
    chunkBase64: uint8ToBase64(chunk),
  };
}

export function buildConterushExportFinishPayload(sessionId) {
  return { op: "finish", sessionId: String(sessionId ?? "") };
}

export function buildConterushExportAbortPayload(sessionId) {
  return { op: "abort", sessionId: String(sessionId ?? "") };
}

export function conterushExportSaveMessage(result) {
  const status = String(result?.status ?? "");
  if (status === CONTERUSH_EXPORT_SAVE_STATUS.DOWNLOADED) {
    return "プロジェクトを書き出しました";
  }
  if (status === CONTERUSH_EXPORT_SAVE_STATUS.CANCELLED) {
    return "書き出しをキャンセルしました。";
  }
  if (status === CONTERUSH_EXPORT_SAVE_STATUS.SAVED) {
    return "プロジェクトを書き出しました";
  }
  const detail = String(result?.message ?? "").trim();
  return detail
    ? `プロジェクトを書き出せませんでした。${detail}`
    : "プロジェクトを書き出せませんでした。";
}

function normalizeSaveResult(result) {
  if (result && typeof result === "object") {
    const status = String(result.status ?? "");
    if (status === CONTERUSH_EXPORT_SAVE_STATUS.CANCELLED) {
      return {
        status: CONTERUSH_EXPORT_SAVE_STATUS.CANCELLED,
        fileName: "",
        message: result.message ?? "",
      };
    }
    if (status === CONTERUSH_EXPORT_SAVE_STATUS.SAVED && result.ok !== false) {
      return {
        status: CONTERUSH_EXPORT_SAVE_STATUS.SAVED,
        fileName: String(result.fileName ?? ""),
        message: result.message ?? "",
      };
    }
    if (status === CONTERUSH_EXPORT_SAVE_STATUS.FAILED || result.ok === false) {
      return {
        status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
        fileName: "",
        message: String(result.message ?? ""),
      };
    }
  }
  return {
    status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
    fileName: "",
    message: "invalid-result",
  };
}

function invokeErrorResult(error) {
  const detail = String(error?.message ?? error ?? "");
  if (/not allowed|denied|Forbidden/i.test(detail)) {
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: "invoke_denied",
    };
  }
  return {
    status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
    fileName: "",
    message: detail,
  };
}

async function invokeSave(invoke, payload) {
  return invoke(SAVE_CONTERUSH_EXPORT_COMMAND, { payload });
}

async function abortExportSession(invoke, sessionId) {
  if (!sessionId) {
    return;
  }
  try {
    await invokeSave(invoke, buildConterushExportAbortPayload(sessionId));
  } catch {
    /* abort is best-effort cleanup of this export's temp file */
  }
}

export async function saveConterushArchive(
  blob,
  fileName,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: "no-tauri-ipc",
    };
  }
  const declared = Number(blob?.size);
  if (Number.isFinite(declared) && (declared < 1 || declared > MAX_CONTERUSH_EXPORT_BYTES)) {
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: "書き出すデータが不正です。",
    };
  }
  let bytes;
  try {
    bytes = await blobToConterushExportBytes(blob);
  } catch (error) {
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_CONTERUSH_EXPORT_BYTES) {
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      message: "書き出すデータが不正です。",
    };
  }
  let sessionId = "";
  let finished = false;
  try {
    const begun = await invokeSave(
      invoke,
      buildConterushExportBeginPayload(fileName, bytes.byteLength),
    );
    if (String(begun?.status ?? "") === CONTERUSH_EXPORT_SAVE_STATUS.CANCELLED) {
      return normalizeSaveResult(begun);
    }
    if (begun?.ok === false || String(begun?.status ?? "") !== "started" || !begun?.sessionId) {
      return normalizeSaveResult(begun);
    }
    sessionId = String(begun.sessionId);
    let index = 0;
    for (let offset = 0; offset < bytes.byteLength; offset += CONTERUSH_EXPORT_CHUNK_BYTES) {
      const end = Math.min(offset + CONTERUSH_EXPORT_CHUNK_BYTES, bytes.byteLength);
      const appended = await invokeSave(
        invoke,
        buildConterushExportAppendPayload(sessionId, index, bytes.subarray(offset, end)),
      );
      if (appended?.ok === false || String(appended?.status ?? "") !== "writing") {
        await abortExportSession(invoke, sessionId);
        sessionId = "";
        return normalizeSaveResult(appended);
      }
      index += 1;
    }
    const done = await invokeSave(invoke, buildConterushExportFinishPayload(sessionId));
    if (String(done?.status ?? "") === CONTERUSH_EXPORT_SAVE_STATUS.SAVED && done?.ok !== false) {
      finished = true;
      sessionId = "";
    }
    return normalizeSaveResult(done);
  } catch (error) {
    return invokeErrorResult(error);
  } finally {
    if (!finished && sessionId) {
      await abortExportSession(invoke, sessionId);
    }
  }
}

export async function deliverConterushArchive(
  blob,
  fileName,
  {
    downloadBlob,
    invoke = globalThis.__TAURI_INTERNALS__?.invoke,
    isLocal = isLocalTimesheetWindowAvailable(),
  } = {},
) {
  if (!isLocal) {
    downloadBlob?.(blob, fileName);
    return {
      status: CONTERUSH_EXPORT_SAVE_STATUS.DOWNLOADED,
      fileName: String(fileName ?? ""),
    };
  }
  return saveConterushArchive(blob, fileName, { invoke });
}
