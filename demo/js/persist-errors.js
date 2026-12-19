export const STORAGE_UPGRADE_BLOCKED_MESSAGE =
  "更新のため、ほかのConte Rushタブを閉じてから再読み込みしてください。保存データは変更していません。";

export const RESTORE_REASON = {
  NOT_FOUND: "not-found",
  FUTURE_SCHEMA: "future-schema",
  PDF_UNAVAILABLE: "pdf-unavailable",
  PDF_LOAD: "pdf-load",
  STATE_INVALID: "state-invalid",
  STORAGE_READ: "storage-read",
};

export const GENERIC_SAVE_MESSAGE =
  "保存に失敗しました。再度保存してください。";

export const DETACHED_TIMESHEET_PREPARE_MESSAGE =
  "タイムシート別ウィンドウの手書きを保存できませんでした。";

export const QUOTA_SAVE_MESSAGE =
  "ローカル保存容量が不足している可能性があります。.conterush でバックアップして不要なプロジェクトを整理してください。";

export const STORAGE_UNAVAILABLE_MESSAGE =
  "ブラウザのローカル保存を利用できません。";

export const FUTURE_SCHEMA_MESSAGE =
  "このプロジェクトは新しいバージョンで作られています。このバージョンでは開けません。保存データは変更していません。";

export const PDF_OPEN_MESSAGE =
  "PDFを開けませんでした。ファイルが壊れているか、PDFではない可能性があります。";

export const PDF_RECONNECT_MESSAGE =
  "元のPDFを読み込めませんでした。Cut / Panel などの編集データは残っています。元のPDFを選び直してください。";

export const STATE_INVALID_MESSAGE =
  "プロジェクトの編集状態が不正です。保存データは変更していません。";

export const STORAGE_READ_MESSAGE =
  "端末内の保存データを読み込めませんでした。保存データは残しています。";

export const GENERIC_RESTORE_MESSAGE =
  "作業の復元に失敗しました。保存データは残しています。";

export const PDF_RECONNECT_MISMATCH_MESSAGE =
  "ファイル名とサイズが一致しません。元のPDFを選んでください。";

export const MISSING_MEDIA_WARNING =
  "一部の手描き / アップロード画像を復元できませんでした。他の Panel は使えます。";

function isQuotaLikeError(error) {
  return (
    error?.name === "QuotaExceededError" ||
    error?.code === 22 ||
    error?.name === "NS_ERROR_DOM_QUOTA_REACHED"
  );
}

export function userFacingPersistError(error) {
  if (!error) {
    return GENERIC_SAVE_MESSAGE;
  }
  if (error.name === "StorageUpgradeBlockedError") return STORAGE_UPGRADE_BLOCKED_MESSAGE;
  if (isQuotaLikeError(error)) {
    return QUOTA_SAVE_MESSAGE;
  }
  if (error.name === "DetachedTimesheetPrepareError") {
    return DETACHED_TIMESHEET_PREPARE_MESSAGE;
  }
  if (error.name === "UnsupportedSchemaError") {
    return FUTURE_SCHEMA_MESSAGE;
  }
  if (error.name === "InvalidStateError") {
    return STORAGE_UNAVAILABLE_MESSAGE;
  }
  const message = String(error.message || "");
  if (
    /IndexedDB|IDBDatabase|database/i.test(message) &&
    /unavailable|not available|blocked|InvalidState/i.test(message)
  ) {
    return STORAGE_UNAVAILABLE_MESSAGE;
  }
  return GENERIC_SAVE_MESSAGE;
}

export function classifyValidateFailure(message) {
  const text = String(message || "");
  if (/schemaVersion|新しいバージョン/.test(text)) {
    return RESTORE_REASON.FUTURE_SCHEMA;
  }
  if (/PDF Blob|PDFのファイル名|PDFのページ数/.test(text)) {
    return RESTORE_REASON.PDF_UNAVAILABLE;
  }
  return RESTORE_REASON.STATE_INVALID;
}

export function restoreFailureUserMessage(reason, { stateOk } = {}) {
  if (reason === RESTORE_REASON.FUTURE_SCHEMA) {
    return FUTURE_SCHEMA_MESSAGE;
  }
  if (
    reason === RESTORE_REASON.PDF_UNAVAILABLE ||
    reason === RESTORE_REASON.PDF_LOAD
  ) {
    return stateOk === false ? GENERIC_RESTORE_MESSAGE : PDF_RECONNECT_MESSAGE;
  }
  if (reason === RESTORE_REASON.STATE_INVALID) {
    return STATE_INVALID_MESSAGE;
  }
  if (reason === RESTORE_REASON.STORAGE_READ) {
    return STORAGE_READ_MESSAGE;
  }
  if (reason === RESTORE_REASON.NOT_FOUND) {
    return "プロジェクトが見つかりません。";
  }
  return GENERIC_RESTORE_MESSAGE;
}

export function canReconnectPdf(reason, { canReconnect } = {}) {
  if (canReconnect === false) {
    return false;
  }
  return (
    reason === RESTORE_REASON.PDF_UNAVAILABLE ||
    reason === RESTORE_REASON.PDF_LOAD
  );
}

export function canExportAfterRestoreFailure(_reason) {
  return false;
}
