import { PDFDocument, StandardFonts, rgb } from "../vendor/pdf-lib/pdf-lib.esm.min.js";
import {
  PAGE_HEIGHT_PT,
  PAGE_WIDTH_PT,
  mmToPt,
  ptFromTop,
} from "./timesheet-layout.js?v=ts-0";
import { buildXdtsSheetView } from "./xdts-timesheet.js?v=ts-02";
import {
  TEXT_COLOR,
  collectTimesheetOps,
  hexRgb,
} from "./timesheet-vector.js?v=ts-ink-1";
import { loadTimesheetPdfFont } from "./timesheet-pdf-font.js?v=ts-02";

export const PDF_LIB_VERSION = "1.17.1";

function pad2(value) {
  return String(value).padStart(2, "0");
}

function sanitizePart(raw) {
  return String(raw ?? "")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

export function xdtsTimesheetFileName(sourceName, cutNumber) {
  const withoutExt = sanitizePart(String(sourceName ?? "").replace(/\.(xdts|json)$/i, ""));
  let cut = sanitizePart(cutNumber);
  if (/^\d+$/.test(cut)) {
    cut = cut.padStart(3, "0");
  }
  if (withoutExt && cut) {
    return `${withoutExt}-cut${cut}-timesheet.pdf`;
  }
  if (withoutExt) {
    return `${withoutExt}-timesheet.pdf`;
  }
  const now = new Date();
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  if (cut) {
    return `conte-rush-${stamp}-cut${cut}-xdts-timesheet.pdf`;
  }
  return `conte-rush-${stamp}-xdts-timesheet.pdf`;
}

function color(hex) {
  const { r, g, b } = hexRgb(hex);
  return rgb(r, g, b);
}

function needsCustomFont(text) {
  return /[^\x00-\x7F]/.test(String(text ?? ""));
}

function drawOpsOnPage(page, ops, fonts) {
  for (const op of ops) {
    if (op.type === "fill") {
      page.drawRectangle({
        x: mmToPt(op.x),
        y: ptFromTop(op.y + op.height),
        width: mmToPt(op.width),
        height: mmToPt(op.height),
        color: color(op.color),
      });
      continue;
    }
    if (op.type === "rect") {
      page.drawRectangle({
        x: mmToPt(op.x),
        y: ptFromTop(op.y + op.height),
        width: mmToPt(op.width),
        height: mmToPt(op.height),
        borderColor: color(op.color),
        borderWidth: mmToPt(op.widthMm),
        color: undefined,
      });
      continue;
    }
    if (op.type === "vline") {
      const y1 = Math.min(op.y1, op.y2);
      const y2 = Math.max(op.y1, op.y2);
      page.drawLine({
        start: { x: mmToPt(op.x), y: ptFromTop(y2) },
        end: { x: mmToPt(op.x), y: ptFromTop(y1) },
        thickness: mmToPt(op.widthMm),
        color: color(op.color),
      });
      continue;
    }
    if (op.type === "hline") {
      page.drawLine({
        start: { x: mmToPt(op.x1), y: ptFromTop(op.y) },
        end: { x: mmToPt(op.x2), y: ptFromTop(op.y) },
        thickness: mmToPt(op.widthMm),
        color: color(op.color),
      });
      continue;
    }
    if (op.type === "text") {
      const text = String(op.text ?? "");
      if (!text) {
        continue;
      }
      const size = mmToPt(op.sizeMm ?? 2.4);
      const font =
        needsCustomFont(text) && fonts.jp
          ? fonts.jp
          : op.bold
            ? fonts.bold
            : fonts.regular;
      if (needsCustomFont(text) && font === fonts.regular && !fonts.jp) {
        continue;
      }
      const width = font.widthOfTextAtSize(text, size);
      let x = mmToPt(op.x);
      if (op.align === "center") {
        x -= width / 2;
      } else if (op.align === "right") {
        x -= width;
      }
      page.drawText(text, {
        x,
        y: ptFromTop(op.y) - size * 0.35,
        size,
        font,
        color: color(op.color ?? TEXT_COLOR),
      });
    }
  }
}

export async function buildXdtsTimesheetPdf(model, { onProgress } = {}) {
  if (!model?.ok) {
    throw new Error(model?.message ?? "タイムシートを作れません。");
  }
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    jp: null,
    japanese: "missing",
  };
  const loaded = await loadTimesheetPdfFont(pdfDoc);
  if (loaded.ok) {
    fonts.jp = loaded.font;
    fonts.japanese = loaded.source;
  } else {
    fonts.japanese = loaded.message;
  }
  for (let sheetIndex = 0; sheetIndex < model.sheetTotal; sheetIndex += 1) {
    onProgress?.({ sheetIndex, sheetTotal: model.sheetTotal });
    const view = buildXdtsSheetView(model, sheetIndex);
    const ops = collectTimesheetOps(view.header, view.textMarks);
    const page = pdfDoc.addPage([PAGE_WIDTH_PT, PAGE_HEIGHT_PT]);
    drawOpsOnPage(page, ops, fonts);
  }
  const bytes = await pdfDoc.save();
  return {
    blob: new Blob([bytes], { type: "application/pdf" }),
    bytes,
    pageCount: model.sheetTotal,
    japanese: fonts.japanese,
  };
}
