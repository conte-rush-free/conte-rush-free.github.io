import { createDetachedPendingState } from "./timesheet-detached-pending.js?v=p-integrity-1";
import {
  TIMESHEET_DETACHED_MESSAGE,
  buildTimesheetDetachedMessage,
  createDetachedRequestId,
  createDetachedSessionNonce,
  parseTimesheetDetachedMessage,
  resolveTimesheetDetachedCommand,
  isTimesheetTransientInkMessage,
} from "./timesheet-detached-protocol.js?v=p-exp-2";
import {
  closeLocalTimesheetWindow,
  focusLocalTimesheetWindow,
  openLocalTimesheetWindow,
} from "./timesheet-detached-local.js?v=p-as-m31";
import {
  TIMESHEET_CHILD_WINDOW_LABEL,
  TIMESHEET_FROM_CHILD_EVENT,
  TIMESHEET_MAIN_WINDOW_LABEL,
  TIMESHEET_TO_CHILD_COMMAND,
  TIMESHEET_WINDOW_CLOSED_EVENT,
  listenTimesheetTauriEvent,
  sendTimesheetTauriEnvelope,
} from "./timesheet-detached-tauri.js?v=p-as-m31";
import { createTimesheetDetachedPrepareController } from "./timesheet-detached-prepare.js?v=p-as-m31";

export const TIMESHEET_DETACHED_LIFECYCLE = {
  ATTACHED: "attached",
  OPENING: "opening",
  DETACHED_CONNECTED: "detached_connected",
};

export function createTimesheetDetachedTauriHost({
  invoke = globalThis.__TAURI_INTERNALS__?.invoke,
  listen = listenTimesheetTauriEvent,
  sendEnvelope = sendTimesheetTauriEnvelope,
  openWindow = openLocalTimesheetWindow,
  focusWindow = focusLocalTimesheetWindow,
  closeWindow = closeLocalTimesheetWindow,
  dispatch,
  getSnapshot,
  onConnected,
  onDisconnected,
  onTransientInkChange,
  now = Date.now,
  random = Math.random,
} = {}) {
  let nonce = "";
  let connected = false;
  let pendingReady = false;
  let disposed = false;
  const pendingState = createDetachedPendingState(onTransientInkChange);
  const unlistens = [];
  const prepareController = createTimesheetDetachedPrepareController({
    createRequestId: () => createDetachedRequestId(now, random),
  });

  function clearSession({ notify = true } = {}) {
    const wasLive = connected || pendingReady || Boolean(nonce);
    nonce = "";
    connected = false;
    pendingReady = false;
    pendingState.close();
    if (notify && wasLive) {
      onDisconnected?.();
    }
  }

  function sendToChild(type, extra = {}) {
    return Promise.resolve(
      sendEnvelope(
        TIMESHEET_TO_CHILD_COMMAND,
        buildTimesheetDetachedMessage(type, extra),
        { invoke },
      ),
    ).then((result) => {
      if (result?.ok) {
        return true;
      }
      if (result?.error === "target_missing") {
        clearSession();
      }
      return false;
    });
  }

  function sendInit() {
    const snapshot = getSnapshot?.() ?? null;
    return sendToChild(TIMESHEET_DETACHED_MESSAGE.INIT, {
      detachedSessionNonce: nonce,
      projectSessionId: snapshot?.projectSessionId ?? "",
      snapshot,
    });
  }

  function handleWindowClosed(payload) {
    if (disposed) {
      return;
    }
    if (
      payload &&
      typeof payload === "object" &&
      payload.label &&
      payload.label !== TIMESHEET_CHILD_WINDOW_LABEL
    ) {
      return;
    }
    clearSession();
  }

  function handleEnvelope(data) {
    if (disposed) {
      return;
    }
    const message = parseTimesheetDetachedMessage(data);
    if (!message) {
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.CHILD_READY) {
      nonce = createDetachedSessionNonce(now, random);
      pendingReady = true;
      connected = false;
      void sendInit().then((sent) => {
        if (!sent || disposed) {
          return;
        }
        connected = true;
        pendingReady = false;
        onConnected?.();
      });
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.CHILD_CLOSING) {
      if (!nonce || message.detachedSessionNonce === nonce) {
        pendingState.closing(message);
        clearSession();
      }
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.PREPARED) {
      prepareController.handlePrepared(message, nonce);
      return;
    }
    if (isTimesheetTransientInkMessage(message, nonce)) {
      pendingState.receive(message, nonce, getSnapshot?.()?.projectSessionId ?? "");
      return;
    }
    const handled = resolveTimesheetDetachedCommand(message, {
      connected,
      nonce,
      dispatch,
      getSnapshot,
    });
    if (handled.ignore) {
      return;
    }
    pendingState.incorporated(message.requestId, handled.resultExtra.ok);
    void sendToChild(TIMESHEET_DETACHED_MESSAGE.RESULT, handled.resultExtra);
  }

  function bindListener(event, handler) {
    try {
      void Promise.resolve(
        listen(event, handler, {
          invoke,
          target: { kind: "AnyLabel", label: TIMESHEET_MAIN_WINDOW_LABEL },
        }),
      )
        .then((off) => {
          if (typeof off === "function") {
            unlistens.push(off);
          }
        })
        .catch(() => {});
    } catch {
      // Listener setup must not block D1 window creation.
    }
  }

  bindListener(TIMESHEET_FROM_CHILD_EVENT, handleEnvelope);
  bindListener(TIMESHEET_WINDOW_CLOSED_EVENT, handleWindowClosed);

  return {
    handleEnvelope,
    handleWindowClosed,
    lifecycleState() {
      if (connected && nonce) {
        return TIMESHEET_DETACHED_LIFECYCLE.DETACHED_CONNECTED;
      }
      if (pendingReady) {
        return TIMESHEET_DETACHED_LIFECYCLE.OPENING;
      }
      return TIMESHEET_DETACHED_LIFECYCLE.ATTACHED;
    },
    isConnected() {
      return connected && Boolean(nonce);
    },
    hasChild() {
      return pendingReady || connected;
    },
    hasTransientInk() {
      return pendingState.hasPending();
    },
    getNonce() {
      return nonce;
    },
    focusExisting() {
      if (!connected) {
        return false;
      }
      void Promise.resolve(focusWindow({ invoke })).then((result) => {
        if (!result?.ok) {
          clearSession();
        }
      });
      return true;
    },
    async openFromUserClick() {
      if (connected) {
        const result = await openWindow({ invoke });
        return result?.ok ? "focused" : "failed";
      }
      const result = await openWindow({ invoke });
      if (!result?.ok) {
        return "failed";
      }
      pendingReady = true;
      return "opening";
    },
    pushSnapshot(snapshot = getSnapshot?.()) {
      if (!connected || !nonce) {
        return Promise.resolve(false);
      }
      return sendToChild(TIMESHEET_DETACHED_MESSAGE.SNAPSHOT, {
        detachedSessionNonce: nonce,
        snapshot,
      });
    },
    invalidate(reason = "invalidated") {
      if (nonce) {
        void sendToChild(TIMESHEET_DETACHED_MESSAGE.INVALIDATED, {
          detachedSessionNonce: nonce,
          reason,
          snapshot: getSnapshot?.() ?? null,
        });
      }
      void Promise.resolve(closeWindow({ invoke })).catch(() => {});
      pendingState.reset();
      clearSession();
    },
    async prepareForPersist() {
      pendingState.assertAvailable();
      const result = await prepareController.prepareForPersist({
        connected: connected && Boolean(nonce),
        nonce,
        async sendPrepare(extra) {
          const result = await sendEnvelope(
            TIMESHEET_TO_CHILD_COMMAND,
            buildTimesheetDetachedMessage(TIMESHEET_DETACHED_MESSAGE.PREPARE, extra),
            { invoke },
          );
          if (result?.error === "target_missing") {
            clearSession();
          }
          return result && typeof result === "object"
            ? result
            : { ok: false, error: "relay_failed" };
        },
      });
      pendingState.assertAvailable();
      return result;
    },
    dispose() {
      disposed = true;
      for (const off of unlistens) {
        try {
          off?.();
        } catch {
          // ignore
        }
      }
      unlistens.length = 0;
      pendingState.reset();
      clearSession({ notify: false });
    },
  };
}
