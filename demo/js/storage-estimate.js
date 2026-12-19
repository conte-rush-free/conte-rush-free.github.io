import { formatProjectByteSize } from "./project-persistence.js?v=web-stable-1";
import { shouldWarnOriginQuota } from "./scale-warnings.js";

export async function readOriginStorageEstimate(storage) {
  const api = storage ?? globalThis.navigator?.storage;
  if (!api || typeof api.estimate !== "function") {
    return { ok: false, available: false };
  }
  try {
    const result = await api.estimate();
    const usage = Number(result?.usage);
    const quota = Number(result?.quota);
    if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0) {
      return { ok: false, available: true };
    }
    return {
      ok: true,
      available: true,
      usage,
      quota,
      ratio: usage / quota,
    };
  } catch {
    return { ok: false, available: true };
  }
}

export function formatOriginStorageLine(estimate) {
  if (!estimate?.ok) {
    return "この端末に保存されています（容量の概算は取得できません）";
  }
  return `この端末に保存されています（概算 ${formatProjectByteSize(estimate.usage)} / ${formatProjectByteSize(estimate.quota)}）`;
}

export function originStorageWarningText(estimate) {
  if (!shouldWarnOriginQuota(estimate)) {
    return "";
  }
  return "ブラウザのローカル保存容量が少なくなっています。.conterush でバックアップすることをおすすめします。";
}
