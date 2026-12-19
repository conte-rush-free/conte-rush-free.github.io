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
} from "./handwriting-core.js?v=ts-core-1";
import {
  dispatchDrawingShortcut,
  isEditableDrawingTarget,
  isFocusedButtonTarget,
  isSpaceKey,
} from "./drawing-input.js?v=ts-keys-1";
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
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./timesheet-layout.js?v=ts-0";

export const TIMESHEET_INK_TOOL_PEN = "pen";
export const TIMESHEET_INK_TOOL_ERASER = "eraser";
export const TIMESHEET_INK_WIDTH_THIN = 0.0016;
export const TIMESHEET_INK_WIDTH_MEDIUM = 0.003;
export const TIMESHEET_INK_WIDTH_THICK = 0.006;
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
export function timesheetEraserCursorRadius(size) {
  const next = normalizeTimesheetInkSize(size);
  return timesheetPartialEraseHitRadius(timesheetInkWidthFromSize(next), {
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

export function createTimesheetHandwritingSession() {
  const sheets = new Map();
  const undoStacks = new Map();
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
  let onChange = null;
  let onCommit = null;
  let onInProgressChange = null;
  let fingerprintProvider = null;

  function notify() {
    onChange?.();
    onInProgressChange?.(hasInProgressInk());
  }

  function hasInProgressInk() {
    return pointerId !== null || activeStroke !== null || eraserPath !== null;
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
    undo() {
      if (!activeKey) {
        return false;
      }
      clearEraseGesture();
      const stack = undoStacks.get(activeKey) ?? [];
      if (stack.length === 0) {
        return false;
      }
      const entry = stack.pop();
      const restored = Array.isArray(entry) ? entry : entry?.strokes;
      setStrokes(activeKey, restored);
      fingerprints.set(
        activeKey,
        Array.isArray(entry) ? fingerprintOf(activeKey) : String(entry?.sourceFingerprint ?? ""),
      );
      undoStacks.set(activeKey, stack);
      notify();
      emitCommit("undo");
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
  penButton,
    eraserButton,
    undoButton,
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

  let cursorPoint = null;
  const rawSetTarget = session.setTarget?.bind(session);
  const scrollport =
    scrollportOption ??
    canvas?.closest?.(".timesheet-sheet-scroll") ??
    surface?.closest?.(".timesheet-sheet-scroll") ??
    null;
  // RAM presentation only. Not annotation state, not per-Cut/sheet, not
  // saved. Cut/sheet switches keep this zoom; Fit reapplies it.
  let zoom = 1;
  let userZoomed = false;
  let originX = 0;
  let originY = 0;
  let spaceHeld = false;
  let panPointerId = null;
  let panLast = null;

  function paperRect() {
    return (
      getPaperRect?.() ??
      surface?.getBoundingClientRect?.() ??
      canvas.getBoundingClientRect?.() ?? { left: 0, top: 0, width: 1, height: 1 }
    );
  }

  function viewportMetrics() {
    return timesheetScrollportMetrics(scrollport);
  }

  function minZoom() {
    const metrics = viewportMetrics();
    return timesheetViewportFitZoom(metrics.viewportWidth, metrics.viewportHeight);
  }

  function syncZoomLabel() {
    if (zoomLabel) {
      zoomLabel.textContent = timesheetViewportZoomPercent(zoom);
    }
  }

  function applyLayout() {
    if (!surface?.style) {
      return;
    }
    const size = timesheetViewportContentSize(zoom);
    surface.style.width = `${size.width}px`;
    surface.style.height = `${size.height}px`;
    surface.style.maxWidth = "none";
    const metrics = viewportMetrics();
    const laidOut = originToLayout({
      originX,
      originY,
      contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
      contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = laidOut.originX;
    originY = laidOut.originY;
    surface.style.left = `${laidOut.left}px`;
    surface.style.top = `${laidOut.top}px`;
    surface.style.marginLeft = "0px";
    surface.style.marginTop = "0px";
    if (scrollport) {
      scrollport.scrollLeft = 0;
      scrollport.scrollTop = 0;
    }
  }

  function applyFit() {
    userZoomed = false;
    zoom = minZoom();
    const metrics = viewportMetrics();
    const fitted = fitOrigin({
      contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
      contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = fitted.originX;
    originY = fitted.originY;
    applyLayout();
    syncZoomLabel();
    redraw();
  }

  function applyWheelZoom(event) {
    if (!timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard)) {
      return false;
    }
    event.preventDefault?.();
    const metrics = viewportMetrics();
    const oldZoom = zoom;
    const next = nextZoomFromWheel({
      zoom: oldZoom,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      minZoom: timesheetViewportFitZoom(metrics.viewportWidth, metrics.viewportHeight),
      maxZoom: TIMESHEET_VIEWPORT_MAX_ZOOM,
    });
    userZoomed = true;
    if (next === oldZoom) {
      applyLayout();
      syncZoomLabel();
      redraw();
      return true;
    }
    const rect = scrollport?.getBoundingClientRect?.() ?? {
      left: 0,
      top: 0,
    };
    const moved = originAfterZoom({
      originX,
      originY,
      pointerX: event.clientX - rect.left - metrics.padL,
      pointerY: event.clientY - rect.top - metrics.padT,
      oldZoom,
      newZoom: next,
      contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
      contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
    });
    zoom = next;
    originX = moved.originX;
    originY = moved.originY;
    applyLayout();
    syncZoomLabel();
    redraw();
    return true;
  }

  function onViewportResize() {
    const metrics = viewportMetrics();
    const fitted = timesheetViewportFitZoom(
      metrics.viewportWidth,
      metrics.viewportHeight,
    );
    if (!userZoomed) {
      applyFit();
      return;
    }
    zoom = clampZoom(zoom, fitted, TIMESHEET_VIEWPORT_MAX_ZOOM);
    const clamped = clampOrigin({
      originX,
      originY,
      contentWidth: TIMESHEET_VIEWPORT_CONTENT_WIDTH,
      contentHeight: TIMESHEET_VIEWPORT_CONTENT_HEIGHT,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = clamped.originX;
    originY = clamped.originY;
    applyLayout();
    syncZoomLabel();
    redraw();
  }

  function eraserCursor() {
    if (session.getTool() !== TIMESHEET_INK_TOOL_ERASER || !cursorPoint) {
      return null;
    }
    return timesheetEraserCursorDisplay(
      cursorPoint,
      paperRect(),
      session.getEraserSize?.() ?? TIMESHEET_INK_SIZE,
    );
  }

  function syncEraserCursorStyle() {
    if (!canvas.style) {
      return;
    }
    if (spaceHeld || panPointerId !== null) {
      canvas.style.cursor = panPointerId !== null ? "grabbing" : "grab";
      return;
    }
    canvas.style.cursor = eraserCursor() ? "none" : "";
  }

  function setCursorFromEvent(event, rect = paperRect()) {
    if (session.getTool() !== TIMESHEET_INK_TOOL_ERASER) {
      cursorPoint = null;
      syncEraserCursorStyle();
      return;
    }
    const sheet = clientToSheetPoint(event.clientX, event.clientY, rect);
    cursorPoint = sheet.inside ? { x: sheet.x, y: sheet.y } : null;
    syncEraserCursorStyle();
  }

  function clearCursor() {
    cursorPoint = null;
    syncEraserCursorStyle();
  }

  if (rawSetTarget) {
    session.setTarget = (key) => {
      const prev = session.getTarget?.() ?? null;
      if ((key || null) !== prev) {
        clearCursor();
      }
      return rawSetTarget(key);
    };
  }

  function syncToolButtons() {
    const tool = session.getTool();
    const width = session.getPenWidth?.() ?? TIMESHEET_INK_WIDTH;
    const size = session.getEraserSize?.() ?? TIMESHEET_INK_SIZE;
    const erasing = tool === TIMESHEET_INK_TOOL_ERASER;
    penButton?.setAttribute?.("aria-pressed", String(tool === TIMESHEET_INK_TOOL_PEN));
    eraserButton?.setAttribute?.("aria-pressed", String(erasing));
    canvas.classList.toggle?.("is-eraser", erasing);
    if (widthGroup) {
      widthGroup.hidden = false;
    }
    if (eraserSizeGroup) {
      eraserSizeGroup.hidden = true;
    }
    for (const item of widthButtons) {
      item?.button?.setAttribute?.(
        "aria-pressed",
        String(normalizeTimesheetInkWidth(item.width) === width),
      );
    }
    for (const item of eraserSizeButtons) {
      item?.button?.setAttribute?.(
        "aria-pressed",
        String(normalizeTimesheetEraserSize(item.size) === size),
      );
    }
  }

  function redraw() {
    const rect = paperRect();
    if (!rect || rect.width < 8 || rect.height < 8) {
      return;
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
    const ctx = canvas.getContext?.("2d");
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, width, height);
    renderHandwriting(ctx, session.strokes(), width, height);
    paintEraserCursor(ctx, dpr);
    syncToolButtons();
    syncEraserCursorStyle();
  }

  function paintEraserCursor(ctx, dpr) {
    const cursor = eraserCursor();
    const radius = Number(cursor?.r);
    if (!cursor || !Number.isFinite(radius) || typeof ctx.arc !== "function") {
      return;
    }
    const x = cursor.x * dpr;
    const y = cursor.y * dpr;
    const r = radius * dpr;
    const dash = Math.max(3, 3 * dpr);
    const gap = Math.max(2, 2 * dpr);
    ctx.save?.();
    ctx.setLineDash?.([dash, gap]);
    ctx.beginPath?.();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff8e8";
    ctx.lineWidth = Math.max(2, 2 * dpr);
    ctx.stroke?.();
    ctx.beginPath?.();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#2a2118";
    ctx.lineWidth = Math.max(1, dpr);
    ctx.stroke?.();
    ctx.restore?.();
  }

  function panBy(dx, dy) {
    const x = Number(dx);
    const y = Number(dy);
    if (!x && !y) {
      return;
    }
    userZoomed = true;
    originX += x || 0;
    originY += y || 0;
    applyLayout();
  }

  function setPanCursor() {
    const dragging = panPointerId !== null;
    const hovering = spaceHeld && !dragging;
    canvas.classList.toggle?.("is-panning", hovering);
    canvas.classList.toggle?.("is-grabbing", dragging);
    surface?.classList?.toggle?.("is-panning", hovering);
    surface?.classList?.toggle?.("is-grabbing", dragging);
    syncEraserCursorStyle();
  }

  function startPan(event) {
    event.preventDefault?.();
    event.stopPropagation?.();
    canvas.setPointerCapture?.(event.pointerId);
    panPointerId = event.pointerId;
    panLast = { x: event.clientX, y: event.clientY };
    setPanCursor();
  }

  function movePan(event) {
    if (panPointerId === null || event.pointerId !== panPointerId || !panLast) {
      return false;
    }
    event.preventDefault?.();
    event.stopPropagation?.();
    const dx = event.clientX - panLast.x;
    const dy = event.clientY - panLast.y;
    panLast = { x: event.clientX, y: event.clientY };
    panBy(dx, dy);
    return true;
  }

  function endPan(event) {
    if (panPointerId === null || (event && event.pointerId !== panPointerId)) {
      return false;
    }
    event?.preventDefault?.();
    canvas.releasePointerCapture?.(panPointerId);
    panPointerId = null;
    panLast = null;
    setPanCursor();
    return true;
  }

  function beginSpacePan(event) {
    if (isEditableDrawingTarget(event.target)) {
      return false;
    }
    if (isFocusedButtonTarget(event.target)) {
      return false;
    }
    event.preventDefault?.();
    event.stopPropagation?.();
    if (!spaceHeld) {
      spaceHeld = true;
      session.finishInProgress?.();
      setPanCursor();
    }
    return true;
  }

  function onShortcutHostBlur() {
    if (shortcutHost?.document?.hasFocus?.()) {
      return;
    }
    endSpacePan();
  }

  function endSpacePan() {
    if (!spaceHeld && panPointerId === null) {
      return;
    }
    spaceHeld = false;
    if (panPointerId !== null) {
      canvas.releasePointerCapture?.(panPointerId);
      panPointerId = null;
      panLast = null;
    }
    setPanCursor();
  }

  function onPointerDown(event) {
    event.preventDefault?.();
    if (spaceHeld && event.button === 0 && panPointerId === null) {
      startPan(event);
      return;
    }
    const rect = paperRect();
    setCursorFromEvent(event, rect);
    if (session.handlePointerDown(event, rect)) {
      canvas.setPointerCapture?.(event.pointerId);
    }
    redraw();
  }

  function onPointerMove(event) {
    if (movePan(event)) {
      return;
    }
    const rect = paperRect();
    setCursorFromEvent(event, rect);
    if (session.handlePointerMove(event, rect)) {
      event.preventDefault?.();
    }
    redraw();
  }

  function onPointerUp(event) {
    if (endPan(event)) {
      return;
    }
    if (session.handlePointerUp(event)) {
      canvas.releasePointerCapture?.(event.pointerId);
    }
    setCursorFromEvent(event);
    redraw();
  }

  function onPointerCancel(event) {
    if (endPan(event)) {
      return;
    }
    session.handlePointerCancel(event);
    canvas.releasePointerCapture?.(event.pointerId);
    clearCursor();
    redraw();
  }

  function onPointerLeave(event) {
    if (session.isErasing?.()) {
      return;
    }
    clearCursor();
    redraw();
    event?.preventDefault?.();
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  canvas.addEventListener("lostpointercapture", onPointerCancel);
  canvas.addEventListener("pointerleave", onPointerLeave);
  penButton?.addEventListener?.("click", () => {
    session.setTool(TIMESHEET_INK_TOOL_PEN);
  });
  eraserButton?.addEventListener?.("click", () => {
    session.setTool(TIMESHEET_INK_TOOL_ERASER);
  });
  undoButton?.addEventListener?.("click", () => {
    session.undo();
  });
  clearButton?.addEventListener?.("click", () => {
    session.clear();
  });
  for (const item of widthButtons) {
    item?.button?.addEventListener?.("click", () => {
      session.setPenWidth?.(item.width);
    });
  }
  for (const item of eraserSizeButtons) {
    item?.button?.addEventListener?.("click", () => {
      session.setEraserSize?.(item.size);
    });
  }

  function onKeyDown(event) {
    if (!timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard)) {
      return;
    }
    if (isEditableDrawingTarget(event.target)) {
      return;
    }
    if (isSpaceKey(event)) {
      if (isFocusedButtonTarget(event.target)) {
        return;
      }
      beginSpacePan(event);
      return;
    }
    dispatchDrawingShortcut(
      event,
      {
        onPen() {
          session.setTool(TIMESHEET_INK_TOOL_PEN);
        },
        onEraser() {
          session.setTool(TIMESHEET_INK_TOOL_ERASER);
        },
        onSize(index) {
          const width = TIMESHEET_INK_WIDTHS[index];
          if (width) {
            session.setPenWidth?.(width);
          }
        },
        onUndo() {
          session.undo();
        },
        onSpace() {
          beginSpacePan(event);
        },
      },
      { allowRedo: false },
    );
  }

  function onKeyUp(event) {
    if (!isSpaceKey(event)) {
      return;
    }
    if (isEditableDrawingTarget(event.target)) {
      return;
    }
    if (isFocusedButtonTarget(event.target) && !spaceHeld) {
      return;
    }
    if (!timesheetOverlayOwnsKeyboard(canvas, ownsKeyboard) && !spaceHeld) {
      return;
    }
    event.preventDefault?.();
    endSpacePan();
  }

  const shortcutHost = canvas.ownerDocument?.defaultView ?? null;
  const shortcutDocument = canvas.ownerDocument ?? shortcutHost?.document ?? null;
  const shortcutRoots = [shortcutHost, shortcutDocument, canvas].filter(
    (node, index, list) => node && typeof node.addEventListener === "function" && list.indexOf(node) === index,
  );
  for (const root of shortcutRoots) {
    root.addEventListener("keydown", onKeyDown, true);
    root.addEventListener("keyup", onKeyUp, true);
  }
  if (shortcutHost?.addEventListener) {
    shortcutHost.addEventListener("blur", onShortcutHostBlur);
    shortcutDocument?.addEventListener?.("visibilitychange", () => {
      if (shortcutDocument.visibilityState === "hidden") {
        endSpacePan();
      }
    });
  }

  function onWheel(event) {
    applyWheelZoom(event);
  }

  function onFitClick() {
    applyFit();
  }

  if (scrollport?.addEventListener) {
    scrollport.addEventListener("wheel", onWheel, { passive: false });
  }
  fitButton?.addEventListener?.("click", onFitClick);

  const observer =
    surface && typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          redraw();
        })
      : null;
  observer?.observe(surface);
  const viewportObserver =
    scrollport && typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          onViewportResize();
        })
      : null;
  viewportObserver?.observe(scrollport);

  session.setOnChange(() => {
    redraw();
  });
  applyFit();

  return {
    redraw,
    getEraserCursor: eraserCursor,
    getZoom() {
      return zoom;
    },
    getZoomPercent() {
      return timesheetViewportZoomPercent(zoom);
    },
    getOrigin() {
      return { originX, originY };
    },
    panBy,
    fitViewport: applyFit,
    isSpaceHeld() {
      return spaceHeld;
    },
    dispose() {
      observer?.disconnect?.();
      viewportObserver?.disconnect?.();
      endSpacePan();
      clearCursor();
      canvas.classList.toggle?.("is-eraser", false);
      canvas.classList.toggle?.("is-panning", false);
      canvas.classList.toggle?.("is-grabbing", false);
      for (const root of shortcutRoots) {
        root.removeEventListener?.("keydown", onKeyDown, true);
        root.removeEventListener?.("keyup", onKeyUp, true);
      }
      shortcutHost?.removeEventListener?.("blur", onShortcutHostBlur);
      scrollport?.removeEventListener?.("wheel", onWheel);
      fitButton?.removeEventListener?.("click", onFitClick);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("lostpointercapture", onPointerCancel);
      canvas.removeEventListener("pointerleave", onPointerLeave);
    },
  };
}
