/**
 * Official free Mac product identity for this tree.
 * Always on. Not a development bypass, license, or paid Local entitlement.
 */

export const FREE_MAC_PRODUCT_FLAG = "__CONTE_RUSH_FREE_MAC_CLEAN";
export const FREE_MAC_USER_ID = "free-mac-clean-local";
export const FREE_MAC_DRAFT_DB_NAME = "conte-rush-draft-free-mac-clean";
export const FREE_MAC_APP_VERSION = "0.1.5";

export function isFreeMacProduct() {
  return true;
}

/**
 * Official Cut registration allow for this free Mac product only.
 * Requires the product flag set by applyFreeMacProductDefaults.
 * Does not relax research localhost, debug, or paid Tauri hosts.
 */
export function isFreeMacRegistrationAllowed(runtime = globalThis) {
  try {
    return isFreeMacProduct() === true && runtime[FREE_MAC_PRODUCT_FLAG] === true;
  } catch {
    return false;
  }
}

/**
 * Product acquire defaults matching 150.503 success:
 * simple shared-format acquire, without the research 191-cut duration map.
 */
export function applyFreeMacProductDefaults(runtime = globalThis) {
  runtime[FREE_MAC_PRODUCT_FLAG] = true;
  runtime.__CONTE_RUSH_SIMPLE_SHARED_FORMAT_ACQUIRE = true;
  runtime.__CONTE_RUSH_CUT_PROVISIONAL_DEV_INTEGRATION = true;
  runtime.__CONTE_RUSH_CUT_PROVISIONAL_DEV_REGISTER = true;
  runtime.__CONTE_RUSH_150_486_UI_MERGE = true;
  runtime.__CONTE_RUSH_150_497_INTEGRATE = true;
  runtime.__CONTE_RUSH_150_498_DRAWING_UI = true;
  runtime.__CONTE_RUSH_SHARED_FORMAT_RANGE = false;
  runtime.__CONTE_RUSH_CUT_ROW_LOCK_SHADOW = false;
  runtime.__CONTE_RUSH_CUT_STRIKE_EXCLUDE = false;
  runtime.__CONTE_RUSH_CUT_PIC_INTRUSION_HOLD = false;
  runtime.__CONTE_RUSH_CUT_HALF_SPAN_FORMAT = false;
  runtime.__CONTE_RUSH_CUT_BANK_START_SUPPRESS = false;
  runtime.__CONTE_RUSH_150_484_DURATION_MAP = undefined;
}
