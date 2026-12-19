export const BACKUP_REMINDER_TEXT =
  "大切な作業は .conterush でバックアップできます";

function hasRecordedBackupExport(value) {
  return typeof value === "string" && value.length > 0;
}

export function shouldShowBackupReminder({
  cutCount = 0,
  panelCount = 0,
  lastBackupExportAt = null,
} = {}) {
  const hasWork = Number(cutCount) > 0 || Number(panelCount) > 0;
  if (!hasWork) {
    return false;
  }
  return !hasRecordedBackupExport(lastBackupExportAt);
}
