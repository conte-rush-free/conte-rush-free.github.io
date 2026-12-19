// Browser cut-number OCR.
// Same PP-OCRv6 medium preprocess, dictionary, and CTC decode as the local check.
// Runtime assets sit next to the app (`../dev-ocr/` from this module), not at origin root.
// Inference runs in a dedicated Worker so the page thread can stay responsive.

export function cutNumberOcrAssetUrls(scriptUrl = import.meta.url) {
  const base = scriptUrl;
  const ortModule = new URL("../dev-ocr/ort/ort.min.mjs", base).href;
  return {
    ortModule,
    wasmDirectory: ortModule.slice(0, ortModule.lastIndexOf("/") + 1),
    model: new URL("../dev-ocr/inference.onnx", base).href,
    dictionary: new URL("../dev-ocr/dict.json", base).href,
  };
}

import { attachBankInkToUniqueRead } from "./auto-acquire/cut-number-reading-improve-shadow.js?v=cr285=1";

export function interpretCutNumber(raw) {
  const text = String(raw ?? "");
  if (!text) return { integer: null, kind: "unread" };
  if (!/^[0-9]+$/.test(text)) return { integer: null, kind: "non-digit" };
  if (!/^[1-9][0-9]*$/.test(text)) return { integer: null, kind: "invalid" };
  const integer = Number(text);
  if (!Number.isSafeInteger(integer)) return { integer: null, kind: "invalid" };
  return { integer, kind: "integer" };
}

export function resizeNormRgba(rgba, srcW, srcH) {
  const imgH = 48;
  let imgW = 320;
  const maxWh = Math.max(imgW / imgH, srcW / srcH);
  imgW = Math.trunc(imgH * maxWh);
  const ratio = srcW / srcH;
  const resizedW = Math.ceil(imgH * ratio) > imgW ? imgW : Math.ceil(imgH * ratio);
  const bgr = new Float32Array(resizedW * imgH * 3);
  const scaleX = srcW / resizedW;
  const scaleY = srcH / imgH;
  for (let y = 0; y < imgH; y += 1) {
    let fy = (y + 0.5) * scaleY - 0.5;
    let y0 = Math.floor(fy);
    let wy = fy - y0;
    if (y0 < 0) {
      y0 = 0;
      wy = 0;
    }
    const y1 = Math.min(y0 + 1, srcH - 1);
    if (y0 >= srcH) y0 = srcH - 1;
    for (let x = 0; x < resizedW; x += 1) {
      let fx = (x + 0.5) * scaleX - 0.5;
      let x0 = Math.floor(fx);
      let wx = fx - x0;
      if (x0 < 0) {
        x0 = 0;
        wx = 0;
      }
      const x1 = Math.min(x0 + 1, srcW - 1);
      if (x0 >= srcW) x0 = srcW - 1;
      const samples = [
        [x0, y0, (1 - wx) * (1 - wy)],
        [x1, y0, wx * (1 - wy)],
        [x0, y1, (1 - wx) * wy],
        [x1, y1, wx * wy],
      ];
      let b = 0;
      let g = 0;
      let r = 0;
      for (const [sx, sy, weight] of samples) {
        const index = (sy * srcW + sx) * 4;
        r += rgba[index] * weight;
        g += rgba[index + 1] * weight;
        b += rgba[index + 2] * weight;
      }
      const offset = (y * resizedW + x) * 3;
      bgr[offset] = b;
      bgr[offset + 1] = g;
      bgr[offset + 2] = r;
    }
  }
  const out = new Float32Array(3 * imgH * imgW);
  for (let y = 0; y < imgH; y += 1) {
    for (let x = 0; x < resizedW; x += 1) {
      const index = (y * resizedW + x) * 3;
      out[y * imgW + x] = (bgr[index] / 255 - 0.5) / 0.5;
      out[imgH * imgW + y * imgW + x] = (bgr[index + 1] / 255 - 0.5) / 0.5;
      out[2 * imgH * imgW + y * imgW + x] = (bgr[index + 2] / 255 - 0.5) / 0.5;
    }
  }
  return { data: out, width: imgW };
}

export function decodeCtc(probs, alphabet) {
  const classes = alphabet.length;
  const time = probs.length / classes;
  let text = "";
  let previous = -1;
  let confidenceSum = 0;
  let confidenceCount = 0;
  for (let step = 0; step < time; step += 1) {
    let best = 0;
    let bestValue = -Infinity;
    const offset = step * classes;
    for (let klass = 0; klass < classes; klass += 1) {
      const value = probs[offset + klass];
      if (value > bestValue) {
        bestValue = value;
        best = klass;
      }
    }
    if (best !== 0 && best !== previous) {
      text += alphabet[best];
      confidenceSum += bestValue;
      confidenceCount += 1;
    }
    previous = best;
  }
  return { text, confidence: confidenceCount ? confidenceSum / confidenceCount : 0 };
}

function failedRead(image, status) {
  return {
    pageNumber: image.pageNumber,
    rowNumber: image.rowNumber,
    raw: null,
    confidence: null,
    integer: null,
    kind: "failed",
    status,
  };
}

function releaseCapturedRgba(image) {
  if (image) image.rgba = null;
}

export function createCutNumberOcrSession({
  recognize,
  cache = null,
  cacheContext = null,
  attachBankInk = true,
} = {}) {
  const captured = [];
  let finished = false;
  return {
    onCutNumberRegion(reading) {
      if (finished || !reading?.pixels?.data) return;
      if (reading.reason !== "unique" && reading.reason !== "bank-mark") return;
      const region = reading.region && Number.isInteger(reading.region.x0)
        ? {
          x0: reading.region.x0,
          y0: reading.region.y0,
          x1: reading.region.x1,
          y1: reading.region.y1,
        }
        : null;
      captured.push({
        pageNumber: reading.pageNumber,
        rowNumber: reading.rowNumber,
        width: reading.pixels.width,
        height: reading.pixels.height,
        rgba: new Uint8ClampedArray(reading.pixels.data),
        region,
        bankProbe: reading.reason === "bank-mark",
      });
    },
    async finish({ shouldStop = null, onProgress = null } = {}) {
      if (finished) return [];
      finished = true;
      if (captured.length === 0) return [];
      if (typeof shouldStop === "function" && shouldStop()) return [];
      let recognizeImage = null;
      let loadError = null;
      if (typeof recognize === "function") {
        try {
          recognizeImage = await recognize();
        } catch (error) {
          loadError = error;
        }
      }
      const results = [];
      let hits = 0;
      let runs = 0;
      let inkMs = 0;
      let inkN = 0;
      const finishStarted = performance.now();
      const checkBefore = cache?.stats?.()?.checkMs ?? 0;
      const total = captured.length;
      const finalizeRead = (image, read) => {
        let next = { ...read, bankProbe: image.bankProbe === true };
        if (attachBankInk !== false) {
          try {
            next = attachBankInkToUniqueRead(image, read);
            inkMs += Number(next.inkMs) || 0;
            inkN += 1;
          } catch {
            next = read;
          }
        }
        releaseCapturedRgba(image);
        return next;
      };
      for (let index = 0; index < captured.length; index += 1) {
        const image = captured[index];
        if (typeof shouldStop === "function" && shouldStop()) {
          for (let rest = index; rest < captured.length; rest += 1) {
            releaseCapturedRgba(captured[rest]);
          }
          break;
        }
        if (typeof recognizeImage !== "function") {
          results.push(finalizeRead(image, failedRead(image, loadError ? "認識失敗" : "モデルなし")));
          if (typeof onProgress === "function") {
            onProgress({ done: index + 1, total, hits, runs, status: "error" });
          }
          continue;
        }
        try {
          const looked = cache?.lookup?.(image, cacheContext) ?? { hit: false };
          if (looked.hit && looked.read) {
            hits += 1;
            results.push(finalizeRead(image, looked.read));
            if (typeof onProgress === "function") {
              onProgress({ done: index + 1, total, hits, runs, status: "cache" });
            }
            continue;
          }
          const recognizeOnce = async () => {
            const decoded = await recognizeImage(image);
            const raw = String(decoded?.text ?? "");
            const interpreted = interpretCutNumber(raw);
            return {
              pageNumber: image.pageNumber,
              rowNumber: image.rowNumber,
              raw,
              confidence: Number.isFinite(decoded?.confidence) ? decoded.confidence : null,
              integer: interpreted.integer,
              kind: raw ? interpreted.kind : "unread",
              status: raw ? "ok" : "未読",
            };
          };
          const read = cache?.share
            ? await cache.share(image, cacheContext, async () => {
              runs += 1;
              const next = await recognizeOnce();
              cache.store(image, cacheContext, next);
              return next;
            })
            : await (async () => {
              runs += 1;
              return recognizeOnce();
            })();
          results.push(finalizeRead(image, read));
          if (typeof onProgress === "function") {
            onProgress({ done: index + 1, total, hits, runs, status: "ok" });
          }
        } catch {
          results.push(finalizeRead(image, failedRead(image, "認識失敗")));
          if (typeof onProgress === "function") {
            onProgress({ done: index + 1, total, hits, runs, status: "error" });
          }
        }
      }
      results.sort((left, right) => left.pageNumber - right.pageNumber || left.rowNumber - right.rowNumber);
      cache?.noteFinish?.({
        captured: captured.length,
        hits,
        runs,
        inkMs,
        inkN,
        finishMs: Math.round(performance.now() - finishStarted),
        checkMs: Math.round((cache?.stats?.()?.checkMs ?? 0) - checkBefore),
      });
      return results;
    },
  };
}

let recognizerPromise = null;
let recognizerMode = null;
let activeWorker = null;
let nextRequestId = 1;

function createMainThreadRecognizer() {
  return (async () => {
    const urls = cutNumberOcrAssetUrls();
    const ort = await import(urls.ortModule);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = urls.wasmDirectory;
    const [modelResponse, dictResponse] = await Promise.all([
      fetch(urls.model),
      fetch(urls.dictionary),
    ]);
    if (!modelResponse.ok || !dictResponse.ok) {
      throw new Error("番号モデルを読めません。");
    }
    const dict = await dictResponse.json();
    const bytes = new Uint8Array(await modelResponse.arrayBuffer());
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    const alphabet = ["blank", ...dict, " "];
    return async function recognizeImage(image) {
      const tensor = resizeNormRgba(image.rgba, image.width, image.height);
      const result = await session.run({
        x: new ort.Tensor("float32", tensor.data, [1, 3, 48, tensor.width]),
      });
      const output = result.fetch_name_0?.data ?? Object.values(result)[0]?.data;
      return decodeCtc(output, alphabet);
    };
  })();
}

function createWorkerRecognizer() {
  return (async () => {
    const workerUrl = new URL("./cut-number-ocr-worker.js", import.meta.url);
    const worker = new Worker(workerUrl, { type: "module" });
    activeWorker = worker;
    const pending = new Map();

    worker.onmessage = (event) => {
      const message = event.data ?? {};
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      if (message.ok) waiter.resolve(message);
      else waiter.reject(new Error(message.error || "認識失敗"));
    };
    worker.onerror = (event) => {
      const error = new Error(event?.message || "OCR Worker 失敗");
      for (const waiter of pending.values()) waiter.reject(error);
      pending.clear();
    };

    const call = (payload, transfer = []) => {
      const id = nextRequestId;
      nextRequestId += 1;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try {
          worker.postMessage({ ...payload, id }, transfer);
        } catch (error) {
          pending.delete(id);
          reject(error);
        }
      });
    };

    await call({ type: "init" });

    return async function recognizeImage(image) {
      const copy = new Uint8ClampedArray(image.rgba);
      const response = await call({
        type: "recognize",
        width: image.width,
        height: image.height,
        buffer: copy.buffer,
      }, [copy.buffer]);
      return {
        text: String(response.text ?? ""),
        confidence: Number.isFinite(response.confidence) ? response.confidence : 0,
      };
    };
  })();
}

export function resetBrowserCutNumberRecognizerForTests() {
  if (activeWorker) {
    try {
      activeWorker.terminate();
    } catch {
      // ignore
    }
  }
  activeWorker = null;
  recognizerPromise = null;
  recognizerMode = null;
}

export function loadBrowserCutNumberRecognizer({
  useWorker = true,
} = {}) {
  const mode = useWorker ? "worker" : "main";
  if (recognizerPromise && recognizerMode !== mode) {
    resetBrowserCutNumberRecognizerForTests();
  }
  if (!recognizerPromise) {
    recognizerMode = mode;
    recognizerPromise = (
      useWorker
        ? createWorkerRecognizer()
        : createMainThreadRecognizer()
    ).catch((error) => {
      recognizerPromise = null;
      recognizerMode = null;
      activeWorker = null;
      throw error;
    });
  }
  return recognizerPromise;
}
