import { FRAMES_PER_SECOND } from "./duration.js";

export const PAGE_WIDTH_MM = 257;
export const PAGE_HEIGHT_MM = 364;
export const MM_TO_PT = 72 / 25.4;
export const PAGE_WIDTH_PT = PAGE_WIDTH_MM * MM_TO_PT;
export const PAGE_HEIGHT_PT = PAGE_HEIGHT_MM * MM_TO_PT;

export const TIMESHEET_SECONDS_PER_SHEET = 6;
export const TIMESHEET_FRAMES_PER_SHEET =
  FRAMES_PER_SECOND * TIMESHEET_SECONDS_PER_SHEET;
export const TIMESHEET_BLOCKS_PER_SHEET = 2;
export const TIMESHEET_FRAMES_PER_BLOCK =
  TIMESHEET_FRAMES_PER_SHEET / TIMESHEET_BLOCKS_PER_SHEET;
export const TIMESHEET_SECONDS_PER_BLOCK =
  TIMESHEET_SECONDS_PER_SHEET / TIMESHEET_BLOCKS_PER_SHEET;

export const IMG_W = 1455;
export const IMG_H = 2048;

export function mmX(px) {
  return (px / IMG_W) * PAGE_WIDTH_MM;
}

export function mmY(py) {
  return (py / IMG_H) * PAGE_HEIGHT_MM;
}

export function mmToPt(mmValue) {
  return mmValue * MM_TO_PT;
}

export function ptFromTop(yMm) {
  return PAGE_HEIGHT_PT - mmToPt(yMm);
}

const BLOCK_PX = 665;
const ACTION_PX = 170;
const S_PX = 49;
const CELL_PX = 296;
const CAMERA_PX = 150;

export const LAYOUT = {
  marginLeft: mmX(47),
  marginRight: mmX(48),
  blockGap: mmX(28),
  leftBlockWidth: mmX(665),
  rightBlockWidth: mmX(667),
  headerTop: mmY(31),
  headerBottom: mmY(137),
  gridTop: mmY(324),
  bodyTop: mmY(373),
  bottomMargin: mmY(35),
  gutterSec: 2.4,
  gutterFrame: 3.05,
  actionShare: ACTION_PX / BLOCK_PX,
  sShare: S_PX / BLOCK_PX,
  cellShare: CELL_PX / BLOCK_PX,
  cameraShare: CAMERA_PX / BLOCK_PX,
  headerBoundsPx: [47, 195, 532, 741, 952, 1084, 1218],
  headerRightPx: 1407,
};

LAYOUT.headerHeight = LAYOUT.headerBottom - LAYOUT.headerTop;
LAYOUT.colHeader = LAYOUT.bodyTop - LAYOUT.gridTop;

export function sheetCountForDuration(durationFrames) {
  if (!Number.isInteger(durationFrames) || durationFrames < 1) {
    return 0;
  }
  return Math.ceil(durationFrames / TIMESHEET_FRAMES_PER_SHEET);
}

export function internalFrameToPaperRow(frame) {
  return frame + 1;
}

export function paperRowToInternalFrame(paperRow) {
  return paperRow - 1;
}

export function frameToPaper(frame) {
  if (!Number.isInteger(frame) || frame < 0) {
    return null;
  }
  const sheetIndex = Math.floor(frame / TIMESHEET_FRAMES_PER_SHEET);
  const sheetLocal = frame - sheetIndex * TIMESHEET_FRAMES_PER_SHEET;
  const isLeft = sheetLocal < TIMESHEET_FRAMES_PER_BLOCK;
  const inBlock = sheetLocal % TIMESHEET_FRAMES_PER_BLOCK;
  return {
    frame,
    sheetIndex,
    sheetNumber: sheetIndex + 1,
    sheetLocal,
    displayRow: sheetLocal + 1,
    block: isLeft ? "left" : "right",
    blockRow: inBlock + 1,
    secondGroup: Math.floor(inBlock / FRAMES_PER_SECOND),
    frameInSecond: inBlock % FRAMES_PER_SECOND,
    heavy24: inBlock % FRAMES_PER_SECOND === 0,
  };
}

export function sheetCutFrameRange(sheetIndex) {
  const startFrame = sheetIndex * TIMESHEET_FRAMES_PER_SHEET;
  return {
    startFrame,
    lastFrame: startFrame + TIMESHEET_FRAMES_PER_SHEET - 1,
  };
}

export function blockGeometry(side) {
  const y = LAYOUT.gridTop;
  const height = PAGE_HEIGHT_MM - LAYOUT.bottomMargin - y;
  if (side === "left") {
    return { x: LAYOUT.marginLeft, y, width: LAYOUT.leftBlockWidth, height };
  }
  return {
    x: LAYOUT.marginLeft + LAYOUT.leftBlockWidth + LAYOUT.blockGap,
    y,
    width: LAYOUT.rightBlockWidth,
    height,
  };
}

export function columnLayout(block) {
  const timeWidth = LAYOUT.gutterSec + LAYOUT.gutterFrame;
  const contentWidth = block.width - timeWidth;
  const actionWidth = contentWidth * LAYOUT.actionShare;
  const sWidth = contentWidth * LAYOUT.sShare;
  const cellWidth = contentWidth * LAYOUT.cellShare;
  const cameraWidth = contentWidth * LAYOUT.cameraShare;
  let x = block.x;
  const sec = { x, width: LAYOUT.gutterSec };
  x += LAYOUT.gutterSec;
  const frame = { x, width: LAYOUT.gutterFrame };
  x += LAYOUT.gutterFrame;
  const action = { x, width: actionWidth, col: actionWidth / 6 };
  x += actionWidth;
  const s = { x, width: sWidth };
  x += sWidth;
  const cell = { x, width: cellWidth, col: cellWidth / 6 };
  x += cellWidth;
  const camera = { x, width: cameraWidth };
  return { sec, frame, action, s, cell, camera };
}

export function rowBox(block, displayRow) {
  const bodyY = block.y + LAYOUT.colHeader;
  const bodyH = block.height - LAYOUT.colHeader;
  const local = displayRow - 1;
  const inBlock = local % TIMESHEET_FRAMES_PER_BLOCK;
  const rowH = bodyH / TIMESHEET_FRAMES_PER_BLOCK;
  return {
    y: bodyY + inBlock * rowH,
    height: rowH,
  };
}

export function headerColumns() {
  const xs = LAYOUT.headerBoundsPx.map(mmX);
  const cols = [
    { key: "episode", label: "話数" },
    { key: "title", label: "タイトル" },
    { key: "cut", label: "カット" },
    { key: "sec", label: "秒数" },
    { key: "genga", label: "原画" },
    { key: "satsuei", label: "撮影" },
  ];
  return cols.map((col, i) => ({
    ...col,
    x: xs[i],
    width: xs[i + 1] - xs[i],
  }));
}

export function sheetBox() {
  const x = mmX(LAYOUT.headerBoundsPx[LAYOUT.headerBoundsPx.length - 1]);
  const right = mmX(LAYOUT.headerRightPx);
  return { x, width: right - x };
}

export function letterIndex(letter) {
  if (typeof letter !== "string" || letter.length !== 1) {
    return 0;
  }
  const index = letter.toUpperCase().charCodeAt(0) - 65;
  if (index < 0 || index > 5) {
    return 0;
  }
  return index;
}

export function slotColumn(cols, section, letter = "A") {
  if (section === "camera") {
    return { x: cols.camera.x, width: cols.camera.width };
  }
  if (section === "s") {
    return { x: cols.s.x, width: cols.s.width };
  }
  const group = section === "action" ? cols.action : cols.cell;
  const index = letterIndex(letter);
  return {
    x: group.x + index * group.col,
    width: group.col,
  };
}

export function markBoxForFrame(frame, section, letter = "A") {
  const loc = frameToPaper(frame);
  if (!loc) {
    return null;
  }
  const block = blockGeometry(loc.block);
  const cols = columnLayout(block);
  const row = rowBox(block, loc.blockRow);
  const slot = slotColumn(cols, section, letter);
  return {
    ...loc,
    x: slot.x,
    y: row.y,
    width: slot.width,
    height: row.height,
    cx: slot.x + slot.width / 2,
    cy: row.y + row.height / 2,
  };
}

export function heavySeparatorYs(block) {
  const bodyY = block.y + LAYOUT.colHeader;
  const bodyH = block.height - LAYOUT.colHeader;
  const rowH = bodyH / TIMESHEET_FRAMES_PER_BLOCK;
  const ys = [];
  for (let i = 0; i <= TIMESHEET_FRAMES_PER_BLOCK; i += FRAMES_PER_SECOND) {
    ys.push(bodyY + i * rowH);
  }
  return ys;
}

export function getTimesheetLayoutInfo() {
  const left = blockGeometry("left");
  const right = blockGeometry("right");
  const leftCols = columnLayout(left);
  const rightCols = columnLayout(right);
  const headerCols = headerColumns();
  const sheet = sheetBox();
  const bodyH = left.height - LAYOUT.colHeader;
  return {
    page: { width: PAGE_WIDTH_MM, height: PAGE_HEIGHT_MM },
    conversion: {
      imagePx: { width: IMG_W, height: IMG_H },
      mmPerPxX: PAGE_WIDTH_MM / IMG_W,
      mmPerPxY: PAGE_HEIGHT_MM / IMG_H,
    },
    margins: {
      left: LAYOUT.marginLeft,
      right: LAYOUT.marginRight,
      bottom: LAYOUT.bottomMargin,
      gap: LAYOUT.blockGap,
    },
    header: {
      top: LAYOUT.headerTop,
      bottom: LAYOUT.headerBottom,
      height: LAYOUT.headerHeight,
      cols: headerCols.map((col) => ({
        key: col.key,
        label: col.label,
        x: col.x,
        width: col.width,
      })),
      sheet,
    },
    grid: {
      top: LAYOUT.gridTop,
      bodyTop: LAYOUT.bodyTop,
      colHeader: LAYOUT.colHeader,
      bottom: PAGE_HEIGHT_MM - LAYOUT.bottomMargin,
      bodyHeight: bodyH,
      rowHeight: bodyH / TIMESHEET_FRAMES_PER_BLOCK,
      line24: LAYOUT.bodyTop + (bodyH / TIMESHEET_FRAMES_PER_BLOCK) * 24,
      line48: LAYOUT.bodyTop + (bodyH / TIMESHEET_FRAMES_PER_BLOCK) * 48,
      line72: LAYOUT.bodyTop + bodyH,
    },
    left: {
      x: left.x,
      width: left.width,
      cols: {
        action: leftCols.action.width,
        actionCol: leftCols.action.col,
        s: leftCols.s.width,
        cell: leftCols.cell.width,
        cellCol: leftCols.cell.col,
        camera: leftCols.camera.width,
        time: leftCols.sec.width + leftCols.frame.width,
      },
    },
    right: {
      x: right.x,
      width: right.width,
      cols: {
        action: rightCols.action.width,
        actionCol: rightCols.action.col,
        s: rightCols.s.width,
        cell: rightCols.cell.width,
        cellCol: rightCols.cell.col,
        camera: rightCols.camera.width,
        time: rightCols.sec.width + rightCols.frame.width,
      },
    },
  };
}
