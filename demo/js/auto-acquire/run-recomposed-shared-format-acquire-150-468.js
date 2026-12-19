/**
 * 150.468 research-only acquire wrapper (isolated).
 * Does not replace shared-format-recompose-150-408.js used by 18407 / app.js.
 * Forwards complementByPosition into existing assembleCutsFromPreanalysis.
 * Skips live preanalyze when frozenPreanalysis is supplied (no raster / no OCR).
 */
import {
  assembleCutsFromPreanalysis,
  preanalyzeSharedFormat,
  RECOMPOSE_CONNECTED,
  RECOMPOSE_DETACHED,
} from "./shared-format-recompose-150-408.js";

export {
  assembleCutsFromPreanalysis,
  preanalyzeSharedFormat,
  RECOMPOSE_CONNECTED,
  RECOMPOSE_DETACHED,
};

/**
 * @param {object} options
 * @param {object} [options.frozenPreanalysis]
 * @param {boolean} [options.pdfIdentityOk]
 * @param {Map|object|null} [options.complementByPosition]
 */
export async function runRecomposedSharedFormatAcquire(options = {}) {
  const pre = options.frozenPreanalysis
    ? options.frozenPreanalysis
    : await preanalyzeSharedFormat(options);
  if (!pre?.applied) return pre;
  if (typeof options.onAcquireProgress === "function") {
    options.onAcquireProgress({ phase: "assemble" });
  }
  const identityOk = options.pdfIdentityOk === true;
  const complementByPosition = identityOk ? (options.complementByPosition ?? null) : null;
  const extras = {
    connected: RECOMPOSE_CONNECTED,
    detached: RECOMPOSE_DETACHED,
    complementByPosition,
  };
  const out = await assembleCutsFromPreanalysis(pre, extras);
  return {
    ...out,
    research468: {
      usedFrozenPreanalysis: Boolean(options.frozenPreanalysis),
      skippedLivePreanalyze: Boolean(options.frozenPreanalysis),
      pdfIdentityOk: identityOk,
      complementForwarded: complementByPosition != null,
      complementKeyN: complementByPosition == null
        ? 0
        : (typeof complementByPosition.size === "number"
          ? complementByPosition.size
          : Object.keys(complementByPosition).length),
      extrasKeys: Object.keys(extras),
    },
  };
}
