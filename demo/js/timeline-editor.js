import { formatFrameTime, formatFrameTimeLabel } from "./duration.js?v=m8-1";
import { rulerTicks } from "./timeline-timing.js?v=p7-2";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const DRAG_THRESHOLD_PX = 4;
const MIN_ZOOM = 1;
const MAX_ZOOM = 16;

export function frameToRatio(startFrame, durationFrames) {
  if (!Number.isFinite(durationFrames) || durationFrames <= 0) {
    return 0;
  }
  return startFrame / durationFrames;
}

export function xToFrame(x, width, durationFrames) {
  if (!Number.isFinite(durationFrames) || durationFrames <= 1) {
    return 0;
  }
  const ratio = clamp(x / Math.max(width, 1), 0, 1);
  const rounded = Math.round(ratio * durationFrames);
  return clamp(rounded, 0, durationFrames - 1);
}

export function xToExclusiveEnd(x, width, durationFrames) {
  if (!Number.isFinite(durationFrames) || durationFrames <= 1) {
    return 1;
  }
  const ratio = clamp(x / Math.max(width, 1), 0, 1);
  const rounded = Math.round(ratio * durationFrames);
  return clamp(rounded, 1, durationFrames);
}

export function createTimelineEditor(rootEl, options) {
  const emptyEl = rootEl.querySelector("[data-role='empty']");
  const bodyEl = rootEl.querySelector("[data-role='body']");
  const metaEl = rootEl.querySelector("[data-role='meta']");
  const statusEl = rootEl.querySelector("[data-role='status']");
  const startEl = rootEl.querySelector("[data-role='start']");
  const endEl = rootEl.querySelector("[data-role='end']");
  const trackEl = rootEl.querySelector("[data-role='track']");
  const rangesEl = rootEl.querySelector("[data-role='ranges']");
  const scrollEl = rootEl.querySelector("[data-role='scroll']") ?? trackEl?.parentElement;
  const ticksEl = rootEl.querySelector("[data-role='ticks']");
  const numericEl = rootEl.querySelector("[data-role='numeric']");
  const numericStartEl = rootEl.querySelector("[data-role='numeric-start']");
  const numericDurationEl = rootEl.querySelector("[data-role='numeric-duration']");
  const zoomInEl = rootEl.querySelector("[data-role='zoom-in']");
  const zoomOutEl = rootEl.querySelector("[data-role='zoom-out']");
  const zoomFitEl = rootEl.querySelector("[data-role='zoom-fit']");
  const zoomLabelEl = rootEl.querySelector("[data-role='zoom-label']");

  let view = null;
  let drag = null;
  let trackGesture = null;
  let placePreviewEl = null;
  let dropPreviewEl = null;
  let insertFrame = null;
  let insertLocked = false;
  let zoom = 1;
  let suppressNumeric = false;

  function isDragging() {
    return Boolean(drag?.moved);
  }

  function hasPendingNumeric() {
    if (!view?.selectedPlacementId) {
      return false;
    }
    const selected = view.markers?.find(
      (item) => item.placementId === view.selectedPlacementId,
    );
    if (!selected) {
      return false;
    }
    const startRaw = String(numericStartEl?.value ?? "").trim();
    const durationRaw = String(numericDurationEl?.value ?? "").trim();
    return (
      startRaw !== String(selected.startFrame) ||
      durationRaw !== String(selected.durationFrames)
    );
  }

  function isBusy() {
    return Boolean(drag || trackGesture);
  }

  function clipLeft(startFrame, durationFrames) {
    return `${frameToRatio(startFrame, durationFrames) * 100}%`;
  }

  function clipWidth(itemDuration, durationFrames) {
    return `${frameToRatio(itemDuration, durationFrames) * 100}%`;
  }

  function clientXToFrame(clientX) {
    if (!view) {
      return 0;
    }
    const bounds = trackEl.getBoundingClientRect();
    return xToFrame(clientX - bounds.left, bounds.width, view.durationFrames);
  }

  function clientXToExclusiveEnd(clientX) {
    if (!view) {
      return 1;
    }
    const bounds = trackEl.getBoundingClientRect();
    return xToExclusiveEnd(
      clientX - bounds.left,
      bounds.width,
      view.durationFrames,
    );
  }

  function isPointOnTrack(clientX, clientY) {
    const bounds = trackEl.getBoundingClientRect();
    return (
      clientX >= bounds.left &&
      clientX <= bounds.right &&
      clientY >= bounds.top &&
      clientY <= bounds.bottom
    );
  }

  function applyZoom() {
    const width = `${Math.max(MIN_ZOOM, zoom) * 100}%`;
    if (trackEl) {
      trackEl.style.width = width;
    }
    const ruler = rootEl.querySelector(".cut-timeline-ruler");
    if (ruler) {
      ruler.style.width = width;
    }
    zoomFitEl?.classList.toggle("is-active", zoom === MIN_ZOOM);
    if (zoomLabelEl) {
      zoomLabelEl.textContent = `${Math.round(zoom * 100)}%`;
    }
  }

  function setZoom(nextZoom) {
    zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    applyZoom();
    renderTicks();
  }

  function fillRulerLabel(element, frame) {
    if (!element) {
      return;
    }
    element.replaceChildren();
    const timeEl = document.createElement("span");
    timeEl.textContent = formatFrameTime(frame);
    const framesEl = document.createElement("span");
    framesEl.textContent = `${frame}f`;
    element.append(timeEl, framesEl);
  }

  function fillClipTime(element, startFrame, durationFrames) {
    const timeEl = element.querySelector("[data-role='time']");
    const frameEl = element.querySelector("[data-role='frame']");
    const last = startFrame + durationFrames - 1;
    if (timeEl) {
      timeEl.textContent = `${formatFrameTime(startFrame)}–${formatFrameTime(last)}`;
    }
    if (frameEl) {
      frameEl.textContent = `${startFrame}–${last}f / ${durationFrames}f`;
    }
    const label = element.querySelector(".cut-timeline-label")?.textContent ?? "";
    element.title = `${label} ${formatFrameTimeLabel(startFrame)}（${durationFrames}f）`.trim();
  }

  function updateClipEl(element, startFrame, durationFrames) {
    if (!view) {
      return;
    }
    element.style.left = clipLeft(startFrame, view.durationFrames);
    element.style.width = clipWidth(durationFrames, view.durationFrames);
    element.classList.toggle("is-tiny", durationFrames / view.durationFrames < 0.08);
    fillClipTime(element, startFrame, durationFrames);
  }

  function findClip(placementId) {
    return trackEl.querySelector(
      `[data-placement-id="${CSS.escape(placementId)}"]`,
    );
  }

  function restoreSavedClip() {
    if (!drag || !view) {
      return;
    }
    const clip = findClip(drag.placementId);
    if (clip) {
      updateClipEl(clip, drag.savedStartFrame, drag.savedDurationFrames);
    }
  }

  function capturePointer(element, pointerId) {
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // 実ポインタがない合成イベントでは失敗する。
    }
  }

  function endDragSession() {
    if (!drag) {
      return null;
    }
    const ended = drag;
    drag = null;
    if (ended.element.hasPointerCapture?.(ended.pointerId)) {
      ended.element.releasePointerCapture(ended.pointerId);
    }
    return ended;
  }

  function cancelDrag() {
    if (!drag) {
      return false;
    }
    const { placementId, panelId, savedStartFrame, savedDurationFrames, moved } =
      drag;
    restoreSavedClip();
    drag.element.classList.remove("is-dragging");
    endDragSession();
    if (moved) {
      options.onCancel?.({
        placementId,
        panelId,
        savedFrame: savedStartFrame,
        savedStartFrame,
        savedDurationFrames,
      });
    }
    return true;
  }

  function previewTiming(startFrame, durationFrames) {
    if (!drag) {
      return;
    }
    options.onPreview?.({
      placementId: drag.placementId,
      panelId: drag.panelId,
      candidateFrame: startFrame,
      startFrame,
      durationFrames,
    });
    fillNumeric(startFrame, durationFrames);
  }

  function timingFromPointer(event) {
    if (!drag || !view) {
      return {
        startFrame: drag.savedStartFrame,
        durationFrames: drag.savedDurationFrames,
      };
    }
    if (drag.mode === "resize-end") {
      const endExclusive = clientXToExclusiveEnd(event.clientX);
      const startFrame = drag.savedStartFrame;
      const durationFrames = Math.max(1, endExclusive - startFrame);
      const maxDuration = view.durationFrames - startFrame;
      return {
        startFrame,
        durationFrames: Math.min(durationFrames, maxDuration),
      };
    }
    if (drag.mode === "resize-start") {
      const endExclusive = drag.savedStartFrame + drag.savedDurationFrames;
      const rawStart = clientXToFrame(event.clientX);
      const startFrame = clamp(rawStart, 0, endExclusive - 1);
      return {
        startFrame,
        durationFrames: endExclusive - startFrame,
      };
    }
    const pointerFrame = clientXToFrame(event.clientX);
    const unclamped = pointerFrame - drag.grabOffsetFrames;
    const maxStart = view.durationFrames - drag.savedDurationFrames;
    return {
      startFrame: clamp(unclamped, 0, Math.max(0, maxStart)),
      durationFrames: drag.savedDurationFrames,
    };
  }

  function clearPlacePreview() {
    if (insertLocked) {
      return;
    }
    insertFrame = null;
    if (placePreviewEl) {
      placePreviewEl.hidden = true;
      placePreviewEl.classList.remove("is-open");
    }
  }

  function ensurePlacePreview() {
    if (placePreviewEl) {
      return placePreviewEl;
    }
    placePreviewEl = document.createElement("button");
    placePreviewEl.type = "button";
    placePreviewEl.className = "cut-timeline-place-preview";
    placePreviewEl.hidden = true;
    placePreviewEl.setAttribute("aria-label", "この位置へPanelを追加");
    placePreviewEl.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    placePreviewEl.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!view || !Number.isInteger(insertFrame)) {
        return;
      }
      insertLocked = true;
      placePreviewEl.classList.add("is-open");
      options.onInsertPlus?.({ frame: insertFrame });
    });
    return placePreviewEl;
  }

  function attachPlacePreview() {
    if (!placePreviewEl) {
      return;
    }
    if (placePreviewEl.parentNode !== trackEl) {
      trackEl.append(placePreviewEl);
    }
    if (insertLocked && view && Number.isInteger(insertFrame)) {
      placePreviewEl.hidden = false;
      placePreviewEl.style.left = clipLeft(insertFrame, view.durationFrames);
      placePreviewEl.dataset.frame = String(insertFrame);
      placePreviewEl.classList.add("is-open");
    }
  }

  function setPlacePreview(frame) {
    if (!view || !Number.isInteger(frame)) {
      clearPlacePreview();
      return;
    }
    if (insertLocked) {
      return;
    }
    insertFrame = frame;
    const preview = ensurePlacePreview();
    if (preview.parentNode !== trackEl) {
      trackEl.append(preview);
    }
    preview.hidden = false;
    preview.classList.remove("is-open");
    preview.style.left = clipLeft(frame, view.durationFrames);
    preview.dataset.frame = String(frame);
  }

  function unlockInsert() {
    insertLocked = false;
    clearPlacePreview();
  }

  function getInsertPlusRect() {
    if (!placePreviewEl || placePreviewEl.hidden) {
      return null;
    }
    return placePreviewEl.getBoundingClientRect();
  }

  function ensureDropPreview() {
    if (dropPreviewEl) {
      return dropPreviewEl;
    }
    dropPreviewEl = document.createElement("div");
    dropPreviewEl.className = "cut-timeline-drop-preview";
    dropPreviewEl.hidden = true;
    dropPreviewEl.setAttribute("aria-hidden", "true");
    return dropPreviewEl;
  }

  function attachDropPreview() {
    if (!dropPreviewEl || dropPreviewEl.hidden) {
      return;
    }
    if (dropPreviewEl.parentNode !== trackEl) {
      trackEl.append(dropPreviewEl);
    }
  }

  function setDropPreview(frame, { valid = true } = {}) {
    if (!view || !Number.isInteger(frame)) {
      clearDropPreview();
      return;
    }
    const preview = ensureDropPreview();
    if (preview.parentNode !== trackEl) {
      trackEl.append(preview);
    }
    preview.hidden = false;
    preview.classList.toggle("is-valid", valid);
    preview.classList.toggle("is-invalid", !valid);
    preview.style.left = clipLeft(frame, view.durationFrames);
    preview.dataset.frame = String(frame);
    trackEl.classList.toggle("is-drop-valid", valid);
    trackEl.classList.toggle("is-drop-invalid", !valid);
  }

  function clearDropPreview() {
    if (dropPreviewEl) {
      dropPreviewEl.hidden = true;
      dropPreviewEl.classList.remove("is-valid", "is-invalid");
    }
    trackEl?.classList.remove("is-drop-valid", "is-drop-invalid");
  }

  function applySelectedClass() {
    const selectedId = view?.selectedPlacementId ?? null;
    trackEl.querySelectorAll(".cut-timeline-marker").forEach((element) => {
      const selected = Boolean(selectedId) && element.dataset.placementId === selectedId;
      element.classList.toggle("is-selected", selected);
      element.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function fillNumeric(startFrame, durationFrames) {
    if (!numericEl) {
      return;
    }
    const selected = view?.markers?.find(
      (item) => item.placementId === view.selectedPlacementId,
    );
    const visible = Boolean(view?.selectedPlacementId && (selected || Number.isInteger(startFrame)));
    numericEl.hidden = !visible;
    if (!visible) {
      return;
    }
    suppressNumeric = true;
    if (numericStartEl && document.activeElement !== numericStartEl) {
      numericStartEl.value = String(
        Number.isInteger(startFrame)
          ? startFrame
          : (selected?.startFrame ?? ""),
      );
    }
    if (numericDurationEl && document.activeElement !== numericDurationEl) {
      numericDurationEl.value = String(
        Number.isInteger(durationFrames)
          ? durationFrames
          : (selected?.durationFrames ?? ""),
      );
    }
    suppressNumeric = false;
  }

  function commitNumeric() {
    if (!view?.selectedPlacementId || suppressNumeric) {
      return;
    }
    options.onNumericCommit?.({
      cutId: view.cutId,
      placementId: view.selectedPlacementId,
      startRaw: numericStartEl?.value ?? "",
      durationRaw: numericDurationEl?.value ?? "",
    });
  }

  function bindNumericField(element) {
    if (!element || element.dataset.bound === "1") {
      return;
    }
    element.dataset.bound = "1";
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commitNumeric();
      }
    });
    element.addEventListener("blur", () => {
      commitNumeric();
    });
    element.addEventListener("input", () => {
      options.onVisibleEditChange?.();
    });
  }

  function startClipDrag(event, marker, mode) {
    if (event.button !== 0 || !view) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (drag) {
      cancelDrag();
    }
    trackGesture = null;
    const element = findClip(marker.placementId);
    if (!element) {
      return;
    }
    drag = {
      mode,
      placementId: marker.placementId,
      panelId: marker.panelId,
      savedStartFrame: marker.startFrame,
      savedDurationFrames: marker.durationFrames,
      pointerId: event.pointerId,
      element,
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetFrames: clientXToFrame(event.clientX) - marker.startFrame,
      moved: false,
    };
    capturePointer(element, event.pointerId);
    options.onSelect?.({
      placementId: marker.placementId,
      panelId: marker.panelId,
    });
  }

  function createHandle(kind, label) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = `cut-timeline-handle cut-timeline-handle-${kind}`;
    handle.title = label;
    handle.setAttribute("aria-label", label);
    return handle;
  }

  function createClipEl(marker) {
    const element = document.createElement("div");
    element.className = "cut-timeline-marker cut-timeline-clip";
    element.dataset.placementId = marker.placementId;
    element.dataset.panelId = marker.panelId;
    element.setAttribute("role", "button");
    element.tabIndex = 0;
    element.setAttribute("aria-pressed", "false");
    updateClipEl(element, marker.startFrame, marker.durationFrames);

    const startHandle = createHandle("start", "開始をリサイズ");
    const endHandle = createHandle("end", "終了をリサイズ");

    const card = document.createElement("span");
    card.className = "cut-timeline-card";

    if (marker.thumbUrl) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = marker.thumbUrl;
      card.append(image);
    }

    const labelEl = document.createElement("span");
    labelEl.className = "cut-timeline-label";
    labelEl.textContent = marker.label;

    const timeEl = document.createElement("span");
    timeEl.className = "cut-timeline-time";
    timeEl.dataset.role = "time";

    const frameEl = document.createElement("span");
    frameEl.className = "cut-timeline-frame";
    frameEl.dataset.role = "frame";

    card.append(labelEl, timeEl, frameEl);
    element.append(startHandle, card, endHandle);
    fillClipTime(element, marker.startFrame, marker.durationFrames);

    startHandle.addEventListener("pointerdown", (event) => {
      startClipDrag(event, marker, "resize-start");
    });
    endHandle.addEventListener("pointerdown", (event) => {
      startClipDrag(event, marker, "resize-end");
    });
    element.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".cut-timeline-handle")) {
        return;
      }
      startClipDrag(event, marker, "move");
    });

    element.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.pointerId || drag.element !== element || !view) {
        return;
      }
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (!drag.moved && distance < DRAG_THRESHOLD_PX) {
        return;
      }
      drag.moved = true;
      element.classList.add("is-dragging");
      options.onVisibleEditChange?.();
      const timing = timingFromPointer(event);
      drag.lastStartFrame = timing.startFrame;
      drag.lastDurationFrames = timing.durationFrames;
      updateClipEl(element, timing.startFrame, timing.durationFrames);
      previewTiming(timing.startFrame, timing.durationFrames);
    });

    element.addEventListener("pointerup", (event) => {
      if (!drag || event.pointerId !== drag.pointerId || drag.element !== element || !view) {
        return;
      }
      const { placementId, panelId, savedStartFrame, savedDurationFrames, moved } =
        drag;
      element.classList.remove("is-dragging");
      const timing = moved
        ? timingFromPointer(event)
        : { startFrame: savedStartFrame, durationFrames: savedDurationFrames };
      endDragSession();
      if (!moved) {
        return;
      }
      options.onCommit?.({
        cutId: view.cutId,
        placementId,
        panelId,
        candidateFrame: timing.startFrame,
        startFrame: timing.startFrame,
        durationFrames: timing.durationFrames,
        savedFrame: savedStartFrame,
        savedStartFrame,
        savedDurationFrames,
      });
    });

    element.addEventListener("pointercancel", (event) => {
      if (!drag || event.pointerId !== drag.pointerId || drag.element !== element) {
        return;
      }
      cancelDrag();
    });

    return element;
  }

  function renderTicks() {
    if (!ticksEl || !view) {
      return;
    }
    ticksEl.replaceChildren();
    const width = trackEl.getBoundingClientRect().width || 480;
    for (const frame of rulerTicks(view.durationFrames, width)) {
      const tick = document.createElement("span");
      tick.className = "cut-timeline-tick-mark";
      tick.style.left = clipLeft(frame, view.durationFrames);
      const label = document.createElement("span");
      label.textContent = `${frame}f`;
      tick.append(label);
      ticksEl.append(tick);
    }
  }

  function render(nextView) {
    if (isBusy()) {
      return;
    }
    view = nextView;
    if (!view) {
      emptyEl.hidden = true;
      emptyEl.textContent = "";
      bodyEl.hidden = true;
      trackEl.replaceChildren();
      rangesEl.replaceChildren();
      metaEl.textContent = "";
      statusEl.textContent = "";
      startEl?.replaceChildren();
      endEl?.replaceChildren();
      ticksEl?.replaceChildren();
      if (numericEl) {
        numericEl.hidden = true;
      }
      insertLocked = false;
      insertFrame = null;
      if (placePreviewEl) {
        placePreviewEl.hidden = true;
        placePreviewEl.classList.remove("is-open");
      }
      clearDropPreview();
      return;
    }

    emptyEl.hidden = true;
    bodyEl.hidden = false;
    metaEl.textContent = view.metaText;
    statusEl.textContent = view.statusText;
    statusEl.classList.toggle("is-complete", view.complete);
    statusEl.classList.toggle("is-incomplete", !view.complete);
    fillRulerLabel(startEl, 0);
    fillRulerLabel(endEl, view.durationFrames);
    trackEl.classList.toggle("is-placing", Boolean(view.placing));
    applyZoom();

    trackEl.replaceChildren();
    for (const marker of view.markers) {
      trackEl.append(createClipEl(marker));
    }
    attachPlacePreview();
    attachDropPreview();
    applySelectedClass();
    renderTicks();
    fillNumeric();

    rangesEl.replaceChildren();
    if (view.ranges.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "配置はまだありません";
      rangesEl.append(empty);
      return;
    }
    for (const range of view.ranges) {
      const item = document.createElement("li");
      item.textContent = range.text;
      rangesEl.append(item);
    }
  }

  function clear() {
    if (drag) {
      endDragSession();
    }
    trackGesture = null;
    render(null);
  }

  bindNumericField(numericStartEl);
  bindNumericField(numericDurationEl);
  zoomInEl?.addEventListener("click", () => {
    setZoom(zoom * 2);
  });
  zoomOutEl?.addEventListener("click", () => {
    setZoom(zoom / 2);
  });
  zoomFitEl?.addEventListener("click", () => {
    setZoom(MIN_ZOOM);
    if (scrollEl) {
      scrollEl.scrollLeft = 0;
    }
  });

  trackEl.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !view) {
      return;
    }
    if (event.target.closest(".cut-timeline-marker")) {
      return;
    }
    if (event.target.closest(".cut-timeline-place-preview")) {
      return;
    }
    if (insertLocked) {
      insertLocked = false;
      clearPlacePreview();
      options.onInsertCancel?.();
      return;
    }
    trackGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
    capturePointer(trackEl, event.pointerId);
    const frame = clientXToFrame(event.clientX);
    setPlacePreview(frame);
    options.onTrackPreview?.({ frame });
  });

  trackEl.addEventListener("pointermove", (event) => {
    if (!view) {
      return;
    }
    if (trackGesture && event.pointerId === trackGesture.pointerId) {
      const frame = clientXToFrame(event.clientX);
      setPlacePreview(frame);
      options.onTrackPreview?.({ frame });
      return;
    }
    if (drag || insertLocked || event.buttons !== 0) {
      return;
    }
    if (event.target.closest(".cut-timeline-marker")) {
      if (!insertLocked && !trackGesture) {
        clearPlacePreview();
      }
      return;
    }
    if (event.target.closest(".cut-timeline-place-preview")) {
      return;
    }
    setPlacePreview(clientXToFrame(event.clientX));
  });

  trackEl.addEventListener("pointerleave", (event) => {
    if (insertLocked || trackGesture || drag) {
      return;
    }
    if (event.relatedTarget && trackEl.contains(event.relatedTarget)) {
      return;
    }
    clearPlacePreview();
  });

  trackEl.addEventListener("pointerup", (event) => {
    if (!trackGesture || event.pointerId !== trackGesture.pointerId) {
      return;
    }
    trackGesture = null;
    if (trackEl.hasPointerCapture?.(event.pointerId)) {
      trackEl.releasePointerCapture(event.pointerId);
    }
    if (!view || drag) {
      clearPlacePreview();
      return;
    }
    const frame = clientXToFrame(event.clientX);
    clearPlacePreview();
    options.onTrackPlace?.({ frame });
  });

  trackEl.addEventListener("pointercancel", (event) => {
    if (!trackGesture || event.pointerId !== trackGesture.pointerId) {
      return;
    }
    trackGesture = null;
    clearPlacePreview();
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") {
        return;
      }
      if (drag) {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancelDrag();
        return;
      }
      if (trackGesture) {
        event.preventDefault();
        trackGesture = null;
        clearPlacePreview();
        return;
      }
      if (insertLocked) {
        event.preventDefault();
        insertLocked = false;
        clearPlacePreview();
        options.onInsertCancel?.();
      }
    },
    true,
  );

  function select(placementId) {
    if (!view) {
      return;
    }
    view.selectedPlacementId = placementId ?? null;
    applySelectedClass();
    fillNumeric();
  }

  function commitPendingNumeric() {
    commitNumeric();
  }

  function commitPendingDrag() {
    if (!drag || !view) {
      return false;
    }
    const { placementId, panelId, savedStartFrame, savedDurationFrames, moved, element } =
      drag;
    element?.classList.remove("is-dragging");
    const timing = moved
      ? {
          startFrame: drag.lastStartFrame ?? savedStartFrame,
          durationFrames: drag.lastDurationFrames ?? savedDurationFrames,
        }
      : { startFrame: savedStartFrame, durationFrames: savedDurationFrames };
    endDragSession();
    if (!moved) {
      return false;
    }
    options.onCommit?.({
      cutId: view.cutId,
      placementId,
      panelId,
      candidateFrame: timing.startFrame,
      startFrame: timing.startFrame,
      durationFrames: timing.durationFrames,
      savedFrame: savedStartFrame,
      savedStartFrame,
      savedDurationFrames,
    });
    return true;
  }

  return {
    render,
    clear,
    select,
    isDragging,
    hasPendingNumeric,
    isBusy,
    cancelDrag,
    commitPendingNumeric,
    commitPendingDrag,
    frameAtClientX: clientXToFrame,
    isPointOnTrack,
    setPlacePreview,
    setDropPreview,
    clearDropPreview,
    unlockInsert,
    getInsertPlusRect,
  };
}
