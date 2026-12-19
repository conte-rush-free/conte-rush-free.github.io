export const SAVE_KIND = {
  idle: "idle",
  saved: "saved",
  saving: "saving",
  unsaved: "unsaved",
  error: "error",
};

export const SAVE_STATUS_HELP =
  "この端末のブラウザに保存されます。クラウドには保存しません。";

export const PERSIST_RETRY_LABEL = "再試行";

export function shouldShowPersistRetry({ kind } = {}) {
  return kind === SAVE_KIND.error;
}

export function deriveSaveKind({
  hasProject = false,
  writing = false,
  pending = false,
  dirtyRevision = 0,
  savedRevision = 0,
  lastError = null,
  hasUncommittedVisibleProduction = false,
} = {}) {
  if (!hasProject) {
    return SAVE_KIND.idle;
  }
  if (writing) {
    return SAVE_KIND.saving;
  }
  if (lastError) {
    return SAVE_KIND.error;
  }
  if (
    pending ||
    dirtyRevision > savedRevision ||
    hasUncommittedVisibleProduction
  ) {
    return SAVE_KIND.unsaved;
  }
  return SAVE_KIND.saved;
}

export function formatPersistClock(iso, now = new Date()) {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (sameDay) {
    return `${hours}:${minutes}`;
  }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}/${day} ${hours}:${minutes}`;
}

export function formatSaveStatusLabel(
  kind,
  { lastPersistedAt, now } = {},
) {
  if (kind === SAVE_KIND.saving) {
    return "保存中…";
  }
  if (kind === SAVE_KIND.unsaved) {
    return "未保存の変更があります";
  }
  if (kind === SAVE_KIND.error) {
    return "保存に失敗しました";
  }
  if (kind === SAVE_KIND.saved) {
    const clock = formatPersistClock(lastPersistedAt, now);
    return clock ? `保存済み ${clock}` : "保存済み";
  }
  return "";
}
