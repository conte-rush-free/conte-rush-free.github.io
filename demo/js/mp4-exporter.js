import { FRAMES_PER_SECOND } from "./duration.js";
import {
  EXPORT_CACHE_MAX_ITEMS,
  EXPORT_HEIGHT,
  EXPORT_LOOKAHEAD_FRAMES,
  EXPORT_RENDER_CANVAS_COUNT,
  EXPORT_WIDTH,
  createExportImageCache,
  motionMaxScaleForPanel,
} from "./export-image-cache.js?v=p10-0&cr721=1";
import {
  EXPORT_PHASE,
  EXPORT_PROGRESS_THROTTLE_MS,
  createProgressThrottle,
  isCancelledSignal,
} from "./export-job.js?v=p10-0";
import { poseForResolvedFrame } from "./frame-pose.js?v=p8-0&cr721=1";
import { renderFrame } from "./frame-renderer.js";
import {
  cutNumberForPanel,
  resolveFrame,
} from "./rush-player.js?v=p9-0";

export const MEDIABUNNY_VERSION = "1.51.0";
export const KEYFRAME_INTERVAL_SECONDS = 2;
export const YIELD_EVERY_FRAMES = 8;
export { EXPORT_RENDER_CANVAS_COUNT, EXPORT_CACHE_MAX_ITEMS, EXPORT_LOOKAHEAD_FRAMES };
const MEDIABUNNY_URL = new URL(
  "../vendor/mediabunny/mediabunny.min.mjs",
  import.meta.url,
).href;

export class ExportError extends Error {
  constructor(code, message, extras = {}) {
    super(message);
    this.name = "ExportError";
    this.code = code;
    this.panelId = extras.panelId ?? null;
    this.cutNumber = extras.cutNumber ?? null;
  }
}

let mediabunnyModule = null;
let exportLock = false;

function cancelledError() {
  return new ExportError("cancelled", "書き出しをキャンセルしました");
}

async function loadMediabunny() {
  if (mediabunnyModule) {
    return mediabunnyModule;
  }
  try {
    mediabunnyModule = await import(MEDIABUNNY_URL);
    return mediabunnyModule;
  } catch (error) {
    mediabunnyModule = null;
    throw new ExportError(
      "init",
      `Mediabunnyの初期化に失敗しました。${error?.message ?? ""}`.trim(),
    );
  }
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function sanitizeExportStem(raw, fallback = "Untitled") {
  const cleaned = String(raw ?? "")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return cleaned || fallback;
}

export function exportFileName(pdfFileName) {
  const raw = String(pdfFileName ?? "");
  const withoutExt = raw.replace(/\.pdf$/i, "");
  const cleaned = sanitizeExportStem(withoutExt, "");
  if (cleaned) {
    return `${cleaned}-rush.mp4`;
  }
  const now = new Date();
  return `conte-rush-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}.mp4`;
}

export function exportCutFileName(cutNumber) {
  const stem = sanitizeExportStem(String(cutNumber ?? "").trim(), "CUT");
  return `${stem}.mp4`;
}

export function mp4CutExportFolderName(projectName) {
  return sanitizeExportStem(projectName, "Untitled");
}

export function uniqueOccupiedName(desired, occupied) {
  const name = String(desired ?? "");
  const set = occupied instanceof Set ? occupied : new Set(occupied ?? []);
  if (!name || !set.has(name)) {
    return name;
  }
  const lastDot = name.lastIndexOf(".");
  const hasExt = lastDot > 0;
  const stem = hasExt ? name.slice(0, lastDot) : name;
  const ext = hasExt ? name.slice(lastDot) : "";
  let index = 2;
  let candidate = `${stem}-${index}${ext}`;
  while (set.has(candidate)) {
    index += 1;
    candidate = `${stem}-${index}${ext}`;
  }
  return candidate;
}

export function timestampUs(globalFrame) {
  return Math.round((globalFrame * 1_000_000) / FRAMES_PER_SECOND);
}

export function durationUs(globalFrame) {
  return timestampUs(globalFrame + 1) - timestampUs(globalFrame);
}

function timestampSec(globalFrame) {
  return timestampUs(globalFrame) / 1_000_000;
}

function durationSec(globalFrame) {
  return durationUs(globalFrame) / 1_000_000;
}

function yieldToUi() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function freezeExportMotions(motionSets) {
  return (motionSets ?? []).map((set) => ({
    cutId: set.cutId,
    motions: (set.motions ?? []).map((motion) => {
      const item = {
        from: { ...(motion.from ?? {}) },
        to: { ...(motion.to ?? {}) },
        preFixFrames: motion.preFixFrames ?? 0,
        postFixFrames: motion.postFixFrames ?? 0,
      };
      if (motion.panelId) {
        item.panelId = motion.panelId;
      }
      return item;
    }),
  }));
}

export function upcomingPanelIds(
  snapshot,
  fromFrame,
  count = EXPORT_LOOKAHEAD_FRAMES,
) {
  const ids = [];
  const seen = new Set();
  if (!snapshot || !Number.isInteger(fromFrame) || fromFrame < 0) {
    return ids;
  }
  const last = Math.min(snapshot.totalFrames, fromFrame + Math.max(0, count));
  for (let frame = fromFrame; frame < last; frame += 1) {
    const view = resolveFrame(snapshot, frame);
    if (!view?.panelId || seen.has(view.panelId)) {
      continue;
    }
    seen.add(view.panelId);
    ids.push(view.panelId);
  }
  return ids;
}

function throwIfCancelled(signal, shouldCancel) {
  if (isCancelledSignal(signal, shouldCancel)) {
    throw cancelledError();
  }
}

async function awaitCancellable(promise, signal, shouldCancel) {
  throwIfCancelled(signal, shouldCancel);
  if (!signal) {
    const value = await promise;
    throwIfCancelled(signal, shouldCancel);
    return value;
  }
  if (signal.aborted) {
    promise.catch(() => {});
    throw cancelledError();
  }
  const value = await new Promise((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => {});
      reject(cancelledError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (result) => {
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
  throwIfCancelled(signal, shouldCancel);
  return value;
}

export async function checkExportSupport() {
  if (typeof VideoEncoder === "undefined") {
    throw new ExportError(
      "webcodecs",
      "このブラウザでは MP4 書き出しに未対応です。",
    );
  }
  const { canEncodeVideo, QUALITY_HIGH } = await loadMediabunny();
  let supported = false;
  try {
    supported = await canEncodeVideo("avc", {
      width: EXPORT_WIDTH,
      height: EXPORT_HEIGHT,
      bitrate: QUALITY_HIGH,
    });
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }
    throw new ExportError(
      "init",
      `Mediabunnyの初期化に失敗しました。${error?.message ?? ""}`.trim(),
    );
  }
  if (!supported) {
    throw new ExportError(
      "avc",
      "この環境では H.264 書き出しに未対応です。",
    );
  }
}

function createExportCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_HEIGHT;
  return canvas;
}

function imageError(snapshot, panelId, cause) {
  const cutNumber = cutNumberForPanel(snapshot, panelId);
  return new ExportError(
    "image",
    `Cut ${cutNumber ?? "?"} / Panel ${panelId} の画像を準備できませんでした${
      cause?.message ? `（${cause.message}）` : ""
    }。`,
    { panelId, cutNumber },
  );
}

async function ensurePanelImage({
  snapshot,
  motions,
  panels,
  pdfDocument,
  cache,
  panelId,
  signal,
  shouldCancel,
}) {
  throwIfCancelled(signal, shouldCancel);
  if (!panelId) {
    return null;
  }
  if (cache.has(panelId)) {
    return cache.get(panelId);
  }
  const panel = panels.get(panelId);
  if (!panel) {
    throw imageError(snapshot, panelId);
  }
  try {
    const entry = await awaitCancellable(
      cache.prepare(
        pdfDocument,
        panel,
        motionMaxScaleForPanel(motions, panelId),
      ),
      signal,
      shouldCancel,
    );
    throwIfCancelled(signal, shouldCancel);
    return entry;
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }
    throw imageError(snapshot, panelId, error);
  }
}

async function prefetchLookahead({
  snapshot,
  motions,
  panels,
  pdfDocument,
  cache,
  fromFrame,
  signal,
  shouldCancel,
}) {
  if (cache.size() >= cache.maxItems) {
    return;
  }
  const upcoming = upcomingPanelIds(snapshot, fromFrame, EXPORT_LOOKAHEAD_FRAMES);
  for (const panelId of upcoming) {
    throwIfCancelled(signal, shouldCancel);
    if (cache.has(panelId)) {
      continue;
    }
    await ensurePanelImage({
      snapshot,
      motions,
      panels,
      pdfDocument,
      cache,
      panelId,
      signal,
      shouldCancel,
    });
    return;
  }
}

async function cancelSession(session) {
  if (!session?.cancel) {
    return;
  }
  try {
    await session.cancel();
  } catch (error) {
    console.warn("MP4出力のキャンセルに失敗しました。", error);
  }
}

async function createMediabunnySession(canvas, totalFrames) {
  const {
    BufferTarget,
    CanvasSource,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
  } = await loadMediabunny();
  const output = new Output({
    format: new Mp4OutputFormat({
      fastStart: "in-memory",
    }),
    target: new BufferTarget(),
  });
  const canvasSource = new CanvasSource(canvas, {
    codec: "avc",
    bitrate: QUALITY_HIGH,
    keyFrameInterval: KEYFRAME_INTERVAL_SECONDS,
    latencyMode: "quality",
  });
  output.addVideoTrack(canvasSource, {
    maximumPacketCount: totalFrames,
  });
  await output.start();
  return {
    add(timestamp, duration, options) {
      return canvasSource.add(timestamp, duration, options);
    },
    close() {
      canvasSource.close();
    },
    async finalize() {
      await output.finalize();
      return output.target.buffer;
    },
    async cancel() {
      if (!output || output.state === "canceled" || output.state === "finalized") {
        return;
      }
      await output.cancel();
    },
  };
}

function bufferByteLength(buffer) {
  if (!buffer) {
    return 0;
  }
  if (typeof buffer.byteLength === "number") {
    return buffer.byteLength;
  }
  if (typeof buffer.size === "number") {
    return buffer.size;
  }
  if (typeof buffer.length === "number") {
    return buffer.length;
  }
  return 0;
}

export async function exportMp4({
  snapshot,
  motions,
  panels,
  pdfDocument,
  getRenderable,
  onProgress,
  onResolvedFrame,
  shouldCancel,
  signal,
  createEncodeSession,
  createCanvas = createExportCanvas,
  yieldFn = yieldToUi,
  now = () => Date.now(),
  progressThrottleMs = EXPORT_PROGRESS_THROTTLE_MS,
  startFrame = 0,
  endFrameExclusive = null,
  progressOffset = 0,
  progressTotal = null,
} = {}) {
  if (exportLock) {
    throw new ExportError("busy", "別の書き出しが進行中です。");
  }
  if (!pdfDocument) {
    throw new ExportError("pdf", "PDFが読み込まれていません。");
  }
  if (!snapshot || snapshot.totalFrames < 1 || snapshot.segments.length === 0) {
    throw new ExportError("empty", "書き出せるCutがありません。");
  }

  const rangeStart = Number.isInteger(startFrame) ? startFrame : 0;
  const rangeEnd = Number.isInteger(endFrameExclusive)
    ? endFrameExclusive
    : snapshot.totalFrames;
  if (rangeStart < 0 || rangeEnd > snapshot.totalFrames || rangeStart >= rangeEnd) {
    throw new ExportError("empty", "書き出せるCutがありません。");
  }
  const encodeFrames = rangeEnd - rangeStart;
  const reportTotal = Number.isInteger(progressTotal) && progressTotal > 0
    ? progressTotal
    : encodeFrames;
  const reportOffset = Number.isInteger(progressOffset) && progressOffset > 0
    ? progressOffset
    : 0;

  exportLock = true;
  const frozenMotions = freezeExportMotions(motions);
  let cache = null;
  let canvas = null;
  const progress = createProgressThrottle(onProgress, {
    minIntervalMs: progressThrottleMs,
    now,
  });
  const totalFrames = reportTotal;
  let session = null;
  let lastCacheStats = null;

  const emit = (payload, options) => {
    lastCacheStats = cache?.stats?.() ?? lastCacheStats;
    progress.emit(
      {
        currentFrame: 0,
        totalFrames,
        cacheSize: lastCacheStats?.size ?? 0,
        cacheMaxItems: lastCacheStats?.maxItems ?? EXPORT_CACHE_MAX_ITEMS,
        ...payload,
      },
      options,
    );
  };

  try {
    cache = createExportImageCache({
      getRenderable,
      maxItems: EXPORT_CACHE_MAX_ITEMS,
    });
    canvas = createCanvas();
    canvas.width = EXPORT_WIDTH;
    canvas.height = EXPORT_HEIGHT;

    if (!createEncodeSession) {
      await checkExportSupport();
    }
    throwIfCancelled(signal, shouldCancel);
    emit({ phase: EXPORT_PHASE.preparing, currentFrame: reportOffset }, { force: true });

    try {
      session = createEncodeSession
        ? await createEncodeSession(canvas, encodeFrames)
        : await createMediabunnySession(canvas, encodeFrames);
    } catch (error) {
      if (error instanceof ExportError) {
        throw error;
      }
      throw new ExportError(
        "init",
        `Mediabunnyの初期化に失敗しました。${error?.message ?? ""}`.trim(),
      );
    }
    throwIfCancelled(signal, shouldCancel);

    const firstView = resolveFrame(snapshot, rangeStart);
    if (firstView?.panelId) {
      await ensurePanelImage({
        snapshot,
        motions: frozenMotions,
        panels,
        pdfDocument,
        cache,
        panelId: firstView.panelId,
        signal,
        shouldCancel,
      });
      await yieldFn();
    }
    throwIfCancelled(signal, shouldCancel);

    emit({ phase: EXPORT_PHASE.encoding, currentFrame: reportOffset }, { force: true });

    for (let globalFrame = rangeStart; globalFrame < rangeEnd; globalFrame += 1) {
      throwIfCancelled(signal, shouldCancel);
      const view = resolveFrame(snapshot, globalFrame);
      const localFrame = globalFrame - rangeStart;
      let image = null;
      if (view?.panelId) {
        const entry = await ensurePanelImage({
          snapshot,
          motions: frozenMotions,
          panels,
          pdfDocument,
          cache,
          panelId: view.panelId,
          signal,
          shouldCancel,
        });
        throwIfCancelled(signal, shouldCancel);
        image = entry?.image ?? null;
        if (!image) {
          throw imageError(snapshot, view.panelId);
        }
      }
      throwIfCancelled(signal, shouldCancel);
      const pose = poseForResolvedFrame(snapshot, frozenMotions, view);
      onResolvedFrame?.({ globalFrame, view, pose });
      renderFrame({
        canvas,
        image,
        pose,
      });
      throwIfCancelled(signal, shouldCancel);
      try {
        const encodeOptions =
          localFrame === 0 ? { keyFrame: true } : undefined;
        await session.add(
          timestampSec(localFrame),
          durationSec(localFrame),
          encodeOptions,
        );
      } catch (error) {
        if (error instanceof ExportError) {
          throw error;
        }
        throw new ExportError(
          "encoder",
          `エンコードに失敗しました。${error?.message ?? ""}`.trim(),
        );
      }
      emit({
        phase: EXPORT_PHASE.encoding,
        currentFrame: reportOffset + localFrame + 1,
        totalFrames,
      });
      if ((localFrame + 1) % YIELD_EVERY_FRAMES === 0) {
        await yieldFn();
      }
      throwIfCancelled(signal, shouldCancel);
      await prefetchLookahead({
        snapshot,
        motions: frozenMotions,
        panels,
        pdfDocument,
        cache,
        fromFrame: globalFrame + 1,
        signal,
        shouldCancel,
      });
    }

    throwIfCancelled(signal, shouldCancel);
    emit(
      {
        phase: EXPORT_PHASE.finalizing,
        currentFrame: reportOffset + encodeFrames,
        totalFrames,
      },
      { force: true },
    );
    let buffer;
    try {
      session.close?.();
      buffer = await session.finalize();
    } catch (error) {
      if (error instanceof ExportError) {
        throw error;
      }
      throw new ExportError(
        "muxer",
        `MP4の組み立てに失敗しました。${error?.message ?? ""}`.trim(),
      );
    }

    throwIfCancelled(signal, shouldCancel);
    const byteLength = bufferByteLength(buffer);
    if (!buffer || byteLength < 1) {
      throw new ExportError("muxer", "MP4の組み立てに失敗しました。");
    }
    const blob = buffer instanceof Blob
      ? buffer
      : new Blob([buffer], { type: "video/mp4" });
    if (blob.size < 1) {
      throw new ExportError("muxer", "MP4の組み立てに失敗しました。");
    }
    progress.flush();
    return blob;
  } catch (error) {
    await cancelSession(session);
    if (error instanceof ExportError) {
      throw error;
    }
    throw new ExportError(
      "other",
      `書き出しに失敗しました。${error?.message ?? ""}`.trim(),
    );
  } finally {
    exportLock = false;
    cache?.clear();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export function isExportEngineBusy() {
  return exportLock;
}
