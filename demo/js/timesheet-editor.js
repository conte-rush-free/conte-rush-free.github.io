import { timesheetSnapshotKeepsDrawingLayer } from "./drawing-ops.js?v=cr674=1";
import { paintTimesheetOnto } from "./timesheet-renderer.js?v=ts-ink-1";
import {
  paintTimesheetSheetPaper,
  syncTimesheetSheetNav,
} from "./timesheet-sheet-modal.js?v=p-integrity-1";
import {
  TIMESHEET_INK_ERASER_SIZE_LARGE,
  TIMESHEET_INK_ERASER_SIZE_SMALL,
  TIMESHEET_INK_SIZE,
  TIMESHEET_INK_TOOL_ERASER,
  TIMESHEET_INK_TOOL_PEN,
  TIMESHEET_INK_WIDTH,
  TIMESHEET_INK_WIDTH_MEDIUM,
  TIMESHEET_INK_WIDTH_THICK,
  TIMESHEET_INK_WIDTH_THIN,
  bindTimesheetHandwritingOverlay,
  createTimesheetHandwritingSession,
  normalizeTimesheetEraserSize,
  normalizeTimesheetInkWidth,
} from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";
import {
  bindTimesheetPaperColorControls,
  getTimesheetPaperColor,
} from "./timesheet-paper-settings.js?v=p-paper-1";

export const TIMESHEET_EDITOR_EXPORT_FORMAT_PDF = "pdf";

export function normalizeTimesheetEditorSnapshot(raw = {}) {
  const cuts = Array.isArray(raw.cuts)
    ? raw.cuts.map((cut) => ({
        id: String(cut?.id ?? ""),
        label: String(cut?.label ?? cut?.id ?? ""),
        complete: cut?.complete,
      })).filter((cut) => cut.id)
    : [];
  const exportState = raw.exportState ?? {};
  const tool =
    raw.tool == null
      ? null
      : raw.tool === TIMESHEET_INK_TOOL_ERASER
        ? TIMESHEET_INK_TOOL_ERASER
        : TIMESHEET_INK_TOOL_PEN;
  return {
    projectLabel: String(raw.projectLabel ?? ""),
    cuts,
    cutId: raw.cutId || null,
    cutStatus: String(raw.cutStatus ?? ""),
    sheetIndex: Math.max(0, Number(raw.sheetIndex) || 0),
    sheetTotal: Math.max(1, Number(raw.sheetTotal) || 1),
    sheetView: raw.sheetView ?? null,
    message: String(raw.message ?? ""),
    strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
    sourceFingerprint: String(raw.sourceFingerprint ?? ""),
    inkKey: raw.inkKey || null,
    stale: Boolean(raw.stale),
    revision: Math.max(0, Number(raw.revision) || 0),
    projectSessionId: String(raw.projectSessionId ?? ""),
    tool,
    penWidth:
      raw.penWidth == null ? null : normalizeTimesheetInkWidth(raw.penWidth),
    eraserSize:
      raw.eraserSize == null ? null : normalizeTimesheetEraserSize(raw.eraserSize),
    exportState: {
      format: String(exportState.format || TIMESHEET_EDITOR_EXPORT_FORMAT_PDF),
      busy: Boolean(exportState.busy),
      message: String(exportState.message ?? ""),
      selectedDisabled: Boolean(exportState.selectedDisabled),
      allDisabled: Boolean(exportState.allDisabled),
      formatDisabled: Boolean(exportState.formatDisabled),
    },
    readOnly: Boolean(raw.readOnly),
    showCellNumbers: raw.showCellNumbers !== false,
  };
}

function makeOption(id, label, createOption) {
  if (typeof createOption === "function") {
    return createOption(id, label);
  }
  if (typeof document !== "undefined" && document.createElement) {
    const el = document.createElement("option");
    el.value = id;
    el.textContent = label;
    return el;
  }
  return { value: id, textContent: label };
}

function clearPaper(canvas) {
  if (!canvas) {
    return;
  }
  const ctx = canvas.getContext?.("2d");
  if (!ctx) {
    return;
  }
  ctx.save?.();
  ctx.setTransform?.(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = getTimesheetPaperColor();
  ctx.fillRect?.(0, 0, canvas.width || 0, canvas.height || 0);
  ctx.restore?.();
}

export function createTimesheetEditor({
  elements = {},
  actions = {},
  session = createTimesheetHandwritingSession(),
  paint = paintTimesheetOnto,
  createOption,
} = {}) {
  const {
    paperCanvas,
    inkCanvas,
    surface,
    cutPrevButton,
    cutNextButton,
    cutSelectEl,
    cutStatusEl,
    sheetPrevButton,
    sheetNextButton,
    sheetInfoEl,
    messageEl,
    staleEl,
    confirmButton,
    exportFormatEl,
    cutExportButton,
    allExportButton,
    penButton,
    eraserButton,
    undoButton,
    redoButton,
    clearButton,
    widthThinButton,
    widthMediumButton,
    widthThickButton,
    widthGroup,
    eraserSizeGroup,
    eraserSmallButton,
    eraserLargeButton,
    paperColorInput,
    paperRedInput,
    paperGreenInput,
    paperBlueInput,
    paperAddButton,
    paperRemoveButton,
    paperResetButton,
    paperPaletteEl,
    fitButton,
    zoomLabel,
    zoomOutButton,
    zoomInButton,
    cellNumbersButton,
    scrollport,
  } = elements;

  let current = normalizeTimesheetEditorSnapshot();
  let applyingSnapshot = false;
  const listeners = [];

  function commandEnvelope(extra = {}) {
    return {
      projectSessionId: current.projectSessionId,
      expectedRevision: current.revision,
      cutId: current.cutId,
      sheetIndex: current.sheetIndex,
      ...extra,
    };
  }

  function emit(name, ...args) {
    if (current.readOnly &&
      (name === "onStrokeComplete" ||
        name === "onErase" ||
        name === "onUndo" ||
        name === "onRedo" ||
        name === "onClear" ||
        name === "onConfirmStale")) {
      return;
    }
    actions[name]?.(...args);
  }

  const rawPointerDown = session.handlePointerDown.bind(session);
  const rawPointerMove = session.handlePointerMove.bind(session);
  const rawPointerUp = session.handlePointerUp.bind(session);
  const rawPointerCancel = session.handlePointerCancel.bind(session);
  const rawUndo = session.undo.bind(session);
  const rawRedo = session.redo.bind(session);
  const rawCommitErasePath = session.commitErasePath.bind(session);
  const rawCommitPenStroke = session.commitPenStroke.bind(session);
  const rawClear = session.clear.bind(session);
  const rawSetTool = session.setTool.bind(session);
  const rawSetPenWidth = session.setPenWidth.bind(session);
  const rawSetEraserSize = session.setEraserSize.bind(session);
  const rawSetOnCommit = session.setOnCommit.bind(session);
  let hostOnCommit = null;
  let eraseGesture = null;

  function rememberEraseGesture() {
    eraseGesture = {
      expectedRevision: current.revision,
      projectSessionId: current.projectSessionId,
      eraserSize: session.getEraserSize?.() ?? TIMESHEET_INK_SIZE,
    };
  }

  function forgetEraseGesture() {
    eraseGesture = null;
  }

  session.handlePointerDown = (event, rect) => {
    if (current.readOnly) {
      return false;
    }
    const started = rawPointerDown(event, rect);
    if (started && session.getTool() === TIMESHEET_INK_TOOL_ERASER) {
      rememberEraseGesture();
    }
    return started;
  };
  session.handlePointerMove = (event, rect) => {
    if (current.readOnly) {
      return false;
    }
    return rawPointerMove(event, rect);
  };
  session.handlePointerUp = (event) => {
    if (current.readOnly) {
      return false;
    }
    return rawPointerUp(event);
  };
  session.handlePointerCancel = (event) => {
    forgetEraseGesture();
    return rawPointerCancel(event);
  };
  session.undo = () => {
    if (current.readOnly) {
      return false;
    }
    emit("onUndo", commandEnvelope());
    return true;
  };
  session.redo = () => {
    if (current.readOnly) {
      return false;
    }
    emit("onRedo", commandEnvelope());
    return true;
  };
  session.commitErasePath = (path, size) => {
    if (current.readOnly) {
      return false;
    }
    rememberEraseGesture();
    return rawCommitErasePath(path, size);
  };
  session.commitPenStroke = (stroke) => {
    if (current.readOnly) {
      return false;
    }
    return rawCommitPenStroke(stroke);
  };
  session.clear = () => {
    if (current.readOnly) {
      return false;
    }
    emit("onClear", commandEnvelope());
    return true;
  };
    session.setTool = (tool) => {
      rawSetTool(tool);
      if (!session.isErasing?.()) {
        forgetEraseGesture();
      }
      if (!applyingSnapshot) {
        emit("onSetTool", session.getTool(), commandEnvelope());
      }
    };
    session.setPenWidth = (width) => {
      rawSetPenWidth(width);
      if (!applyingSnapshot) {
        emit("onSetPenWidth", session.getPenWidth(), commandEnvelope());
      }
    };
    session.setEraserSize = (size) => {
      rawSetEraserSize(size);
      if (!session.isErasing?.()) {
        forgetEraseGesture();
      }
      if (!applyingSnapshot) {
        emit("onSetEraserSize", session.getEraserSize(), commandEnvelope());
      }
    };
  session.setOnCommit = (fn) => {
    hostOnCommit = fn;
  };
  session.setOnInProgressChange?.((active) => {
    emit("onTransientInk", Boolean(active));
  });

  rawSetOnCommit((detail) => {
    if (detail?.reason === "stroke") {
      const strokes = detail.strokes ?? [];
      emit(
        "onStrokeComplete",
        strokes[strokes.length - 1] ?? null,
        commandEnvelope({ ...detail }),
      );
    } else if (detail?.reason === "erase") {
      emit(
        "onErase",
        commandEnvelope({
          eraserPath: Array.isArray(detail.eraserPath) ? detail.eraserPath : [],
          eraserSize:
            eraseGesture?.eraserSize ??
            detail.eraserSize ??
            session.getEraserSize?.() ??
            TIMESHEET_INK_SIZE,
          expectedRevision:
            eraseGesture?.expectedRevision ?? current.revision,
          projectSessionId:
            eraseGesture?.projectSessionId ?? current.projectSessionId,
        }),
      );
      forgetEraseGesture();
    }
    hostOnCommit?.(detail);
  });

  const overlay = bindTimesheetHandwritingOverlay({
    canvas: inkCanvas,
    surface,
    session,
    getPaperRect() {
      return surface?.getBoundingClientRect?.() ?? inkCanvas?.getBoundingClientRect?.();
    },
    scrollport:
      scrollport ??
      inkCanvas?.closest?.(".timesheet-sheet-scroll") ??
      surface?.closest?.(".timesheet-sheet-scroll") ??
      null,
    fitButton,
    zoomLabel,
    zoomOutButton,
    zoomInButton,
    penButton,
    eraserButton,
    undoButton,
    redoButton,
    clearButton,
    widthButtons: [
      { width: TIMESHEET_INK_WIDTH_THIN, button: widthThinButton },
      { width: TIMESHEET_INK_WIDTH_MEDIUM, button: widthMediumButton },
      { width: TIMESHEET_INK_WIDTH_THICK, button: widthThickButton },
    ],
    eraserSizeButtons: [
      { size: TIMESHEET_INK_ERASER_SIZE_SMALL, button: eraserSmallButton },
      { size: TIMESHEET_INK_ERASER_SIZE_LARGE, button: eraserLargeButton },
    ],
    widthGroup,
    eraserSizeGroup,
  });

  function repaintPaper() {
    if (current.sheetView) {
      paintTimesheetSheetPaper(paperCanvas, current.sheetView, paint);
    } else {
      clearPaper(paperCanvas);
    }
    overlay.redraw();
  }

  session.setOnChange(() => {
    overlay.redraw();
  });

  const unbindPaperColor = bindTimesheetPaperColorControls(
    {
      colorInput: paperColorInput,
      redInput: paperRedInput,
      greenInput: paperGreenInput,
      blueInput: paperBlueInput,
      addButton: paperAddButton,
      removeButton: paperRemoveButton,
      resetButton: paperResetButton,
      paletteEl: paperPaletteEl,
    },
    { onChange: repaintPaper },
  );

  function on(el, type, fn) {
    if (!el?.addEventListener) {
      return;
    }
    el.addEventListener(type, fn);
    listeners.push(() => el.removeEventListener?.(type, fn));
  }

  function currentCutIndex() {
    return current.cuts.findIndex((cut) => cut.id === current.cutId);
  }

  function exportFormat() {
    return exportFormatEl?.value || current.exportState.format;
  }

  on(cutPrevButton, "click", () => {
    const index = currentCutIndex();
    const next = index > 0 ? current.cuts[index - 1] : null;
    if (next) {
      emit("onSelectCut", next.id, commandEnvelope());
    }
  });
  on(cutNextButton, "click", () => {
    const index = currentCutIndex();
    const next = index >= 0 ? current.cuts[index + 1] : current.cuts[0];
    if (next) {
      emit("onSelectCut", next.id, commandEnvelope());
    }
  });
  on(cutSelectEl, "change", () => {
    const nextId = cutSelectEl?.value ?? "";
    if (nextId) {
      emit("onSelectCut", nextId, commandEnvelope());
    }
  });
  on(sheetPrevButton, "click", () => {
    if (current.sheetIndex <= 0) {
      return;
    }
    emit("onSelectSheet", current.sheetIndex - 1, commandEnvelope());
  });
  on(sheetNextButton, "click", () => {
    if (current.sheetIndex >= current.sheetTotal - 1) {
      return;
    }
    emit("onSelectSheet", current.sheetIndex + 1, commandEnvelope());
  });
  on(confirmButton, "click", () => {
    emit("onConfirmStale", commandEnvelope());
  });
  on(exportFormatEl, "change", () => {
    emit("onSetExportFormat", exportFormat(), commandEnvelope());
  });
  on(cutExportButton, "click", () => {
    emit("onExportSelected", exportFormat(), commandEnvelope());
  });
  on(allExportButton, "click", () => {
    emit("onExportAll", exportFormat(), commandEnvelope());
  });
  on(cellNumbersButton, "click", () => {
    emit(
      "onSetShowCellNumbers",
      current.showCellNumbers === false,
      commandEnvelope(),
    );
  });

  function syncCutSelector() {
    if (!cutSelectEl) {
      return;
    }
    const options = current.cuts;
    const same =
      cutSelectEl.options?.length === options.length &&
      options.every((option, index) => cutSelectEl.options[index]?.value === option.id);
    if (!same) {
      cutSelectEl.replaceChildren?.();
      for (const option of options) {
        cutSelectEl.append?.(makeOption(option.id, option.label, createOption));
      }
    }
    if (current.cutId) {
      cutSelectEl.value = current.cutId;
    }
    const index = currentCutIndex();
    if (cutPrevButton) {
      cutPrevButton.disabled = index <= 0;
    }
    if (cutNextButton) {
      cutNextButton.disabled = index < 0 || index >= current.cuts.length - 1;
    }
    if (cutStatusEl) {
      cutStatusEl.textContent = current.cutStatus;
    }
  }

  function syncInkButtons() {
    const disabled = current.readOnly;
    for (const button of [
      penButton,
      eraserButton,
      undoButton,
      redoButton,
      clearButton,
      widthThinButton,
      widthMediumButton,
      widthThickButton,
      eraserSmallButton,
      eraserLargeButton,
    ]) {
      if (button) {
        button.disabled = disabled;
      }
    }
    if (inkCanvas?.classList?.toggle) {
      inkCanvas.classList.toggle("is-readonly", disabled);
    }
  }

  function resetTransient() {
    forgetEraseGesture();
    session.resetTransient?.({ clearUndo: true });
    session.handlePointerCancel?.({});
  }

  function applySnapshot(nextRaw, { resetTransient: shouldReset = false } = {}) {
    applyingSnapshot = true;
    if (shouldReset) {
      resetTransient();
    }
    const previous = current;
    current = normalizeTimesheetEditorSnapshot({
      ...current,
      ...nextRaw,
      exportState: {
        ...current.exportState,
        ...(nextRaw?.exportState ?? {}),
      },
    });
    const localStrokes = session.committedStrokes?.() ?? [];
    const toolRefreshKeepsInk = timesheetSnapshotKeepsDrawingLayer(previous, current);
    const keepInkLayer = toolRefreshKeepsInk;
    if (toolRefreshKeepsInk && current.strokes.length === 0 && localStrokes.length > 0) {
      current = { ...current, strokes: localStrokes };
    } else if (toolRefreshKeepsInk && localStrokes.length > 0) {
      current = { ...current, strokes: localStrokes };
    }
    syncCutSelector();
    if (messageEl) {
      messageEl.textContent = current.message;
    }
    if (staleEl) {
      staleEl.hidden = !current.stale;
    }
    if (confirmButton) {
      confirmButton.hidden = !current.stale;
      confirmButton.disabled = !current.stale || current.readOnly;
    }
    if (cellNumbersButton) {
      cellNumbersButton.setAttribute(
        "aria-pressed",
        current.showCellNumbers !== false ? "true" : "false",
      );
    }
    if (!keepInkLayer) {
      if (current.sheetView) {
        paintTimesheetSheetPaper(paperCanvas, current.sheetView, paint, {
          showCellNumbers: current.showCellNumbers !== false,
        });
      } else {
        clearPaper(paperCanvas);
      }
    }
    syncTimesheetSheetNav({
      infoEl: sheetInfoEl,
      prevButton: sheetPrevButton,
      nextButton: sheetNextButton,
      sheetIndex: current.sheetIndex,
      sheetTotal: current.sheetTotal,
    });
    if (exportFormatEl) {
      exportFormatEl.disabled = current.exportState.formatDisabled;
      if (exportFormatEl.value !== current.exportState.format) {
        exportFormatEl.value = current.exportState.format;
      }
    }
    if (cutExportButton) {
      cutExportButton.disabled = current.exportState.selectedDisabled;
    }
    if (allExportButton) {
      allExportButton.disabled = current.exportState.allDisabled;
    }
    if (current.tool) {
      rawSetTool(current.tool);
    }
    if (current.penWidth != null) {
      rawSetPenWidth(current.penWidth);
    }
    if (current.eraserSize != null) {
      rawSetEraserSize(current.eraserSize);
    }
    if (current.inkKey && !keepInkLayer) {
      session.replaceSheet(
        current.inkKey,
        current.strokes,
        current.sourceFingerprint,
      );
    }
    session.setTarget(current.inkKey);
    syncInkButtons();
    applyingSnapshot = false;
    overlay.redraw();
    return current;
  }

  return {
    applySnapshot,
    getSnapshot() {
      return current;
    },
    hasInProgressInk() {
      return Boolean(session.hasInProgressInk?.());
    },
    session,
    overlay,
    redraw() {
      overlay.redraw();
    },
    getTool() {
      return session.getTool();
    },
    getPenWidth() {
      return session.getPenWidth?.() ?? TIMESHEET_INK_WIDTH;
    },
    getEraserSize() {
      return session.getEraserSize?.() ?? TIMESHEET_INK_SIZE;
    },
    resetTransient,
    dispose() {
      resetTransient();
      overlay.dispose();
      unbindPaperColor?.();
      for (const off of listeners) {
        off();
      }
      listeners.length = 0;
    },
  };
}
