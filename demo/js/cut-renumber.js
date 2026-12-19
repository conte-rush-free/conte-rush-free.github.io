export const MANUAL_CUT_NUMBER = /^[0-9A-Za-z]+$/;

export function stripDisallowedCutNumberChars(raw) {
  return String(raw ?? "").replace(/[^0-9A-Za-z]/g, "");
}

export function isManualCutNumber(raw) {
  return MANUAL_CUT_NUMBER.test(String(raw ?? "").trim());
}

export function resolveManualCutNumber(previous, raw) {
  const next = String(raw ?? "").trim();
  const stored = String(previous ?? "");
  if (next === stored.trim()) {
    return { ok: true, cutNumber: stored, unchanged: true };
  }
  if (!isManualCutNumber(next)) {
    return { ok: false, message: "CUT番号は半角英数字で入力してください。" };
  }
  return { ok: true, cutNumber: next, unchanged: false };
}
