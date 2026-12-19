import { isLocalDevHost } from "./gate-policy.js?v=cr624=1";

export const DEV_HANDS_ON_QUERY = "devHandsOn";

const INTEGRATION = "__CONTE_RUSH_CUT_PROVISIONAL_DEV_INTEGRATION";
const REGISTER = "__CONTE_RUSH_CUT_PROVISIONAL_DEV_REGISTER";
const BANK_SUPPRESS = "__CONTE_RUSH_CUT_BANK_START_SUPPRESS";
const T5_REUSE = "__CONTE_RUSH_T5_DETECT_LOCALS_REUSE";
const ROW_LOCK = "__CONTE_RUSH_CUT_ROW_LOCK_SHADOW";
const STRIKE_EXCLUDE = "__CONTE_RUSH_CUT_STRIKE_EXCLUDE";
const PIC_INTRUSION_HOLD = "__CONTE_RUSH_CUT_PIC_INTRUSION_HOLD";
const HALF_SPAN_FORMAT = "__CONTE_RUSH_CUT_HALF_SPAN_FORMAT";
const SHARED_FORMAT_PANELS = "__CONTE_RUSH_SHARED_FORMAT_PANELS";
const SHARED_FORMAT_RANGE = "__CONTE_RUSH_SHARED_FORMAT_RANGE";
const SIMPLE_SHARED_FORMAT = "__CONTE_RUSH_SIMPLE_SHARED_FORMAT_ACQUIRE";
const VIEWER_FREEZE = "__CONTE_RUSH_ACQUIRE_VIEWER_FREEZE";
const ISOLATED_DOCUMENT = "__CONTE_RUSH_ACQUIRE_ISOLATED_PDF_DOCUMENT";

export function isTauriDebugResearchHost(locationLike = {}, runtime = globalThis.__conteRushRuntime) {
  const hostname = String(locationLike?.hostname ?? "");
  const tauriShell = hostname === "tauri.localhost"
    || (locationLike?.protocol === "tauri:" && (hostname === "localhost" || hostname === "tauri.localhost"));
  if (!tauriShell || hostname.endsWith(".github.io")) return false;
  return runtime?.devGate === true && runtime?.source === "tauri-debug";
}

function researchHostAllowed(locationLike) {
  try {
    if (globalThis.__CONTE_RUSH_WEB_DEMO === true) {
      return false;
    }
  } catch {
    /* demo flag is optional */
  }
  if (isTauriDebugResearchHost(locationLike)) return true;
  return isLocalDevHost(locationLike?.hostname) && locationLike?.protocol !== "tauri:";
}

export function applyDevHandsOnFlags(locationLike = globalThis.location) {
  if (!researchHostAllowed(locationLike)) {
    return { applied: false, reason: "not-localhost-web" };
  }
  let params;
  try {
    params = new URLSearchParams(locationLike.search || "");
  } catch {
    return { applied: false, reason: "bad-search" };
  }
  if (params.get(DEV_HANDS_ON_QUERY) !== "1") {
    return { applied: false, reason: "query-off" };
  }
  try {
    globalThis[INTEGRATION] = true;
    globalThis[REGISTER] = true;
    globalThis[BANK_SUPPRESS] = params.get("bankSuppress") !== "0";
    if (globalThis[T5_REUSE] !== false) {
      globalThis[T5_REUSE] = true;
    }
    globalThis[VIEWER_FREEZE] = false;
    globalThis[ISOLATED_DOCUMENT] = false;
    globalThis[ROW_LOCK] = params.get("rowLock") !== "0";
    const sharedFormatRange = params.get("sharedFormatRange") === "1";
    const strikeQuery = params.get("strikeExclude");
    globalThis[STRIKE_EXCLUDE] = strikeQuery === "0"
      ? false
      : strikeQuery === "1" || sharedFormatRange;
    globalThis[PIC_INTRUSION_HOLD] = params.get("picIntrusion") === "1";
    globalThis[HALF_SPAN_FORMAT] = params.get("halfSpanFormat") === "1";
    globalThis[SHARED_FORMAT_PANELS] = params.get("sharedFormatPanels") === "1";
    globalThis[SHARED_FORMAT_RANGE] = sharedFormatRange;
    const simpleSharedFormat = params.get("simpleSharedFormat") === "1";
    globalThis[SIMPLE_SHARED_FORMAT] = simpleSharedFormat;
    if (simpleSharedFormat) {
      globalThis[SHARED_FORMAT_RANGE] = false;
      globalThis[ROW_LOCK] = false;
      globalThis[STRIKE_EXCLUDE] = false;
      globalThis[PIC_INTRUSION_HOLD] = false;
      globalThis[HALF_SPAN_FORMAT] = false;
      globalThis[BANK_SUPPRESS] = false;
    }
  } catch {
    return { applied: false, reason: "global-blocked" };
  }
  return {
    applied: true,
    integration: true,
    register: true,
    bankSuppress: globalThis[BANK_SUPPRESS] === true,
    t5Reuse: globalThis[T5_REUSE] === true,
    viewerFreeze: false,
    isolatedDocument: false,
    rowLock: globalThis[ROW_LOCK] === true,
    strikeExclude: globalThis[STRIKE_EXCLUDE] === true,
    picIntrusionHold: globalThis[PIC_INTRUSION_HOLD] === true,
    halfSpanFormat: globalThis[HALF_SPAN_FORMAT] === true,
    sharedFormatPanels: globalThis[SHARED_FORMAT_PANELS] === true,
    sharedFormatRange: globalThis[SHARED_FORMAT_RANGE] === true,
    simpleSharedFormat: globalThis[SIMPLE_SHARED_FORMAT] === true,
  };
}

function isFreeMacProductRuntime(runtime = globalThis) {
  try {
    return runtime.__CONTE_RUSH_FREE_MAC_CLEAN === true;
  } catch {
    return false;
  }
}

export function isSimpleSharedFormatAcquireEnabled(options = {}) {
  if (options.simpleSharedFormat === false) return false;
  if (isFreeMacProductRuntime()) {
    if (options.simpleSharedFormat === true) return true;
    try {
      return globalThis[SIMPLE_SHARED_FORMAT] === true;
    } catch {
      return false;
    }
  }
  const locationLike = options.location ?? globalThis.location;
  if (!researchHostAllowed(locationLike)) return false;
  if (options.simpleSharedFormat === true) return true;
  try {
    return globalThis[SIMPLE_SHARED_FORMAT] === true;
  } catch {
    return false;
  }
}

export function isSharedFormatRangeEnabled(options = {}) {
  const locationLike = options.location ?? globalThis.location;
  if (!researchHostAllowed(locationLike)) return false;
  if (options.sharedFormatRange === false) return false;
  if (options.sharedFormatRange === true) return true;
  try {
    return globalThis[SHARED_FORMAT_RANGE] === true;
  } catch {
    return false;
  }
}

export function isSharedFormatPanelsEnabled(options = {}) {
  if (options.sharedFormatPanels === false) return false;
  if (options.sharedFormatPanels === true) return true;
  try {
    return globalThis[SHARED_FORMAT_PANELS] === true;
  } catch {
    return false;
  }
}
