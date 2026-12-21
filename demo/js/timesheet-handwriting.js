import {
  appendUniquePathPoint,
  applyPartialErase,
  clientToNormalizedPoint,
  clonePolylineStroke,
  clonePolylineStrokes,
  erasePolylineStroke,
  handwritingEraseHitRadius,
  pointToSegmentDistance as handwritingPointToSegmentDistance,
  polylineStrokeHitsPoint,
  renderPolylineStrokes,
} from "./handwriting-core.js?v=ts-core-1&cr723=1&cr724=1";
import {
  dispatchDrawingShortcut,
  isEditableDrawingTarget,
  isSpaceKey,
} from "./drawing-input.js?v=ts-keys-1";
import {
  bindDrawingToolButtons,
  DRAWING_OP_TOOL_ERASER,
  syncDrawingToolButtons,
  syncSpacePanCursor,
} from "./drawing-ops.js?v=cr674=1";
import {
  DRAWING_VIEWPORT_FIT_CONTAIN,
  DRAWING_VIEWPORT_MAX_ZOOM,
  clampOrigin,
  clampZoom,
  fitOrigin,
  fitZoom,
  nextZoomFromWheel,
  originAfterZoom,
  originToLayout,
} from "./drawing-viewport.js?v=ts-zspd-1";
import {
  bindDrawingInkInteraction,
  bindPanelDrawingViewport,
  paintStroke,
  pointFromPointer,
} from "./drawing-editor.js?v=p-exp-2&cr498=1&cr500=1&cr675=1&cr677=1&cr678=1&cr679=1&cr723=1&cr724=1";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./timesheet-layout.js?v=ts-0";

export const TIMESHEET_INK_TOOL_PEN = "pen";
export const TIMESHEET_INK_TOOL_ERASER = "eraser";
export const TIMESHEET_INK_WIDTH_THIN = 0.0004;
export const TIMESHEET_INK_WIDTH_MEDIUM = 0.0008;
export const TIMESHEET_INK_WIDTH_THICK = 0.0015;
// Frozen pre-150.723 pen widths. Eraser cursor scale stays independent of
// the current pen settings.
export const TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_THIN = 0.0016;
export const TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_MEDIUM = 0.003;
export const TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_THICK = 0.006;
export const TIMESHEET_INK_WIDTH = TIMESHEET_INK_WIDTH_MEDIUM;
export const TIMESHEET_INK_WIDTHS = [
  TIMESHEET_INK_WIDTH_THIN,
  TIMESHEET_INK_WIDTH_MEDIUM,
  TIMESHEET_INK_WIDTH_THICK,
];
export const TIMESHEET_INK_SIZE_THIN = "thin";
export const TIMESHEET_INK_SIZE_MEDIUM = "medium";
export const TIMESHEET_INK_SIZE_THICK = "thick";
export const TIMESHEET_INK_SIZE = TIMESHEET_INK_SIZE_MEDIUM;
export const TIMESHEET_INK_SIZES = [
  TIMESHEET_INK_SIZE_THIN,
  TIMESHEET_INK_SIZE_MEDIUM,
  TIMESHEET_INK_SIZE_THICK,
];
// Protocol aliases. UI uses 細/中/太. small → thin, large → thick.
export const TIMESHEET_INK_ERASER_SIZE_SMALL = "small";
export const TIMESHEET_INK_ERASER_SIZE_LARGE = "large";
export const TIMESHEET_INK_ERASER_SIZE = TIMESHEET_INK_SIZE;
export const TIMESHEET_INK_ERASER_SIZES = TIMESHEET_INK_SIZES;
export const TIMESHEET_INK_ERASE_RADIUS_THIN = 0.003;
export const TIMESHEET_INK_ERASE_RADIUS_MEDIUM = 0.006;
export const TIMESHEET_INK_ERASE_RADIUS_THICK = 0.012;
export const TIMESHEET_INK_ERASE_RADIUS_SMALL = TIMESHEET_INK_ERASE_RADIUS_THIN;
export const TIMESHEET_INK_ERASE_RADIUS_LARGE = TIMESHEET_INK_ERASE_RADIUS_THICK;
export const TIMESHEET_INK_ERASE_RADIUS = TIMESHEET_INK_ERASE_RADIUS_MEDIUM;
export const TIMESHEET_INK_PAPER_WIDTH_MM = PAGE_WIDTH_MM;
export const TIMESHEET_INK_PAPER_HEIGHT_MM = PAGE_HEIGHT_MM;
export const TIMESHEET_INK_PAPER_ASPECT =
  TIMESHEET_INK_PAPER_HEIGHT_MM / TIMESHEET_INK_PAPER_WIDTH_MM;
export const TIMESHEET_INK_COLOR = "#000000";
// Command/path cap matches the annotation point cap. Extra pointer samples
// replace the last point so a long gesture stays valid instead of overflowing.
export const TIMESHEET_INK_ERASER_PATH_MAX_POINTS = 20000;
// Intrinsic CSS size at zoom 1. Matches the paper canvas backing
// (1028×1456) and --timesheet-sheet-max-width. Zoom 1 is full paper
// pixels, not "whatever currently Fits".
export const TIMESHEET_VIEWPORT_CONTENT_WIDTH = 1028;
export const TIMESHEET_VIEWPORT_CONTENT_HEIGHT = 1456;
export const TIMESHEET_VIEWPORT_MAX_ZOOM = DRAWING_VIEWPORT_MAX_ZOOM;

export function timesheetViewportFitZoom(viewportWidth, viewportHeight) {
  return fitZoom({
    contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
    contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
    viewportWidth,
    viewportHeight,
    mode: DRAWING_VIEWPORT_FIT_CONTAIN,
    maxFit: 1,
  });
}

export function timesheetViewportZoomPercent(zoom) {
  return `${Math.round(Number(zoom) * 100)}%`;
}

export function timesheetViewportContentSize(zoom) {
  const next = Number(zoom);
  const z = Number.isFinite(next) && next > 0 ? next : 1;
  return {
    width: TIMESHEET_VIEWPORT_CONTENT_WIDTH * z,
    height: TIMESHEET_VIEWPORT_CONTENT_HEIGHT * z,
  };
}

export function normalizeTimesheetInkWidth(value) {
  const width = Number(value);
  return TIMESHEET_INK_WIDTHS.includes(width) ? width : TIMESHEET_INK_WIDTH;
}

export function timesheetInkSizeFromWidth(width) {
  const next = normalizeTimesheetInkWidth(width);
  if (next === TIMESHEET_INK_WIDTH_THIN) {
    return TIMESHEET_INK_SIZE_THIN;
  }
  if (next === TIMESHEET_INK_WIDTH_THICK) {
    return TIMESHEET_INK_SIZE_THICK;
  }
  return TIMESHEET_INK_SIZE_MEDIUM;
}

export function timesheetInkWidthFromSize(size) {
  const next = normalizeTimesheetInkSize(size);
  if (next === TIMESHEET_INK_SIZE_THIN) {
    return TIMESHEET_INK_WIDTH_THIN;
  }
  if (next === TIMESHEET_INK_SIZE_THICK) {
    return TIMESHEET_INK_WIDTH_THICK;
  }
  return TIMESHEET_INK_WIDTH_MEDIUM;
}

export function normalizeTimesheetInkSize(value) {
  if (value === TIMESHEET_INK_ERASER_SIZE_SMALL || value === TIMESHEET_INK_SIZE_THIN) {
    return TIMESHEET_INK_SIZE_THIN;
  }
  if (value === TIMESHEET_INK_ERASER_SIZE_LARGE || value === TIMESHEET_INK_SIZE_THICK) {
    return TIMESHEET_INK_SIZE_THICK;
  }
  if (value === TIMESHEET_INK_SIZE_MEDIUM) {
    return TIMESHEET_INK_SIZE_MEDIUM;
  }
  if (TIMESHEET_INK_WIDTHS.includes(Number(value))) {
    return timesheetInkSizeFromWidth(value);
  }
  return TIMESHEET_INK_SIZE;
}

export function normalizeTimesheetEraserSize(value) {
  return normalizeTimesheetInkSize(value);
}

export function timesheetEraserBaseRadius(size) {
  const next = normalizeTimesheetInkSize(size);
  if (next === TIMESHEET_INK_SIZE_THIN) {
    return TIMESHEET_INK_ERASE_RADIUS_THIN;
  }
  if (next === TIMESHEET_INK_SIZE_THICK) {
    return TIMESHEET_INK_ERASE_RADIUS_THICK;
  }
  return TIMESHEET_INK_ERASE_RADIUS_MEDIUM;
}

export function toTimesheetInkPaperPoint(point) {
  return {
    x: Number(point.x),
    y: Number(point.y) * TIMESHEET_INK_PAPER_ASPECT,
  };
}

// Presentation-only. Not exact parity with every target stroke.
// All eraser sizes use the B4 paper-space metric. The ring shows the
// selected tool scale: same-token hit
//   eraserBase(S) + penWidth(S) / 2
// then one screen radius on the short displayed axis so the ring stays
// a true circle.
export function timesheetInkPixelWidth(normalizedWidth, canvasWidth) {
  const width = Number(normalizedWidth);
  const canvas = Number(canvasWidth);
  const unit = Number.isFinite(width) && width > 0 ? width : TIMESHEET_INK_WIDTH;
  const px = Number.isFinite(canvas) && canvas > 0 ? canvas : 1;
  return unit * px;
}

function timesheetEraserCursorPenWidth(size) {
  const next = normalizeTimesheetInkSize(size);
  if (next === TIMESHEET_INK_SIZE_THIN) {
    return TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_THIN;
  }
  if (next === TIMESHEET_INK_SIZE_THICK) {
    return TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_THICK;
  }
  return TIMESHEET_INK_ERASER_CURSOR_PEN_WIDTH_MEDIUM;
}

export function timesheetEraserCursorRadius(size) {
  const next = normalizeTimesheetInkSize(size);
  return timesheetPartialEraseHitRadius(timesheetEraserCursorPenWidth(next), {
    eraserSize: next,
  });
}

export function timesheetEraserCursorDisplay(point, rect, eraserSize) {
  const width = Math.max(0, Number(rect?.width) || 0);
  const height = Math.max(0, Number(rect?.height) || 0);
  const x = Number(point?.x);
  const y = Number(point?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) {
    return null;
  }
  const size = normalizeTimesheetInkSize(eraserSize);
  const radius = timesheetEraserCursorRadius(size);
  const screenRadius = radius * Math.min(width, height);
  return {
    eraserSize: size,
    radius,
    x: x * width,
    y: y * height,
    r: screenRadius,
    rx: screenRadius,
    ry: screenRadius,
  };
}

export function timesheetEraserCursorFromPointer(event, rect, options = {}) {
  if (options.tool !== TIMESHEET_INK_TOOL_ERASER) {
    return null;
  }
  const point = clientToSheetPoint(event?.clientX, event?.clientY, rect);
  if (!point.inside) {
    return null;
  }
  return timesheetEraserCursorDisplay(point, rect, options.eraserSize);
}

export function timesheetHandwritingKey({
  projectId = "session",
  cutId,
  sheetIndex = 0,
} = {}) {
  const project = String(projectId || "session");
  const cut = String(cutId ?? "");
  const sheet = Math.max(0, Number(sheetIndex) || 0);
  return `conte:${project}:${cut}:${sheet}`;
}

export function parseTimesheetHandwritingKey(key) {
  const match = /^conte:([^:]*):([^:]+):(\d+)$/.exec(String(key ?? ""));
  if (!match) {
    return null;
  }
  return {
    projectId: match[1],
    cutId: match[2],
    sheetIndex: Number(match[3]),
  };
}

export function clientToSheetPoint(clientX, clientY, rect) {
  return clientToNormalizedPoint(clientX, clientY, rect);
}

function timesheetStrokeOptions() {
  return {
    defaultTool: TIMESHEET_INK_TOOL_PEN,
    defaultWidth: TIMESHEET_INK_WIDTH,
  };
}

export function cloneStroke(stroke) {
  return clonePolylineStroke(stroke, timesheetStrokeOptions());
}

export function cloneStrokes(strokes) {
  return clonePolylineStrokes(strokes, timesheetStrokeOptions());
}

// Effective hit radius in normalized sheet units:
//   timesheetEraserBaseRadius(size) + (stroke.width / 2) + extraRadius
// 細 = 0.003, 中 = 0.006, 太 = 0.012. Default size is 中.
// A visible pen is a strip of half-width `width/2` around its centerline.
// Persisted `width` is never rewritten.
export function timesheetPartialEraseHitRadius(strokeWidth, options = {}) {
  return handwritingEraseHitRadius(strokeWidth, {
    extraRadius: options.extraRadius,
    eraserRadius: options.eraserRadius,
    defaultHalfWidth: TIMESHEET_INK_WIDTH / 2,
    baseRadius: timesheetEraserBaseRadius(options.eraserSize),
  });
}

function timesheetEraseOptions(options) {
  return {
    ...timesheetStrokeOptions(),
    extraRadius: options?.extraRadius,
    eraserRadius: options?.eraserRadius,
    eraserSize: options?.eraserSize,
    hitRadius: timesheetPartialEraseHitRadius,
  };
}

function eraseOneStrokeInPaperSpace(stroke, eraser, options) {
  return erasePolylineStroke(stroke, eraser, {
    ...timesheetEraseOptions(options),
    toMetricPoint: toTimesheetInkPaperPoint,
  });
}

export function applyTimesheetPartialErase(strokes, eraserPath, options) {
  const eraseOptions = {
    eraserSize: normalizeTimesheetInkSize(options?.eraserSize),
    extraRadius: Number(options?.extraRadius) || 0,
  };
  return applyPartialErase(strokes, eraserPath, {
    ...timesheetStrokeOptions(),
    ...eraseOptions,
    eraseStroke: eraseOneStrokeInPaperSpace,
  });
}

function pointToSegmentDistance(point, start, end) {
  return handwritingPointToSegmentDistance(point, start, end);
}

export function strokeHitsPoint(stroke, point, extraRadius = 0) {
  return polylineStrokeHitsPoint(stroke, point, extraRadius, {
    defaultWidth: TIMESHEET_INK_WIDTH,
    minRadius: TIMESHEET_INK_ERASE_RADIUS_THICK,
  });
}

export function renderHandwriting(ctx, strokes, width, height) {
  renderPolylineStrokes(ctx, strokes, width, height, {
    color: TIMESHEET_INK_COLOR,
    defaultWidth: TIMESHEET_INK_WIDTH,
  });
}

export function paintTimesheetStrokeWithDrawingEditor(ctx, stroke, width, height) {
  const points = (stroke?.points ?? []).map((point) => ({
    x: Number(point.x) * width,
    y: Number(point.y) * height,
  }));
  paintStroke(ctx, {
    tool: "pen",
    size: timesheetInkPixelWidth(stroke?.width, width),
    color: TIMESHEET_INK_COLOR,
    points,
  });
}

export function createTimesheetHandwritingSession() {
  const sheets = new Map();
  const undoStacks = new Map();
  const redoStacks = new Map();
  const fingerprints = new Map();
  let activeKey = null;
  let tool = TIMESHEET_INK_TOOL_PEN;
  let inkSize = TIMESHEET_INK_SIZE;
  let pointerId = null;
  let activeStroke = null;
  let eraseSnapshot = null;
  let eraserPath = null;
  let erasePreview = null;
  let eraseSize = null;
  let overlayInProgress = false;
  let onChange = null;
  let onCommit = null;
  let onInProgressChange = null;
  let fingerprintProvider = null;

  function notify() {
    onChange?.();
    onInProgressChange?.(hasInProgressInk());
  }

  function hasInProgressInk() {
    return (
      overlayInProgress ||
      pointerId !== null ||
      activeStroke !== null ||
      eraserPath !== null
    );
  }

  function fingerprintOf(key = activeKey) {
    return key ? fingerprints.get(key) ?? "" : "";
  }

  function applyCurrentFingerprint(key = activeKey) {
    if (!key) {
      return "";
    }
    const next = fingerprintProvider?.(key) ?? "";
    fingerprints.set(key, next);
    return next;
  }

  function emitCommit(reason, extra = {}) {
    onCommit?.({
      reason,
      key: activeKey,
      strokes: cloneStrokes(strokesOf()),
      sourceFingerprint: fingerprintOf(),
      ...extra,
    });
  }

  function strokesOf(key = activeKey) {
    if (!key) {
      return [];
    }
    return sheets.get(key) ?? [];
  }

  function setStrokes(key, next) {
    if (!key) {
      return;
    }
    sheets.set(key, cloneStrokes(next));
  }

  function pushUndo(key, before) {
    if (!key) {
      return;
    }
    const stack = undoStacks.get(key) ?? [];
    stack.push({
      strokes: cloneStrokes(before),
      sourceFingerprint: fingerprintOf(key),
    });
    undoStacks.set(key, stack);
    redoStacks.set(key, []);
  }

  function finishPenStroke() {
    if (!activeKey || !activeStroke) {
      activeStroke = null;
      pointerId = null;
      return false;
    }
    const stroke = cloneStroke(activeStroke);
    activeStroke = null;
    pointerId = null;
    if (stroke.points.length === 0) {
      return false;
    }
    const before = strokesOf(activeKey);
    pushUndo(activeKey, before);
    setStrokes(activeKey, [...before, stroke]);
    applyCurrentFingerprint(activeKey);
    emitCommit("stroke");
    notify();
    return true;
  }

  function clearEraseGesture() {
    eraseSnapshot = null;
    eraserPath = null;
    erasePreview = null;
    eraseSize = null;
  }

  function refreshErasePreview() {
    if (!eraseSnapshot || !eraserPath?.length) {
      erasePreview = null;
      return;
    }
    erasePreview = applyTimesheetPartialErase(eraseSnapshot, eraserPath, {
      eraserSize: eraseSize ?? inkSize,
    }).strokes;
  }

  function appendEraseSample(point) {
    eraserPath = appendUniquePathPoint(eraserPath, point, {
      maxPoints: TIMESHEET_INK_ERASER_PATH_MAX_POINTS,
    });
  }

  function startErase(point) {
    eraseSize = inkSize;
    eraseSnapshot = cloneStrokes(strokesOf(activeKey));
    eraserPath = [];
    appendEraseSample(point);
    refreshErasePreview();
  }

  function finishErase() {
    if (!eraserPath?.length) {
      clearEraseGesture();
      pointerId = null;
      return false;
    }
    const path = eraserPath.map((sample) => ({ x: sample.x, y: sample.y }));
    const size = eraseSize ?? inkSize;
    refreshErasePreview();
    if (activeKey && erasePreview) {
      setStrokes(activeKey, erasePreview);
    }
    clearEraseGesture();
    pointerId = null;
    emitCommit("erase", {
      eraserPath: path,
      eraserSize: size,
    });
    notify();
    return true;
  }

  function cancelErase() {
    const hadGesture = pointerId !== null || eraserPath !== null;
    clearEraseGesture();
    pointerId = null;
    if (hadGesture) {
      notify();
    }
    return hadGesture;
  }

  function applyInkSize(nextSize) {
    const next = normalizeTimesheetInkSize(nextSize);
    if (next === inkSize) {
      return;
    }
    if (pointerId !== null && tool === TIMESHEET_INK_TOOL_ERASER) {
      cancelErase();
    }
    inkSize = next;
    notify();
  }

  return {
    setOnChange(fn) {
      onChange = fn;
    },
    setOnCommit(fn) {
      onCommit = fn;
    },
    setOnInProgressChange(fn) {
      onInProgressChange = typeof fn === "function" ? fn : null;
    },
    hasInProgressInk,
    setFingerprintProvider(fn) {
      fingerprintProvider = fn;
    },
    has(key) {
      return Boolean(key) && sheets.has(key);
    },
    replaceSheet(key, strokes, sourceFingerprint = "") {
      if (!key) {
        return;
      }
      if (key === activeKey) {
        clearEraseGesture();
      }
      setStrokes(key, strokes);
      fingerprints.set(key, String(sourceFingerprint ?? ""));
    },
    resetTransient({ clearUndo = true } = {}) {
      activeStroke = null;
      clearEraseGesture();
      pointerId = null;
      if (clearUndo && activeKey) {
        undoStacks.set(activeKey, []);
      }
    },
    clearAll() {
      sheets.clear();
      undoStacks.clear();
      fingerprints.clear();
      activeKey = null;
      activeStroke = null;
      clearEraseGesture();
      pointerId = null;
    },
    removeByCutId(cutId) {
      if (!cutId) {
        return;
      }
      for (const key of [...sheets.keys()]) {
        if (parseTimesheetHandwritingKey(key)?.cutId === cutId) {
          sheets.delete(key);
          undoStacks.delete(key);
          fingerprints.delete(key);
        }
      }
      if (parseTimesheetHandwritingKey(activeKey)?.cutId === cutId) {
        activeKey = null;
      }
    },
    committedStrokes() {
      return cloneStrokes(strokesOf());
    },
    getSourceFingerprint() {
      return fingerprintOf();
    },
    setSourceFingerprint(next) {
      if (!activeKey) {
        return;
      }
      fingerprints.set(activeKey, String(next ?? ""));
    },
    setTarget(key) {
      const next = key || null;
      if (next === activeKey) {
        return;
      }
      if (pointerId !== null) {
        if (tool === TIMESHEET_INK_TOOL_PEN) {
          finishPenStroke();
        } else {
          cancelErase();
        }
      }
      activeKey = next;
      notify();
    },
    getTarget() {
      return activeKey;
    },
    setTool(nextTool) {
      const next =
        nextTool === TIMESHEET_INK_TOOL_ERASER
          ? TIMESHEET_INK_TOOL_ERASER
          : TIMESHEET_INK_TOOL_PEN;
      if (next !== tool && pointerId !== null && tool === TIMESHEET_INK_TOOL_ERASER) {
        cancelErase();
      }
      tool = next;
      notify();
    },
    getTool() {
      return tool;
    },
    setPenWidth(nextWidth) {
      applyInkSize(timesheetInkSizeFromWidth(nextWidth));
    },
    getPenWidth() {
      return timesheetInkWidthFromSize(inkSize);
    },
    setEraserSize(nextSize) {
      applyInkSize(nextSize);
    },
    getEraserSize() {
      return inkSize;
    },
    strokes() {
      if (erasePreview) {
        return cloneStrokes(erasePreview);
      }
      const committed = cloneStrokes(strokesOf());
      if (activeStroke) {
        return [...committed, cloneStroke(activeStroke)];
      }
      return committed;
    },
    eraserPath() {
      return (eraserPath ?? []).map((point) => ({ x: point.x, y: point.y }));
    },
    isErasing() {
      return eraserPath !== null;
    },
    handlePointerDown(event, rect) {
      if (!activeKey || pointerId !== null) {
        return false;
      }
      const point = clientToSheetPoint(event.clientX, event.clientY, rect);
      if (!point.inside) {
        return false;
      }
      pointerId = event.pointerId ?? 1;
      if (tool === TIMESHEET_INK_TOOL_ERASER) {
        startErase(point);
        notify();
        return true;
      }
      activeStroke = {
        tool: TIMESHEET_INK_TOOL_PEN,
        width: timesheetInkWidthFromSize(inkSize),
        points: [{ x: point.x, y: point.y }],
      };
      notify();
      return true;
    },
    handlePointerMove(event, rect) {
      if (pointerId === null || event.pointerId !== pointerId) {
        return false;
      }
      const point = clientToSheetPoint(event.clientX, event.clientY, rect);
      if (!point.inside) {
        if (tool === TIMESHEET_INK_TOOL_PEN) {
          finishPenStroke();
        } else {
          finishErase();
        }
        return true;
      }
      if (tool === TIMESHEET_INK_TOOL_ERASER) {
        appendEraseSample(point);
        refreshErasePreview();
        notify();
        return true;
      }
      if (!activeStroke) {
        return false;
      }
      const last = activeStroke.points[activeStroke.points.length - 1];
      if (last && last.x === point.x && last.y === point.y) {
        return true;
      }
      activeStroke.points.push({ x: point.x, y: point.y });
      return true;
    },
    handlePointerUp(event) {
      if (pointerId === null || event.pointerId !== pointerId) {
        return false;
      }
      if (tool === TIMESHEET_INK_TOOL_ERASER) {
        return finishErase();
      }
      return finishPenStroke();
    },
    handlePointerCancel(event) {
      if (pointerId === null || (event?.pointerId ?? pointerId) !== pointerId) {
        return false;
      }
      if (tool === TIMESHEET_INK_TOOL_ERASER || eraserPath) {
        return cancelErase();
      }
      activeStroke = null;
      pointerId = null;
      notify();
      return true;
    },
    finishInProgress() {
      if (pointerId === null && !activeStroke && !eraserPath) {
        return false;
      }
      if (tool === TIMESHEET_INK_TOOL_ERASER || eraserPath) {
        return finishErase();
      }
      return finishPenStroke();
    },
    commitPenStroke(stroke) {
      if (!activeKey) {
        return false;
      }
      const next = cloneStroke(stroke);
      if (!next?.points?.length) {
        return false;
      }
      const before = strokesOf(activeKey);
      pushUndo(activeKey, before);
      setStrokes(activeKey, [...before, next]);
      applyCurrentFingerprint(activeKey);
      emitCommit("stroke");
      notify();
      return true;
    },
    commitErasePath(path, size = inkSize) {
      if (!activeKey || !Array.isArray(path) || path.length === 0) {
        return false;
      }
      eraseSize = normalizeTimesheetInkSize(size);
      eraseSnapshot = cloneStrokes(strokesOf(activeKey));
      eraserPath = [];
      for (const point of path) {
        appendEraseSample(point);
      }
      return finishErase();
    },
    setOverlayInProgress(active) {
      overlayInProgress = Boolean(active);
      onInProgressChange?.(hasInProgressInk());
    },
    undo() {
      if (!activeKey) {
        return false;
      }
      clearEraseGesture();
      const stack = undoStacks.get(activeKey) ?? [];
      if (stack.length === 0) {
        return false;
      }
      const current = {
        strokes: cloneStrokes(strokesOf(activeKey)),
        sourceFingerprint: fingerprintOf(activeKey),
      };
      const entry = stack.pop();
      const restored = Array.isArray(entry) ? entry : entry?.strokes;
      setStrokes(activeKey, restored);
      fingerprints.set(
        activeKey,
        Array.isArray(entry) ? fingerprintOf(activeKey) : String(entry?.sourceFingerprint ?? ""),
      );
      undoStacks.set(activeKey, stack);
      const redo = redoStacks.get(activeKey) ?? [];
      redo.push(current);
      redoStacks.set(activeKey, redo);
      notify();
      emitCommit("undo");
      return true;
    },
    redo() {
      if (!activeKey) {
        return false;
      }
      clearEraseGesture();
      const stack = redoStacks.get(activeKey) ?? [];
      if (stack.length === 0) {
        return false;
      }
      const current = {
        strokes: cloneStrokes(strokesOf(activeKey)),
        sourceFingerprint: fingerprintOf(activeKey),
      };
      const entry = stack.pop();
      const restored = Array.isArray(entry) ? entry : entry?.strokes;
      setStrokes(activeKey, restored);
      fingerprints.set(
        activeKey,
        Array.isArray(entry) ? fingerprintOf(activeKey) : String(entry?.sourceFingerprint ?? ""),
      );
      redoStacks.set(activeKey, stack);
      const undo = undoStacks.get(activeKey) ?? [];
      undo.push(current);
      undoStacks.set(activeKey, undo);
      notify();
      emitCommit("redo");
      return true;
    },
    clear() {
      if (!activeKey) {
        return false;
      }
      clearEraseGesture();
      const before = strokesOf(activeKey);
      if (before.length === 0) {
        return false;
      }
      pushUndo(activeKey, before);
      setStrokes(activeKey, []);
      applyCurrentFingerprint(activeKey);
      notify();
      emitCommit("clear");
      return true;
    },
  };
}

function timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard) {
  if (typeof ownsKeyboard === "function") {
    return Boolean(ownsKeyboard());
  }
  const modal = canvas?.closest?.(
    ".timesheet-sheet-overlay, #timesheet-sheet-overlay",
  );
  if (modal) {
    return !modal.hidden;
  }
  return true;
}

function timesheetScrollportMetrics(scrollport) {
  const view = scrollport?.ownerDocument?.defaultView;
  const style = view?.getComputedStyle?.(scrollport);
  const padL = Number.parseFloat(style?.paddingLeft) || 0;
  const padR = Number.parseFloat(style?.paddingRight) || 0;
  const padT = Number.parseFloat(style?.paddingTop) || 0;
  const padB = Number.parseFloat(style?.paddingBottom) || 0;
  const clientWidth = Number(scrollport?.clientWidth) || 0;
  const clientHeight = Number(scrollport?.clientHeight) || 0;
  return {
    padL,
    padR,
    padT,
    padB,
    viewportWidth: Math.max(0, clientWidth - padL - padR),
    viewportHeight: Math.max(0, clientHeight - padT - padB),
  };
}

export function bindTimesheetHandwritingOverlay({
  canvas,
  surface,
  session,
  getPaperRect,
  ownsKeyboard,
  scrollport: scrollportOption,
  fitButton,
  zoomLabel,
  zoomOutButton,
  zoomInButton,
  penButton,
  eraserButton,
  undoButton,
  redoButton,
  clearButton,
  widthButtons = [],
  eraserSizeButtons = [],
  widthGroup,
  eraserSizeGroup,
} = {}) {
  if (!canvas || !session) {
    return {
      redraw() {},
      dispose() {},
      getEraserCursor() {
        return null;
      },
    };
  }

  const scrollport =
    scrollportOption ??
    canvas?.closest?.(".timesheet-sheet-scroll") ??
    surface?.closest?.(".timesheet-sheet-scroll") ??
    null;

  function paperRect() {
    return (
      getPaperRect?.() ??
      surface?.getBoundingClientRect?.() ??
      canvas.getBoundingClientRect?.() ?? { left: 0, top: 0, width: 1, height: 1 }
    );
  }

  function sizeCanvas() {
    const rect = paperRect();
    if (!rect || rect.width < 8 || rect.height < 8) {
      return false;
    }
    const dpr = globalThis.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width) {
      canvas.width = width;
    }
    if (canvas.height !== height) {
      canvas.height = height;
    }
    return true;
  }

  function normalizePoints(points) {
    const width = canvas.width || 1;
    const height = canvas.height || 1;
    return (points ?? []).map((point) => ({
      x: Math.min(1, Math.max(0, Number(point.x) / width)),
      y: Math.min(1, Math.max(0, Number(point.y) / height)),
    }));
  }

  function penPixelSize() {
    return timesheetInkPixelWidth(
      session.getPenWidth?.() ?? TIMESHEET_INK_WIDTH,
      canvas.width || 1,
    );
  }

  function eraserPixelSize() {
    const radius = timesheetEraserCursorRadius(session.getEraserSize?.() ?? "medium");
    return Math.max(1, radius * 2 * Math.min(canvas.width || 1, canvas.height || 1));
  }

  let lastEraserCursor = null;

  function syncTimesheetEraserClass(eraserActive) {
    canvas.classList?.toggle?.("is-eraser", Boolean(eraserActive));
  }

  function paintTimesheetEraserCursor(ctx, pointerEvent, { spaceHeld = false, panning = false } = {}) {
    const tool = session.getTool?.() ?? TIMESHEET_INK_TOOL_PEN;
    const eraserActive = tool === TIMESHEET_INK_TOOL_ERASER && !spaceHeld && !panning;
    syncTimesheetEraserClass(eraserActive);
    lastEraserCursor = null;
    if (!eraserActive || !pointerEvent) {
      return;
    }
    const rect = paperRect();
    const display = timesheetEraserCursorFromPointer(pointerEvent, rect, {
      tool,
      eraserSize: session.getEraserSize?.() ?? TIMESHEET_INK_SIZE_MEDIUM,
    });
    if (!display) {
      return;
    }
    lastEraserCursor = display;
    const scaleX = (canvas.width || 1) / Math.max(1, Number(rect.width) || 1);
    const scaleY = (canvas.height || 1) / Math.max(1, Number(rect.height) || 1);
    const scale = Math.min(scaleX, scaleY);
    ctx.save?.();
    ctx.beginPath?.();
    ctx.arc?.(
      display.x * scaleX,
      display.y * scaleY,
      display.r * scale,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.setLineDash?.([4 * scale, 3 * scale]);
    ctx.stroke?.();
    ctx.restore?.();
  }

  if (widthGroup) {
    widthGroup.hidden = false;
  }
  if (eraserSizeGroup) {
    eraserSizeGroup.hidden = true;
  }

  const viewport = bindPanelDrawingViewport({
    stage: scrollport,
    stack: surface,
    fitButton,
    zoomOutButton,
    zoomInButton,
    zoomLabel,
    contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
    contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
    maxFit: 1,
    isOpen: () => timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard),
  });

  const ink = bindDrawingInkInteraction({
    canvas,
    stage: scrollport,
    viewport,
    getCtx() {
      sizeCanvas();
      return canvas.getContext?.("2d") ?? null;
    },
    penButton,
    eraserButton,
    sizeButtons: (widthButtons.length > 0
      ? widthButtons
      : [
          { width: TIMESHEET_INK_WIDTH_THIN },
          { width: TIMESHEET_INK_WIDTH_MEDIUM },
          { width: TIMESHEET_INK_WIDTH_THICK },
        ]
    ).map((item) => ({
      button: item.button,
      value: timesheetInkSizeFromWidth(item.width),
    })),
    undoButton,
    redoButton,
    clearButton,
    isActive: () => timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard),
    ownsKeyboard: () => timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard),
    cursorElements: [canvas, surface, scrollport].filter(Boolean),
    getTool() {
      return session.getTool?.() ?? TIMESHEET_INK_TOOL_PEN;
    },
    getStrokeSize(tool) {
      return tool === TIMESHEET_INK_TOOL_ERASER ? eraserPixelSize() : penPixelSize();
    },
    getStrokeColor() {
      return TIMESHEET_INK_COLOR;
    },
    replay(ctx, { activeStroke, pointerEvent, spaceHeld, panning } = {}) {
      if (!sizeCanvas()) {
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const committed = session.committedStrokes?.() ?? session.strokes();
      const erasing = activeStroke?.tool === TIMESHEET_INK_TOOL_ERASER;
      const visible = erasing
        ? applyTimesheetPartialErase(
            committed,
            normalizePoints(activeStroke.points),
            {
              eraserSize: activeStroke.sizeToken ?? session.getEraserSize?.(),
            },
          ).strokes
        : committed;
      for (const stroke of visible) {
        paintTimesheetStrokeWithDrawingEditor(ctx, stroke, canvas.width, canvas.height);
      }
      if (activeStroke && !erasing) {
        paintStroke(ctx, activeStroke);
      }
      paintTimesheetEraserCursor(ctx, pointerEvent, { spaceHeld, panning });
      if (widthGroup) {
        widthGroup.hidden = false;
      }
      if (eraserSizeGroup) {
        eraserSizeGroup.hidden = true;
      }
    },
    onStrokeCommit(command) {
      const points = normalizePoints(command.points);
      if (command.tool === TIMESHEET_INK_TOOL_ERASER) {
        session.commitErasePath?.(points, command.sizeToken ?? session.getEraserSize?.());
        return;
      }
      session.commitPenStroke?.({
        tool: TIMESHEET_INK_TOOL_PEN,
        width: session.getPenWidth?.() ?? TIMESHEET_INK_WIDTH,
        points,
      });
    },
    onUndo() {
      session.undo?.();
    },
    onRedo() {
      session.redo?.();
    },
    onClear() {
      session.clear?.();
    },
    onToolChange(tool) {
      session.setTool?.(
        tool === TIMESHEET_INK_TOOL_ERASER
          ? TIMESHEET_INK_TOOL_ERASER
          : TIMESHEET_INK_TOOL_PEN,
      );
    },
    onSizeChange(sizeToken) {
      session.setPenWidth?.(timesheetInkWidthFromSize(sizeToken));
      session.setEraserSize?.(sizeToken);
    },
    onInProgressChange(active) {
      session.setOverlayInProgress?.(active);
    },
    allowRedo: true,
    persistHistoryAlways: true,
    manageHistoryButtons: false,
  });

  const observer =
    surface && typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          ink.redraw();
        })
      : null;
  observer?.observe(surface);

  session.setOnChange(() => {
    ink.redraw();
  });
  function resetScroll() {
    if (scrollport) {
      scrollport.scrollLeft = 0;
      scrollport.scrollTop = 0;
    }
  }

  viewport.applyFit();
  resetScroll();
  ink.redraw();
  fitButton?.addEventListener?.("click", resetScroll);

  function panBy(dx, dy) {
    viewport.panBy?.(dx, dy);
  }

  return {
    redraw() {
      ink.redraw();
    },
    getEraserCursor() {
      return lastEraserCursor;
    },
    getZoom() {
      return viewport.getZoom();
    },
    getZoomPercent() {
      return viewport.getZoomPercent();
    },
    getOrigin() {
      return viewport.getOrigin();
    },
    panBy,
    fitViewport() {
      viewport.applyFit();
      resetScroll();
      ink.redraw();
    },
    dispose() {
      observer?.disconnect?.();
      fitButton?.removeEventListener?.("click", resetScroll);
      ink.dispose();
      viewport.dispose();
      session.setOverlayInProgress?.(false);
      lastEraserCursor = null;
      canvas.classList?.toggle?.("is-eraser", false);
      canvas.classList?.toggle?.("is-panning", false);
      canvas.classList?.toggle?.("is-grabbing", false);
      surface?.classList?.toggle?.("is-panning", false);
      surface?.classList?.toggle?.("is-grabbing", false);
    },
  };
}
