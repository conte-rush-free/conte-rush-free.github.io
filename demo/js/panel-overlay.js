import { clientToNormalized } from "./page-view-zoom.js?v=layout-b2-1";

export const MIN_SIZE = 0.01;
export const ASPECT_WIDTH = 16;
export const ASPECT_HEIGHT = 9;
const ASPECT = ASPECT_WIDTH / ASPECT_HEIGHT;
const INITIAL_WIDTH = 0.45;

function clamp01(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

function toPercent(value) {
  return `${value * 100}%`;
}

function normalizeRect(x0, y0, x1, y1) {
  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  return {
    x,
    y,
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0),
  };
}

function clampSize(width, height) {
  return {
    width: Math.min(1, Math.max(MIN_SIZE, width)),
    height: Math.min(1, Math.max(MIN_SIZE, height)),
  };
}

export function clampRect(x, y, width, height) {
  const size = clampSize(width, height);
  return {
    x: Math.min(Math.max(0, x), 1 - size.width),
    y: Math.min(Math.max(0, y), 1 - size.height),
    width: size.width,
    height: size.height,
  };
}

export function cloneRect(rect) {
  if (!rect) {
    return null;
  }
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  };
}

export function rectsEqual(a, b) {
  return Boolean(
    a &&
      b &&
      a.x === b.x &&
      a.y === b.y &&
      a.width === b.width &&
      a.height === b.height,
  );
}

export function moveRect(rect, x, y) {
  return clampRect(x, y, rect.width, rect.height);
}

export function resizeRectFromCorner(rect, corner, point) {
  const attachLeft = corner.includes("e");
  const attachTop = corner.includes("s");
  const fixedX = attachLeft ? rect.x : rect.x + rect.width;
  const fixedY = attachTop ? rect.y : rect.y + rect.height;
  const maxWidth = attachLeft ? 1 - fixedX : fixedX;
  const maxHeight = attachTop ? 1 - fixedY : fixedY;
  if (maxWidth < MIN_SIZE || maxHeight < MIN_SIZE) {
    return clampRect(rect.x, rect.y, rect.width, rect.height);
  }
  const width = Math.min(
    maxWidth,
    Math.max(MIN_SIZE, attachLeft ? point.x - fixedX : fixedX - point.x),
  );
  const height = Math.min(
    maxHeight,
    Math.max(MIN_SIZE, attachTop ? point.y - fixedY : fixedY - point.y),
  );
  return clampRect(
    attachLeft ? fixedX : fixedX - width,
    attachTop ? fixedY : fixedY - height,
    width,
    height,
  );
}

export function resizeRectFromEdge(rect, edge, point) {
  if (!rect || !point) {
    return clampRect(0, 0, MIN_SIZE, MIN_SIZE);
  }
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  if (edge === "n") {
    return clampRect(rect.x, point.y, rect.width, bottom - point.y);
  }
  if (edge === "s") {
    return clampRect(rect.x, rect.y, rect.width, point.y - rect.y);
  }
  if (edge === "w") {
    return clampRect(point.x, rect.y, right - point.x, rect.height);
  }
  if (edge === "e") {
    return clampRect(rect.x, rect.y, point.x - rect.x, rect.height);
  }
  return clampRect(rect.x, rect.y, rect.width, rect.height);
}

export function resizeRectFromHandle(rect, handle, point) {
  if (handle === "n" || handle === "s" || handle === "e" || handle === "w") {
    return resizeRectFromEdge(rect, handle, point);
  }
  return resizeRectFromCorner(rect, handle, point);
}

/** Displayed 16:9 uses the page box, not normalized width/height. */
export function rectWithDisplayedAspect(rect, overlayWidth, overlayHeight) {
  if (!rect) {
    return rect;
  }
  const boxWidth = Math.max(1, Number(overlayWidth) || 1);
  const boxHeight = Math.max(1, Number(overlayHeight) || 1);
  let width = rect.width;
  let height = heightForVisualAspect(width, boxWidth, boxHeight);
  if (height > 1) {
    height = 1;
    width = widthForVisualAspect(height, boxWidth, boxHeight);
  }
  if (width > 1) {
    width = 1;
    height = heightForVisualAspect(width, boxWidth, boxHeight);
  }
  return clampRect(rect.x, rect.y, width, height);
}

export const DRAFT_EDIT_HANDLES = ["n", "s", "e", "w", "nw", "ne", "sw", "se"];

function overlaySize(overlayEl) {
  const bounds = overlayEl.getBoundingClientRect();
  return {
    width: Math.max(bounds.width, 1),
    height: Math.max(bounds.height, 1),
  };
}

export function heightForVisualAspect(width, overlayWidth, overlayHeight) {
  return (width * overlayWidth) / (ASPECT * overlayHeight);
}

export function widthForVisualAspect(height, overlayWidth, overlayHeight) {
  return (height * ASPECT * overlayHeight) / overlayWidth;
}

function cloneFrame(frame) {
  if (!frame) {
    return null;
  }
  return {
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    aspectLocked: Boolean(frame.aspectLocked),
  };
}

export function createPanelOverlay(overlayEl, options) {
  let mode = "frame";
  let draft = null;
  let draftEl = null;
  let frame = null;
  let frameEl = null;
  let interaction = null;
  let selectedDraftId = null;
  let draftInteraction = null;
  let draftAspectLocked = false;

  function isEnabled() {
    return Boolean(options.isEnabled?.());
  }

  function isDraftEditing() {
    return Boolean(options.isDraftEditing?.());
  }

  function clientToRelative(event) {
    return clientToNormalized(
      overlayEl.getBoundingClientRect(),
      event.clientX,
      event.clientY,
    );
  }

  function fitLockedRect(x, y, width, height) {
    const size = overlaySize(overlayEl);
    let nextWidth = width;
    let nextHeight = heightForVisualAspect(nextWidth, size.width, size.height);
    if (nextHeight > 1) {
      nextHeight = 1;
      nextWidth = widthForVisualAspect(nextHeight, size.width, size.height);
    }
    if (nextWidth > 1) {
      nextWidth = 1;
      nextHeight = heightForVisualAspect(nextWidth, size.width, size.height);
    }
    if (nextWidth < MIN_SIZE) {
      nextWidth = MIN_SIZE;
      nextHeight = heightForVisualAspect(nextWidth, size.width, size.height);
    }
    if (nextHeight < MIN_SIZE) {
      nextHeight = MIN_SIZE;
      nextWidth = widthForVisualAspect(nextHeight, size.width, size.height);
    }
    return clampRect(x, y, nextWidth, nextHeight);
  }

  function applyFrame(next) {
    if (!next) {
      frame = null;
      return;
    }
    frame = {
      ...clampRect(next.x, next.y, next.width, next.height),
      aspectLocked: Boolean(next.aspectLocked),
    };
  }

  function lockFromCurrentWidth() {
    if (!frame) {
      return;
    }
    const centerX = frame.x + frame.width / 2;
    const centerY = frame.y + frame.height / 2;
    const size = overlaySize(overlayEl);
    let width = frame.width;
    let height = heightForVisualAspect(width, size.width, size.height);
    if (height > 1) {
      height = 1;
      width = widthForVisualAspect(height, size.width, size.height);
    }
    if (width > 1) {
      width = 1;
      height = heightForVisualAspect(width, size.width, size.height);
    }
    const fitted = fitLockedRect(
      centerX - width / 2,
      centerY - height / 2,
      width,
      height,
    );
    applyFrame({
      ...fitted,
      aspectLocked: true,
    });
  }

  function createInitialFrame() {
    const size = overlaySize(overlayEl);
    const width = INITIAL_WIDTH;
    const height = heightForVisualAspect(width, size.width, size.height);
    const fitted = fitLockedRect(0.5 - width / 2, 0.5 - height / 2, width, height);
    return { ...fitted, aspectLocked: true };
  }

  function ensureFrameEl() {
    if (frameEl) {
      return frameEl;
    }
    frameEl = document.createElement("div");
    frameEl.className = "selection-frame";
    for (const corner of ["nw", "ne", "sw", "se"]) {
      const handle = document.createElement("span");
      handle.className = "selection-handle";
      handle.dataset.corner = corner;
      frameEl.append(handle);
    }
    overlayEl.append(frameEl);
    return frameEl;
  }

  function placeRect(element, rect) {
    element.style.left = toPercent(rect.x);
    element.style.top = toPercent(rect.y);
    element.style.width = toPercent(rect.width);
    element.style.height = toPercent(rect.height);
  }

  function updateFrameEl() {
    if (!frame || mode !== "frame") {
      if (frameEl) {
        frameEl.hidden = true;
      }
      return;
    }
    const element = ensureFrameEl();
    element.hidden = false;
    placeRect(element, frame);
  }

  function ensureDraftEl() {
    if (draftEl) {
      return draftEl;
    }
    draftEl = document.createElement("div");
    draftEl.className = "panel-draft";
    overlayEl.appendChild(draftEl);
    return draftEl;
  }

  function updateDraftEl() {
    if (!draft) {
      return;
    }
    placeRect(
      ensureDraftEl(),
      normalizeRect(draft.startX, draft.startY, draft.currentX, draft.currentY),
    );
  }

  function cancelDraft() {
    draft = null;
    if (draftEl) {
      draftEl.remove();
      draftEl = null;
    }
  }

  function resizeFromCorner(fixedX, fixedY, corner, point) {
    if (!frame) {
      return;
    }
    const attachLeft = corner.includes("e");
    const attachTop = corner.includes("s");
    const maxWidth = attachLeft ? 1 - fixedX : fixedX;
    const maxHeight = attachTop ? 1 - fixedY : fixedY;
    if (maxWidth < MIN_SIZE || maxHeight < MIN_SIZE) {
      return;
    }
    if (frame.aspectLocked) {
      const size = overlaySize(overlayEl);
      const desiredW = Math.abs(point.x - fixedX) * size.width;
      const desiredH = Math.abs(point.y - fixedY) * size.height;
      let pixelW = Math.max(desiredW, MIN_SIZE * size.width);
      let pixelH = pixelW / ASPECT;
      if (pixelH < desiredH) {
        pixelH = Math.max(desiredH, MIN_SIZE * size.height);
        pixelW = pixelH * ASPECT;
      }
      const scale = Math.min(
        1,
        (maxWidth * size.width) / pixelW,
        (maxHeight * size.height) / pixelH,
      );
      pixelW *= scale;
      pixelH *= scale;
      const width = Math.min(maxWidth, Math.max(MIN_SIZE, pixelW / size.width));
      const height = Math.min(
        maxHeight,
        Math.max(MIN_SIZE, pixelH / size.height),
      );
      applyFrame({
        x: attachLeft ? fixedX : fixedX - width,
        y: attachTop ? fixedY : fixedY - height,
        width,
        height,
        aspectLocked: true,
      });
      return;
    }
    const width = Math.min(
      maxWidth,
      Math.max(MIN_SIZE, attachLeft ? point.x - fixedX : fixedX - point.x),
    );
    const height = Math.min(
      maxHeight,
      Math.max(MIN_SIZE, attachTop ? point.y - fixedY : fixedY - point.y),
    );
    applyFrame({
      x: attachLeft ? fixedX : fixedX - width,
      y: attachTop ? fixedY : fixedY - height,
      width,
      height,
      aspectLocked: false,
    });
  }

  function setMode(nextMode) {
    mode = nextMode === "drag" ? "drag" : "frame";
    overlayEl.classList.toggle("is-frame", mode === "frame");
    overlayEl.classList.toggle("is-drag", mode === "drag");
    if (mode === "frame") {
      cancelDraft();
    }
    updateFrameEl();
  }

  function setEnabled(enabled) {
    overlayEl.classList.toggle("is-enabled", enabled);
    if (!enabled) {
      cancelDraft();
      interaction = null;
    }
  }

  function setDraftAspectLocked(locked) {
    draftAspectLocked = Boolean(locked);
  }

  function setDraftEditing(enabled) {
    overlayEl.classList.toggle("is-draft-editing", enabled);
    if (!enabled) {
      draftInteraction = null;
    }
  }

  function capturePointer(event) {
    try {
      overlayEl.setPointerCapture(event.pointerId);
    } catch {
      // Untrusted or already-released pointers must not leave an uncaught error.
    }
  }

  function getFrame() {
    return cloneFrame(frame);
  }

  function resetFrame() {
    applyFrame(createInitialFrame());
    updateFrameEl();
    return getFrame();
  }

  function clampFrame() {
    if (!frame) {
      return getFrame();
    }
    applyFrame(frame);
    updateFrameEl();
    return getFrame();
  }

  function setAspectLocked(locked) {
    if (!frame) {
      return getFrame();
    }
    if (locked) {
      lockFromCurrentWidth();
    } else {
      frame = { ...frame, aspectLocked: false };
    }
    updateFrameEl();
    return getFrame();
  }

  function renderPanels(panels) {
    overlayEl.querySelectorAll(".panel-rect").forEach((element) => {
      element.remove();
    });
    for (const panel of panels) {
      const element = document.createElement("div");
      element.className = "panel-rect";
      element.dataset.panelId = panel.id;
      placeRect(element, panel);
      overlayEl.appendChild(element);
    }
    raiseOverlayChrome();
  }

  function attachDraftHandles(element) {
    for (const handle of DRAFT_EDIT_HANDLES) {
      const grip = document.createElement("span");
      grip.className = "draft-edit-handle";
      grip.dataset.handle = handle;
      element.append(grip);
    }
  }

  function renderAcquireDrafts(drafts) {
    overlayEl.querySelectorAll(".acquire-draft-rect").forEach((element) => {
      element.remove();
    });
    for (const item of drafts ?? []) {
      const element = document.createElement("div");
      element.className = "acquire-draft-rect";
      element.classList.add(
        item.source === "format-fallback"
          ? "is-fallback"
          : item.source === "user"
            ? "is-user"
            : "is-detected",
      );
      element.dataset.draftId = item.id;
      element.dataset.draftSource = item.source ?? "detected";
      placeRect(element, item);
      if (item.id === selectedDraftId) {
        element.classList.add("is-selected");
        attachDraftHandles(element);
      }
      overlayEl.appendChild(element);
    }
    raiseOverlayChrome();
  }

  function getSelectedDraftId() {
    return selectedDraftId;
  }

  function setSelectedDraftId(draftId) {
    selectedDraftId = draftId ?? null;
  }

  function currentDraftFromEvent(event) {
    const handle = event.target.closest?.(".draft-edit-handle");
    const draftElHit = event.target.closest?.(".acquire-draft-rect");
    if (!draftElHit) {
      return { handle: null, draftEl: null, draftId: null };
    }
    return {
      handle,
      draftEl: draftElHit,
      draftId: draftElHit.dataset.draftId ?? null,
    };
  }

  function applyDraftRect(draftId, rect) {
    const element = overlayEl.querySelector(
      `.acquire-draft-rect[data-draft-id="${draftId}"]`,
    );
    if (element) {
      placeRect(element, rect);
    }
    options.onDraftGeometryChange?.(draftId, cloneRect(rect));
  }

  function placeDraftElement(draftId, rect) {
    const element = overlayEl.querySelector(
      `.acquire-draft-rect[data-draft-id="${draftId}"]`,
    );
    if (element && rect) placeRect(element, rect);
  }

  function endDraftGesture(event, { cancel }) {
    if (!draftInteraction || event.pointerId !== draftInteraction.pointerId) {
      return false;
    }
    const interaction = draftInteraction;
    const element = overlayEl.querySelector(
      `.acquire-draft-rect[data-draft-id="${interaction.draftId}"]`,
    );
    element?.classList.remove("is-dragging");
    draftInteraction = null;
    if (cancel) {
      if (element && interaction.start) placeRect(element, interaction.start);
      options.onDraftGestureCancel?.(interaction.draftId);
      return true;
    }
    const rect = draftRectFromElement(element) ?? interaction.start;
    options.onDraftGestureCommit?.(interaction.draftId, cloneRect(rect));
    return true;
  }

  function raiseOverlayChrome() {
    if (frameEl) {
      overlayEl.appendChild(frameEl);
    }
    overlayEl.querySelectorAll(".acquire-draft-rect").forEach((element) => {
      overlayEl.appendChild(element);
    });
    if (draftEl) {
      overlayEl.appendChild(draftEl);
    }
    updateFrameEl();
  }

  function clearTimeJumpHighlight() {
    overlayEl.querySelectorAll(".time-jump-highlight").forEach((element) => {
      element.remove();
    });
  }

  /**
   * Temporary, non-interactive TIME jump guide.
   * Uses normalized page coords. Does not affect crop / draft editing.
   */
  function setTimeJumpHighlight(rect, { uncertain = false, reference = false } = {}) {
    clearTimeJumpHighlight();
    if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y)) {
      return null;
    }
    const element = document.createElement("div");
    let className = "time-jump-highlight";
    if (reference) {
      className += " is-reference";
    } else if (uncertain) {
      className += " is-uncertain";
    }
    element.className = className;
    element.setAttribute("aria-hidden", "true");
    placeRect(element, rect);
    overlayEl.appendChild(element);
    raiseOverlayChrome();
    return element;
  }

  function clear() {
    cancelDraft();
    interaction = null;
    draftInteraction = null;
    selectedDraftId = null;
    frame = null;
    if (frameEl) {
      frameEl.remove();
      frameEl = null;
    }
    overlayEl.querySelectorAll(".panel-rect").forEach((element) => {
      element.remove();
    });
    overlayEl.querySelectorAll(".acquire-draft-rect").forEach((element) => {
      element.remove();
    });
    clearTimeJumpHighlight();
  }

  function draftRectFromElement(element) {
    if (!element) {
      return null;
    }
    return {
      x: Number.parseFloat(element.style.left) / 100,
      y: Number.parseFloat(element.style.top) / 100,
      width: Number.parseFloat(element.style.width) / 100,
      height: Number.parseFloat(element.style.height) / 100,
    };
  }

  function selectDraftElement(draftId, draftElHit) {
    if (selectedDraftId === draftId && draftElHit?.classList.contains("is-selected")) {
      return draftElHit;
    }
    selectedDraftId = draftId;
    overlayEl.querySelectorAll(".acquire-draft-rect").forEach((element) => {
      element.classList.remove("is-selected");
      element.querySelectorAll(".draft-edit-handle").forEach((handle) => {
        handle.remove();
      });
    });
    if (draftElHit) {
      draftElHit.classList.add("is-selected");
      attachDraftHandles(draftElHit);
    }
    options.onSelectDraft?.(draftId);
    return draftElHit;
  }

  function beginDraftInteraction(event, hit) {
    const point = clientToRelative(event);
    const rect = draftRectFromElement(hit.draftEl);
    if (!rect || !hit.draftId) {
      return false;
    }
    selectDraftElement(hit.draftId, hit.draftEl);
    if (hit.handle) {
      draftInteraction = {
        type: "resize",
        pointerId: event.pointerId,
        draftId: hit.draftId,
        handle: hit.handle.dataset.handle,
        start: rect,
      };
    } else {
      draftInteraction = {
        type: "move",
        pointerId: event.pointerId,
        draftId: hit.draftId,
        offsetX: point.x - rect.x,
        offsetY: point.y - rect.y,
        start: rect,
      };
      hit.draftEl.classList.add("is-dragging");
    }
    capturePointer(event);
    options.onDraftGestureStart?.(hit.draftId);
    return true;
  }

  overlayEl.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }
    if (isDraftEditing()) {
      const hit = currentDraftFromEvent(event);
      if (hit.draftId) {
        event.preventDefault();
        beginDraftInteraction(event, hit);
        return;
      }
      if (
        selectedDraftId &&
        !event.target.closest?.(".selection-frame") &&
        !event.target.closest?.(".selection-handle")
      ) {
        selectedDraftId = null;
        overlayEl.querySelectorAll(".acquire-draft-rect").forEach((element) => {
          element.classList.remove("is-selected");
          element.querySelectorAll(".draft-edit-handle").forEach((handle) => {
            handle.remove();
          });
        });
        options.onSelectDraft?.(null);
      }
    }
    if (!isEnabled()) {
      return;
    }
    if (mode === "frame") {
      const handle = event.target.closest?.(".selection-handle");
      const onFrame = event.target.closest?.(".selection-frame");
      if (!frame || (!handle && !onFrame)) {
        return;
      }
      event.preventDefault();
      const point = clientToRelative(event);
      if (handle) {
        const corner = handle.dataset.corner;
        interaction = {
          type: "resize",
          pointerId: event.pointerId,
          corner,
          fixedX: corner.includes("e") ? frame.x : frame.x + frame.width,
          fixedY: corner.includes("s") ? frame.y : frame.y + frame.height,
        };
      } else {
        interaction = {
          type: "move",
          pointerId: event.pointerId,
          offsetX: point.x - frame.x,
          offsetY: point.y - frame.y,
        };
        frameEl?.classList.add("is-dragging");
      }
      capturePointer(event);
      return;
    }

    event.preventDefault();
    const point = clientToRelative(event);
    draft = {
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      currentX: point.x,
      currentY: point.y,
    };
    capturePointer(event);
    updateDraftEl();
  });

  overlayEl.addEventListener("pointermove", (event) => {
    if (draftInteraction && event.pointerId === draftInteraction.pointerId) {
      const point = clientToRelative(event);
      const moved =
        draftInteraction.type === "move"
          ? moveRect(
              draftInteraction.start,
              point.x - draftInteraction.offsetX,
              point.y - draftInteraction.offsetY,
            )
          : resizeRectFromHandle(
              draftInteraction.start,
              draftInteraction.handle,
              point,
            );
      const size = overlaySize(overlayEl);
      const next =
        draftInteraction.type === "resize" && draftAspectLocked
          ? rectWithDisplayedAspect(moved, size.width, size.height)
          : moved;
      const preview = options.onDraftGesturePreview?.(draftInteraction.draftId, next);
      placeDraftElement(draftInteraction.draftId, preview?.rect ?? next);
      return;
    }
    if (interaction && event.pointerId === interaction.pointerId && frame) {
      const point = clientToRelative(event);
      if (interaction.type === "move") {
        applyFrame({
          ...frame,
          x: point.x - interaction.offsetX,
          y: point.y - interaction.offsetY,
        });
      } else {
        resizeFromCorner(
          interaction.fixedX,
          interaction.fixedY,
          interaction.corner,
          point,
        );
      }
      updateFrameEl();
      return;
    }
    if (!draft || event.pointerId !== draft.pointerId) {
      return;
    }
    const point = clientToRelative(event);
    draft.currentX = point.x;
    draft.currentY = point.y;
    updateDraftEl();
  });

  overlayEl.addEventListener("pointerup", (event) => {
    if (endDraftGesture(event, { cancel: false })) {
      return;
    }
    if (interaction && event.pointerId === interaction.pointerId) {
      frameEl?.classList.remove("is-dragging");
      interaction = null;
      return;
    }
    if (!draft || event.pointerId !== draft.pointerId) {
      return;
    }
    const point = clientToRelative(event);
    const rect = normalizeRect(draft.startX, draft.startY, point.x, point.y);
    cancelDraft();
    if (!isEnabled() || mode !== "drag") {
      return;
    }
    if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) {
      return;
    }
    const pageNumber = options.getPageNumber?.();
    if (!pageNumber) {
      return;
    }
    options.onCreate?.({
      pageNumber,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  });

  overlayEl.addEventListener("pointercancel", (event) => {
    if (endDraftGesture(event, { cancel: true })) {
      return;
    }
    if (interaction && event.pointerId === interaction.pointerId) {
      frameEl?.classList.remove("is-dragging");
      interaction = null;
      return;
    }
    if (!draft || event.pointerId !== draft.pointerId) {
      return;
    }
    cancelDraft();
  });

  setMode("frame");

  // SelectionFrame の正本。app.js は複製を持たず、下記 API だけで読む / 指示する。
  return {
    setEnabled,
    setDraftEditing,
    setDraftAspectLocked,
    setMode,
    renderPanels,
    renderAcquireDrafts,
    clear,
    getFrame,
    resetFrame,
    clampFrame,
    setAspectLocked,
    getSelectedDraftId,
    setSelectedDraftId,
    setTimeJumpHighlight,
    clearTimeJumpHighlight,
    getSelectedPanelId() {
      return null;
    },
  };
}
