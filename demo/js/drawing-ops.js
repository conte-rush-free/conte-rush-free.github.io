/**
 * Shared drawing operation state for 絵を編集 and the timesheet writing surface.
 * Tool switches change tool state only. Paper layout and saved ink stay outside.
 */

export const DRAWING_OP_TOOL_PEN = "pen";
export const DRAWING_OP_TOOL_ERASER = "eraser";

export function normalizeDrawingOpTool(tool) {
  return tool === DRAWING_OP_TOOL_ERASER
    ? DRAWING_OP_TOOL_ERASER
    : DRAWING_OP_TOOL_PEN;
}

export function syncDrawingToolButtons({
  penButton,
  eraserButton,
  tool,
} = {}) {
  const next = normalizeDrawingOpTool(tool);
  penButton?.setAttribute?.(
    "aria-pressed",
    next === DRAWING_OP_TOOL_PEN ? "true" : "false",
  );
  eraserButton?.setAttribute?.(
    "aria-pressed",
    next === DRAWING_OP_TOOL_ERASER ? "true" : "false",
  );
  return next;
}

export function bindDrawingToolButtons({
  penButton,
  eraserButton,
  setTool,
} = {}) {
  const onPen = () => {
    setTool?.(DRAWING_OP_TOOL_PEN);
  };
  const onEraser = () => {
    setTool?.(DRAWING_OP_TOOL_ERASER);
  };
  penButton?.addEventListener?.("click", onPen);
  eraserButton?.addEventListener?.("click", onEraser);
  return () => {
    penButton?.removeEventListener?.("click", onPen);
    eraserButton?.removeEventListener?.("click", onEraser);
  };
}

export function syncSpacePanCursor({
  elements = [],
  spaceHeld = false,
  dragging = false,
} = {}) {
  const hovering = Boolean(spaceHeld) && !dragging;
  for (const element of elements) {
    element?.classList?.toggle?.("is-panning", hovering);
    element?.classList?.toggle?.("is-grabbing", Boolean(dragging));
  }
}

export function timesheetSnapshotKeepsDrawingLayer(previous = {}, next = {}) {
  return Boolean(previous.sheetView) &&
    previous.inkKey === next.inkKey &&
    previous.cutId === next.cutId &&
    previous.sheetIndex === next.sheetIndex &&
    previous.revision === next.revision &&
    previous.showCellNumbers === next.showCellNumbers;
}
