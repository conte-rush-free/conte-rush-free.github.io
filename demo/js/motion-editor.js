import { formatDuration, formatFrameTime } from "./duration.js?v=fw-1";
import {
  formatNormCoord,
  parseFixFrames,
  parseNormCoordInput,
  parseScalePercentInput,
  resolveMotionAtFrame,
  scaleToPercent,
} from "./motion-store.js?v=fw-1&cr721=1";
import {
  OUTPUT_ASPECT,
  clampPose,
  poseToSourceRect,
  presetPoses,
  renderFrame,
  sourceRectToPose,
} from "./frame-renderer.js";

function clonePose(pose) {
  if (!pose) {
    return null;
  }
  return { x: pose.x, y: pose.y, scale: pose.scale };
}

function pointerToNorm(event, imageEl) {
  const bounds = imageEl.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) / Math.max(bounds.width, 1),
    y: (event.clientY - bounds.top) / Math.max(bounds.height, 1),
  };
}

function applyRect(element, sx, sy, sw, sh, imageWidth, imageHeight) {
  element.style.left = `${(sx / imageWidth) * 100}%`;
  element.style.top = `${(sy / imageHeight) * 100}%`;
  element.style.width = `${(sw / imageWidth) * 100}%`;
  element.style.height = `${(sh / imageHeight) * 100}%`;
}

function resizePose(pose, imageWidth, imageHeight, corner, point) {
  const rect = poseToSourceRect(pose, imageWidth, imageHeight);
  const attachLeft = corner.includes("e");
  const attachTop = corner.includes("s");
  const fixedX = attachLeft ? rect.sx : rect.sx + rect.sw;
  const fixedY = attachTop ? rect.sy : rect.sy + rect.sh;
  const px = point.x * imageWidth;
  const py = point.y * imageHeight;
  const maxWidth = attachLeft ? imageWidth - fixedX : fixedX;
  const maxHeight = attachTop ? imageHeight - fixedY : fixedY;
  if (maxWidth < 2 || maxHeight < 2) {
    return pose;
  }
  let pixelW = Math.max(2, Math.abs(px - fixedX));
  let pixelH = pixelW / OUTPUT_ASPECT;
  if (pixelH < Math.abs(py - fixedY)) {
    pixelH = Math.max(2, Math.abs(py - fixedY));
    pixelW = pixelH * OUTPUT_ASPECT;
  }
  const fit = Math.min(1, maxWidth / pixelW, maxHeight / pixelH);
  pixelW *= fit;
  pixelH *= fit;
  const sx = attachLeft ? fixedX : fixedX - pixelW;
  const sy = attachTop ? fixedY : fixedY - pixelH;
  return sourceRectToPose(sx, sy, pixelW, pixelH, imageWidth, imageHeight);
}

function isNumericFocused(inputs) {
  return inputs.some((input) => input && document.activeElement === input);
}

export function createMotionEditor(rootEl, options) {
  const statusEl = rootEl.querySelector("[data-role='status']");
  const rowsEl = rootEl.querySelector("[data-role='rows']");
  const stageWrapEl = rootEl.querySelector("[data-role='stage-wrap']");
  const emptyEl = rootEl.querySelector("[data-role='empty']");
  const imageEl = rootEl.querySelector("[data-role='image']");
  const startEl = rootEl.querySelector("[data-role='start']");
  const endEl = rootEl.querySelector("[data-role='end']");
  const hintEl = rootEl.querySelector("[data-role='hint']");
  const targetStatusEl = rootEl.querySelector("[data-role='target-status']");
  const preFixInput = rootEl.querySelector("[data-role='pre-fix']");
  const postFixInput = rootEl.querySelector("[data-role='post-fix']");
  const preFixHintEl = rootEl.querySelector("[data-role='pre-fix-hint']");
  const postFixHintEl = rootEl.querySelector("[data-role='post-fix-hint']");
  const fixMessageEl = rootEl.querySelector("[data-role='fix-message']");
  const startXInput = rootEl.querySelector("[data-role='start-x']");
  const startYInput = rootEl.querySelector("[data-role='start-y']");
  const startScaleInput = rootEl.querySelector("[data-role='start-scale']");
  const endXInput = rootEl.querySelector("[data-role='end-x']");
  const endYInput = rootEl.querySelector("[data-role='end-y']");
  const endScaleInput = rootEl.querySelector("[data-role='end-scale']");
  const numericMessageEl = rootEl.querySelector("[data-role='numeric-message']");
  const previewToggleEl = rootEl.querySelector("[data-role='preview-details-toggle']");
  const previewWrapEl = rootEl.querySelector("[data-role='preview-wrap']");
  const previewCanvas = rootEl.querySelector("[data-role='preview']");
  const previewFrameInput = rootEl.querySelector("[data-role='preview-frame']");
  const previewFrameLabelEl = rootEl.querySelector("[data-role='preview-frame-label']");
  const captureStartButton = rootEl.querySelector("[data-role='capture-start']");
  const captureEndButton = rootEl.querySelector("[data-role='capture-end']");
  const presetButtons = [...rootEl.querySelectorAll("[data-preset]")];
  const targetButtons = [...rootEl.querySelectorAll("[data-target]")];
  const numericInputs = [
    startXInput,
    startYInput,
    startScaleInput,
    endXInput,
    endYInput,
    endScaleInput,
  ];

  let view = null;
  let draftFrom = null;
  let draftTo = null;
  let activeKey = "start";
  let lastPanelId = null;
  let lastCutId = null;
  let lastRangeKey = null;
  let previewLocalFrame = 0;
  let previewDetailOpen = false;
  let drag = null;
  let numericMessage = "";

  function currentFrom() {
    return draftFrom ?? view?.from ?? null;
  }

  function currentTo() {
    return draftTo ?? view?.to ?? null;
  }

  function isBusy() {
    return Boolean(drag);
  }

  function imageSize() {
    const width = imageEl.naturalWidth || view?.imageWidth || 0;
    const height = imageEl.naturalHeight || view?.imageHeight || 0;
    return { width, height };
  }

  function hasRange() {
    return (
      Number.isInteger(view?.rangeStart) && Number.isInteger(view?.rangeLast)
    );
  }

  function clampPreviewFrame(frame) {
    if (!hasRange()) {
      return 0;
    }
    const start = view.rangeStart;
    const last = view.rangeLast;
    if (!Number.isInteger(frame)) {
      return start;
    }
    if (frame < start) {
      return start;
    }
    if (frame > last) {
      return last;
    }
    return frame;
  }

  function endpointFrame(key) {
    if (!hasRange()) {
      return 0;
    }
    return key === "end" ? view.rangeLast : view.rangeStart;
  }

  function placeFrame(element, pose) {
    const { width, height } = imageSize();
    if (!view || !pose || width < 1 || height < 1) {
      element.hidden = true;
      return;
    }
    const rect = poseToSourceRect(pose, width, height);
    applyRect(element, rect.sx, rect.sy, rect.sw, rect.sh, width, height);
    element.hidden = false;
  }

  function updateTargetUi() {
    const editingStart = activeKey === "start";
    startEl.classList.toggle("is-editing", editingStart);
    startEl.classList.toggle("is-idle", !editingStart);
    endEl.classList.toggle("is-editing", !editingStart);
    endEl.classList.toggle("is-idle", editingStart);
    startEl.classList.toggle("is-active", editingStart);
    endEl.classList.toggle("is-active", !editingStart);
    if (targetStatusEl) {
      targetStatusEl.textContent = editingStart ? "編集中: START" : "編集中: END";
    }
    for (const button of targetButtons) {
      const selected = button.dataset.target === activeKey;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.classList.toggle("is-selected", selected);
    }
  }

  function fillPoseInputs(xInput, yInput, scaleInput, pose) {
    if (document.activeElement !== xInput) {
      xInput.value = pose ? formatNormCoord(pose.x) : "";
    }
    if (document.activeElement !== yInput) {
      yInput.value = pose ? formatNormCoord(pose.y) : "";
    }
    if (document.activeElement !== scaleInput) {
      scaleInput.value = pose ? String(scaleToPercent(pose.scale)) : "";
    }
  }

  function syncNumericInputs() {
    const enabled = Boolean(view?.hasMotion && view.editable && !view.blocked);
    for (const input of numericInputs) {
      if (!input) {
        continue;
      }
      input.disabled = !enabled;
    }
    if (isNumericFocused(numericInputs)) {
      return;
    }
    fillPoseInputs(startXInput, startYInput, startScaleInput, currentFrom());
    fillPoseInputs(endXInput, endYInput, endScaleInput, currentTo());
    if (numericMessageEl && document.activeElement !== numericMessageEl) {
      numericMessageEl.textContent = numericMessage;
    }
  }

  function parsedPoseFromInputs(xInput, yInput, scaleInput) {
    const x = parseNormCoordInput(xInput?.value, "X");
    if (!x.ok) {
      return x;
    }
    const y = parseNormCoordInput(yInput?.value, "Y");
    if (!y.ok) {
      return y;
    }
    const scale = parseScalePercentInput(scaleInput?.value);
    if (!scale.ok) {
      return scale;
    }
    const { width, height } = imageSize();
    const pose = { x: x.value, y: y.value, scale: scale.scale };
    if (width > 0 && height > 0) {
      return { ok: true, pose: clampPose(pose, width, height) };
    }
    return { ok: true, pose };
  }

  function commitNumericFromInputs() {
    if (!view || view.blocked || !view.editable || !view.hasMotion) {
      syncNumericInputs();
      return;
    }
    const from = parsedPoseFromInputs(startXInput, startYInput, startScaleInput);
    const to = parsedPoseFromInputs(endXInput, endYInput, endScaleInput);
    if (!from.ok || !to.ok) {
      numericMessage = from.ok ? to.message : from.message;
      if (numericMessageEl) {
        numericMessageEl.textContent = numericMessage;
      }
      syncNumericInputs();
      return;
    }
    numericMessage = "";
    if (numericMessageEl) {
      numericMessageEl.textContent = "";
    }
    options.onCommit?.({
      cutId: view.cutId,
      panelId: view.panelId,
      from: from.pose,
      to: to.pose,
      preFixFrames: view.preFixFrames ?? 0,
      postFixFrames: view.postFixFrames ?? 0,
    });
  }

  function currentPreviewPose() {
    if (!view?.hasMotion || !hasRange()) {
      return null;
    }
    const from = currentFrom();
    const to = currentTo();
    if (!from || !to) {
      return null;
    }
    return resolveMotionAtFrame({
      motion: {
        panelId: view.panelId,
        from,
        to,
        preFixFrames: view.preFixFrames ?? 0,
        postFixFrames: view.postFixFrames ?? 0,
      },
      localFrame: previewLocalFrame,
      startFrame: view.rangeStart,
      lastFrame: view.rangeLast,
    });
  }

  function paintPreview() {
    if (!previewCanvas) {
      return;
    }
    const pose = currentPreviewPose();
    const ready = Boolean(imageEl.naturalWidth);
    renderFrame({
      canvas: previewCanvas,
      image: ready ? imageEl : null,
      pose,
    });
  }

  function syncPreviewDetailsToggle() {
    if (!previewToggleEl) {
      return;
    }
    previewToggleEl.hidden = !view;
    previewToggleEl.setAttribute(
      "aria-expanded",
      view && previewDetailOpen ? "true" : "false",
    );
    previewToggleEl.textContent = previewDetailOpen
      ? "▼ Motion詳細プレビュー"
      : "▶ Motion詳細プレビュー";
  }

  function syncPreviewUi() {
    const enabled = Boolean(view && hasRange() && !view.blocked);
    syncPreviewDetailsToggle();
    if (previewWrapEl) {
      previewWrapEl.hidden = !view || !previewDetailOpen;
    }
    if (previewFrameInput) {
      if (hasRange()) {
        previewFrameInput.min = String(view.rangeStart);
        previewFrameInput.max = String(view.rangeLast);
        previewFrameInput.value = String(previewLocalFrame);
        previewFrameInput.disabled = !enabled;
      } else {
        previewFrameInput.min = "0";
        previewFrameInput.max = "0";
        previewFrameInput.value = "0";
        previewFrameInput.disabled = true;
      }
    }
    if (previewFrameLabelEl) {
      previewFrameLabelEl.textContent = hasRange()
        ? formatFrameTime(previewLocalFrame)
        : "";
    }
    const canCapture = Boolean(
      view?.hasMotion && view.editable && !view.blocked && hasRange(),
    );
    if (captureStartButton) {
      captureStartButton.disabled = !canCapture;
    }
    if (captureEndButton) {
      captureEndButton.disabled = !canCapture;
    }
    paintPreview();
  }

  function setActiveKey(nextKey, { jumpPreview = true } = {}) {
    activeKey = nextKey === "end" ? "end" : "start";
    if (jumpPreview && hasRange()) {
      previewLocalFrame = endpointFrame(activeKey);
    }
    updateTargetUi();
    syncPreviewUi();
  }

  function updateFrames() {
    const from = currentFrom();
    const to = currentTo();
    const show = Boolean(view?.imageUrl && from && to);
    updateTargetUi();
    if (!show) {
      startEl.hidden = true;
      endEl.hidden = true;
    } else {
      placeFrame(startEl, from);
      placeFrame(endEl, to);
    }
    syncNumericInputs();
    syncPreviewUi();
  }

  function emitSelect(panelId) {
    options.onSelect?.({ panelId });
  }

  function commitDraft() {
    if (!view || view.blocked || !view.editable) {
      return;
    }
    const from = currentFrom();
    const to = currentTo();
    if (!from || !to) {
      return;
    }
    numericMessage = "";
    options.onCommit?.({
      cutId: view.cutId,
      panelId: view.panelId,
      from,
      to,
      preFixFrames: view.preFixFrames ?? 0,
      postFixFrames: view.postFixFrames ?? 0,
    });
  }

  function captureCurrent(key) {
    if (!view || view.blocked || !view.editable || !view.hasMotion) {
      return;
    }
    const pose = clonePose(currentPreviewPose());
    if (!pose) {
      numericMessage = "このフレームの画角を取得できません。";
      if (numericMessageEl) {
        numericMessageEl.textContent = numericMessage;
      }
      return;
    }
    const { width, height } = imageSize();
    const next = width > 0 && height > 0 ? clampPose(pose, width, height) : pose;
    numericMessage = "";
    options.onCommit?.({
      cutId: view.cutId,
      panelId: view.panelId,
      from: key === "start" ? next : currentFrom(),
      to: key === "end" ? next : currentTo(),
      preFixFrames: view.preFixFrames ?? 0,
      postFixFrames: view.postFixFrames ?? 0,
    });
  }

  function fixHint(value) {
    return `= ${formatDuration(Number.isInteger(value) ? value : 0)}`;
  }

  function storedFixValue(key) {
    return Number.isInteger(view?.[key]) && view[key] >= 0 ? view[key] : 0;
  }

  function syncFixInputs() {
    const enabled = Boolean(view?.hasMotion && view.editable && !view.blocked);
    for (const input of [preFixInput, postFixInput]) {
      if (!input) {
        continue;
      }
      input.disabled = !enabled;
    }
    if (preFixHintEl) {
      preFixHintEl.textContent = fixHint(storedFixValue("preFixFrames"));
    }
    if (postFixHintEl) {
      postFixHintEl.textContent = fixHint(storedFixValue("postFixFrames"));
    }
    if (preFixInput && document.activeElement !== preFixInput) {
      preFixInput.value = String(storedFixValue("preFixFrames"));
    }
    if (postFixInput && document.activeElement !== postFixInput) {
      postFixInput.value = String(storedFixValue("postFixFrames"));
    }
    if (fixMessageEl && document.activeElement !== preFixInput && document.activeElement !== postFixInput) {
      fixMessageEl.textContent = view?.fixMessage ?? "";
    }
  }

  function commitFixFromInputs() {
    if (!view || view.blocked || !view.editable || !view.hasMotion) {
      syncFixInputs();
      return;
    }
    const pre = parseFixFrames(preFixInput?.value);
    const post = parseFixFrames(postFixInput?.value);
    if (!pre.ok || !post.ok) {
      if (fixMessageEl) {
        fixMessageEl.textContent = pre.ok ? post.message : pre.message;
      }
      syncFixInputs();
      return;
    }
    if (preFixHintEl) {
      preFixHintEl.textContent = fixHint(pre.value);
    }
    if (postFixHintEl) {
      postFixHintEl.textContent = fixHint(post.value);
    }
    options.onCommit?.({
      cutId: view.cutId,
      panelId: view.panelId,
      from: currentFrom() ?? view.from,
      to: currentTo() ?? view.to,
      preFixFrames: pre.value,
      postFixFrames: post.value,
    });
  }

  function onPointerDown(event) {
    if (!view?.editable || view.blocked || !view.imageUrl) {
      return;
    }
    const handle = event.target.closest?.("[data-corner]");
    const frameEl = event.target.closest?.("[data-frame]");
    if (!frameEl || event.button !== 0) {
      return;
    }
    if (frameEl.dataset.frame !== activeKey) {
      return;
    }
    event.preventDefault();
    const pose = activeKey === "start" ? currentFrom() : currentTo();
    if (!pose) {
      return;
    }
    drag = {
      key: activeKey,
      mode: handle ? "resize" : "move",
      corner: handle?.dataset.corner ?? null,
      origin: pointerToNorm(event, imageEl),
      startPose: clonePose(pose),
    };
    options.onVisibleEditChange?.();
    frameEl.classList.add("is-dragging");
    try {
      frameEl.setPointerCapture(event.pointerId);
    } catch {
      // capture is optional
    }
    updateFrames();
  }

  function onPointerMove(event) {
    if (!drag || !view) {
      return;
    }
    const { width, height } = imageSize();
    if (width < 1 || height < 1) {
      return;
    }
    const point = pointerToNorm(event, imageEl);
    let next;
    if (drag.mode === "move") {
      next = clampPose(
        {
          x: drag.startPose.x + (point.x - drag.origin.x),
          y: drag.startPose.y + (point.y - drag.origin.y),
          scale: drag.startPose.scale,
        },
        width,
        height,
      );
    } else {
      next = resizePose(
        drag.startPose,
        width,
        height,
        drag.corner,
        point,
      );
    }
    if (drag.key === "start") {
      draftFrom = next;
    } else {
      draftTo = next;
    }
    updateFrames();
  }

  function endDrag(event, cancelled) {
    if (!drag) {
      return;
    }
    const frameEl = drag.key === "start" ? startEl : endEl;
    frameEl.classList.remove("is-dragging");
    if (event && frameEl.hasPointerCapture?.(event.pointerId)) {
      try {
        frameEl.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    }
    drag = null;
    if (cancelled) {
      draftFrom = null;
      draftTo = null;
      updateFrames();
      return;
    }
    commitDraft();
    draftFrom = null;
    draftTo = null;
  }

  function render(nextView) {
    if (drag) {
      return;
    }
    view = nextView;
    draftFrom = null;
    draftTo = null;
    if (nextView?.cutMotion) {
      lastPanelId = nextView?.panelId ?? null;
      if (!nextView?.cutId || nextView.cutId !== lastCutId) {
        activeKey = "start";
        lastCutId = nextView?.cutId ?? null;
        lastRangeKey = null;
      }
    } else if (!nextView?.panelId || nextView.panelId !== lastPanelId) {
      activeKey = "start";
      lastPanelId = nextView?.panelId ?? null;
      lastCutId = nextView?.cutId ?? null;
      lastRangeKey = null;
    }
    const rangeKey = hasRange()
      ? `${nextView.rangeStart}:${nextView.rangeLast}`
      : "";
    if (rangeKey !== lastRangeKey) {
      lastRangeKey = rangeKey;
      previewLocalFrame = endpointFrame(activeKey);
    } else {
      previewLocalFrame = clampPreviewFrame(previewLocalFrame);
    }
    numericMessage = nextView ? numericMessage : "";
    statusEl.textContent = nextView?.statusText ?? "";
    hintEl.textContent = nextView?.hintText ?? "";
    rowsEl.replaceChildren();
    if (!nextView || !nextView.panelId) {
      rootEl.classList.add("is-empty");
      rootEl.classList.remove("is-active");
      if (!nextView) {
        emptyEl.hidden = true;
        emptyEl.textContent = "";
      } else {
        emptyEl.hidden = false;
        emptyEl.textContent = nextView.statusText || "所属Panelがありません";
      }
      stageWrapEl.hidden = true;
      imageEl.removeAttribute("src");
      delete imageEl.dataset.url;
      startEl.hidden = true;
      endEl.hidden = true;
      syncFixInputs();
      syncNumericInputs();
      syncPreviewUi();
      return;
    }
    rootEl.classList.remove("is-empty");
    rootEl.classList.add("is-active");
    emptyEl.hidden = true;
    stageWrapEl.hidden = false;
    for (const row of nextView.rows ?? []) {
      const item = document.createElement("li");
      item.className = "motion-row";
      if (row.panelId === nextView.panelId) {
        item.classList.add("is-selected");
      }
      item.tabIndex = 0;
      const name = document.createElement("span");
      name.textContent = row.label;
      const kind = document.createElement("span");
      kind.className = "motion-row-kind";
      kind.textContent = row.kind;
      item.append(name, kind);
      item.addEventListener("click", () => emitSelect(row.panelId));
      item.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          emitSelect(row.panelId);
        }
      });
      rowsEl.append(item);
    }
    for (const button of presetButtons) {
      const preset = button.dataset.preset;
      const none = preset === "none";
      button.disabled = nextView.blocked || (!nextView.editable && !none);
      if (none) {
        button.disabled = nextView.blocked || !nextView.hasMotion;
      }
    }
    if (nextView.imageUrl && imageEl.dataset.url !== nextView.imageUrl) {
      imageEl.dataset.url = nextView.imageUrl;
      imageEl.src = nextView.imageUrl;
    }
    if (!nextView.imageUrl) {
      imageEl.removeAttribute("src");
      delete imageEl.dataset.url;
    }
    updateFrames();
    syncFixInputs();
  }

  startEl.addEventListener("pointerdown", onPointerDown);
  endEl.addEventListener("pointerdown", onPointerDown);
  startEl.addEventListener("pointermove", onPointerMove);
  endEl.addEventListener("pointermove", onPointerMove);
  startEl.addEventListener("pointerup", (event) => endDrag(event, false));
  endEl.addEventListener("pointerup", (event) => endDrag(event, false));
  startEl.addEventListener("pointercancel", (event) => endDrag(event, true));
  endEl.addEventListener("pointercancel", (event) => endDrag(event, true));
  imageEl.addEventListener("load", () => {
    updateFrames();
  });

  for (const button of targetButtons) {
    button.addEventListener("click", () => {
      setActiveKey(button.dataset.target);
    });
  }

  function onFixInput(input, hintEl) {
    const parsed = parseFixFrames(input.value);
    if (hintEl) {
      hintEl.textContent = parsed.ok ? fixHint(parsed.value) : "= —";
    }
  }

  preFixInput?.addEventListener("input", () => {
    onFixInput(preFixInput, preFixHintEl);
    options.onVisibleEditChange?.();
  });
  postFixInput?.addEventListener("input", () => {
    onFixInput(postFixInput, postFixHintEl);
    options.onVisibleEditChange?.();
  });
  preFixInput?.addEventListener("change", () => {
    commitFixFromInputs();
  });
  postFixInput?.addEventListener("change", () => {
    commitFixFromInputs();
  });
  preFixInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      preFixInput.blur();
    }
  });
  postFixInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      postFixInput.blur();
    }
  });

  for (const input of numericInputs) {
    input?.addEventListener("change", () => {
      commitNumericFromInputs();
    });
    input?.addEventListener("input", () => {
      options.onVisibleEditChange?.();
    });
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      }
    });
  }

  previewToggleEl?.addEventListener("click", () => {
    previewDetailOpen = !previewDetailOpen;
    syncPreviewUi();
  });

  previewFrameInput?.addEventListener("input", () => {
    previewLocalFrame = clampPreviewFrame(Number(previewFrameInput.value));
    syncPreviewUi();
  });

  captureStartButton?.addEventListener("click", () => {
    captureCurrent("start");
  });
  captureEndButton?.addEventListener("click", () => {
    captureCurrent("end");
  });

  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      if (!view || view.blocked) {
        return;
      }
      const preset = button.dataset.preset;
      if (preset === "none") {
        options.onDelete?.({ cutId: view.cutId, panelId: view.panelId });
        return;
      }
      if (!view.editable) {
        return;
      }
      const { width, height } = imageSize();
      if (width < 1 || height < 1) {
        return;
      }
      const poses = presetPoses(preset, width, height);
      numericMessage = "";
      options.onCommit?.({
        cutId: view.cutId,
        panelId: view.panelId,
        from: poses.from,
        to: poses.to,
        preFixFrames: view.preFixFrames ?? 0,
        postFixFrames: view.postFixFrames ?? 0,
      });
    });
  }

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drag) {
      endDrag(null, true);
    }
  });

  function commitPendingDrag() {
    if (!drag) {
      return false;
    }
    endDrag(null, false);
    return true;
  }

  function commitPendingInputs() {
    commitNumericFromInputs();
    commitFixFromInputs();
  }

  function hasPendingDrag() {
    return Boolean(drag);
  }

  function hasPendingInputs() {
    if (!view?.hasMotion || !view.editable || view.blocked) {
      return false;
    }
    const from = currentFrom();
    const to = currentTo();
    const expected = [
      [startXInput, from ? formatNormCoord(from.x) : ""],
      [startYInput, from ? formatNormCoord(from.y) : ""],
      [startScaleInput, from ? String(scaleToPercent(from.scale)) : ""],
      [endXInput, to ? formatNormCoord(to.x) : ""],
      [endYInput, to ? formatNormCoord(to.y) : ""],
      [endScaleInput, to ? String(scaleToPercent(to.scale)) : ""],
      [preFixInput, String(view.preFixFrames ?? 0)],
      [postFixInput, String(view.postFixFrames ?? 0)],
    ];
    return expected.some(([input, value]) => input && String(input.value) !== String(value));
  }

  return {
    render,
    isBusy,
    hasPendingDrag,
    hasPendingInputs,
    commitPendingDrag,
    commitPendingInputs,
    clear() {
      drag = null;
      activeKey = "start";
      lastPanelId = null;
      lastRangeKey = null;
      previewLocalFrame = 0;
      previewDetailOpen = false;
      numericMessage = "";
      render(null);
    },
  };
}
