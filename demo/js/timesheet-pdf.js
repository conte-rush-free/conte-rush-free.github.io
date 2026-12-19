import { PDFDocument } from "../vendor/pdf-lib/pdf-lib.esm.min.js";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./timesheet-renderer.js?v=ts-ink-1";
import {
  composeTimesheetExportSheet,
  timesheetFileName,
} from "./timesheet-export.js?v=p-integrity-1";

export { timesheetFileName };
export const PDF_LIB_VERSION = "1.17.1";
export const PRINT_PX_PER_MM = 8;

const MM_TO_PT = 72 / 25.4;
export const PAGE_WIDTH_PT = PAGE_WIDTH_MM * MM_TO_PT;
export const PAGE_HEIGHT_PT = PAGE_HEIGHT_MM * MM_TO_PT;

function canvasToPngBytes(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("タイムシート画像を作れませんでした。"));
          return;
        }
        blob.arrayBuffer().then(resolve, reject);
      },
      "image/png",
    );
  });
}

function releaseCanvas(canvas) {
  if (!canvas) {
    return;
  }
  canvas.width = 0;
  canvas.height = 0;
}

async function addComposedSheet(pdfDoc, model, sheetIndex, strokes, options = {}) {
  const composed = composeTimesheetExportSheet(model, sheetIndex, strokes, options);
  if (!composed?.canvas) {
    throw new Error(`シート ${sheetIndex + 1} を作れません。`);
  }
  const png = await canvasToPngBytes(composed.canvas);
  releaseCanvas(composed.canvas);
  const image = await pdfDoc.embedPng(png);
  const page = pdfDoc.addPage([PAGE_WIDTH_PT, PAGE_HEIGHT_PT]);
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: PAGE_WIDTH_PT,
    height: PAGE_HEIGHT_PT,
  });
}

export async function buildTimesheetPdf(
  model,
  { onProgress, strokesForSheet, showCellNumbers } = {},
) {
  if (!model?.ok) {
    throw new Error(model?.message ?? "タイムシートを作れません。");
  }
  const pdfDoc = await PDFDocument.create();
  for (let sheetIndex = 0; sheetIndex < model.sheetTotal; sheetIndex += 1) {
    onProgress?.({ sheetIndex, sheetTotal: model.sheetTotal });
    await addComposedSheet(
      pdfDoc,
      model,
      sheetIndex,
      strokesForSheet?.(sheetIndex) ?? [],
      { showCellNumbers },
    );
  }
  const bytes = await pdfDoc.save();
  return new Blob([bytes], { type: "application/pdf" });
}

export async function buildTimesheetAllPdf(
  models,
  { onProgress, strokesForCutSheet, showCellNumbers } = {},
) {
  const list = Array.isArray(models) ? models : [];
  if (list.length === 0) {
    throw new Error("Cutがありません。");
  }
  const pdfDoc = await PDFDocument.create();
  const sheetTotal = list.reduce((sum, model) => sum + (model?.sheetTotal ?? 0), 0);
  let done = 0;
  for (const model of list) {
    if (!model?.ok) {
      throw new Error(model?.message ?? "タイムシートを作れません。");
    }
    for (let sheetIndex = 0; sheetIndex < model.sheetTotal; sheetIndex += 1) {
      const strokes = strokesForCutSheet?.(model.cutId, sheetIndex) ?? [];
      await addComposedSheet(pdfDoc, model, sheetIndex, strokes, {
        showCellNumbers,
      });
      done += 1;
      onProgress?.({ done, total: sheetTotal, cutId: model.cutId, sheetIndex });
    }
  }
  const bytes = await pdfDoc.save();
  return new Blob([bytes], { type: "application/pdf" });
}
