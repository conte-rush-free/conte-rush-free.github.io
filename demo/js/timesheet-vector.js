import { FRAMES_PER_SECOND } from "./duration.js";
import {
  LAYOUT,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  TIMESHEET_FRAMES_PER_BLOCK,
  blockGeometry,
  columnLayout,
  headerColumns,
  sheetBox,
} from "./timesheet-layout.js";
import {
  DEFAULT_TIMESHEET_PAPER_COLOR,
  getTimesheetPaperColor,
} from "./timesheet-paper-settings.js?v=p-paper-667";

export const PAPER_COLOR = DEFAULT_TIMESHEET_PAPER_COLOR;
export const INK = "#b85a3c";
export const INK_DARK = "#7a2c1c";
export const TEXT_COLOR = "#000000";

export const LINE_HAIR = 0.07;
export const LINE_COL = 0.2;
export const LINE_24 = 0.42;
export const LINE_OUTER = 0.58;
export const LINE_HOLD = 0.28;

export function hexRgb(hex) {
  const value = hex.replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255,
  };
}

export function drawTimesheetForm(painter, header) {
  painter.fillPaper();
  drawHeader(painter, header);
  for (const side of ["left", "right"]) {
    const block = blockGeometry(side);
    const cols = columnLayout(block);
    drawColHeaders(painter, cols, block);
    drawBlockGrid(painter, block, cols, side);
  }
}

export function drawTimesheetTextMarks(painter, textMarks) {
  for (const mark of textMarks ?? []) {
    if (mark?.kind === "continue") {
      if (!Number.isFinite(mark.cx) || !Number.isFinite(mark.y) || !Number.isFinite(mark.height)) {
        continue;
      }
      painter.vline(mark.cx, mark.y, mark.y + mark.height, LINE_HOLD, TEXT_COLOR);
      continue;
    }
    if (!mark?.value) {
      continue;
    }
    painter.text(mark.value, mark.cx, mark.cy, {
      sizeMm: mark.sizeMm ?? (mark.kind === "empty-start" ? 1.42 : 1.72),
      align: "center",
      bold: true,
      color: TEXT_COLOR,
    });
  }
}

function drawHeader(painter, header) {
  const y = LAYOUT.headerTop;
  const h = LAYOUT.headerHeight;
  const cols = headerColumns();
  const mainX = cols[0].x;
  const mainW = cols[cols.length - 1].x + cols[cols.length - 1].width - mainX;
  const sheet = sheetBox();
  painter.strokeRect(mainX, y, mainW, h, LINE_OUTER, INK_DARK);
  painter.strokeRect(sheet.x, y, sheet.width, h, LINE_OUTER, INK_DARK);
  const labelY = y + h * 0.28;
  const valueY = y + h * 0.68;
  const splitY = y + h * 0.46;
  const values = {
    episode: header.episodeNumber,
    title: header.title,
    cut: header.cutNumber,
    sec: header.durationLabel,
    genga: "",
    satsuei: "",
  };
  painter.hline(mainX, mainX + mainW, splitY, LINE_HAIR, INK);
  painter.hline(sheet.x, sheet.x + sheet.width, splitY, LINE_HAIR, INK);
  for (let i = 0; i < cols.length; i += 1) {
    const col = cols[i];
    if (i > 0) {
      painter.vline(col.x, y, y + h, LINE_COL, INK);
    }
    painter.text(col.label, col.x + col.width / 2, labelY, {
      sizeMm: 1.55,
      align: "center",
      color: TEXT_COLOR,
    });
    painter.text(values[col.key], col.x + col.width / 2, valueY, {
      sizeMm: col.key === "title" ? 3.05 : 2.95,
      align: "center",
      bold: true,
      color: TEXT_COLOR,
    });
  }
  painter.text("シート", sheet.x + sheet.width / 2, labelY, {
    sizeMm: 1.55,
    align: "center",
    color: TEXT_COLOR,
  });
  painter.text(header.sheetLabel, sheet.x + sheet.width / 2, valueY, {
    sizeMm: 2.95,
    align: "center",
    bold: true,
    color: TEXT_COLOR,
  });
}

function drawColHeaders(painter, cols, block) {
  const y = block.y;
  const h = LAYOUT.colHeader;
  const labels = [
    { box: cols.action, text: "ACTION" },
    { box: cols.s, text: "S" },
    { box: cols.cell, text: "CELL" },
    { box: cols.camera, text: "CAMERA" },
  ];
  for (const item of labels) {
    painter.strokeRect(item.box.x, y, item.box.width, h, LINE_COL, INK);
    painter.text(item.text, item.box.x + item.box.width / 2, y + h * 0.34, {
      sizeMm: 1.42,
      align: "center",
      bold: true,
      color: TEXT_COLOR,
    });
  }
  const subY = y + h * 0.74;
  for (let i = 0; i < 6; i += 1) {
    const letter = String.fromCharCode(65 + i);
    painter.text(letter, cols.action.x + (i + 0.5) * cols.action.col, subY, {
      sizeMm: 1.32,
      align: "center",
      color: TEXT_COLOR,
    });
    painter.text(letter, cols.cell.x + (i + 0.5) * cols.cell.col, subY, {
      sizeMm: 1.32,
      align: "center",
      color: TEXT_COLOR,
    });
  }
}

function drawBlockGrid(painter, block, cols, side) {
  const bodyY = block.y + LAYOUT.colHeader;
  const bodyH = block.height - LAYOUT.colHeader;
  const rowH = bodyH / TIMESHEET_FRAMES_PER_BLOCK;
  painter.strokeRect(block.x, block.y, block.width, block.height, LINE_OUTER, INK_DARK);

  for (let i = 0; i <= TIMESHEET_FRAMES_PER_BLOCK; i += 1) {
    const y = bodyY + i * rowH;
    const thick = i % FRAMES_PER_SECOND === 0;
    if (thick) {
      painter.hline(block.x, block.x + block.width, y, LINE_24, INK_DARK);
      continue;
    }
    painter.hline(block.x, cols.s.x, y, LINE_HAIR, INK);
    painter.hline(cols.cell.x, block.x + block.width, y, LINE_HAIR, INK);
  }

  painter.vline(cols.frame.x, block.y, block.y + block.height, LINE_COL, INK);
  painter.vline(cols.action.x, block.y, block.y + block.height, LINE_COL, INK);
  painter.vline(cols.s.x, block.y, block.y + block.height, LINE_COL, INK);
  painter.vline(cols.cell.x, block.y, block.y + block.height, LINE_COL, INK);
  painter.vline(cols.camera.x, block.y, block.y + block.height, LINE_COL, INK);

  for (let i = 1; i < 6; i += 1) {
    const ax = cols.action.x + i * cols.action.col;
    const cx = cols.cell.x + i * cols.cell.col;
    painter.vline(ax, bodyY, block.y + block.height, LINE_HAIR, INK);
    painter.vline(cx, bodyY, block.y + block.height, LINE_HAIR, INK);
  }

  const secondBase = side === "left" ? 1 : 4;
  for (let group = 0; group < 3; group += 1) {
    const secY = bodyY + (group * 24 + 12) * rowH;
    painter.text(String(secondBase + group), cols.sec.x + cols.sec.width / 2, secY, {
      sizeMm: 2.35,
      align: "center",
      bold: true,
      color: TEXT_COLOR,
    });
    for (let f = 0; f < 24; f += 1) {
      const row = group * 24 + f;
      const fy = bodyY + (row + 0.5) * rowH;
      if (f === 0 || f === 5 || f === 11 || f === 17 || f === 23) {
        painter.text(String(f + 1), cols.frame.x + cols.frame.width / 2, fy, {
          sizeMm: 1.28,
          align: "center",
          color: TEXT_COLOR,
        });
      }
    }
  }
}

export function collectTimesheetOps(header, textMarks = []) {
  const ops = [];
  const painter = {
    fillPaper() {
      ops.push({
        type: "fill",
        x: 0,
        y: 0,
        width: PAGE_WIDTH_MM,
        height: PAGE_HEIGHT_MM,
        color: getTimesheetPaperColor(),
      });
    },
    strokeRect(x, y, width, height, widthMm, color) {
      ops.push({ type: "rect", x, y, width, height, widthMm, color });
    },
    vline(x, y1, y2, widthMm, color) {
      ops.push({ type: "vline", x, y1, y2, widthMm, color });
    },
    hline(x1, x2, y, widthMm, color) {
      ops.push({ type: "hline", x1, x2, y, widthMm, color });
    },
    text(text, x, y, options = {}) {
      ops.push({ type: "text", text: String(text ?? ""), x, y, ...options });
    },
  };
  drawTimesheetForm(painter, header);
  drawTimesheetTextMarks(painter, textMarks);
  return ops;
}
