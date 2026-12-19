export const PICK_MP4_CUT_EXPORT_DIR_COMMAND = "pick_mp4_cut_export_dir";
export const SAVE_MP4_CUT_EXPORT_COMMAND = "save_mp4_cut_export";
export const PICK_MP4_TOGETHER_EXPORT_COMMAND = "pick_mp4_together_export";
export const SAVE_MP4_TOGETHER_EXPORT_COMMAND = "save_mp4_together_export";

export const MP4_CUT_EXPORT_SAVE_STATUS = {
  DOWNLOADED: "downloaded",
  SAVED: "saved",
  CANCELLED: "cancelled",
  FAILED: "failed",
};

const CHUNK = 0x8000;

function uint8ToBase64(bytes) {
  const source = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  let binary = "";
  for (let offset = 0; offset < source.length; offset += CHUNK) {
    binary += String.fromCharCode(...source.subarray(offset, offset + CHUNK));
  }
  return btoa(binary);
}

export async function blobToMp4ExportBytes(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    throw new Error("export-bytes-missing");
  }
  return uint8ToBase64(new Uint8Array(await blob.arrayBuffer()));
}

function normalizeSaveResult(result) {
  if (result && typeof result === "object") {
    const status = String(result.status ?? "");
    if (status === MP4_CUT_EXPORT_SAVE_STATUS.CANCELLED) {
      return {
        status: MP4_CUT_EXPORT_SAVE_STATUS.CANCELLED,
        fileName: "",
        folderName: String(result.folderName ?? ""),
        message: result.message ?? "",
      };
    }
    if (status === MP4_CUT_EXPORT_SAVE_STATUS.SAVED && result.ok !== false) {
      return {
        status: MP4_CUT_EXPORT_SAVE_STATUS.SAVED,
        fileName: String(result.fileName ?? ""),
        folderName: String(result.folderName ?? ""),
        message: result.message ?? "",
      };
    }
    if (status === MP4_CUT_EXPORT_SAVE_STATUS.FAILED || result.ok === false) {
      return {
        status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
        fileName: "",
        folderName: "",
        message: String(result.message ?? ""),
      };
    }
  }
  return {
    status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
    fileName: "",
    folderName: "",
    message: "invalid-result",
  };
}

export function mp4CutExportSaveMessage(result) {
  const status = String(result?.status ?? "");
  if (status === MP4_CUT_EXPORT_SAVE_STATUS.CANCELLED) {
    return "書き出しをキャンセルしました。";
  }
  if (status === MP4_CUT_EXPORT_SAVE_STATUS.FAILED) {
    const detail = String(result?.message ?? "").trim();
    return detail
      ? `MP4を保存できませんでした。${detail}`
      : "MP4を保存できませんでした。";
  }
  return "";
}

export async function pickMp4CutExportDir(
  suggestedFolderName,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.DOWNLOADED,
      folderName: "",
      fileName: "",
      message: "",
    };
  }
  try {
    const result = await invoke(PICK_MP4_CUT_EXPORT_DIR_COMMAND, {
      payload: {
        suggestedFolderName: String(suggestedFolderName ?? ""),
      },
    });
    return normalizeSaveResult(result);
  } catch (error) {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      folderName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
}

export async function pickMp4TogetherExport(
  suggestedFileName,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.DOWNLOADED,
      folderName: "",
      fileName: String(suggestedFileName ?? ""),
      message: "",
    };
  }
  try {
    const result = await invoke(PICK_MP4_TOGETHER_EXPORT_COMMAND, {
      payload: {
        suggestedFileName: String(suggestedFileName ?? ""),
      },
    });
    return normalizeSaveResult(result);
  } catch (error) {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      folderName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
}

export async function saveMp4TogetherExport(
  bytes,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.DOWNLOADED,
      fileName: "",
      folderName: "",
      message: "",
    };
  }
  try {
    const result = await invoke(SAVE_MP4_TOGETHER_EXPORT_COMMAND, {
      payload: {
        bytes: String(bytes ?? ""),
      },
    });
    return normalizeSaveResult(result);
  } catch (error) {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      folderName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
}

export async function saveMp4CutExportFile(
  fileName,
  bytes,
  { invoke = globalThis.__TAURI_INTERNALS__?.invoke } = {},
) {
  if (typeof invoke !== "function") {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.DOWNLOADED,
      fileName: String(fileName ?? ""),
      folderName: "",
      message: "",
    };
  }
  try {
    const result = await invoke(SAVE_MP4_CUT_EXPORT_COMMAND, {
      payload: {
        fileName: String(fileName ?? ""),
        bytes: String(bytes ?? ""),
      },
    });
    return normalizeSaveResult(result);
  } catch (error) {
    return {
      status: MP4_CUT_EXPORT_SAVE_STATUS.FAILED,
      fileName: "",
      folderName: "",
      message: String(error?.message ?? error ?? ""),
    };
  }
}

export function isMp4CutNativeSaveAvailable(
  invoke = globalThis.__TAURI_INTERNALS__?.invoke,
) {
  return typeof invoke === "function";
}
