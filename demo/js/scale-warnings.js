export const LARGE_ARCHIVE_WARN_BYTES = 300 * 1024 * 1024;
export const LONG_MP4_WARN_FRAMES = 24 * 60 * 3;
export const STORAGE_WARN_RATIO = 0.8;

export function shouldWarnLargeArchive(
  byteSize,
  threshold = LARGE_ARCHIVE_WARN_BYTES,
) {
  return Number(byteSize) >= threshold;
}

export function shouldWarnLongMp4(
  totalFrames,
  threshold = LONG_MP4_WARN_FRAMES,
) {
  return Number(totalFrames) >= threshold;
}

export function shouldWarnOriginQuota(estimate, ratio = STORAGE_WARN_RATIO) {
  if (!estimate?.ok || !Number.isFinite(estimate.ratio)) {
    return false;
  }
  return estimate.ratio >= ratio;
}

export function largeArchiveExportMessage(sizeLabel) {
  return `このプロジェクトは約 ${sizeLabel} あります。書き出し中に多くのメモリを使用する可能性があります。続けますか？`;
}

export function largeArchiveImportMessage(sizeLabel) {
  return `このファイルは約 ${sizeLabel} あります。読み込み中に多くのメモリを使用する可能性があります。続けますか？`;
}

export function longMp4ExportMessage() {
  return "長い映像の書き出しには時間がかかります。完了までこのタブを開いたままにしてください。途中で止めるときはキャンセルできます。続けますか？";
}

export function originQuotaWarningMessage() {
  return "ブラウザのローカル保存容量が少なくなっています。.conterush でバックアップすることをおすすめします。";
}
