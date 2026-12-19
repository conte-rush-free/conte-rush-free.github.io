import { hashPdfBytes } from "./pdf-source-identity.js?v=p-integrity-1";
import * as pdfjsLib from "../vendor/pdfjs-dist/pdf.min.mjs";

export const PDFJS_VERSION = "4.10.38";
const WORKER_SRC = new URL("../vendor/pdfjs-dist/pdf.worker.min.mjs", import.meta.url)
  .href;

pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_SRC;

function isPdfFile(file) {
  if (file.type === "application/pdf") {
    return true;
  }
  return file.name.toLowerCase().endsWith(".pdf");
}

export async function loadPdfFromFile(file, options = {}) {
  if (!file) {
    throw new Error("ファイルが選択されていません。");
  }
  if (!isPdfFile(file) && !options.restoring) {
    throw new Error("PDFファイルを選択してください。");
  }

  const buffer = await file.arrayBuffer();
  if (buffer.byteLength < 1) {
    throw new Error("PDFファイルを読み込めませんでした。");
  }
  const sourcePdfSha256 = await hashPdfBytes(buffer);
  const data = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data });
  const document = await loadingTask.promise;

  return {
    document,
    pageCount: document.numPages,
    sourcePdfSha256,
  };
}

export const ACQUIRE_ISOLATED_PDF_DOCUMENT_GLOBAL = "__CONTE_RUSH_ACQUIRE_ISOLATED_PDF_DOCUMENT";

export function isAcquireIsolatedPdfDocumentEnabled() {
  try {
    return globalThis[ACQUIRE_ISOLATED_PDF_DOCUMENT_GLOBAL] === true;
  } catch {
    return false;
  }
}

export async function openPdfDocumentFromExisting(pdfDocument) {
  if (!pdfDocument || typeof pdfDocument.getData !== "function") {
    throw new Error("PDFドキュメントを複製できません。");
  }
  const raw = await pdfDocument.getData();
  const data = new Uint8Array(raw.byteLength);
  data.set(raw);
  const loadingTask = pdfjsLib.getDocument({ data });
  return loadingTask.promise;
}

export async function destroyPdfDocument(pdfDocument) {
  if (!pdfDocument) {
    return;
  }
  try {
    await pdfDocument.destroy();
  } catch (error) {
    console.warn("PDFドキュメントの破棄に失敗しました。", error);
  }
}
