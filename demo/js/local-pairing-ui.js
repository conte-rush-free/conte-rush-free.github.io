/**
 * Local WebView pairing copy. This module does not fetch, open browsers, or talk to Stripe.
 */

export const PAIRING_COPY = Object.freeze({
  start: "ブラウザで次のページを開き、確認コードを承認してください。制作データは送りません。",
  pending: "ブラウザでの承認を待っています。",
  expired: "確認コードの有効期限が切れました。最初からやり直してください。",
  consumed: "この確認コードは使用済みです。最初からやり直してください。",
  canceled: "有効化をキャンセルしました。制作データは削除していません。",
  none: "このアカウントには Local を有効化する契約がありません。",
  server_unavailable:
    "有効化サーバーに接続できません。ネットワークの問題であり、未契約かどうかはまだ分かっていません。",
  invalid_signature: "利用権の署名を確認できませんでした。制作データは残っています。",
  unknown_key_id: "未知の署名鍵です。制作データは残っています。",
  pairing_unavailable: "このビルドでは有効化サーバーが設定されていません。",
  copy_url: "URLをコピー",
  copy_code: "コードをコピー",
  copied: "コピーしました",
  retry: "やり直す",
  cancel: "キャンセル",
});

export function pairingMessageForResult(result = {}) {
  if (result.error === "pairing_unavailable") {
    return PAIRING_COPY.pairing_unavailable;
  }
  if (result.error === "server_unavailable" || result.error === "network") {
    return PAIRING_COPY.server_unavailable;
  }
  if (result.status === "expired" || result.error === "expired") {
    return PAIRING_COPY.expired;
  }
  if (result.status === "consumed" || result.error === "consumed") {
    return PAIRING_COPY.consumed;
  }
  if (result.status === "denied" || result.access === "none" || result.error === "access_none") {
    return PAIRING_COPY.none;
  }
  if (result.error === "invalid_signature") {
    return PAIRING_COPY.invalid_signature;
  }
  if (result.error === "unknown_key_id") {
    return PAIRING_COPY.unknown_key_id;
  }
  if (result.status === "pending") {
    return PAIRING_COPY.pending;
  }
  if (result.error === "canceled") {
    return PAIRING_COPY.canceled;
  }
  return PAIRING_COPY.start;
}

export function clampPollInterval(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value)) {
    return 4000;
  }
  return Math.min(15000, Math.max(2000, value));
}

export function shouldStopPairingPoll(result = {}) {
  if (!result || result.status === "pending") {
    return false;
  }
  return true;
}

export function isNetworkPairingError(result = {}) {
  return (
    result.error === "server_unavailable" ||
    result.error === "network" ||
    result.error === "pairing_unavailable"
  );
}
