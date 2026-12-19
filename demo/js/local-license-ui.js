import {
  canEdit,
  canExport,
  permissionSnapshot,
  shouldShowLocalLicenseUi,
} from "./production-permission-policy.js?v=p15-1";

export const LICENSE_COPY = Object.freeze({
  never_activated:
    "このMacアプリを使うには Local License が必要です。制作データはこの端末に残します。",
  expired:
    "利用権の確認が必要です。既存の制作データは残っています。閲覧と書き出しはできますが、新しい編集には再有効化が必要です。",
  invalid_tampered:
    "利用権情報を確認できません。制作データは削除されていません。再有効化してください。",
  grace_expiring: "オフライン利用の期限が近づいています。編集はそのまま続けられます。",
  network_unavailable:
    "ライセンスを再確認できませんでした。オフライン猶予内のため制作は続けられます。",
  active_offline_grace: "オフライン利用中です。",
  active_online_verified: "",
  internal: "",
  activation_unavailable: "このビルドでは有効化サーバーが設定されていません。制作データは残っています。",
  read_only_edit: "閲覧専用です。既存データは残っています。編集するには再有効化が必要です。",
  export_blocked: "書き出しできません。",
  session_still_editable:
    "このセッションの編集は続けられます。次回起動または再確認のあと、編集はロックされます。",
});

export function licenseBannerText(snapshot = permissionSnapshot()) {
  if (!shouldShowLocalLicenseUi()) {
    return "";
  }
  const code = snapshot.messageCode;
  let text = LICENSE_COPY[code] ?? "";
  if (code === "active_offline_grace" && snapshot.lastVerifiedAt) {
    text = `オフライン利用中です。最終確認: ${formatLicenseTime(snapshot.lastVerifiedAt)}`;
  }
  if (code === "grace_expiring" && snapshot.graceRemainingDays != null) {
    text = `オフライン利用の期限が近づいています（残り約${snapshot.graceRemainingDays}日）。編集はそのまま続けられます。`;
  }
  if (snapshot.sessionCanEdit && snapshot.liveCanEdit === false) {
    text = [text, LICENSE_COPY.session_still_editable].filter(Boolean).join(" ");
  }
  return text.trim();
}

export function shouldShowLicenseBanner(snapshot = permissionSnapshot()) {
  if (!shouldShowLocalLicenseUi()) {
    return false;
  }
  if (snapshot.shouldWarn) {
    return true;
  }
  if (!canEdit()) {
    return true;
  }
  return snapshot.messageCode === "active_offline_grace";
}

export function readOnlyEditMessage() {
  return LICENSE_COPY.read_only_edit;
}

export function exportBlockedMessage() {
  return LICENSE_COPY.export_blocked;
}

export function activationUnavailableMessage() {
  return LICENSE_COPY.activation_unavailable;
}

export function formatLicenseTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value ?? "");
  }
  return date.toISOString().replace(".000Z", "Z");
}

export const REACTIVATE_ACTION_LABEL = "このMacを再有効化";

export function shouldShowLocalReactivationAction(snapshot = permissionSnapshot()) {
  if (!shouldShowLocalLicenseUi()) {
    return false;
  }
  return (
    snapshot.canOpenExisting === true &&
    snapshot.canEdit === false &&
    snapshot.needsActivation === true
  );
}

export function licenseUiState(snapshot = permissionSnapshot()) {
  return {
    showBanner: shouldShowLicenseBanner(snapshot),
    bannerText: licenseBannerText(snapshot),
    showReactivationAction: shouldShowLocalReactivationAction(snapshot),
    canEdit: canEdit(),
    canExport: canExport(),
    needsActivation: Boolean(snapshot.needsActivation && !snapshot.canOpenExisting),
  };
}
