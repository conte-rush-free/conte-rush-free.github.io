export const DRAWING_SHORTCUT_PEN = "pen";
export const DRAWING_SHORTCUT_ERASER = "eraser";
export const DRAWING_SHORTCUT_SIZE = "size";
export const DRAWING_SHORTCUT_UNDO = "undo";
export const DRAWING_SHORTCUT_REDO = "redo";
export const DRAWING_SHORTCUT_SPACE = "space";

function tagNameOf(target) {
  return String(target?.tagName ?? "").toUpperCase();
}

export function isEditableDrawingTarget(target) {
  if (!target || typeof target !== "object") {
    return false;
  }
  const tag = tagNameOf(target);
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (typeof target.closest === "function") {
    return Boolean(
      target.closest("[contenteditable='true'], [contenteditable=''], [role='textbox']"),
    );
  }
  return false;
}

export function isFocusedButtonTarget(target) {
  if (!target || typeof target !== "object") {
    return false;
  }
  if (tagNameOf(target) === "BUTTON") {
    return true;
  }
  if (typeof target.closest === "function") {
    return Boolean(target.closest("button, [role='button']"));
  }
  return false;
}

export function isSpaceKey(event) {
  return event?.key === " " || event?.code === "Space";
}

export function resolveDrawingShortcut(event, { allowRedo = true } = {}) {
  if (!event || isEditableDrawingTarget(event.target)) {
    return null;
  }
  if (event.altKey) {
    return null;
  }
  if (isSpaceKey(event)) {
    if (isFocusedButtonTarget(event.target)) {
      return null;
    }
    return { action: DRAWING_SHORTCUT_SPACE, consume: true };
  }
  const key = String(event.key ?? "");
  const lower = key.toLowerCase();
  const meta = Boolean(event.metaKey || event.ctrlKey);
  if (lower === "z" && meta) {
    if (event.shiftKey) {
      return { action: DRAWING_SHORTCUT_REDO, consume: Boolean(allowRedo) };
    }
    return { action: DRAWING_SHORTCUT_UNDO, consume: true };
  }
  if (meta || event.shiftKey || event.repeat) {
    return null;
  }
  if (lower === "p") {
    return { action: DRAWING_SHORTCUT_PEN, consume: true };
  }
  if (lower === "e") {
    return { action: DRAWING_SHORTCUT_ERASER, consume: true };
  }
  if (key === "1") {
    return { action: DRAWING_SHORTCUT_SIZE, index: 0, consume: true };
  }
  if (key === "2") {
    return { action: DRAWING_SHORTCUT_SIZE, index: 1, consume: true };
  }
  if (key === "3") {
    return { action: DRAWING_SHORTCUT_SIZE, index: 2, consume: true };
  }
  return null;
}

export function dispatchDrawingShortcut(event, handlers = {}, options = {}) {
  const resolved = resolveDrawingShortcut(event, options);
  if (!resolved) {
    return false;
  }
  if (resolved.consume) {
    event.preventDefault?.();
    event.stopPropagation?.();
  }
  if (resolved.action === DRAWING_SHORTCUT_PEN) {
    handlers.onPen?.();
  } else if (resolved.action === DRAWING_SHORTCUT_ERASER) {
    handlers.onEraser?.();
  } else if (resolved.action === DRAWING_SHORTCUT_SIZE) {
    handlers.onSize?.(resolved.index);
  } else if (resolved.action === DRAWING_SHORTCUT_UNDO) {
    handlers.onUndo?.();
  } else if (resolved.action === DRAWING_SHORTCUT_REDO && resolved.consume) {
    handlers.onRedo?.();
  } else if (resolved.action === DRAWING_SHORTCUT_SPACE) {
    handlers.onSpace?.();
  }
  return resolved.consume;
}
