/**
 * Browser-only Local activation page helpers.
 * System-browser Auth / Magic Link live here. The Tauri WebView does not load this module.
 */

import { canonicalizeAuthRedirectUrl } from "./auth-redirect.js?v=m11-2-1";
import { isLocalDevHost, isPublicWebHost } from "./gate-policy.js?v=p15-0";

export const ACTIVATION_COPY = Object.freeze({
  title: "このMacを有効化する",
  help: "制作データはこの画面では扱いません。ログインして、表示された確認コードを承認してください。",
  missingCode: "確認コードがありません。Localアプリに表示されたURLを開いてください。",
  invalidCode: "確認コードの形式が正しくありません。",
  loginNeeded: "有効化するにはログインしてください。ログインリンクは、このブラウザで開いてください。",
  noEntitlement:
    "このアカウントには Local を有効化する契約がありません。Web版で契約するか、アカウントを確認してください。",
  approve: "このMacを有効化",
  success: "このMacの有効化を承認しました。Localアプリに戻ると制作を始められます。",
  denied: "このアカウントでは有効化できません。",
  expired: "確認コードの有効期限が切れました。Localアプリでやり直してください。",
  consumed: "この確認コードは使用済みです。Localアプリでやり直してください。",
  invalidUserCode: "確認コードが見つかりません。",
  unauthorized: "ログインしてください。",
  serverUnavailable: "有効化サーバーに接続できません。未契約かどうかは、この表示では判断しません。",
  pairingNotPending: "この確認コードは別の操作で処理されています。",
});

export const WEB_APP_HREF = "../index.html";
export const ACCOUNT_HREF = "../index.html";
export const ACTIVATE_USER_CODE_STORAGE_KEY = "conte-rush-activate-user-code";

const ACTIVATE_USER_CODE_RE =
  /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

export function readUserCodeFromHref(href) {
  try {
    const url = new URL(href);
    return String(url.searchParams.get("userCode") ?? "").trim();
  } catch {
    return "";
  }
}

export function normalizeActivateUserCode(raw) {
  const compact = String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (compact.length !== 8) {
    return "";
  }
  const formatted = `${compact.slice(0, 4)}-${compact.slice(4)}`;
  return ACTIVATE_USER_CODE_RE.test(formatted) ? formatted : "";
}

export function persistActivateUserCode(storage, userCode) {
  const valid = normalizeActivateUserCode(userCode);
  if (!valid || !storage?.setItem) {
    return "";
  }
  try {
    storage.setItem(ACTIVATE_USER_CODE_STORAGE_KEY, valid);
  } catch {
    return valid;
  }
  return valid;
}

export function readPersistedActivateUserCode(storage) {
  if (!storage?.getItem) {
    return "";
  }
  try {
    return normalizeActivateUserCode(storage.getItem(ACTIVATE_USER_CODE_STORAGE_KEY));
  } catch {
    return "";
  }
}

export function clearPersistedActivateUserCode(storage) {
  if (!storage?.removeItem) {
    return;
  }
  try {
    storage.removeItem(ACTIVATE_USER_CODE_STORAGE_KEY);
  } catch {
    // Ignore quota / private-mode failures. The code is short-lived either way.
  }
}

export function resolveActivateUserCode({ href, storage } = {}) {
  const fromQuery = normalizeActivateUserCode(readUserCodeFromHref(href ?? ""));
  if (fromQuery) {
    persistActivateUserCode(storage, fromQuery);
    return fromQuery;
  }
  return readPersistedActivateUserCode(storage);
}

export function rememberActivateUserCode({ href, storage, fallback = "" } = {}) {
  const resolved = resolveActivateUserCode({ href, storage });
  if (resolved) {
    return resolved;
  }
  const fromFallback = normalizeActivateUserCode(fallback);
  if (fromFallback) {
    persistActivateUserCode(storage, fromFallback);
    return fromFallback;
  }
  return "";
}

export function hrefWithPreservedActivateUserCode(href, userCode) {
  const valid = normalizeActivateUserCode(userCode);
  if (!valid) {
    return href;
  }
  try {
    const url = new URL(href);
    url.searchParams.set("userCode", valid);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}

export function activateEmailRedirectTo(href, userCode) {
  const base = canonicalizeAuthRedirectUrl(href);
  const valid = normalizeActivateUserCode(userCode);
  if (!valid) {
    return base;
  }
  try {
    const url = new URL(base);
    if (!url.pathname.includes("/activate")) {
      return base;
    }
    url.searchParams.set("userCode", valid);
    return url.toString();
  } catch {
    return base;
  }
}

export const LOGIN_LINK_SENT_MESSAGE =
  "ログインリンクを送りました。このブラウザで開いてください。";

export function viewAfterLoginLinkSent(userCode) {
  const view = activationViewState({ userCode, session: null });
  if (view.screen !== "login") {
    return view;
  }
  return {
    ...view,
    message: LOGIN_LINK_SENT_MESSAGE,
  };
}

export function shouldClearActivateUserCode(view) {
  return ["success", "expired", "consumed", "canceled"].includes(
    String(view?.screen ?? ""),
  );
}

export function activationViewState({
  userCode,
  session = null,
  access = "none",
  pairing = null,
  networkError = false,
} = {}) {
  if (!userCode) {
    return { screen: "missing_code", message: ACTIVATION_COPY.missingCode };
  }
  if (pairing?.status === "approved") {
    return { screen: "success", message: ACTIVATION_COPY.success };
  }
  if (pairing?.status === "expired") {
    return { screen: "expired", message: ACTIVATION_COPY.expired };
  }
  if (pairing?.status === "consumed") {
    return { screen: "consumed", message: ACTIVATION_COPY.consumed };
  }
  if (pairing?.status === "denied" || pairing?.access === "none") {
    return {
      screen: "none",
      message: ACTIVATION_COPY.noEntitlement,
      showBillingLinks: true,
    };
  }
  if (pairing?.error === "invalid_user_code") {
    return { screen: "invalid_user_code", message: ACTIVATION_COPY.invalidUserCode };
  }
  if (pairing?.error === "unauthorized") {
    return { screen: "login", message: ACTIVATION_COPY.unauthorized };
  }
  if (pairing?.error === "pairing_not_pending") {
    return { screen: "denied", message: ACTIVATION_COPY.pairingNotPending };
  }
  if (networkError) {
    return { screen: "server_unavailable", message: ACTIVATION_COPY.serverUnavailable };
  }
  if (!session) {
    return { screen: "login", message: ACTIVATION_COPY.loginNeeded };
  }
  if (access === "none") {
    return {
      screen: "none",
      message: ACTIVATION_COPY.noEntitlement,
      showBillingLinks: true,
    };
  }
  return {
    screen: "approve",
    message: "",
    userCode,
    canApprove: true,
  };
}

export function approveRequestBody(userCode) {
  return { userCode };
}

export function fixtureApproveUrl(locationLike = {}) {
  if (isPublicWebHost(locationLike.hostname)) {
    return "";
  }
  if (!isLocalDevHost(locationLike.hostname)) {
    return "";
  }
  const raw = String(locationLike.search ?? "");
  const query = raw.startsWith("?") ? raw.slice(1) : raw;
  const base = new URLSearchParams(query).get("pairingBase") ?? "";
  if (!base) {
    return "";
  }
  try {
    const url = new URL(base);
    if (url.protocol !== "http:" || !isLocalDevHost(url.hostname)) {
      return "";
    }
    return `${url.origin}/approve-local-pairing`;
  } catch {
    return "";
  }
}
