import { zipSync } from "../vendor/fflate/browser.js";
import {
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  normalizeTimesheetShowCellNumbers,
  renderTimesheetSheet,
} from "./timesheet-renderer.js?v=ts-ink-1";
import { PAPER_COLOR } from "./timesheet-vector.js?v=ts-ink-1";
import { getTimesheetPaperColor } from "./timesheet-paper-settings.js?v=p-paper-667";
import { buildSheetView } from "./timesheet-model.js?v=p8-0&cr721=1&cr745=1";
import { renderHandwriting } from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr724=1&cr745=1";
import { PANEL_EXPORT_JPEG_QUALITY } from "./panel-export.js?v=p11-0";
import { orderCutsForPlayback } from "./cut-order.js";

export const TIMESHEET_EXPORT_PX_PER_MM = 8;
export const TIMESHEET_EXPORT_WIDTH_PX = Math.round(PAGE_WIDTH_MM * TIMESHEET_EXPORT_PX_PER_MM);
export const TIMESHEET_EXPORT_HEIGHT_PX = Math.round(PAGE_HEIGHT_MM * TIMESHEET_EXPORT_PX_PER_MM);
export const TIMESHEET_EXPORT_JPEG_QUALITY = PANEL_EXPORT_JPEG_QUALITY;
export const TIMESHEET_EXPORT_PAPER = PAPER_COLOR;
export const TIMESHEET_EXPORT_FORMAT_PDF = "pdf";
export const TIMESHEET_EXPORT_FORMAT_PNG = "png";
export const TIMESHEET_EXPORT_FORMAT_JPEG = "jpeg";
export const TIMESHEET_STALE_EXPORT_MESSAGE =
  "手書きの確認が必要なシートがあります。確認済みにしてから書き出してください。";
export const TIMESHEET_ALL_EMPTY_MESSAGE = "Cutがありません。";
export const TIMESHEET_ALL_STALE_ISSUE = "手書きの確認が必要です";
export const TIMESHEET_ZIP_STORE_LEVEL = 0;
export const TIMESHEET_ZIP_MIME = "application/zip";
export const TIMESHEET_ALL_ZIP_MESSAGE = "タイムシートZIPを作れません。";

function pad2(value) {
  return String(value).padStart(2, "0");
}

function sanitizePart(raw) {
  return String(raw ?? "")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTimesheetExportFormat(format) {
  const value = String(format ?? "").toLowerCase();
  if (value === TIMESHEET_EXPORT_FORMAT_PNG || value === "image/png") {
    return TIMESHEET_EXPORT_FORMAT_PNG;
  }
  if (
    value === TIMESHEET_EXPORT_FORMAT_JPEG ||
    value === "jpg" ||
    value === "image/jpeg"
  ) {
    return TIMESHEET_EXPORT_FORMAT_JPEG;
  }
  return TIMESHEET_EXPORT_FORMAT_PDF;
}

export function timesheetFileName(pdfFileName, cutNumber) {
  const withoutExt = sanitizePart(String(pdfFileName ?? "").replace(/\.pdf$/i, ""));
  let cut = sanitizePart(cutNumber);
  if (/^\d+$/.test(cut)) {
    cut = cut.padStart(3, "0");
  }
  if (!cut) {
    cut = "cut";
  }
  if (withoutExt) {
    return `${withoutExt}-cut${cut}-timesheet.pdf`;
  }
  const now = new Date();
  return `conte-rush-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-cut${cut}-timesheet.pdf`;
}

export function timesheetExportFileName({
  pdfFileName,
  cutNumber,
  format = TIMESHEET_EXPORT_FORMAT_PDF,
  sheetNumber = 1,
} = {}) {
  const pdfName = timesheetFileName(pdfFileName, cutNumber);
  const normalized = normalizeTimesheetExportFormat(format);
  if (normalized === TIMESHEET_EXPORT_FORMAT_PDF) {
    return pdfName;
  }
  const stem = pdfName.replace(/\.pdf$/i, "");
  const ext = normalized === TIMESHEET_EXPORT_FORMAT_JPEG ? "jpg" : "png";
  return `${stem}-sheet${pad2(sheetNumber)}.${ext}`;
}

export function timesheetAllFileName(pdfFileName) {
  const withoutExt = sanitizePart(String(pdfFileName ?? "").replace(/\.pdf$/i, ""));
  if (withoutExt) {
    return `${withoutExt}-timesheet-all.pdf`;
  }
  const now = new Date();
  return `conte-rush-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-timesheet-all.pdf`;
}

function datedTimesheetStem() {
  const now = new Date();
  return `conte-rush-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
}

export function timesheetAllZipFileName(pdfFileName, format = TIMESHEET_EXPORT_FORMAT_PNG) {
  const normalized = normalizeTimesheetExportFormat(format);
  const kind = normalized === TIMESHEET_EXPORT_FORMAT_JPEG ? "jpeg" : "png";
  const withoutExt = sanitizePart(String(pdfFileName ?? "").replace(/\.pdf$/i, ""));
  if (withoutExt) {
    return `${withoutExt}-timesheet-all-${kind}.zip`;
  }
  return `${datedTimesheetStem()}-timesheet-all-${kind}.zip`;
}

export function timesheetZipIndexWidth(count, minDigits = 3) {
  const maxIndex = Math.max(1, Number(count) || 1);
  return Math.max(minDigits, String(maxIndex).length);
}

export function timesheetZipSheetWidth(sheetTotal, minDigits = 2) {
  const maxSheet = Math.max(1, Number(sheetTotal) || 1);
  return Math.max(minDigits, String(maxSheet).length);
}

export function sanitizeTimesheetZipCutNumber(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "_")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/\.+$/, "")
    .replace(/[/\\]/g, "_");
  return cleaned || "cut";
}

export function timesheetAllZipEntryName({
  orderIndex,
  cutCount,
  cutNumber,
  sheetNumber = 1,
  maxSheetNumber = 1,
  format = TIMESHEET_EXPORT_FORMAT_PNG,
} = {}) {
  const normalized = normalizeTimesheetExportFormat(format);
  const ext = normalized === TIMESHEET_EXPORT_FORMAT_JPEG ? "jpg" : "png";
  const index = String(Math.max(1, Number(orderIndex) || 1)).padStart(
    timesheetZipIndexWidth(cutCount),
    "0",
  );
  const sheet = String(Math.max(1, Number(sheetNumber) || 1)).padStart(
    timesheetZipSheetWidth(maxSheetNumber),
    "0",
  );
  const display = sanitizeTimesheetZipCutNumber(cutNumber);
  const name = `${index}-cut-${display}-timesheet-sheet${sheet}.${ext}`;
  if (
    name.includes("/") ||
    name.includes("\\") ||
    name.includes("\0") ||
    name === "." ||
    name === ".."
  ) {
    throw new Error(TIMESHEET_ALL_ZIP_MESSAGE);
  }
  return name;
}

export function zipTimesheetImageEntries(files = {}) {
  const data = Object.create(null);
  for (const [name, bytes] of Object.entries(files)) {
    if (
      typeof name !== "string" ||
      name.length === 0 ||
      name.includes("/") ||
      name.includes("\\") ||
      name.includes("\0")
    ) {
      throw new Error(TIMESHEET_ALL_ZIP_MESSAGE);
    }
    data[name] = [bytes, { level: TIMESHEET_ZIP_STORE_LEVEL }];
  }
  return zipSync(data);
}

export async function timesheetEncodedBytes(encoded) {
  if (encoded instanceof Uint8Array) {
    return encoded;
  }
  if (encoded instanceof ArrayBuffer) {
    return new Uint8Array(encoded);
  }
  if (encoded && typeof encoded.arrayBuffer === "function") {
    return new Uint8Array(await encoded.arrayBuffer());
  }
  throw new Error("タイムシート画像を作れませんでした。");
}

export function formatTimesheetAllExportIssues(issues = []) {
  const lines = issues.map((issue) => {
    const number = issue.cutNumber ? `CUT ${issue.cutNumber}` : "CUT";
    return `${number} — ${issue.message}`;
  });
  return ["全Cutを書き出せません。", "確認が必要なCut:", ...lines].join("\n");
}

function annotationForSheet(getAnnotation, cutId, sheetIndex) {
  if (typeof getAnnotation !== "function") {
    return null;
  }
  return getAnnotation(cutId, sheetIndex) ?? null;
}

export function inspectTimesheetExport({
  timesheetCutId,
  model,
  getAnnotation,
  fingerprintForSheet,
} = {}) {
  if (!timesheetCutId) {
    return { ok: false, message: "Cutを選んでください。" };
  }
  if (!model?.ok) {
    return {
      ok: false,
      message: model?.message ?? "タイムシートを作れません。",
    };
  }
  if (model.cutId && model.cutId !== timesheetCutId) {
    return { ok: false, message: "Cutを選んでください。" };
  }
  if (!Number.isInteger(model.sheetTotal) || model.sheetTotal < 1) {
    return { ok: false, message: "タイムシートを作れません。" };
  }
  for (let sheetIndex = 0; sheetIndex < model.sheetTotal; sheetIndex += 1) {
    const view = buildSheetView(model, sheetIndex);
    if (!view) {
      return { ok: false, message: `シート ${sheetIndex + 1} を作れません。` };
    }
    const stored = annotationForSheet(getAnnotation, timesheetCutId, sheetIndex);
    const strokes = stored?.strokes ?? [];
    if (strokes.length === 0) {
      continue;
    }
    const current = typeof fingerprintForSheet === "function"
      ? String(fingerprintForSheet(sheetIndex) ?? "")
      : "";
    if (String(stored.sourceFingerprint ?? "") !== current) {
      return {
        ok: false,
        stale: true,
        message: TIMESHEET_STALE_EXPORT_MESSAGE,
      };
    }
  }
  return {
    ok: true,
    cutId: timesheetCutId,
    sheetTotal: model.sheetTotal,
  };
}

export function ensureOpaqueTimesheetPaper(
  canvas,
  fill = getTimesheetPaperColor(),
) {
  if (!canvas?.getContext) {
    return canvas;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }
  ctx.save?.();
  if (typeof ctx.setTransform === "function") {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore?.();
  return canvas;
}

export function composeTimesheetExportSheet(
  model,
  sheetIndex,
  strokes = [],
  {
    renderSheet = renderTimesheetSheet,
    paintInk = renderHandwriting,
    pxPerMm = TIMESHEET_EXPORT_PX_PER_MM,
    showCellNumbers,
  } = {},
) {
  const view = buildSheetView(model, sheetIndex);
  if (!view) {
    return null;
  }
  const canvas = renderSheet(view, pxPerMm, {
    showCellNumbers: normalizeTimesheetShowCellNumbers(showCellNumbers),
  });
  if (!canvas) {
    return null;
  }
  const width = canvas.width;
  const height = canvas.height;
  const ink = Array.isArray(strokes) ? strokes : [];
  if (ink.length > 0) {
    const ctx = canvas.getContext?.("2d");
    if (ctx && typeof ctx.setTransform === "function") {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    paintInk(ctx, ink, width, height);
  }
  return { canvas, view, width, height, sheetIndex };
}

export function canvasToTimesheetBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    if (!canvas?.toBlob) {
      reject(new Error("タイムシート画像を作れませんでした。"));
      return;
    }
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("タイムシート画像を作れませんでした。"));
          return;
        }
        resolve(blob);
      },
      type,
      quality,
    );
  });
}

export async function encodeTimesheetExportSheet(canvas, format) {
  const normalized = normalizeTimesheetExportFormat(format);
  if (normalized === TIMESHEET_EXPORT_FORMAT_JPEG) {
    ensureOpaqueTimesheetPaper(canvas);
    return canvasToTimesheetBlob(
      canvas,
      "image/jpeg",
      TIMESHEET_EXPORT_JPEG_QUALITY,
    );
  }
  return canvasToTimesheetBlob(canvas, "image/png");
}

export async function exportTimesheetCut({
  timesheetCutId,
  model,
  format = TIMESHEET_EXPORT_FORMAT_PDF,
  pdfFileName,
  getAnnotation,
  fingerprintForSheet,
  buildPdf,
  composeSheet = composeTimesheetExportSheet,
  encodeSheet = encodeTimesheetExportSheet,
  showCellNumbers,
} = {}) {
  const check = inspectTimesheetExport({
    timesheetCutId,
    model,
    getAnnotation,
    fingerprintForSheet,
  });
  if (!check.ok) {
    return check;
  }
  const normalized = normalizeTimesheetExportFormat(format);
  const cutNumber = model.cutNumber;
  const strokesForSheet = (sheetIndex) =>
    annotationForSheet(getAnnotation, timesheetCutId, sheetIndex)?.strokes ?? [];
  const paintOptions = {
    showCellNumbers: normalizeTimesheetShowCellNumbers(showCellNumbers),
  };
  if (normalized === TIMESHEET_EXPORT_FORMAT_PDF) {
    if (typeof buildPdf !== "function") {
      return { ok: false, message: "タイムシートPDFを作れません。" };
    }
    const blob = await buildPdf(model, { strokesForSheet, ...paintOptions });
    return {
      ok: true,
      cutId: timesheetCutId,
      files: [
        {
          blob,
          fileName: timesheetExportFileName({
            pdfFileName,
            cutNumber,
            format: TIMESHEET_EXPORT_FORMAT_PDF,
          }),
        },
      ],
    };
  }
  const files = [];
  for (let sheetIndex = 0; sheetIndex < model.sheetTotal; sheetIndex += 1) {
    const composed = composeSheet(
      model,
      sheetIndex,
      strokesForSheet(sheetIndex),
      paintOptions,
    );
    if (!composed?.canvas) {
      return { ok: false, message: `シート ${sheetIndex + 1} を作れません。` };
    }
    const blob = await encodeSheet(composed.canvas, normalized);
    files.push({
      blob,
      fileName: timesheetExportFileName({
        pdfFileName,
        cutNumber,
        format: normalized,
        sheetNumber: sheetIndex + 1,
      }),
    });
  }
  return {
    ok: true,
    cutId: timesheetCutId,
    files,
  };
}

export function inspectTimesheetAllExport({
  cuts,
  modelForCut,
  getAnnotation,
  fingerprintForCutSheet,
  orderCuts = orderCutsForPlayback,
} = {}) {
  const ordered = orderCuts(cuts ?? []);
  if (ordered.length === 0) {
    return {
      ok: false,
      message: TIMESHEET_ALL_EMPTY_MESSAGE,
      issues: [],
      cuts: [],
      sheetTotal: 0,
    };
  }
  const issues = [];
  const ready = [];
  for (const cut of ordered) {
    const model = typeof modelForCut === "function"
      ? modelForCut(cut.id)
      : { ok: false, message: "タイムシートを作れません。", cutId: cut.id };
    const check = inspectTimesheetExport({
      timesheetCutId: cut.id,
      model,
      getAnnotation,
      fingerprintForSheet: (sheetIndex) =>
        typeof fingerprintForCutSheet === "function"
          ? fingerprintForCutSheet(cut.id, sheetIndex)
          : "",
    });
    if (!check.ok) {
      issues.push({
        cutId: cut.id,
        cutNumber: cut.cutNumber ?? model?.cutNumber ?? "",
        message: check.stale ? TIMESHEET_ALL_STALE_ISSUE : check.message,
        stale: Boolean(check.stale),
      });
      continue;
    }
    ready.push({
      cutId: cut.id,
      cutNumber: model.cutNumber ?? cut.cutNumber,
      model,
      sheetTotal: check.sheetTotal,
    });
  }
  if (issues.length > 0) {
    return {
      ok: false,
      issues,
      cuts: ready,
      sheetTotal: 0,
      message: formatTimesheetAllExportIssues(issues),
    };
  }
  return {
    ok: true,
    issues: [],
    cuts: ready,
    sheetTotal: ready.reduce((sum, item) => sum + item.sheetTotal, 0),
  };
}

function releaseTimesheetCanvas(canvas) {
  if (!canvas) {
    return;
  }
  canvas.width = 0;
  canvas.height = 0;
}

export async function exportTimesheetAllCuts({
  cuts,
  format = TIMESHEET_EXPORT_FORMAT_PDF,
  pdfFileName,
  modelForCut,
  getAnnotation,
  fingerprintForCutSheet,
  orderCuts = orderCutsForPlayback,
  buildAllPdf,
  composeSheet = composeTimesheetExportSheet,
  encodeSheet = encodeTimesheetExportSheet,
  buildAllZip = zipTimesheetImageEntries,
  onFile,
  onProgress,
  showCellNumbers,
} = {}) {
  const preflight = inspectTimesheetAllExport({
    cuts,
    modelForCut,
    getAnnotation,
    fingerprintForCutSheet,
    orderCuts,
  });
  if (!preflight.ok) {
    return preflight;
  }
  const normalized = normalizeTimesheetExportFormat(format);
  const strokesForSheet = (cutId, sheetIndex) =>
    annotationForSheet(getAnnotation, cutId, sheetIndex)?.strokes ?? [];
  const paintOptions = {
    showCellNumbers: normalizeTimesheetShowCellNumbers(showCellNumbers),
  };
  let done = 0;
  const total = Math.max(1, preflight.sheetTotal);
  const report = () => {
    onProgress?.({ done, total });
  };
  report();
  if (normalized === TIMESHEET_EXPORT_FORMAT_PDF) {
    if (typeof buildAllPdf !== "function") {
      return { ok: false, message: "タイムシートPDFを作れません。" };
    }
    const blob = await buildAllPdf(
      preflight.cuts.map((item) => item.model),
      {
        strokesForCutSheet: (cutId, sheetIndex) => strokesForSheet(cutId, sheetIndex),
        ...paintOptions,
        onProgress: ({ done: pageDone, total: pageTotal }) => {
          done = pageDone;
          onProgress?.({ done: pageDone, total: pageTotal || total });
        },
      },
    );
    const file = {
      blob,
      fileName: timesheetAllFileName(pdfFileName),
    };
    await onFile?.(file);
    return {
      ok: true,
      files: [file],
      sheetTotal: preflight.sheetTotal,
    };
  }
  const entries = Object.create(null);
  const entryNames = [];
  const cutCount = preflight.cuts.length;
  const maxSheetNumber = Math.max(
    1,
    ...preflight.cuts.map((item) => item.sheetTotal),
  );
  try {
    for (let cutOffset = 0; cutOffset < preflight.cuts.length; cutOffset += 1) {
      const item = preflight.cuts[cutOffset];
      const orderIndex = cutOffset + 1;
      for (let sheetIndex = 0; sheetIndex < item.sheetTotal; sheetIndex += 1) {
        const composed = composeSheet(
          item.model,
          sheetIndex,
          strokesForSheet(item.cutId, sheetIndex),
          paintOptions,
        );
        if (!composed?.canvas) {
          return { ok: false, message: `シート ${sheetIndex + 1} を作れません。` };
        }
        let encoded;
        try {
          encoded = await encodeSheet(composed.canvas, normalized);
        } catch {
          return { ok: false, message: "タイムシート画像を作れませんでした。" };
        } finally {
          releaseTimesheetCanvas(composed.canvas);
        }
        let bytes;
        try {
          bytes = await timesheetEncodedBytes(encoded);
        } catch {
          return { ok: false, message: "タイムシート画像を作れませんでした。" };
        }
        const entryName = timesheetAllZipEntryName({
          orderIndex,
          cutCount,
          cutNumber: item.cutNumber,
          sheetNumber: sheetIndex + 1,
          maxSheetNumber,
          format: normalized,
        });
        if (Object.prototype.hasOwnProperty.call(entries, entryName)) {
          return { ok: false, message: TIMESHEET_ALL_ZIP_MESSAGE };
        }
        entries[entryName] = bytes;
        entryNames.push(entryName);
        done += 1;
        onProgress?.({ done, total, phase: "sheets" });
      }
    }
    onProgress?.({ done, total, phase: "zip" });
    if (typeof buildAllZip !== "function") {
      return { ok: false, message: TIMESHEET_ALL_ZIP_MESSAGE };
    }
    let packed;
    try {
      packed = buildAllZip(entries);
    } catch {
      return { ok: false, message: TIMESHEET_ALL_ZIP_MESSAGE };
    }
    const file = {
      blob: new Blob([packed], { type: TIMESHEET_ZIP_MIME }),
      fileName: timesheetAllZipFileName(pdfFileName, normalized),
    };
    await onFile?.(file);
    return {
      ok: true,
      files: [file],
      sheetTotal: preflight.sheetTotal,
      entryNames,
    };
  } finally {
    for (const name of Object.keys(entries)) {
      delete entries[name];
    }
  }
}
