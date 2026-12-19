import { isLocalDevBypassEnabled } from "./gate-policy.js?v=cr624=1";
import { APPLICATION_SESSION_MODE } from "./production-permission-policy.js?v=p15-1";
import { isExcludedDesktopShell } from "./demo-session.js?v=p15-0";

export const RANGE_REGISTRATION_DENIED_MESSAGE =
  "この登録は利用権のあるアカウントだけで使います。";

const ALLOWED_ACCESS = new Set(["paid", "internal"]);

/**
 * 116 range registration is a product feature, not a localhost extra.
 * Gate allowed paid/internal may use it on GitHub Pages.
 * Explicit localhost ?devBypass=1 remains a verification path.
 * Pages ?devBypass=1 does not grant access.
 * Demo session mode may use it without rewriting Gate to allowed/paid.
 */
export function canUseProvisionalRangeRegistration({
  authState = "",
  access = "",
  locationLike = {},
  sessionMode = APPLICATION_SESSION_MODE.PRODUCTION,
} = {}) {
  if (isExcludedDesktopShell(locationLike)) {
    return false;
  }
  if (isLocalDevBypassEnabled(locationLike)) {
    return true;
  }
  if (sessionMode === APPLICATION_SESSION_MODE.DEMO) {
    return true;
  }
  return authState === "allowed" && ALLOWED_ACCESS.has(access);
}
