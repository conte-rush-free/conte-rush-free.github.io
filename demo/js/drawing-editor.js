import {
  clientToSurfacePoint,
  strokeSurfacePolyline,
} from "./handwriting-core.js?v=p-core-1&cr723=1&cr724=1";
import {
  dispatchDrawingShortcut,
  isEditableDrawingTarget,
  isSpaceKey,
} from "./drawing-input.js?v=ts-keys-1&cr498=1";
import {
  syncDrawingToolButtons,
  syncSpacePanCursor,
} from "./drawing-ops.js?v=cr674=1";
import {
  DRAWING_VIEWPORT_BUTTON_WHEEL_PX,
  DRAWING_VIEWPORT_FIT_CONTAIN,
  DRAWING_VIEWPORT_MAX_ZOOM,
  clampOrigin,
  clampZoom,
  fitOrigin,
  fitZoom,
  nextZoomFromWheel,
  originAfterZoom,
  originToLayout,
} from "./drawing-viewport.js?v=ts-zspd-1&cr498=1";
import { decodeImageBlob } from "./panel-image-provider.js?v=p11-0";

export const DRAWING_WIDTH = 1280;
export const DRAWING_HEIGHT = 720;
export const DRAWING_MIME = "image/png";
export const DRAWING_PEN_COLOR_BLACK = "#000000";
export const DRAWING_PEN_COLOR_RED = "#c00000";
export const DRAWING_PEN_COLOR_BLUE = "#0050aa";
export const DRAWING_PEN_COLOR = DRAWING_PEN_COLOR_BLACK;
export const DRAWING_PEN_COLORS = [
  DRAWING_PEN_COLOR_BLACK,
  DRAWING_PEN_COLOR_RED,
  DRAWING_PEN_COLOR_BLUE,
];
export const DRAWING_PEN_COLOR_LABELS = ["黒", "赤", "青"];
export const DRAWING_PEN_SIZES = [1, 2, 5];
export const DRAWING_ERASER_SIZES = [4, 10, 20];
export const DRAWING_VIEWPORT_MAX_FIT = 1;

export function normalizeDrawingPenColor(value) {
  return DRAWING_PEN_COLORS.includes(value) ? value : DRAWING_PEN_COLOR;
}

export function drawingEraserSizeFromPenSize(penSize) {
  const index = DRAWING_PEN_SIZES.indexOf(Number(penSize));
  return DRAWING_ERASER_SIZES[index >= 0 ? index : 1];
}

export function drawingCommandSize(tool, penSize) {
  return tool === "eraser" ? drawingEraserSizeFromPenSize(penSize) : penSize;
}

export function resolveDrawingEditorLayers({
  paperBlob = null,
  inkBlob = null,
  backgroundBlob = null,
  legacyInkFromFlattened = false,
} = {}) {
  if (inkBlob) {
    return {
      paperBlob: paperBlob || (legacyInkFromFlattened ? null : backgroundBlob),
      inkBlob,
      inseparable: false,
    };
  }
  if (legacyInkFromFlattened && backgroundBlob) {
    return {
      paperBlob: paperBlob || null,
      inkBlob: backgroundBlob,
      inseparable: false,
    };
  }
  return {
    paperBlob: paperBlob || backgroundBlob,
    inkBlob: null,
    inseparable: Boolean(backgroundBlob) && !paperBlob && !legacyInkFromFlattened,
  };
}

export function drawingEraserCursorRadius(penSize) {
  return drawingEraserSizeFromPenSize(penSize) / 2;
}

export function panelViewportFitZoom(
  viewportWidth,
  viewportHeight,
  contentWidth = DRAWING_WIDTH,
  contentHeight = DRAWING_HEIGHT,
  maxFit = DRAWING_VIEWPORT_MAX_FIT,
) {
  return fitZoom({
    contentWidth,
    contentHeight,
    viewportWidth,
    viewportHeight,
    mode: DRAWING_VIEWPORT_FIT_CONTAIN,
    maxFit,
  });
}

export function panelViewportZoomPercent(zoom) {
  return `${Math.round(Number(zoom) * 100)}%`;
}

export function panelViewportContentSize(
  zoom,
  contentWidth = DRAWING_WIDTH,
  contentHeight = DRAWING_HEIGHT,
) {
  const next = Number(zoom);
  const z = Number.isFinite(next) && next > 0 ? next : 1;
  return {
    width: contentWidth * z,
    height: contentHeight * z,
  };
}

function panelStageMetrics(stage) {
  const view = stage?.ownerDocument?.defaultView;
  const style = view?.getComputedStyle?.(stage);
  const padL = Number.parseFloat(style?.paddingLeft) || 0;
  const padR = Number.parseFloat(style?.paddingRight) || 0;
  const padT = Number.parseFloat(style?.paddingTop) || 0;
  const padB = Number.parseFloat(style?.paddingBottom) || 0;
  const clientWidth = Number(stage?.clientWidth) || 0;
  const clientHeight = Number(stage?.clientHeight) || 0;
  return {
    padL,
    padR,
    padT,
    padB,
    viewportWidth: Math.max(0, clientWidth - padL - padR),
    viewportHeight: Math.max(0, clientHeight - padT - padB),
  };
}

export function bindPanelDrawingViewport({
  stage,
  stack,
  fitButton,
  zoomOutButton,
  zoomInButton,
  zoomLabel,
  isOpen = () => true,
  contentWidth = DRAWING_WIDTH,
  contentHeight = DRAWING_HEIGHT,
  maxFit = DRAWING_VIEWPORT_MAX_FIT,
} = {}) {
  if (!stage || !stack?.style) {
    let originX = 0;
    let originY = 0;
    return {
      applyFit() {},
      applyStepZoom() {
        return false;
      },
      panBy(dx, dy) {
        originX += Number(dx) || 0;
        originY += Number(dy) || 0;
      },
      getZoom() {
        return 1;
      },
      getZoomPercent() {
        return panelViewportZoomPercent(1);
      },
      getOrigin() {
        return { originX, originY };
      },
      dispose() {},
    };
  }

  let zoom = 1;
  let userZoomed = false;
  let originX = 0;
  let originY = 0;

  function applyLayout() {
    const size = panelViewportContentSize(zoom, contentWidth, contentHeight);
    stack.style.width = `${size.width}px`;
    stack.style.height = `${size.height}px`;
    stack.style.maxWidth = "none";
    const metrics = panelStageMetrics(stage);
    const laidOut = originToLayout({
      originX,
      originY,
      contentWidth,
      contentHeight,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = laidOut.originX;
    originY = laidOut.originY;
    stack.style.left = `${laidOut.left}px`;
    stack.style.top = `${laidOut.top}px`;
    stack.style.marginLeft = "0px";
    stack.style.marginTop = "0px";
  }

  function applyFit() {
    userZoomed = false;
    const metrics = panelStageMetrics(stage);
    zoom = panelViewportFitZoom(
      metrics.viewportWidth,
      metrics.viewportHeight,
      contentWidth,
      contentHeight,
      maxFit,
    );
    const fitted = fitOrigin({
      contentWidth,
      contentHeight,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = fitted.originX;
    originY = fitted.originY;
    applyLayout();
    if (zoomLabel) {
      zoomLabel.textContent = panelViewportZoomPercent(zoom);
    }
  }

  function applyZoomTo(next, pointerX, pointerY) {
    const metrics = panelStageMetrics(stage);
    const oldZoom = zoom;
    const minZoom = panelViewportFitZoom(
      metrics.viewportWidth,
      metrics.viewportHeight,
      contentWidth,
      contentHeight,
      maxFit,
    );
    const clamped = clampZoom(next, minZoom, DRAWING_VIEWPORT_MAX_ZOOM);
    userZoomed = true;
    if (clamped === oldZoom) {
      applyLayout();
      if (zoomLabel) {
        zoomLabel.textContent = panelViewportZoomPercent(zoom);
      }
      return true;
    }
    const moved = originAfterZoom({
      originX,
      originY,
      pointerX,
      pointerY,
      oldZoom,
      newZoom: clamped,
      contentWidth,
      contentHeight,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
    });
    zoom = clamped;
    originX = moved.originX;
    originY = moved.originY;
    applyLayout();
    if (zoomLabel) {
      zoomLabel.textContent = panelViewportZoomPercent(zoom);
    }
    return true;
  }

  function applyWheelZoom(event) {
    if (!isOpen()) {
      return false;
    }
    event.preventDefault?.();
    const metrics = panelStageMetrics(stage);
    const next = nextZoomFromWheel({
      zoom,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      minZoom: panelViewportFitZoom(
        metrics.viewportWidth,
        metrics.viewportHeight,
        contentWidth,
        contentHeight,
        maxFit,
      ),
      maxZoom: DRAWING_VIEWPORT_MAX_ZOOM,
    });
    const rect = stage.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    return applyZoomTo(
      next,
      event.clientX - rect.left - metrics.padL,
      event.clientY - rect.top - metrics.padT,
    );
  }

  function applyStepZoom(direction) {
    if (!isOpen()) {
      return false;
    }
    const metrics = panelStageMetrics(stage);
    const next = nextZoomFromWheel({
      zoom,
      deltaY: direction < 0 ? DRAWING_VIEWPORT_BUTTON_WHEEL_PX : -DRAWING_VIEWPORT_BUTTON_WHEEL_PX,
      deltaMode: 0,
      minZoom: panelViewportFitZoom(
        metrics.viewportWidth,
        metrics.viewportHeight,
        contentWidth,
        contentHeight,
        maxFit,
      ),
      maxZoom: DRAWING_VIEWPORT_MAX_ZOOM,
    });
    return applyZoomTo(
      next,
      metrics.viewportWidth / 2,
      metrics.viewportHeight / 2,
    );
  }

  function panBy(dx, dy) {
    if (!isOpen()) {
      return;
    }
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

  function onViewportResize() {
    const metrics = panelStageMetrics(stage);
    const fitted = panelViewportFitZoom(
      metrics.viewportWidth,
      metrics.viewportHeight,
      contentWidth,
      contentHeight,
      maxFit,
    );
    if (!userZoomed) {
      applyFit();
      return;
    }
    zoom = clampZoom(zoom, fitted, DRAWING_VIEWPORT_MAX_ZOOM);
    const clamped = clampOrigin({
      originX,
      originY,
      contentWidth,
      contentHeight,
      viewportWidth: metrics.viewportWidth,
      viewportHeight: metrics.viewportHeight,
      zoom,
    });
    originX = clamped.originX;
    originY = clamped.originY;
    applyLayout();
    if (zoomLabel) {
      zoomLabel.textContent = panelViewportZoomPercent(zoom);
    }
  }

  function onWheel(event) {
    applyWheelZoom(event);
  }

  function onFitClick() {
    applyFit();
  }

  function onZoomOutClick() {
    applyStepZoom(-1);
  }

  function onZoomInClick() {
    applyStepZoom(1);
  }

  stage.addEventListener("wheel", onWheel, { passive: false });
  fitButton?.addEventListener?.("click", onFitClick);
  zoomOutButton?.addEventListener?.("click", onZoomOutClick);
  zoomInButton?.addEventListener?.("click", onZoomInClick);
  const observer =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          onViewportResize();
        })
      : null;
  observer?.observe(stage);
  applyFit();

  return {
    applyFit,
    applyStepZoom,
    panBy,
    getZoom() {
      return zoom;
    },
    getZoomPercent() {
      return panelViewportZoomPercent(zoom);
    },
    getOrigin() {
      return { originX, originY };
    },
    dispose() {
      observer?.disconnect?.();
      stage.removeEventListener("wheel", onWheel);
      fitButton?.removeEventListener?.("click", onFitClick);
      zoomOutButton?.removeEventListener?.("click", onZoomOutClick);
      zoomInButton?.removeEventListener?.("click", onZoomInClick);
    },
  };
}

const MAX_EDITOR_HISTORY = 40;
const PEN_SIZES = DRAWING_PEN_SIZES;
const SIZE_LABELS = ["細", "中", "太"];
const DEFAULT_ONION_OPACITY = 0.35;
const ONION_HINT_NO_CONTEXT =
  "前後の絵を表示するには、Timelineの［絵を編集］から開いてください";

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("描画画像を保存できませんでした。"));
        return;
      }
      resolve(blob);
    }, DRAWING_MIME);
  });
}

export function pointFromPointer(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const point = clientToSurfacePoint(event.clientX, event.clientY, rect, {
    width: canvas.width,
    height: canvas.height,
  });
  return { x: point.x, y: point.y };
}

export function paintStroke(ctx, stroke) {
  const points = stroke.points ?? [];
  if (points.length === 0) {
    return;
  }
  // Raster dest-out stays Panel-owned. Shared core paints the polyline only.
  // A tap stays a 0.01 px nudge so reopened PNG pixels do not change.
  const path =
    points.length === 1
      ? [points[0], { x: points[0].x + 0.01, y: points[0].y }]
      : points;
  strokeSurfacePolyline(ctx, path, {
    color:
      stroke.tool === "eraser"
        ? "rgba(0,0,0,1)"
        : normalizeDrawingPenColor(stroke.color),
    lineWidth: stroke.size,
    compositeOperation:
      stroke.tool === "eraser" ? "destination-out" : "source-over",
  });
}

export function bindDrawingInkInteraction({
  canvas,
  stage,
  viewport,
  getCtx,
  penButton,
  eraserButton,
  sizeButtons = [],
  undoButton,
  redoButton,
  clearButton,
  isActive = () => true,
  ownsKeyboard = () => true,
  cursorElements = [],
  getStrokeSize = () => 10,
  getStrokeColor = () => DRAWING_PEN_COLOR,
  getTool = null,
  replay,
  onStrokeCommit,
  onUndo,
  onRedo,
  onClear,
  onToolChange,
  onSizeChange,
  onInProgressChange,
  allowRedo = true,
  persistHistoryAlways = false,
  manageHistoryButtons = true,
} = {}) {
  if (!canvas) {
    return {
      redraw() {},
      dispose() {},
      hasActiveStroke() {
        return false;
      },
    };
  }

  let tool = "pen";
  let sizeToken = sizeButtons.find((item) => item?.pressed)?.value ?? sizeButtons[1]?.value ?? sizeButtons[0]?.value;
  let commands = [];
  let redoCommands = [];
  let activeStroke = null;
  let activePointerId = null;
  let spaceHeld = false;
  let panPointerId = null;
  let panLast = null;
  let lastPointerEvent = null;

  function ctx() {
    return getCtx?.() ?? canvas.getContext?.("2d") ?? null;
  }

  function setPanCursor() {
    const dragging = panPointerId !== null;
    syncSpacePanCursor({
      elements: cursorElements.length > 0 ? cursorElements : [stage, canvas],
      spaceHeld,
      dragging,
    });
    if (canvas.style) {
      canvas.style.cursor = "";
    }
    paintReplay();
  }

  function isPanning() {
    return spaceHeld || panPointerId !== null;
  }

  function updateButtons() {
    if (manageHistoryButtons && undoButton) {
      undoButton.disabled = commands.length === 0;
    }
    if (manageHistoryButtons && redoButton) {
      redoButton.disabled = redoCommands.length === 0;
    }
    syncDrawingToolButtons({ penButton, eraserButton, tool });
    for (const item of sizeButtons) {
      item?.button?.setAttribute?.(
        "aria-pressed",
        item.value === sizeToken ? "true" : "false",
      );
    }
  }

  function paintReplay() {
    const drawingCtx = ctx();
    if (!drawingCtx) {
      return;
    }
    replay?.(drawingCtx, {
      commands,
      activeStroke,
      pointerEvent: lastPointerEvent,
      spaceHeld,
      panning: panPointerId !== null,
    });
    updateButtons();
  }

  function commitCommand(command) {
    commands.push(command);
    redoCommands = [];
    onStrokeCommit?.(command);
    updateButtons();
  }

  function undoStroke() {
    if (activeStroke) {
      return;
    }
    if (commands.length === 0) {
      if (persistHistoryAlways) {
        onUndo?.();
        paintReplay();
      }
      return;
    }
    redoCommands.push(commands.pop());
    onUndo?.();
    paintReplay();
  }

  function redoStroke() {
    if (!allowRedo || activeStroke) {
      return;
    }
    if (redoCommands.length === 0) {
      if (persistHistoryAlways) {
        onRedo?.();
        paintReplay();
      }
      return;
    }
    const command = redoCommands.pop();
    commands.push(command);
    onRedo?.();
    paintReplay();
  }

  function clearAll() {
    if (activeStroke) {
      return;
    }
    commands.push({ type: "clear" });
    redoCommands = [];
    onClear?.();
    paintReplay();
  }

  function capturePanTarget(event) {
    const target = stage?.contains?.(event.target) ? stage : canvas;
    try {
      target.setPointerCapture?.(event.pointerId);
    } catch {
      try {
        canvas.setPointerCapture?.(event.pointerId);
      } catch {
        // ignore
      }
    }
  }

  function releasePanTarget(event) {
    for (const node of [stage, canvas]) {
      try {
        if (node?.hasPointerCapture?.(event.pointerId)) {
          node.releasePointerCapture(event.pointerId);
        }
      } catch {
        // ignore
      }
    }
  }

  function startPan(event) {
    event.preventDefault?.();
    event.stopPropagation?.();
    capturePanTarget(event);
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
    viewport?.panBy?.(dx, dy);
    return true;
  }

  function endPan(event) {
    if (panPointerId === null || (event && event.pointerId !== panPointerId)) {
      return false;
    }
    event?.preventDefault?.();
    event?.stopPropagation?.();
    releasePanTarget(event);
    panPointerId = null;
    panLast = null;
    setPanCursor();
    return true;
  }

  function onInkStagePointerDown(event) {
    if (!isActive() || !spaceHeld || event.button !== 0 || activeStroke || panPointerId !== null) {
      return;
    }
    startPan(event);
  }

  function onInkPointerDown(event) {
    if (!isActive() || event.button !== 0 || activeStroke || panPointerId !== null) {
      return;
    }
    if (spaceHeld) {
      startPan(event);
      return;
    }
    event.preventDefault?.();
    canvas.setPointerCapture?.(event.pointerId);
    activePointerId = event.pointerId;
    const point = pointFromPointer(event, canvas);
    const activeTool = getTool?.() ?? tool;
    activeStroke = {
      type: "stroke",
      tool: activeTool,
      size: getStrokeSize(activeTool, sizeToken),
      color: activeTool === "pen" ? getStrokeColor() : undefined,
      sizeToken,
      points: [point],
    };
    lastPointerEvent = event;
    paintReplay();
    onInProgressChange?.(true);
  }

  function onInkPointerMove(event) {
    lastPointerEvent = event;
    if (movePan(event)) {
      paintReplay();
      return;
    }
    if (!activeStroke || event.pointerId !== activePointerId) {
      paintReplay();
      return;
    }
    event.preventDefault?.();
    const point = pointFromPointer(event, canvas);
    activeStroke.points.push(point);
    paintReplay();
  }

  function onInkPointerLeave() {
    if (activeStroke) {
      return;
    }
    lastPointerEvent = null;
    paintReplay();
  }

  function onInkPointerUp(event) {
    if (endPan(event)) {
      return;
    }
    if (!activeStroke || event.pointerId !== activePointerId) {
      return;
    }
    event.preventDefault?.();
    try {
      canvas.releasePointerCapture?.(event.pointerId);
    } catch {
      // ignore
    }
    const stroke = activeStroke;
    activeStroke = null;
    activePointerId = null;
    lastPointerEvent = event;
    onInProgressChange?.(false);
    if (Array.isArray(stroke.points) && stroke.points.length > 0) {
      commitCommand(stroke);
    }
    paintReplay();
  }

  function beginInkSpacePan(event) {
    if (isEditableDrawingTarget(event.target)) {
      return false;
    }
    event.preventDefault?.();
    event.stopPropagation?.();
    if (!spaceHeld) {
      spaceHeld = true;
      setPanCursor();
    }
    return true;
  }

  function endInkSpacePan() {
    if (!spaceHeld && panPointerId === null) {
      return;
    }
    spaceHeld = false;
    panPointerId = null;
    panLast = null;
    setPanCursor();
  }

  function onInkKeyDown(event) {
    if (!isActive() || !ownsKeyboard()) {
      return;
    }
    if (isSpaceKey(event)) {
      beginInkSpacePan(event);
      return;
    }
    if (isPanning()) {
      return;
    }
    dispatchDrawingShortcut(
      event,
      {
        onPen() {
          tool = "pen";
          onToolChange?.(tool);
          updateButtons();
          paintReplay();
        },
        onEraser() {
          tool = "eraser";
          onToolChange?.(tool);
          updateButtons();
          paintReplay();
        },
        onSize(index) {
          const next = sizeButtons[index]?.value;
          if (next != null) {
            sizeToken = next;
            onSizeChange?.(sizeToken);
            updateButtons();
            paintReplay();
          }
        },
        onUndo() {
          undoStroke();
        },
        onRedo() {
          redoStroke();
        },
        onSpace() {},
      },
      { allowRedo },
    );
  }

  function onInkKeyUp(event) {
    if (!isSpaceKey(event)) {
      return;
    }
    if (isEditableDrawingTarget(event.target)) {
      return;
    }
    if (!ownsKeyboard() && !spaceHeld) {
      return;
    }
    event.preventDefault?.();
    endInkSpacePan();
  }

  const shortcutHost = canvas.ownerDocument?.defaultView ?? null;
  stage?.addEventListener?.("pointerdown", onInkStagePointerDown, true);
  stage?.addEventListener?.("pointermove", onInkPointerMove, true);
  stage?.addEventListener?.("pointerup", onInkPointerUp, true);
  stage?.addEventListener?.("pointercancel", onInkPointerUp, true);
  canvas.addEventListener("pointerdown", onInkPointerDown);
  canvas.addEventListener("pointermove", onInkPointerMove);
  canvas.addEventListener("pointerup", onInkPointerUp);
  canvas.addEventListener("pointercancel", onInkPointerUp);
  canvas.addEventListener("pointerleave", onInkPointerLeave);
  shortcutHost?.addEventListener?.("keydown", onInkKeyDown, true);
  shortcutHost?.addEventListener?.("keyup", onInkKeyUp, true);
  shortcutHost?.addEventListener?.("blur", endInkSpacePan);

  penButton?.addEventListener?.("click", () => {
    tool = "pen";
    onToolChange?.(tool);
    updateButtons();
    paintReplay();
  });
  eraserButton?.addEventListener?.("click", () => {
    tool = "eraser";
    onToolChange?.(tool);
    updateButtons();
    paintReplay();
  });
  for (const item of sizeButtons) {
    item?.button?.addEventListener?.("click", () => {
      sizeToken = item.value;
      onSizeChange?.(sizeToken);
      updateButtons();
      paintReplay();
    });
  }
  undoButton?.addEventListener?.("click", () => {
    undoStroke();
  });
  redoButton?.addEventListener?.("click", () => {
    redoStroke();
  });
  clearButton?.addEventListener?.("click", () => {
    clearAll();
  });

  updateButtons();
  paintReplay();

  return {
    redraw: paintReplay,
    hasActiveStroke() {
      return Boolean(activeStroke);
    },
    resetHistory() {
      commands = [];
      redoCommands = [];
      activeStroke = null;
      activePointerId = null;
      updateButtons();
    },
    dispose() {
      endInkSpacePan();
      stage?.removeEventListener?.("pointerdown", onInkStagePointerDown, true);
      stage?.removeEventListener?.("pointermove", onInkPointerMove, true);
      stage?.removeEventListener?.("pointerup", onInkPointerUp, true);
      stage?.removeEventListener?.("pointercancel", onInkPointerUp, true);
      canvas.removeEventListener("pointerdown", onInkPointerDown);
      canvas.removeEventListener("pointermove", onInkPointerMove);
      canvas.removeEventListener("pointerup", onInkPointerUp);
      canvas.removeEventListener("pointercancel", onInkPointerUp);
      canvas.removeEventListener("pointerleave", onInkPointerLeave);
      lastPointerEvent = null;
      shortcutHost?.removeEventListener?.("keydown", onInkKeyDown, true);
      shortcutHost?.removeEventListener?.("keyup", onInkKeyUp, true);
      shortcutHost?.removeEventListener?.("blur", endInkSpacePan);
    },
  };
}

function disposeImage(image) {
  if (image && typeof image.close === "function") {
    image.close();
  }
}

function drawContained(ctx, image, alpha) {
  const width = image.width || image.naturalWidth || 0;
  const height = image.height || image.naturalHeight || 0;
  if (width < 1 || height < 1) {
    return;
  }
  const scale = Math.min(DRAWING_WIDTH / width, DRAWING_HEIGHT / height);
  const dw = width * scale;
  const dh = height * scale;
  const dx = (DRAWING_WIDTH - dw) / 2;
  const dy = (DRAWING_HEIGHT - dh) / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, 0, 0, width, height, dx, dy, dw, dh);
  ctx.restore();
}

function applyCommand(ctx, command) {
  if (command.type === "clear") {
    ctx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    return;
  }
  paintStroke(ctx, command);
}

export function createDrawingEditor() {
  const overlay = document.createElement("div");
  overlay.className = "drawing-editor-overlay";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "手描きPanel");

  overlay.innerHTML = `
    <div class="drawing-editor">
      <div class="drawing-editor-toolbar">
        <div class="drawing-editor-heading">
          <p class="drawing-editor-title" data-role="title">手描きPanel</p>
          <p class="drawing-editor-caption" data-role="caption" hidden></p>
        </div>
        <div class="drawing-editor-tools" role="group" aria-label="描画ツール">
          <button type="button" data-role="pen" aria-pressed="true">ペン</button>
          <button type="button" data-role="eraser" aria-pressed="false">消しゴム</button>
        </div>
        <div class="drawing-editor-sizes" role="group" aria-label="ペンサイズ">
          ${PEN_SIZES.map(
            (size, index) =>
              `<button type="button" data-role="size" data-size="${size}" aria-pressed="${
                index === 1 ? "true" : "false"
              }">${SIZE_LABELS[index]}</button>`,
          ).join("")}
        </div>
        <div class="drawing-editor-colors" role="group" aria-label="ペンの色">
          ${DRAWING_PEN_COLORS.map(
            (value, index) =>
              `<button type="button" data-role="color" data-color="${value}" aria-label="${
                DRAWING_PEN_COLOR_LABELS[index]
              }" aria-pressed="${index === 0 ? "true" : "false"}"></button>`,
          ).join("")}
        </div>
        <div class="drawing-editor-viewport" role="group" aria-label="表示">
          <button type="button" data-role="zoom-out" aria-label="縮小">−</button>
          <span data-role="zoom" class="drawing-editor-zoom" aria-live="polite">100%</span>
          <button type="button" data-role="zoom-in" aria-label="拡大">＋</button>
          <button type="button" data-role="fit">Fit</button>
        </div>
        <div class="drawing-editor-history">
          <button type="button" data-role="undo">Undo</button>
          <button type="button" data-role="redo">Redo</button>
          <button type="button" data-role="clear">全消去</button>
        </div>
        <div class="drawing-editor-actions" data-role="window">
          <button type="button" data-role="close">閉じる</button>
        </div>
      </div>
      <div class="drawing-editor-onion" data-role="onion">
        <div class="drawing-editor-onion-copy">
          <p class="drawing-editor-onion-title">前後の絵を透かして表示（Onion Skin）</p>
          <p class="drawing-editor-onion-lead">
            Timeline上の前後の絵を参照して、手描きするときのガイドとして表示します。
          </p>
          <p class="drawing-editor-onion-hint" data-role="onion-hint" hidden></p>
        </div>
        <div class="drawing-editor-onion-sides" data-role="onion-sides">
          <div class="drawing-editor-onion-side" data-role="onion-prev-side">
            <p class="drawing-editor-onion-side-title">
              前の絵 <span data-role="onion-prev-number"></span>
            </p>
            <div class="drawing-editor-onion-thumb" data-role="onion-prev-thumb"></div>
            <p class="drawing-editor-onion-empty" data-role="onion-prev-empty">
              前の絵はありません
            </p>
            <div class="drawing-editor-onion-controls" data-role="onion-prev-controls">
              <label>
                <input type="checkbox" data-role="onion-prev" checked />
                表示
              </label>
              <label>
                透明度
                <input
                  type="range"
                  data-role="onion-prev-opacity"
                  min="0"
                  max="100"
                  value="35"
                />
                <span data-role="onion-prev-opacity-label">35%</span>
              </label>
            </div>
          </div>
          <div class="drawing-editor-onion-side" data-role="onion-next-side">
            <p class="drawing-editor-onion-side-title">
              次の絵 <span data-role="onion-next-number"></span>
            </p>
            <div class="drawing-editor-onion-thumb" data-role="onion-next-thumb"></div>
            <p class="drawing-editor-onion-empty" data-role="onion-next-empty">
              次の絵はありません
            </p>
            <div class="drawing-editor-onion-controls" data-role="onion-next-controls">
              <label>
                <input type="checkbox" data-role="onion-next" checked />
                表示
              </label>
              <label>
                透明度
                <input
                  type="range"
                  data-role="onion-next-opacity"
                  min="0"
                  max="100"
                  value="35"
                />
                <span data-role="onion-next-opacity-label">35%</span>
              </label>
            </div>
          </div>
        </div>
      </div>
      <div class="drawing-editor-stage">
        <div class="drawing-editor-stack" data-role="stack">
          <canvas class="drawing-editor-paper" data-role="paper" width="${DRAWING_WIDTH}" height="${DRAWING_HEIGHT}"></canvas>
          <canvas class="drawing-editor-reference" data-role="reference" width="${DRAWING_WIDTH}" height="${DRAWING_HEIGHT}"></canvas>
          <canvas class="drawing-editor-layer" data-role="drawing" width="${DRAWING_WIDTH}" height="${DRAWING_HEIGHT}"></canvas>
          <canvas class="drawing-editor-cursor" data-role="cursor" width="${DRAWING_WIDTH}" height="${DRAWING_HEIGHT}"></canvas>
        </div>
      </div>
    </div>
  `;

  document.body.append(overlay);

  const titleEl = overlay.querySelector('[data-role="title"]');
  const captionEl = overlay.querySelector('[data-role="caption"]');
  const penButton = overlay.querySelector('[data-role="pen"]');
  const eraserButton = overlay.querySelector('[data-role="eraser"]');
  const sizeButtons = [...overlay.querySelectorAll('[data-role="size"]')];
  const colorButtons = [...overlay.querySelectorAll('[data-role="color"]')];
  const undoButton = overlay.querySelector('[data-role="undo"]');
  const redoButton = overlay.querySelector('[data-role="redo"]');
  const clearButton = overlay.querySelector('[data-role="clear"]');
  const closeButton = overlay.querySelector('[data-role="close"]');
  const onionHintEl = overlay.querySelector('[data-role="onion-hint"]');
  const onionSidesEl = overlay.querySelector('[data-role="onion-sides"]');
  const onionPrevSideEl = overlay.querySelector('[data-role="onion-prev-side"]');
  const onionNextSideEl = overlay.querySelector('[data-role="onion-next-side"]');
  const onionPrevNumberEl = overlay.querySelector('[data-role="onion-prev-number"]');
  const onionNextNumberEl = overlay.querySelector('[data-role="onion-next-number"]');
  const onionPrevThumbEl = overlay.querySelector('[data-role="onion-prev-thumb"]');
  const onionNextThumbEl = overlay.querySelector('[data-role="onion-next-thumb"]');
  const onionPrevEmptyEl = overlay.querySelector('[data-role="onion-prev-empty"]');
  const onionNextEmptyEl = overlay.querySelector('[data-role="onion-next-empty"]');
  const onionPrevControlsEl = overlay.querySelector(
    '[data-role="onion-prev-controls"]',
  );
  const onionNextControlsEl = overlay.querySelector(
    '[data-role="onion-next-controls"]',
  );
  const onionPrevInput = overlay.querySelector('[data-role="onion-prev"]');
  const onionNextInput = overlay.querySelector('[data-role="onion-next"]');
  const onionPrevOpacityInput = overlay.querySelector(
    '[data-role="onion-prev-opacity"]',
  );
  const onionNextOpacityInput = overlay.querySelector(
    '[data-role="onion-next-opacity"]',
  );
  const onionPrevOpacityLabel = overlay.querySelector(
    '[data-role="onion-prev-opacity-label"]',
  );
  const onionNextOpacityLabel = overlay.querySelector(
    '[data-role="onion-next-opacity-label"]',
  );
  const paperCanvas = overlay.querySelector('[data-role="paper"]');
  const referenceCanvas = overlay.querySelector('[data-role="reference"]');
  const drawingCanvas = overlay.querySelector('[data-role="drawing"]');
  const cursorCanvas = overlay.querySelector('[data-role="cursor"]');
  const stageEl = overlay.querySelector(".drawing-editor-stage");
  const stackEl = overlay.querySelector('[data-role="stack"]');
  const fitButton = overlay.querySelector('[data-role="fit"]');
  const zoomOutButton = overlay.querySelector('[data-role="zoom-out"]');
  const zoomInButton = overlay.querySelector('[data-role="zoom-in"]');
  const zoomLabel = overlay.querySelector('[data-role="zoom"]');

  const paperCtx = paperCanvas.getContext("2d", { alpha: false });
  const referenceCtx = referenceCanvas.getContext("2d", { alpha: true });
  const drawingCtx = drawingCanvas.getContext("2d", { alpha: true });
  const cursorCtx = cursorCanvas.getContext("2d", { alpha: true });
  const baselineCanvas = document.createElement("canvas");
  baselineCanvas.width = DRAWING_WIDTH;
  baselineCanvas.height = DRAWING_HEIGHT;
  const baselineCtx = baselineCanvas.getContext("2d");

  let onVisibleEditChange = null;
  let onPersist = null;
  let persistInFlight = false;
  let persistFailed = false;
  let persistTail = Promise.resolve(true);
  let dirty = false;
  let spaceHeld = false;
  let panPointerId = null;
  let panLast = null;
  let savedTool = "pen";
  let cursorPoint = null;

  function noteVisibleEdit() {
    onVisibleEditChange?.();
  }

  function setPersistMessage(message) {
    if (!captionEl) {
      return;
    }
    const text = String(message ?? "").trim();
    if (!text) {
      if (!captionEl.dataset.userCaption) {
        captionEl.hidden = true;
        captionEl.textContent = "";
      } else {
        captionEl.hidden = false;
        captionEl.textContent = captionEl.dataset.userCaption;
      }
      return;
    }
    captionEl.hidden = false;
    captionEl.textContent = text;
  }

  function setPanCursor() {
    const dragging = panPointerId !== null;
    syncSpacePanCursor({
      elements: [stageEl, drawingCanvas],
      spaceHeld,
      dragging,
    });
    drawingCanvas.style.cursor = "";
    paintEraserCursor();
  }

  function isPanning() {
    return spaceHeld || panPointerId !== null;
  }

  async function exportLayers() {
    const flatten = document.createElement("canvas");
    flatten.width = DRAWING_WIDTH;
    flatten.height = DRAWING_HEIGHT;
    const flattenCtx = flatten.getContext("2d");
    flattenCtx.drawImage(paperCanvas, 0, 0);
    flattenCtx.drawImage(drawingCanvas, 0, 0);
    try {
      const [blob, paperBlob, inkBlob] = await Promise.all([
        canvasToPngBlob(flatten),
        canvasToPngBlob(paperCanvas),
        canvasToPngBlob(drawingCanvas),
      ]);
      return {
        blob,
        paperBlob,
        inkBlob,
        mimeType: DRAWING_MIME,
        width: DRAWING_WIDTH,
        height: DRAWING_HEIGHT,
      };
    } finally {
      flatten.width = 0;
      flatten.height = 0;
    }
  }

  async function runPersist() {
    if (typeof onPersist !== "function") {
      persistFailed = false;
      return true;
    }
    persistInFlight = true;
    try {
      const payload = await exportLayers();
      const ok = await onPersist(payload);
      persistFailed = ok === false;
      if (persistFailed) {
        setPersistMessage("保存できませんでした。描画は残しています。");
        return false;
      }
      dirty = false;
      setPersistMessage("");
      return true;
    } catch (error) {
      console.error(error);
      persistFailed = true;
      setPersistMessage(error.message || "保存できませんでした。描画は残しています。");
      return false;
    } finally {
      persistInFlight = false;
    }
  }

  function persistNow() {
    persistTail = persistTail.then(runPersist, runPersist);
    return persistTail;
  }

  function queuePersist() {
    dirty = true;
    noteVisibleEdit();
    void persistNow();
  }

  let open = false;
  let mode = "create";
  let tool = "pen";
  let size = PEN_SIZES[1];
  let color = DRAWING_PEN_COLOR;
  let commands = [];
  let redoCommands = [];
  let activeStroke = null;
  let activePointerId = null;
  let resolveClose = null;
  let opening = false;
  let onionToken = 0;
  let onionContext = null;
  let prevEnabled = true;
  let nextEnabled = true;
  let prevOpacity = DEFAULT_ONION_OPACITY;
  let nextOpacity = DEFAULT_ONION_OPACITY;
  let prevImage = null;
  let nextImage = null;
  const onionImageCache = new Map();
  const viewport = bindPanelDrawingViewport({
    stage: stageEl,
    stack: stackEl,
    fitButton,
    zoomOutButton,
    zoomInButton,
    zoomLabel,
    isOpen: () => open,
  });

  function opacityFromInput(input) {
    const raw = Number(input.value);
    if (!Number.isFinite(raw)) {
      return DEFAULT_ONION_OPACITY;
    }
    return Math.min(1, Math.max(0, raw / 100));
  }

  function setOpacityLabel(labelEl, opacity) {
    labelEl.textContent = `${Math.round(opacity * 100)}%`;
  }

  function resetOnionUiState() {
    prevEnabled = true;
    nextEnabled = true;
    prevOpacity = DEFAULT_ONION_OPACITY;
    nextOpacity = DEFAULT_ONION_OPACITY;
    onionPrevInput.checked = true;
    onionNextInput.checked = true;
    onionPrevOpacityInput.value = String(Math.round(DEFAULT_ONION_OPACITY * 100));
    onionNextOpacityInput.value = String(Math.round(DEFAULT_ONION_OPACITY * 100));
    setOpacityLabel(onionPrevOpacityLabel, prevOpacity);
    setOpacityLabel(onionNextOpacityLabel, nextOpacity);
  }

  function fillOnionThumb(thumbEl, view) {
    thumbEl.replaceChildren();
    if (!view?.thumbUrl) {
      return;
    }
    const image = document.createElement("img");
    image.alt = "";
    image.src = view.thumbUrl;
    thumbEl.append(image);
  }

  function fillOnionSide({
    sideEl,
    numberEl,
    thumbEl,
    emptyEl,
    controlsEl,
    checkbox,
    opacityInput,
    view,
    emptyText,
  }) {
    const has = Boolean(view?.panelId);
    sideEl.classList.toggle("is-empty", !has);
    numberEl.textContent = has
      ? `${view.numberLabel || ""}${view.kindLabel ? ` ${view.kindLabel}` : ""}`.trim()
      : "";
    emptyEl.hidden = has;
    emptyEl.textContent = emptyText;
    controlsEl.hidden = !has;
    thumbEl.hidden = !has;
    fillOnionThumb(thumbEl, has ? view : null);
    checkbox.disabled = !has;
    opacityInput.disabled = !has;
    if (!has) {
      checkbox.checked = false;
    }
  }

  function updateOnionUi() {
    const hasContext = Boolean(onionContext);
    const hasPrev = Boolean(onionContext?.prevPanelId);
    const hasNext = Boolean(onionContext?.nextPanelId);
    onionHintEl.hidden = hasContext;
    onionHintEl.textContent = hasContext ? "" : ONION_HINT_NO_CONTEXT;
    onionSidesEl.hidden = !hasContext;
    if (!hasContext) {
      fillOnionSide({
        sideEl: onionPrevSideEl,
        numberEl: onionPrevNumberEl,
        thumbEl: onionPrevThumbEl,
        emptyEl: onionPrevEmptyEl,
        controlsEl: onionPrevControlsEl,
        checkbox: onionPrevInput,
        opacityInput: onionPrevOpacityInput,
        view: null,
        emptyText: "前の絵はありません",
      });
      fillOnionSide({
        sideEl: onionNextSideEl,
        numberEl: onionNextNumberEl,
        thumbEl: onionNextThumbEl,
        emptyEl: onionNextEmptyEl,
        controlsEl: onionNextControlsEl,
        checkbox: onionNextInput,
        opacityInput: onionNextOpacityInput,
        view: null,
        emptyText: "次の絵はありません",
      });
      onionPrevEmptyEl.hidden = true;
      onionNextEmptyEl.hidden = true;
      return;
    }
    fillOnionSide({
      sideEl: onionPrevSideEl,
      numberEl: onionPrevNumberEl,
      thumbEl: onionPrevThumbEl,
      emptyEl: onionPrevEmptyEl,
      controlsEl: onionPrevControlsEl,
      checkbox: onionPrevInput,
      opacityInput: onionPrevOpacityInput,
      view: hasPrev ? onionContext.prevView : null,
      emptyText: "前の絵はありません",
    });
    fillOnionSide({
      sideEl: onionNextSideEl,
      numberEl: onionNextNumberEl,
      thumbEl: onionNextThumbEl,
      emptyEl: onionNextEmptyEl,
      controlsEl: onionNextControlsEl,
      checkbox: onionNextInput,
      opacityInput: onionNextOpacityInput,
      view: hasNext ? onionContext.nextView : null,
      emptyText: "次の絵はありません",
    });
  }

  function paintReference() {
    referenceCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    if (prevEnabled && prevImage) {
      drawContained(referenceCtx, prevImage, prevOpacity);
    }
    if (nextEnabled && nextImage) {
      drawContained(referenceCtx, nextImage, nextOpacity);
    }
  }

  function clearOnionImages() {
    disposeImage(prevImage);
    disposeImage(nextImage);
    prevImage = null;
    nextImage = null;
    for (const value of onionImageCache.values()) {
      if (value && typeof value.then !== "function") {
        disposeImage(value);
      }
    }
    onionImageCache.clear();
  }

  async function loadOnionImage(panelId) {
    if (!panelId || !onionContext?.loadImage) {
      return null;
    }
    if (onionImageCache.has(panelId)) {
      return onionImageCache.get(panelId);
    }
    const pending = Promise.resolve()
      .then(() => onionContext.loadImage(panelId))
      .catch((error) => {
        console.error(error);
        onionImageCache.delete(panelId);
        return null;
      });
    onionImageCache.set(panelId, pending);
    return pending;
  }

  async function refreshOnionImages() {
    const token = (onionToken += 1);
    const prevId = onionContext?.prevPanelId ?? null;
    const nextId = onionContext?.nextPanelId ?? null;
    const [prev, next] = await Promise.all([
      prevId ? loadOnionImage(prevId) : null,
      nextId ? loadOnionImage(nextId) : null,
    ]);
    if (token !== onionToken) {
      const stale = new Set();
      if (prev && prev !== prevImage && prev !== nextImage) {
        stale.add(prev);
      }
      if (next && next !== prevImage && next !== nextImage) {
        stale.add(next);
      }
      for (const image of stale) {
        disposeImage(image);
      }
      return;
    }
    prevImage = prev;
    nextImage = next;
    paintReference();
  }

  function fillPaper() {
    paperCtx.fillStyle = "#ffffff";
    paperCtx.fillRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
  }

  function clearReference() {
    referenceCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
  }

  function replay() {
    drawingCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    drawingCtx.drawImage(baselineCanvas, 0, 0);
    for (const command of commands) {
      applyCommand(drawingCtx, command);
    }
    paintEraserCursor();
  }

  function paintEraserCursor() {
    cursorCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    const eraserActive = tool === "eraser" && !spaceHeld && panPointerId === null;
    drawingCanvas.classList.toggle("is-eraser", eraserActive);
    cursorCanvas.classList.toggle("is-eraser", eraserActive);
    if (!eraserActive || !cursorPoint) {
      return;
    }
    const radius = drawingEraserCursorRadius(size);
    cursorCtx.save();
    cursorCtx.beginPath();
    cursorCtx.arc(cursorPoint.x, cursorPoint.y, radius, 0, Math.PI * 2);
    cursorCtx.strokeStyle = "rgba(0,0,0,0.85)";
    cursorCtx.lineWidth = 1;
    cursorCtx.setLineDash([4, 3]);
    cursorCtx.stroke();
    cursorCtx.restore();
  }

  function bakeOldest() {
    while (commands.length > MAX_EDITOR_HISTORY) {
      const oldest = commands.shift();
      applyCommand(baselineCtx, oldest);
    }
  }

  function updateEditorButtons() {
    undoButton.disabled = commands.length === 0;
    redoButton.disabled = redoCommands.length === 0;
    syncDrawingToolButtons({ penButton, eraserButton, tool });
    for (const button of sizeButtons) {
      button.setAttribute(
        "aria-pressed",
        Number(button.dataset.size) === size ? "true" : "false",
      );
    }
    for (const button of colorButtons) {
      button.setAttribute(
        "aria-pressed",
        button.dataset.color === color ? "true" : "false",
      );
    }
  }

  function commitCommand(command) {
    commands.push(command);
    redoCommands = [];
    bakeOldest();
    updateEditorButtons();
    queuePersist();
  }

  function undoStroke() {
    if (activeStroke || commands.length === 0) {
      return;
    }
    redoCommands.push(commands.pop());
    replay();
    updateEditorButtons();
    queuePersist();
  }

  function redoStroke() {
    if (activeStroke || redoCommands.length === 0) {
      return;
    }
    const command = redoCommands.pop();
    commands.push(command);
    bakeOldest();
    applyCommand(drawingCtx, command);
    updateEditorButtons();
    queuePersist();
  }

  function clearAll() {
    if (activeStroke) {
      return;
    }
    commitCommand({ type: "clear" });
    replay();
  }

  function finishClose(result) {
    if (!open && !resolveClose) {
      return;
    }
    onionToken += 1;
    onionContext = null;
    open = false;
    overlay.hidden = true;
    document.body.classList.remove("drawing-editor-open");
    activeStroke = null;
    activePointerId = null;
    panPointerId = null;
    panLast = null;
    spaceHeld = false;
    persistFailed = false;
    dirty = false;
    onPersist = null;
    setPanCursor();
    commands = [];
    redoCommands = [];
    baselineCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    drawingCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
    clearReference();
    clearOnionImages();
    resetOnionUiState();
    updateOnionUi();
    const resolve = resolveClose;
    resolveClose = null;
    noteVisibleEdit();
    resolve?.(result);
  }

  async function saveAndClose() {
    finalizeActiveStroke();
    if (dirty || persistFailed) {
      const ok = await persistNow();
      if (!ok) {
        return false;
      }
    }
    finishClose({ closed: true });
    return true;
  }

  function finalizeActiveStroke() {
    if (!activeStroke) {
      return false;
    }
    const stroke = activeStroke;
    const pointer = activePointerId;
    activeStroke = null;
    activePointerId = null;
    if (pointer !== null) {
      try {
        drawingCanvas.releasePointerCapture(pointer);
      } catch {
        // ignore
      }
    }
    if (!Array.isArray(stroke.points) || stroke.points.length === 0) {
      return false;
    }
    commitCommand(stroke);
    return true;
  }

  function hasPendingCommands() {
    return commands.length > 0;
  }

  function hasUncommittedVisibleProduction() {
    return (
      dirty
      || persistFailed
      || persistInFlight
      || Boolean(activeStroke)
      || commands.length > 0
    );
  }

  async function commit() {
    return saveAndClose();
  }

  function capturePanTarget(event) {
    const target = stageEl.contains(event.target) ? stageEl : drawingCanvas;
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      try {
        drawingCanvas.setPointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    }
  }

  function releasePanTarget(event) {
    for (const node of [stageEl, drawingCanvas]) {
      try {
        if (node.hasPointerCapture?.(event.pointerId)) {
          node.releasePointerCapture(event.pointerId);
        }
      } catch {
        // ignore
      }
    }
  }

  function startPan(event) {
    event.preventDefault();
    event.stopPropagation();
    capturePanTarget(event);
    panPointerId = event.pointerId;
    panLast = { x: event.clientX, y: event.clientY };
    setPanCursor();
  }

  function movePan(event) {
    if (panPointerId === null || event.pointerId !== panPointerId || !panLast) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    const dx = event.clientX - panLast.x;
    const dy = event.clientY - panLast.y;
    panLast = { x: event.clientX, y: event.clientY };
    viewport.panBy(dx, dy);
    return true;
  }

  function endPan(event) {
    if (panPointerId === null || event.pointerId !== panPointerId) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    releasePanTarget(event);
    panPointerId = null;
    panLast = null;
    setPanCursor();
    return true;
  }

  function onStagePointerDown(event) {
    if (!open || !spaceHeld || event.button !== 0 || activeStroke || panPointerId !== null) {
      return;
    }
    startPan(event);
  }

  function onPointerDown(event) {
    if (!open || event.button !== 0 || activeStroke || panPointerId !== null) {
      return;
    }
    if (spaceHeld) {
      startPan(event);
      return;
    }
    event.preventDefault();
    drawingCanvas.setPointerCapture(event.pointerId);
    activePointerId = event.pointerId;
    const point = pointFromPointer(event, drawingCanvas);
    cursorPoint = point;
    activeStroke = {
      type: "stroke",
      tool,
      size: drawingCommandSize(tool, size),
      color: tool === "pen" ? color : undefined,
      points: [point],
    };
    paintStroke(drawingCtx, activeStroke);
    paintEraserCursor();
    noteVisibleEdit();
  }

  function onPointerMove(event) {
    if (movePan(event)) {
      return;
    }
    const point = pointFromPointer(event, drawingCanvas);
    cursorPoint = point;
    if (!activeStroke || event.pointerId !== activePointerId) {
      paintEraserCursor();
      return;
    }
    event.preventDefault();
    const last = activeStroke.points[activeStroke.points.length - 1];
    activeStroke.points.push(point);
    paintStroke(drawingCtx, {
      ...activeStroke,
      points: [last, point],
    });
    paintEraserCursor();
  }

  function onPointerLeave() {
    if (activeStroke) {
      return;
    }
    cursorPoint = null;
    paintEraserCursor();
  }

  function onPointerUp(event) {
    if (endPan(event)) {
      return;
    }
    if (!activeStroke || event.pointerId !== activePointerId) {
      return;
    }
    event.preventDefault();
    try {
      drawingCanvas.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    commitCommand(activeStroke);
    activeStroke = null;
    activePointerId = null;
  }

  function beginSpacePan(event) {
    if (isEditableDrawingTarget(event.target)) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!spaceHeld) {
      spaceHeld = true;
      savedTool = tool;
      setPanCursor();
    }
    return true;
  }

  function endSpacePan() {
    if (!spaceHeld) {
      return;
    }
    spaceHeld = false;
    setPanCursor();
  }

  function onKeyDown(event) {
    if (!open) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      void saveAndClose();
      return;
    }
    if (isSpaceKey(event)) {
      beginSpacePan(event);
      return;
    }
    if (isPanning()) {
      return;
    }
    dispatchDrawingShortcut(
      event,
      {
        onPen() {
          tool = "pen";
          updateEditorButtons();
          paintEraserCursor();
        },
        onEraser() {
          tool = "eraser";
          updateEditorButtons();
          paintEraserCursor();
        },
        onSize(index) {
          const next = DRAWING_PEN_SIZES[index];
          if (next) {
            size = next;
            updateEditorButtons();
            paintEraserCursor();
          }
        },
        onUndo() {
          undoStroke();
        },
        onRedo() {
          redoStroke();
        },
        onSpace() {},
      },
      { allowRedo: true },
    );
  }

  function onKeyUp(event) {
    if (!open) {
      return;
    }
    if (isSpaceKey(event)) {
      if (!isEditableDrawingTarget(event.target)) {
        event.preventDefault();
      }
      endSpacePan();
    }
  }

  stageEl.addEventListener("pointerdown", onStagePointerDown, true);
  stageEl.addEventListener("pointermove", onPointerMove, true);
  stageEl.addEventListener("pointerup", onPointerUp, true);
  stageEl.addEventListener("pointercancel", onPointerUp, true);
  drawingCanvas.addEventListener("pointerdown", onPointerDown);
  drawingCanvas.addEventListener("pointermove", onPointerMove);
  drawingCanvas.addEventListener("pointerup", onPointerUp);
  drawingCanvas.addEventListener("pointercancel", onPointerUp);
  drawingCanvas.addEventListener("pointerleave", onPointerLeave);
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", endSpacePan);

  penButton.addEventListener("click", () => {
    tool = "pen";
    updateEditorButtons();
    paintEraserCursor();
  });
  eraserButton.addEventListener("click", () => {
    tool = "eraser";
    updateEditorButtons();
    paintEraserCursor();
  });
  for (const button of sizeButtons) {
    button.addEventListener("click", () => {
      size = Number(button.dataset.size);
      updateEditorButtons();
      paintEraserCursor();
    });
  }
  for (const button of colorButtons) {
    button.addEventListener("click", () => {
      color = normalizeDrawingPenColor(button.dataset.color);
      updateEditorButtons();
    });
  }
  undoButton.addEventListener("click", () => {
    undoStroke();
  });
  redoButton.addEventListener("click", () => {
    redoStroke();
  });
  clearButton.addEventListener("click", () => {
    clearAll();
  });
  closeButton.addEventListener("click", () => {
    void saveAndClose();
  });
  onionPrevInput.addEventListener("change", () => {
    prevEnabled = onionPrevInput.checked;
    paintReference();
  });
  onionNextInput.addEventListener("change", () => {
    nextEnabled = onionNextInput.checked;
    paintReference();
  });
  onionPrevOpacityInput.addEventListener("input", () => {
    prevOpacity = opacityFromInput(onionPrevOpacityInput);
    setOpacityLabel(onionPrevOpacityLabel, prevOpacity);
    paintReference();
  });
  onionNextOpacityInput.addEventListener("input", () => {
    nextOpacity = opacityFromInput(onionNextOpacityInput);
    setOpacityLabel(onionNextOpacityLabel, nextOpacity);
    paintReference();
  });

  async function openEditor({
    mode: nextMode = "create",
    backgroundBlob = null,
    paperBlob = null,
    inkBlob = null,
    legacyInkFromFlattened = false,
    onion = null,
    caption = "",
    title = "",
    onPersist: persistFn = null,
  } = {}) {
    if (open || opening) {
      return null;
    }
    opening = true;
    try {
      mode = nextMode === "reedit" ? "reedit" : "create";
      tool = "pen";
      size = PEN_SIZES[1];
      color = DRAWING_PEN_COLOR;
      commands = [];
      redoCommands = [];
      activeStroke = null;
      activePointerId = null;
      onionToken += 1;
      clearOnionImages();
      resetOnionUiState();
      onionContext =
        onion && typeof onion.loadImage === "function"
          ? {
              prevPanelId: onion.prevPanelId ?? null,
              nextPanelId: onion.nextPanelId ?? null,
              prevView: onion.prevView ?? null,
              nextView: onion.nextView ?? null,
              loadImage: onion.loadImage,
            }
          : null;
      prevEnabled = Boolean(onionContext?.prevPanelId);
      nextEnabled = Boolean(onionContext?.nextPanelId);
      onionPrevInput.checked = prevEnabled;
      onionNextInput.checked = nextEnabled;
      updateOnionUi();
      fillPaper();
      clearReference();
      baselineCtx.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
      persistFailed = false;
      dirty = false;
      onPersist = typeof persistFn === "function" ? persistFn : null;
      const layers = resolveDrawingEditorLayers({
        paperBlob,
        inkBlob,
        backgroundBlob,
        legacyInkFromFlattened,
      });
      if (layers.paperBlob) {
        const image = await decodeImageBlob(layers.paperBlob);
        paperCtx.drawImage(image, 0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
        if (typeof image.close === "function") {
          image.close();
        }
      }
      if (layers.inkBlob) {
        const inkImage = await decodeImageBlob(layers.inkBlob);
        baselineCtx.drawImage(inkImage, 0, 0, DRAWING_WIDTH, DRAWING_HEIGHT);
        if (typeof inkImage.close === "function") {
          inkImage.close();
        }
      }
      replay();
      const titleText = String(title ?? "").trim();
      titleEl.textContent =
        titleText || (mode === "reedit" ? "手描きPanelを編集" : "手描きPanel");
      const captionText = String(caption ?? "").trim();
      const inseparableNote = layers.inseparable
        ? "手書きと下地が分離できないため、以前の描画は消しゴムと全消去の対象にできません。"
        : "";
      const shownCaption = [captionText, inseparableNote].filter(Boolean).join(" ");
      captionEl.dataset.userCaption = captionText;
      captionEl.hidden = !shownCaption;
      captionEl.textContent = shownCaption;
      updateEditorButtons();
      overlay.hidden = false;
      open = true;
      document.body.classList.add("drawing-editor-open");
      viewport.applyFit();
      refreshOnionImages();
      return new Promise((resolve) => {
        resolveClose = resolve;
      });
    } catch (error) {
      onionToken += 1;
      onionContext = null;
      clearOnionImages();
      clearReference();
      resetOnionUiState();
      updateOnionUi();
      throw error;
    } finally {
      opening = false;
    }
  }

  function close() {
    return saveAndClose();
  }

  return {
    open: openEditor,
    close,
    isOpen() {
      return open;
    },
    getZoom() {
      return viewport.getZoom();
    },
    getOrigin() {
      return viewport.getOrigin();
    },
    fitViewport: viewport.applyFit,
    finalizeActiveStroke,
    hasPendingCommands,
    hasUncommittedVisibleProduction,
    saveAndClose,
    setOnVisibleEditChange(fn) {
      onVisibleEditChange = typeof fn === "function" ? fn : null;
    },
    commit,
  };
}
