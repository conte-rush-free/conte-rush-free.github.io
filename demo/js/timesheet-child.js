import { createTimesheetEditor } from "./timesheet-editor.js?v=p-integrity-1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";
import {
  TIMESHEET_DETACHED_MESSAGE,
  TIMESHEET_DETACHED_ORPHAN_MESSAGE,
  buildTimesheetDetachedMessage,
  createDetachedRequestId,
  isTimesheetDetachedSameOrigin,
  parseTimesheetDetachedMessage,
  postTimesheetDetachedMessage,
} from "./timesheet-detached-protocol.js?v=p-exp-2";
import {
  CONFIRM_TIMESHEET_CLOSE_COMMAND,
  TIMESHEET_CHILD_CLOSE_REQUESTED_EVENT,
  TIMESHEET_CHILD_WINDOW_LABEL,
  TIMESHEET_FROM_CHILD_COMMAND,
  TIMESHEET_TO_CHILD_EVENT,
  isTimesheetTauriTransportAvailable,
  listenTimesheetTauriEvent,
  sendTimesheetTauriEnvelope,
} from "./timesheet-detached-tauri.js?v=p-as-m31";
import { finalizeDetachedInkAndWait } from "./timesheet-detached-prepare.js?v=p-as-m31";

export function selectTimesheetChildTransportKind(globalObj = globalThis) {
  if (globalObj?.opener) {
    return "web";
  }
  if (isTimesheetTauriTransportAvailable(globalObj)) {
    return "tauri";
  }
  return "none";
}

function isValidInitMessage(message) {
  if (!message || message.type !== TIMESHEET_DETACHED_MESSAGE.INIT) {
    return false;
  }
  if (!message.detachedSessionNonce) {
    return false;
  }
  return Boolean(message.snapshot) && typeof message.snapshot === "object";
}

export function createTimesheetChildSession({
  window: win = globalThis,
  origin = win.location?.origin ?? "",
  createEditor = createTimesheetEditor,
  now = Date.now,
  random = Math.random,
  checkOpenerMs = 1000,
  readyRetryMs = 1000,
  handshakeTimeoutMs = 8000,
  transportKind = selectTimesheetChildTransportKind(win),
  invoke = win.__TAURI_INTERNALS__?.invoke,
  transformCallback = win.__TAURI_INTERNALS__?.transformCallback,
  listenEvent = listenTimesheetTauriEvent,
  sendEnvelope = sendTimesheetTauriEnvelope,
} = {}) {
  const opener = win.opener ?? null;
  const localTransport = transportKind === "tauri";
  const webTransport = transportKind === "web" && Boolean(opener);
  let nonce = "";
  let initialized = false;
  let orphaned = false;
  let editor = null;
  const pending = new Set();
  let openerTimer = 0;
  let readyTimer = 0;
  let handshakeTimer = 0;
  const pendingResults = new Map();
  const pendingWaiters = new Map();
  let childCloseInFlight = null;
  let pendingSequence = 0;
  let lastPendingSent = null;

  function setStatus(text) {
    const status = win.document?.querySelector?.("#timesheet-detached-status");
    if (status) {
      status.textContent = text;
    }
  }

  function applyAuthoritative(snapshot, { resetTransient = false } = {}) {
    if (!editor || !snapshot) {
      return;
    }
    editor.applySnapshot(snapshot, { resetTransient });
  }

  function clearTimers() {
    if (openerTimer && win.clearInterval) {
      win.clearInterval(openerTimer);
      openerTimer = 0;
    }
    if (readyTimer && win.clearInterval) {
      win.clearInterval(readyTimer);
      readyTimer = 0;
    }
    if (handshakeTimer && win.clearTimeout) {
      win.clearTimeout(handshakeTimer);
      handshakeTimer = 0;
    }
  }

  function enterOrphan() {
    if (orphaned) {
      return;
    }
    orphaned = true;
    initialized = false;
    pending.clear();
    pendingResults.clear();
    for (const waiter of pendingWaiters.values()) {
      waiter.resolve?.({ ok: false, reason: "orphaned" });
    }
    pendingWaiters.clear();
    if (openerTimer && win.clearInterval) {
      win.clearInterval(openerTimer);
      openerTimer = 0;
    }
    if (handshakeTimer && win.clearTimeout) {
      win.clearTimeout(handshakeTimer);
      handshakeTimer = 0;
    }
    if (!localTransport) {
      if (readyTimer && win.clearInterval) {
        win.clearInterval(readyTimer);
        readyTimer = 0;
      }
    }
    applyAuthoritative(
      {
        ...(editor?.getSnapshot?.() ?? {}),
        readOnly: true,
        message: TIMESHEET_DETACHED_ORPHAN_MESSAGE,
        stale: false,
        exportState: {
          ...(editor?.getSnapshot?.().exportState ?? {}),
          selectedDisabled: true,
          allDisabled: true,
          formatDisabled: true,
          busy: false,
        },
      },
      { resetTransient: true },
    );
    setStatus(TIMESHEET_DETACHED_ORPHAN_MESSAGE);
  }

  function postToOpener(type, extra = {}) {
    if (!opener || orphaned) {
      return false;
    }
    return postTimesheetDetachedMessage(
      opener,
      origin,
      buildTimesheetDetachedMessage(type, extra),
    );
  }

  function postReady() {
    if (initialized) {
      return;
    }
    const message = buildTimesheetDetachedMessage(
      TIMESHEET_DETACHED_MESSAGE.CHILD_READY,
    );
    if (webTransport) {
      postToOpener(TIMESHEET_DETACHED_MESSAGE.CHILD_READY);
      return;
    }
    if (localTransport) {
      void sendEnvelope(TIMESHEET_FROM_CHILD_COMMAND, message, { invoke });
    }
  }

  function sendCommand(type, extra = {}) {
    if (orphaned || !initialized || !nonce) {
      return null;
    }
    const requestId = createDetachedRequestId(now, random);
    pending.add(requestId);
    postTransientInk();
    const payload = {
      detachedSessionNonce: nonce,
      requestId,
      command: {
        type,
        ...extra,
      },
    };
    if (webTransport) {
      const sent = postToOpener(TIMESHEET_DETACHED_MESSAGE.COMMAND, payload);
      if (!sent) {
        pending.delete(requestId);
        notePendingResult(requestId, { ok: false, reason: "relay_failed" });
        enterOrphan();
        return null;
      }
      return requestId;
    }
    if (localTransport) {
      void Promise.resolve(
        sendEnvelope(
          TIMESHEET_FROM_CHILD_COMMAND,
          buildTimesheetDetachedMessage(TIMESHEET_DETACHED_MESSAGE.COMMAND, payload),
          { invoke },
        ),
      )
        .then((result) => {
          if (!result?.ok) {
            pending.delete(requestId);
            notePendingResult(requestId, { ok: false, reason: result?.error || "relay_failed" });
            enterOrphan();
          }
        })
        .catch(() => {
          pending.delete(requestId);
          notePendingResult(requestId, { ok: false, reason: "relay_failed" });
          enterOrphan();
        });
      return requestId;
    }
    pending.delete(requestId);
    notePendingResult(requestId, { ok: false, reason: "no_transport" });
    return null;
  }

  function notePendingResult(requestId, payload) {
    if (!requestId) {
      return;
    }
    pendingResults.set(requestId, payload);
    const waiter = pendingWaiters.get(requestId);
    if (waiter) {
      pendingWaiters.delete(requestId);
      waiter.resolve(payload);
    }
  }

  function waitForPending(ids) {
    const schedule = win.setTimeout?.bind(win) ?? globalThis.setTimeout?.bind(globalThis);
    const cancel = win.clearTimeout?.bind(win) ?? globalThis.clearTimeout?.bind(globalThis);
    return Promise.all(
      (ids ?? []).map((id) => {
        if (pendingResults.has(id)) {
          return pendingResults.get(id);
        }
        if (!pending.has(id)) {
          return { ok: true, skipped: true };
        }
        return new Promise((resolve, reject) => {
          const timer =
            typeof schedule === "function"
              ? schedule(() => {
                  pendingWaiters.delete(id);
                  const error = new Error("detached-timesheet-prepare-timeout");
                  error.name = "DetachedTimesheetPrepareError";
                  error.reason = "timeout";
                  reject(error);
                }, handshakeTimeoutMs || 8000)
              : 0;
          pendingWaiters.set(id, {
            resolve(payload) {
              if (timer && typeof cancel === "function") {
                cancel(timer);
              }
              resolve(payload);
            },
          });
        });
      }),
    );
  }

  function sendPrepared(extra = {}) {
    if (!nonce) {
      return false;
    }
    const payload = {
      detachedSessionNonce: nonce,
      ...extra,
    };
    if (webTransport) {
      return postToOpener(TIMESHEET_DETACHED_MESSAGE.PREPARED, payload);
    }
    if (localTransport) {
      void sendEnvelope(
        TIMESHEET_FROM_CHILD_COMMAND,
        buildTimesheetDetachedMessage(TIMESHEET_DETACHED_MESSAGE.PREPARED, payload),
        { invoke },
      );
      return true;
    }
    return false;
  }

  function postTransientInk() {
    if (!nonce || orphaned) {
      return false;
    }
    const active = Boolean(editor?.session?.hasInProgressInk?.() || pending.size);
    if (active === lastPendingSent) return true;
    lastPendingSent = active;
    const payload = {
      detachedSessionNonce: nonce,
      projectSessionId: editor?.getSnapshot?.()?.projectSessionId ?? "",
      sequence: ++pendingSequence,
      active,
    };
    if (webTransport) {
      return postToOpener(TIMESHEET_DETACHED_MESSAGE.TRANSIENT_INK, payload);
    }
    if (localTransport) {
      void sendEnvelope(
        TIMESHEET_FROM_CHILD_COMMAND,
        buildTimesheetDetachedMessage(
          TIMESHEET_DETACHED_MESSAGE.TRANSIENT_INK,
          payload,
        ),
        { invoke },
      );
      return true;
    }
    return false;
  }

  async function prepareVisibleInkForPersist() {
    return finalizeDetachedInkAndWait({
      finishInProgress: () => editor?.session?.finishInProgress?.(),
      listPendingIds: () => [...pending],
      waitForPending,
    });
  }

  async function respondToPrepare(message) {
    if (!message?.requestId) {
      return;
    }
    if (!initialized || orphaned || !nonce || message.detachedSessionNonce !== nonce) {
      sendPrepared({
        requestId: message.requestId,
        ok: false,
        reason: "not_ready",
      });
      return;
    }
    try {
      const outcome = await prepareVisibleInkForPersist();
      sendPrepared({
        requestId: message.requestId,
        ok: outcome.ok !== false,
        reason: outcome.reason ?? null,
      });
    } catch {
      sendPrepared({
        requestId: message.requestId,
        ok: false,
        reason: "prepare_failed",
      });
    }
  }

  async function confirmChildClose() {
    if (typeof invoke === "function") {
      try {
        await invoke(CONFIRM_TIMESHEET_CLOSE_COMMAND);
        return true;
      } catch {
        // Fall through to window.close for tests / missing command.
      }
    }
    try {
      win.close?.();
    } catch {
      // ignore
    }
    return false;
  }

  async function handleChildCloseRequested() {
    if (childCloseInFlight) {
      return childCloseInFlight;
    }
    childCloseInFlight = (async () => {
      const outcome = orphaned ? { ok: true } : await prepareVisibleInkForPersist();
      if (!outcome.ok) {
        setStatus("手書きを保存できませんでした。ウィンドウは開いたままです。");
        return { ok: false, reason: outcome.reason ?? "prepare_failed" };
      }
      await confirmChildClose();
      return { ok: true };
    })().finally(() => {
      childCloseInFlight = null;
    });
    return childCloseInFlight;
  }

  function commandFromEnvelope(type, extra = {}, envelope = {}) {
    return sendCommand(type, {
      projectSessionId: envelope.projectSessionId,
      expectedRevision: envelope.expectedRevision,
      cutId: envelope.cutId,
      sheetIndex: envelope.sheetIndex,
      ...extra,
    });
  }

  function acceptInit(message) {
    if (!isValidInitMessage(message)) {
      return false;
    }
    if (nonce !== String(message.detachedSessionNonce)) lastPendingSent = null;
    nonce = String(message.detachedSessionNonce);
    initialized = true;
    orphaned = false;
    clearTimers();
    applyAuthoritative(message.snapshot, { resetTransient: true });
    setStatus("本体に接続中");
    return true;
  }

  function handleProtocolMessage(message) {
    if (!message) {
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.INIT) {
      acceptInit(message);
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.PREPARE) {
      void respondToPrepare(message);
      return;
    }
    if (!initialized || !nonce || message.detachedSessionNonce !== nonce) {
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.INVALIDATED) {
      enterOrphan();
      if (localTransport) {
        try {
          win.close?.();
        } catch {
          // Native close is also owned by main.
        }
      }
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.SNAPSHOT) {
      applyAuthoritative(message.snapshot);
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.RESULT) {
      if (!message.requestId || !pending.has(message.requestId)) {
        return;
      }
      pending.delete(message.requestId);
      notePendingResult(message.requestId, {
        ok: Boolean(message.ok),
        reason: message.reason ?? null,
      });
      const resetTransient =
        !message.ok &&
        (message.reason === "stale_revision" || message.reason === "stale_session");
      applyAuthoritative(message.snapshot, { resetTransient });
      postTransientInk();
    }
  }

  function handleEvent(event) {
    if (orphaned && !localTransport) {
      return;
    }
    if (!isTimesheetDetachedSameOrigin(event, origin)) {
      return;
    }
    if (event.source !== opener) {
      return;
    }
    handleProtocolMessage(parseTimesheetDetachedMessage(event.data));
  }

  const elements = {
    paperCanvas: win.document?.querySelector?.("#timesheet-sheet-paper"),
    inkCanvas: win.document?.querySelector?.("#timesheet-handwriting-canvas"),
    surface: win.document?.querySelector?.("[data-timesheet-sheet-surface]"),
    cutPrevButton: win.document?.querySelector?.("#timesheet-cut-prev"),
    cutNextButton: win.document?.querySelector?.("#timesheet-cut-next"),
    cutSelectEl: win.document?.querySelector?.("#timesheet-cut-select"),
    cutStatusEl: win.document?.querySelector?.("#timesheet-cut-status"),
    sheetPrevButton: win.document?.querySelector?.("#timesheet-sheet-prev"),
    sheetNextButton: win.document?.querySelector?.("#timesheet-sheet-next"),
    sheetInfoEl: win.document?.querySelector?.("#timesheet-sheet-page"),
    messageEl: win.document?.querySelector?.("#timesheet-sheet-message"),
    staleEl: win.document?.querySelector?.("#timesheet-sheet-stale"),
    confirmButton: win.document?.querySelector?.("#timesheet-ink-confirm"),
    exportFormatEl: win.document?.querySelector?.("#timesheet-export-format"),
    cutExportButton: win.document?.querySelector?.("#timesheet-cut-export"),
    allExportButton: win.document?.querySelector?.("#timesheet-all-export"),
    penButton: win.document?.querySelector?.("#timesheet-ink-pen"),
    eraserButton: win.document?.querySelector?.("#timesheet-ink-eraser"),
    undoButton: win.document?.querySelector?.("#timesheet-ink-undo"),
    redoButton: win.document?.querySelector?.("#timesheet-ink-redo"),
    clearButton: win.document?.querySelector?.("#timesheet-ink-clear"),
    fitButton: win.document?.querySelector?.("#timesheet-ink-fit"),
    zoomLabel: win.document?.querySelector?.("#timesheet-ink-zoom"),
    zoomOutButton: win.document?.querySelector?.("#timesheet-ink-zoom-out"),
    zoomInButton: win.document?.querySelector?.("#timesheet-ink-zoom-in"),
    cellNumbersButton: win.document?.querySelector?.("#timesheet-cell-numbers"),
    widthThinButton: win.document?.querySelector?.("#timesheet-ink-width-thin"),
    widthMediumButton: win.document?.querySelector?.("#timesheet-ink-width-medium"),
    widthThickButton: win.document?.querySelector?.("#timesheet-ink-width-thick"),
    widthGroup: win.document?.querySelector?.("[data-timesheet-ink-width]"),
    eraserSizeGroup: win.document?.querySelector?.("[data-timesheet-ink-eraser-size]"),
    eraserSmallButton: win.document?.querySelector?.("#timesheet-ink-eraser-small"),
    eraserLargeButton: win.document?.querySelector?.("#timesheet-ink-eraser-large"),
    paperColorInput: win.document?.querySelector?.("#timesheet-paper-color"),
    paperRedInput: win.document?.querySelector?.("#timesheet-paper-r"),
    paperGreenInput: win.document?.querySelector?.("#timesheet-paper-g"),
    paperBlueInput: win.document?.querySelector?.("#timesheet-paper-b"),
    paperAddButton: win.document?.querySelector?.("#timesheet-paper-add"),
    paperRemoveButton: win.document?.querySelector?.("#timesheet-paper-remove"),
    paperResetButton: win.document?.querySelector?.("#timesheet-paper-reset"),
    paperPaletteEl: win.document?.querySelector?.("#timesheet-paper-palette"),
  };

  editor = createEditor({
    elements,
    actions: {
      onSelectCut(cutId, envelope = {}) {
        commandFromEnvelope("selectCut", { cutId }, envelope);
      },
      onSelectSheet(sheetIndex, envelope = {}) {
        commandFromEnvelope(
          "selectSheet",
          { sheetIndex },
          envelope,
        );
      },
      onStrokeComplete(stroke, envelope = {}) {
        commandFromEnvelope(
          "strokeComplete",
          { stroke },
          envelope,
        );
      },
      onErase(envelope = {}) {
        commandFromEnvelope("erase", envelope, envelope);
      },
      onUndo(envelope = {}) {
        commandFromEnvelope("undo", {}, envelope);
      },
      onRedo(envelope = {}) {
        commandFromEnvelope("redo", {}, envelope);
      },
      onClear(envelope = {}) {
        commandFromEnvelope("clear", {}, envelope);
      },
      onConfirmStale(envelope = {}) {
        commandFromEnvelope("confirmStale", {}, envelope);
      },
      onSetTool(tool, envelope = {}) {
        commandFromEnvelope("setTool", { tool }, envelope);
      },
      onSetPenWidth(penWidth, envelope = {}) {
        commandFromEnvelope(
          "setPenWidth",
          { penWidth },
          envelope,
        );
      },
      onSetEraserSize(eraserSize, envelope = {}) {
        commandFromEnvelope(
          "setEraserSize",
          { eraserSize },
          envelope,
        );
      },
      onSetExportFormat(format, envelope = {}) {
        commandFromEnvelope(
          "setExportFormat",
          { format },
          envelope,
        );
      },
      onSetShowCellNumbers(showCellNumbers, envelope = {}) {
        commandFromEnvelope(
          "setShowCellNumbers",
          { showCellNumbers },
          envelope,
        );
      },
      onExportSelected(format, envelope = {}) {
        commandFromEnvelope(
          "exportSelected",
          { format },
          envelope,
        );
      },
      onExportAll(format, envelope = {}) {
        commandFromEnvelope(
          "exportAll",
          { format },
          envelope,
        );
      },
      onTransientInk(active) {
        postTransientInk(active);
      },
    },
  });

  if (localTransport) {
    applyAuthoritative(
      {
        readOnly: true,
        exportState: {
          selectedDisabled: true,
          allDisabled: true,
          formatDisabled: true,
        },
      },
      { resetTransient: true },
    );
    void listenEvent(
      TIMESHEET_TO_CHILD_EVENT,
      (payload) => {
        handleProtocolMessage(parseTimesheetDetachedMessage(payload));
      },
      {
        invoke,
        transformCallback,
        target: { kind: "AnyLabel", label: TIMESHEET_CHILD_WINDOW_LABEL },
      },
    );
    void listenEvent(
      TIMESHEET_CHILD_CLOSE_REQUESTED_EVENT,
      () => {
        void handleChildCloseRequested();
      },
      {
        invoke,
        transformCallback,
        target: { kind: "AnyLabel", label: TIMESHEET_CHILD_WINDOW_LABEL },
      },
    );
  }

  win.addEventListener?.("message", handleEvent);
  win.addEventListener?.("pagehide", () => {
    if (initialized && nonce) {
      editor?.session?.finishInProgress?.();
      const closing = buildTimesheetDetachedMessage(
        TIMESHEET_DETACHED_MESSAGE.CHILD_CLOSING,
        { detachedSessionNonce: nonce, pending: Boolean(editor?.session?.hasInProgressInk?.() || pending.size), pendingRequestIds: [...pending] },
      );
      if (webTransport) {
        postToOpener(TIMESHEET_DETACHED_MESSAGE.CHILD_CLOSING, {
          detachedSessionNonce: nonce,
          pending: Boolean(editor?.session?.hasInProgressInk?.() || pending.size),
          pendingRequestIds: [...pending],
        });
      } else if (localTransport) {
        void sendEnvelope(TIMESHEET_FROM_CHILD_COMMAND, closing, { invoke });
      }
    }
  });

  if (webTransport) {
    postReady();
    if (checkOpenerMs > 0 && win.setInterval) {
      openerTimer = win.setInterval(() => {
        if (!win.opener || win.opener.closed) {
          enterOrphan();
        }
      }, checkOpenerMs);
    }
  } else if (localTransport) {
    postReady();
    if (readyRetryMs > 0 && win.setInterval) {
      readyTimer = win.setInterval(() => {
        if (!initialized) {
          postReady();
        }
      }, readyRetryMs);
    }
    if (handshakeTimeoutMs > 0 && win.setTimeout) {
      handshakeTimer = win.setTimeout(() => {
        if (!initialized) {
          enterOrphan();
        }
      }, handshakeTimeoutMs);
    }
  } else {
    enterOrphan();
  }

  return {
    editor,
    handleEvent,
    handleProtocolMessage,
    sendCommand,
    prepareVisibleInkForPersist,
    handleChildCloseRequested,
    isInitialized() {
      return initialized && !orphaned;
    },
    isOrphaned() {
      return orphaned;
    },
    getNonce() {
      return nonce;
    },
    enterOrphan,
    transportKind,
  };
}

export function bootTimesheetChild(options) {
  return createTimesheetChildSession(options);
}
