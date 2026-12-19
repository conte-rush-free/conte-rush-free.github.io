import { PAGE_HEIGHT_PT, PAGE_WIDTH_PT, mmToPt, ptFromTop } from "./timesheet-layout.js";
import { TEXT_COLOR, hexRgb } from "./timesheet-vector.js";

function pdfEscape(text) {
  return String(text ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function isAscii(text) {
  return /^[\x20-\x7E]*$/.test(String(text ?? ""));
}

function rgbOp(hex) {
  const { r, g, b } = hexRgb(hex);
  return `${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)} RG`;
}

function fillRgbOp(hex) {
  const { r, g, b } = hexRgb(hex);
  return `${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)} rg`;
}

function contentStream(ops) {
  const lines = ["q"];
  const texts = [];
  for (const op of ops) {
    if (op.type === "fill") {
      lines.push(fillRgbOp(op.color));
      lines.push(
        `${mmToPt(op.x).toFixed(3)} ${ptFromTop(op.y + op.height).toFixed(3)} ${mmToPt(op.width).toFixed(3)} ${mmToPt(op.height).toFixed(3)} re f`,
      );
      continue;
    }
    if (op.type === "rect") {
      lines.push(rgbOp(op.color));
      lines.push(`${mmToPt(op.widthMm).toFixed(3)} w`);
      lines.push(
        `${mmToPt(op.x).toFixed(3)} ${ptFromTop(op.y + op.height).toFixed(3)} ${mmToPt(op.width).toFixed(3)} ${mmToPt(op.height).toFixed(3)} re S`,
      );
      continue;
    }
    if (op.type === "vline") {
      const y1 = Math.min(op.y1, op.y2);
      const y2 = Math.max(op.y1, op.y2);
      lines.push(rgbOp(op.color));
      lines.push(`${mmToPt(op.widthMm).toFixed(3)} w`);
      lines.push(
        `${mmToPt(op.x).toFixed(3)} ${ptFromTop(y2).toFixed(3)} m ${mmToPt(op.x).toFixed(3)} ${ptFromTop(y1).toFixed(3)} l S`,
      );
      continue;
    }
    if (op.type === "hline") {
      lines.push(rgbOp(op.color));
      lines.push(`${mmToPt(op.widthMm).toFixed(3)} w`);
      lines.push(
        `${mmToPt(op.x1).toFixed(3)} ${ptFromTop(op.y).toFixed(3)} m ${mmToPt(op.x2).toFixed(3)} ${ptFromTop(op.y).toFixed(3)} l S`,
      );
      continue;
    }
    if (op.type === "text") {
      const text = String(op.text ?? "");
      if (!text) {
        continue;
      }
      texts.push(text);
      if (!isAscii(text)) {
        continue;
      }
      const size = mmToPt(op.sizeMm ?? 2.4);
      let x = mmToPt(op.x);
      const approx = text.length * size * 0.5;
      if (op.align === "center") {
        x -= approx / 2;
      } else if (op.align === "right") {
        x -= approx;
      }
      const y = ptFromTop(op.y) - size * 0.35;
      lines.push("BT");
      lines.push(`/F1 ${size.toFixed(3)} Tf`);
      lines.push(fillRgbOp(op.color ?? TEXT_COLOR));
      lines.push(`1 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)} Tm`);
      lines.push(`(${pdfEscape(text)}) Tj`);
      lines.push("ET");
    }
  }
  lines.push("Q");
  return { stream: lines.join("\n"), texts };
}

export function encodeTimesheetPdf(pagesOps, { widthPt = PAGE_WIDTH_PT, heightPt = PAGE_HEIGHT_PT } = {}) {
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];
  const allTexts = [];
  for (const ops of pagesOps) {
    const { stream, texts } = contentStream(ops);
    allTexts.push(...texts);
    const streamId = add(
      `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    );
    const pageId = add(
      `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${widthPt.toFixed(3)} ${heightPt.toFixed(3)}] /Contents ${streamId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`,
    );
    pageIds.push(pageId);
  }
  const kids = pageIds.map((id) => `${id} 0 R`).join(" ");
  const pagesId = add(`<< /Type /Pages /Kids [ ${kids} ] /Count ${pageIds.length} >>`);
  for (const pageId of pageIds) {
    objects[pageId - 1] = objects[pageId - 1].replace("/Parent 0 0 R", `/Parent ${pagesId} 0 R`);
  }
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const textIndex = allTexts.join("\n");
  const metaId = add(
    `<< /Length ${Buffer.byteLength(textIndex, "utf8")} >>\nstream\n${textIndex}\nendstream`,
  );
  void metaId;
  let out = "%PDF-1.4\n";
  const xref = [0];
  for (let i = 0; i < objects.length; i += 1) {
    xref.push(Buffer.byteLength(out, "utf8"));
    out += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(out, "utf8");
  out += `xref\n0 ${objects.length + 1}\n`;
  out += "0000000000 65535 f \n";
  for (let i = 1; i < xref.length; i += 1) {
    out += `${String(xref[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return {
    bytes: Buffer.from(out, "utf8"),
    pageCount: pageIds.length,
    texts: allTexts,
  };
}

export function pdfLooksValid(bytes) {
  const text = Buffer.from(bytes).subarray(0, 16).toString("latin1");
  const tail = Buffer.from(bytes).subarray(-32).toString("latin1");
  return text.startsWith("%PDF-") && tail.includes("%%EOF");
}
