// Cut-number OCR inference runs here so the page thread stays free.
// Preprocess, dictionary, and CTC decode match cut-number-ocr.js.

import { cutNumberOcrAssetUrls, decodeCtc, resizeNormRgba } from "./cut-number-ocr.js";

let ort = null;
let session = null;
let alphabet = null;

async function ensureModel() {
  if (session && alphabet && ort) return;
  const urls = cutNumberOcrAssetUrls();
  ort = await import(urls.ortModule);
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
  session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  alphabet = ["blank", ...dict, " "];
}

async function recognize(message) {
  await ensureModel();
  const rgba = new Uint8ClampedArray(message.buffer);
  const tensor = resizeNormRgba(rgba, message.width, message.height);
  const result = await session.run({
    x: new ort.Tensor("float32", tensor.data, [1, 3, 48, tensor.width]),
  });
  const output = result.fetch_name_0?.data ?? Object.values(result)[0]?.data;
  return decodeCtc(output, alphabet);
}

self.onmessage = async (event) => {
  const message = event.data ?? {};
  const id = message.id;
  try {
    if (message.type === "init") {
      await ensureModel();
      self.postMessage({ id, ok: true, type: "init" });
      return;
    }
    if (message.type === "recognize") {
      const decoded = await recognize(message);
      self.postMessage({
        id,
        ok: true,
        type: "recognize",
        text: decoded.text,
        confidence: decoded.confidence,
      });
      return;
    }
    throw new Error("未知のOCR要求です。");
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      type: message.type ?? "error",
      error: error?.message ? String(error.message) : "認識失敗",
    });
  }
};
