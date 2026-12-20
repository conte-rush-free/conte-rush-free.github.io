import {
  TIMESHEET_INK_SIZE,
  TIMESHEET_INK_SIZE_MEDIUM,
  TIMESHEET_INK_SIZE_THICK,
  TIMESHEET_INK_SIZE_THIN,
  TIMESHEET_INK_ERASER_SIZE_LARGE,
  TIMESHEET_INK_ERASER_SIZE_SMALL,
  TIMESHEET_INK_TOOL_ERASER,
  TIMESHEET_INK_TOOL_PEN,
  TIMESHEET_INK_ERASER_PATH_MAX_POINTS,
  applyTimesheetPartialErase,
  cloneStroke,
  cloneStrokes,
  normalizeTimesheetInkSize,
  timesheetInkSizeFromWidth,
  timesheetInkWidthFromSize,
} from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";
import { normalizeTimesheetEditorSnapshot } from "./timesheet-editor.js?v=p-integrity-1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";
import { sanitizeTimesheetSheetAnnotation } from "./timesheet-annotations.js?v=p-integrity-1";

export const TIMESHEET_BRIDGE_COMMAND = {
  SELECT_CUT: "selectCut",
  SELECT_SHEET: "selectSheet",
  STROKE_COMPLETE: "strokeComplete",
  ERASE: "erase",
  UNDO: "undo",
  CLEAR: "clear",
  CONFIRM_STALE: "confirmStale",
  SET_TOOL: "setTool",
  SET_PEN_WIDTH: "setPenWidth",
  SET_ERASER_SIZE: "setEraserSize",
  SET_EXPORT_FORMAT: "setExportFormat",
  SET_SHOW_CELL_NUMBERS: "setShowCellNumbers",
  EXPORT_SELECTED: "exportSelected",
  EXPORT_ALL: "exportAll",
};

export const TIMESHEET_BRIDGE_REASON = {
  STALE_REVISION: "stale_revision",
  STALE_SESSION: "stale_session",
  READ_ONLY: "read_only",
  UNKNOWN_COMMAND: "unknown_command",
  INVALID: "invalid",
  NO_UNDO: "no_undo",
  EXPORT_BLOCKED: "export_blocked",
};

const REVISION_CHECKED = new Set([
  TIMESHEET_BRIDGE_COMMAND.SELECT_CUT,
  TIMESHEET_BRIDGE_COMMAND.SELECT_SHEET,
  TIMESHEET_BRIDGE_COMMAND.STROKE_COMPLETE,
  TIMESHEET_BRIDGE_COMMAND.ERASE,
  TIMESHEET_BRIDGE_COMMAND.UNDO,
  TIMESHEET_BRIDGE_COMMAND.CLEAR,
  TIMESHEET_BRIDGE_COMMAND.CONFIRM_STALE,
  TIMESHEET_BRIDGE_COMMAND.EXPORT_SELECTED,
  TIMESHEET_BRIDGE_COMMAND.EXPORT_ALL,
]);

const MUTATION_COMMANDS = new Set([
  TIMESHEET_BRIDGE_COMMAND.STROKE_COMPLETE,
  TIMESHEET_BRIDGE_COMMAND.ERASE,
  TIMESHEET_BRIDGE_COMMAND.UNDO,
  TIMESHEET_BRIDGE_COMMAND.CLEAR,
  TIMESHEET_BRIDGE_COMMAND.CONFIRM_STALE,
]);

const PREFERENCE_COMMANDS = new Set([
  TIMESHEET_BRIDGE_COMMAND.SET_TOOL,
  TIMESHEET_BRIDGE_COMMAND.SET_PEN_WIDTH,
  TIMESHEET_BRIDGE_COMMAND.SET_ERASER_SIZE,
  TIMESHEET_BRIDGE_COMMAND.SET_EXPORT_FORMAT,
  TIMESHEET_BRIDGE_COMMAND.SET_SHOW_CELL_NUMBERS,
]);

export const TIMESHEET_MAX_ERASER_PATH_POINTS = TIMESHEET_INK_ERASER_PATH_MAX_POINTS;

function resolveEraserSize(value) {
  if (
    value === TIMESHEET_INK_SIZE_THIN ||
    value === TIMESHEET_INK_SIZE_MEDIUM ||
    value === TIMESHEET_INK_SIZE_THICK ||
    value === TIMESHEET_INK_ERASER_SIZE_SMALL ||
    value === TIMESHEET_INK_ERASER_SIZE_LARGE
  ) {
    return normalizeTimesheetInkSize(value);
  }
  return null;
}

function applySharedInkSizeFromWidth(width) {
  const size = timesheetInkSizeFromWidth(width);
  return {
    inkSize: size,
    penWidth: timesheetInkWidthFromSize(size),
  };
}

function applySharedInkSizeFromEraser(size) {
  const next = normalizeTimesheetInkSize(size);
  return {
    inkSize: next,
    penWidth: timesheetInkWidthFromSize(next),
  };
}

function normalizeEraserPath(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > TIMESHEET_MAX_ERASER_PATH_POINTS) {
    return null;
  }
  const points = [];
  for (const point of raw) {
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      x > 1 ||
      y < 0 ||
      y > 1
    ) {
      return null;
    }
    points.push({ x, y });
  }
  return points;
}

function canPersistErasedStrokes(strokes, sourceFingerprint) {
  if (!Array.isArray(strokes)) {
    return false;
  }
  if (strokes.length === 0) {
    return true;
  }
  return Boolean(
    sanitizeTimesheetSheetAnnotation({
      strokes,
      sourceFingerprint,
    }),
  );
}

function sheetKey(cutId, sheetIndex) {
  return `${cutId}:${Math.max(0, Number(sheetIndex) || 0)}`;
}

export function createTimesheetProjectSessionId(now = Date.now, random = Math.random) {
  return `ts:${Number(now())}:${random().toString(36).slice(2, 10)}`;
}

export function isTimesheetBridgeSnapshotCloneable(snapshot) {
  try {
    structuredClone(snapshot);
    return true;
  } catch {
    return false;
  }
}

function normalizeStroke(stroke) {
  if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) {
    return null;
  }
  return cloneStroke(stroke);
}

export function createTimesheetBridge(ports = {}) {
  let projectSessionId = createTimesheetProjectSessionId();
  let revision = 0;
  let tool = TIMESHEET_INK_TOOL_PEN;
  let inkSize = TIMESHEET_INK_SIZE;
  let exportFormat = "pdf";
  const undoBySheet = new Map();

  function incrementRevision() {
    revision += 1;
    return revision;
  }

  function currentCutId() {
    return ports.getTimesheetCutId?.() ?? null;
  }

  function currentSheetIndex() {
    return Math.max(0, Number(ports.getSheetIndex?.()) || 0);
  }

  function annotationOf(cutId = currentCutId(), sheetIndex = currentSheetIndex()) {
    if (!cutId) {
      return { strokes: [], sourceFingerprint: "" };
    }
    const stored = ports.getAnnotation?.(cutId, sheetIndex);
    return {
      strokes: cloneStrokes(stored?.strokes ?? []),
      sourceFingerprint: String(stored?.sourceFingerprint ?? ""),
    };
  }

  function writeAnnotation(cutId, sheetIndex, strokes, sourceFingerprint) {
    if (!cutId) {
      return;
    }
    if (!strokes.length) {
      ports.removeAnnotation?.(cutId, sheetIndex);
    } else {
      ports.setAnnotation?.(cutId, sheetIndex, {
        strokes: cloneStrokes(strokes),
        sourceFingerprint: String(sourceFingerprint ?? ""),
      });
    }
    ports.scheduleDraftSave?.();
  }

  function pushUndo(cutId, sheetIndex) {
    const key = sheetKey(cutId, sheetIndex);
    const stack = undoBySheet.get(key) ?? [];
    stack.push(annotationOf(cutId, sheetIndex));
    undoBySheet.set(key, stack);
  }

  function result(ok, reason = null) {
    return {
      ok: Boolean(ok),
      reason,
      snapshot: getSnapshot(),
    };
  }

  function reject(reason) {
    return result(false, reason);
  }

  function validateEnvelope(command, { requireRevision = false } = {}) {
    if (!command?.type) {
      return reject(TIMESHEET_BRIDGE_REASON.UNKNOWN_COMMAND);
    }
    if (command.projectSessionId !== projectSessionId) {
      return reject(TIMESHEET_BRIDGE_REASON.STALE_SESSION);
    }
    if (requireRevision && Number(command.expectedRevision) !== revision) {
      return reject(TIMESHEET_BRIDGE_REASON.STALE_REVISION);
    }
    return null;
  }

  function getSnapshot() {
    const cutId = currentCutId();
    const sheetIndex = currentSheetIndex();
    const model = cutId ? ports.modelForCut?.(cutId) : null;
    const stored = annotationOf(cutId, sheetIndex);
    const fingerprint = cutId
      ? String(ports.currentFingerprint?.(cutId, sheetIndex) ?? "")
      : "";
    const stale =
      stored.strokes.length > 0 && stored.sourceFingerprint !== fingerprint;
    const sheetTotal = model?.ok ? model.sheetTotal : 1;
    const safeIndex = Math.min(sheetIndex, Math.max(0, sheetTotal - 1));
    const exporting = Boolean(ports.isExporting?.());
    const canExport = ports.canExport?.() !== false;
    return normalizeTimesheetEditorSnapshot({
      revision,
      projectSessionId,
      cuts: ports.listCuts?.() ?? [],
      cutId,
      cutStatus: ports.cutStatus?.(model?.ok) ?? "",
      sheetIndex: safeIndex,
      sheetTotal,
      sheetView:
        model?.ok && ports.buildSheetView
          ? ports.buildSheetView(model, safeIndex)
          : null,
      message: !cutId
        ? "Cutを選んでください。"
        : model?.ok
          ? String(ports.getExportMessage?.() ?? "")
          : String(model?.message ?? ""),
      strokes: stored.strokes,
      sourceFingerprint: stored.sourceFingerprint,
      inkKey: cutId ? ports.inkKey?.(cutId, safeIndex) ?? null : null,
      stale,
      tool,
      penWidth: timesheetInkWidthFromSize(inkSize),
      eraserSize: inkSize,
      exportState: {
        format: exportFormat,
        busy: exporting,
        message: String(ports.getExportMessage?.() ?? ""),
        selectedDisabled: !cutId || exporting || !canExport,
        allDisabled: (ports.listCuts?.() ?? []).length === 0 || exporting || !canExport,
        formatDisabled: exporting,
      },
      readOnly: ports.canEdit?.() === false,
      showCellNumbers: ports.getShowCellNumbers?.() !== false,
    });
  }

  function dispatch(command = {}) {
    const type = command.type;
    if (!Object.values(TIMESHEET_BRIDGE_COMMAND).includes(type)) {
      return reject(TIMESHEET_BRIDGE_REASON.UNKNOWN_COMMAND);
    }
    const needRevision = REVISION_CHECKED.has(type);
    const blocked = validateEnvelope(command, { requireRevision: needRevision });
    if (blocked) {
      return blocked;
    }
    if (MUTATION_COMMANDS.has(type) && ports.canEdit?.() === false) {
      return reject(TIMESHEET_BRIDGE_REASON.READ_ONLY);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.SET_TOOL) {
      tool =
        command.tool === TIMESHEET_INK_TOOL_ERASER
          ? TIMESHEET_INK_TOOL_ERASER
          : TIMESHEET_INK_TOOL_PEN;
      return result(true);
    }
    if (type === TIMESHEET_BRIDGE_COMMAND.SET_PEN_WIDTH) {
      inkSize = applySharedInkSizeFromWidth(command.penWidth).inkSize;
      return result(true);
    }
    if (type === TIMESHEET_BRIDGE_COMMAND.SET_ERASER_SIZE) {
      inkSize = applySharedInkSizeFromEraser(command.eraserSize).inkSize;
      return result(true);
    }
    if (type === TIMESHEET_BRIDGE_COMMAND.SET_EXPORT_FORMAT) {
      exportFormat = String(command.format || exportFormat);
      ports.setExportFormat?.(exportFormat);
      return result(true);
    }
    if (type === TIMESHEET_BRIDGE_COMMAND.SET_SHOW_CELL_NUMBERS) {
      ports.setShowCellNumbers?.(command.showCellNumbers !== false);
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.SELECT_CUT) {
      const cutId = command.cutId;
      if (!cutId || !ports.hasCut?.(cutId)) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      if (cutId !== currentCutId()) {
        ports.setTimesheetCutId?.(cutId);
        ports.setSheetIndex?.(0);
        incrementRevision();
      }
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.SELECT_SHEET) {
      const next = Math.max(0, Number(command.sheetIndex) || 0);
      if (next !== currentSheetIndex()) {
        ports.setSheetIndex?.(next);
        incrementRevision();
      }
      return result(true);
    }

    const cutId = currentCutId();
    const sheetIndex = currentSheetIndex();
    if (
      MUTATION_COMMANDS.has(type) &&
      (!cutId ||
        (command.cutId && command.cutId !== cutId) ||
        (command.sheetIndex != null && Number(command.sheetIndex) !== sheetIndex))
    ) {
      return reject(TIMESHEET_BRIDGE_REASON.INVALID);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.STROKE_COMPLETE) {
      const stroke = normalizeStroke(command.stroke);
      if (!stroke) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      const current = annotationOf(cutId, sheetIndex);
      pushUndo(cutId, sheetIndex);
      const fingerprint = String(ports.currentFingerprint?.(cutId, sheetIndex) ?? "");
      writeAnnotation(cutId, sheetIndex, [...current.strokes, stroke], fingerprint);
      incrementRevision();
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.ERASE) {
      const eraserPath = normalizeEraserPath(command.eraserPath);
      const size = resolveEraserSize(command.eraserSize);
      if (!eraserPath || !size) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      const current = annotationOf(cutId, sheetIndex);
      const fingerprint = String(ports.currentFingerprint?.(cutId, sheetIndex) ?? "");
      const erased = applyTimesheetPartialErase(current.strokes, eraserPath, {
        eraserSize: size,
      });
      if (!erased.changed) {
        return result(true);
      }
      if (!canPersistErasedStrokes(erased.strokes, fingerprint)) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      pushUndo(cutId, sheetIndex);
      writeAnnotation(cutId, sheetIndex, erased.strokes, fingerprint);
      incrementRevision();
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.UNDO) {
      const stack = undoBySheet.get(sheetKey(cutId, sheetIndex)) ?? [];
      if (stack.length === 0) {
        return reject(TIMESHEET_BRIDGE_REASON.NO_UNDO);
      }
      const restored = stack.pop();
      undoBySheet.set(sheetKey(cutId, sheetIndex), stack);
      writeAnnotation(
        cutId,
        sheetIndex,
        restored.strokes,
        restored.sourceFingerprint,
      );
      incrementRevision();
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.CLEAR) {
      const current = annotationOf(cutId, sheetIndex);
      if (current.strokes.length === 0) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      pushUndo(cutId, sheetIndex);
      const fingerprint = String(ports.currentFingerprint?.(cutId, sheetIndex) ?? "");
      writeAnnotation(cutId, sheetIndex, [], fingerprint);
      incrementRevision();
      return result(true);
    }

    if (type === TIMESHEET_BRIDGE_COMMAND.CONFIRM_STALE) {
      const current = annotationOf(cutId, sheetIndex);
      if (current.strokes.length === 0) {
        return reject(TIMESHEET_BRIDGE_REASON.INVALID);
      }
      const fingerprint = String(ports.currentFingerprint?.(cutId, sheetIndex) ?? "");
      writeAnnotation(cutId, sheetIndex, current.strokes, fingerprint);
      incrementRevision();
      return result(true);
    }

    if (
      type === TIMESHEET_BRIDGE_COMMAND.EXPORT_SELECTED ||
      type === TIMESHEET_BRIDGE_COMMAND.EXPORT_ALL
    ) {
      if (ports.canExport?.() === false) {
        return reject(TIMESHEET_BRIDGE_REASON.EXPORT_BLOCKED);
      }
      if (command.format) {
        exportFormat = String(command.format);
        ports.setExportFormat?.(exportFormat);
      }
      if (type === TIMESHEET_BRIDGE_COMMAND.EXPORT_SELECTED) {
        ports.exportSelected?.(exportFormat);
      } else {
        ports.exportAll?.(exportFormat);
      }
      return result(true);
    }

    return reject(TIMESHEET_BRIDGE_REASON.UNKNOWN_COMMAND);
  }

  return {
    getSnapshot,
    dispatch,
    invalidateSession() {
      projectSessionId = createTimesheetProjectSessionId();
      revision = 0;
      undoBySheet.clear();
      tool = TIMESHEET_INK_TOOL_PEN;
      inkSize = TIMESHEET_INK_SIZE;
      exportFormat = "pdf";
      return getSnapshot();
    },
    noteGeneratedFactsChanged() {
      incrementRevision();
      return getSnapshot();
    },
    getProjectSessionId() {
      return projectSessionId;
    },
    getRevision() {
      return revision;
    },
    getTool() {
      return tool;
    },
    getPenWidth() {
      return timesheetInkWidthFromSize(inkSize);
    },
    getEraserSize() {
      return inkSize;
    },
    getExportFormat() {
      return exportFormat;
    },
    isPreferenceCommand(type) {
      return PREFERENCE_COMMANDS.has(type);
    },
  };
}
