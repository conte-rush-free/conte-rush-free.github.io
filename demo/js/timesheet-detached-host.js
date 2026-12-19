import { createDetachedPendingState } from "./timesheet-detached-pending.js?v=p-integrity-1";
import {
  TIMESHEET_DETACHED_MESSAGE,
  TIMESHEET_DETACHED_WINDOW_NAME,
  buildTimesheetDetachedMessage,
  createDetachedRequestId,
  createDetachedSessionNonce,
  isTimesheetDetachedSameOrigin,
  parseTimesheetDetachedMessage,
  postTimesheetDetachedMessage,
  resolveTimesheetDetachedCommand,
  isTimesheetTransientInkMessage,
  timesheetDetachedChildUrl,
} from "./timesheet-detached-protocol.js?v=p-exp-2";
import { createTimesheetDetachedPrepareController } from "./timesheet-detached-prepare.js?v=p-as-m31";

export function createTimesheetDetachedHost({
  origin = globalThis.location?.origin ?? "",
  childUrl = timesheetDetachedChildUrl(),
  windowName = TIMESHEET_DETACHED_WINDOW_NAME,
  openWindow = (url, name, features) => globalThis.open?.(url, name, features) ?? null,
  addListener = (type, fn) => globalThis.addEventListener?.(type, fn),
  removeListener = (type, fn) => globalThis.removeEventListener?.(type, fn),
  dispatch,
  getSnapshot,
  onConnected,
  onDisconnected,
  onTransientInkChange,
  now = Date.now,
  random = Math.random,
} = {}) {
  let child = null;
  let nonce = "";
  let connected = false;
  let pendingReady = false;
  const pendingState = createDetachedPendingState(onTransientInkChange);
  const prepareController = createTimesheetDetachedPrepareController({
    createRequestId: () => createDetachedRequestId(now, random),
  });

  function clearSession({ notify = true } = {}) {
    const wasLive = Boolean(child || connected || pendingReady);
    child = null;
    nonce = "";
    connected = false;
    pendingReady = false;
    pendingState.close();
    if (notify && wasLive) {
      onDisconnected?.();
    }
  }

  function noteChildClosedIfNeeded() {
    if (child?.closed) {
      clearSession();
      return true;
    }
    return false;
  }

  function postToChild(type, extra = {}) {
    if (!child || child.closed) {
      return false;
    }
    return postTimesheetDetachedMessage(
      child,
      origin,
      buildTimesheetDetachedMessage(type, extra),
    );
  }

  function sendInit() {
    const snapshot = getSnapshot?.() ?? null;
    return postToChild(TIMESHEET_DETACHED_MESSAGE.INIT, {
      detachedSessionNonce: nonce,
      snapshot,
    });
  }

  function handleEvent(event) {
    if (!isTimesheetDetachedSameOrigin(event, origin)) {
      return;
    }
    if (!child || event.source !== child) {
      return;
    }
    const message = parseTimesheetDetachedMessage(event.data);
    if (!message) {
      return;
    }
    if (message.type === TIMESHEET_DETACHED_MESSAGE.CHILD_READY) {
      if (!nonce) {
        nonce = createDetachedSessionNonce(now, random);
      }
      pendingReady = true;
      sendInit();
      if (!connected) {
        connected = true;
        pendingReady = false;
        onConnected?.();
      }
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
    postToChild(TIMESHEET_DETACHED_MESSAGE.RESULT, handled.resultExtra);
  }

  addListener?.("message", handleEvent);

  return {
    handleEvent,
    isConnected() {
      noteChildClosedIfNeeded();
      return connected && Boolean(child) && !child.closed;
    },
    hasChild() {
      noteChildClosedIfNeeded();
      return Boolean(child) && !child.closed;
    },
    hasTransientInk() {
      noteChildClosedIfNeeded();
      return pendingState.hasPending();
    },
    getNonce() {
      return nonce;
    },
    focusExisting() {
      noteChildClosedIfNeeded();
      if (!child || child.closed) {
        return false;
      }
      child.focus?.();
      return true;
    },
    openFromUserClick() {
      noteChildClosedIfNeeded();
      if (child && !child.closed) {
        child.focus?.();
        return connected ? "focused" : "opening";
      }
      const win = openWindow(
        childUrl,
        windowName,
        "popup=yes,width=1100,height=900",
      );
      if (!win) {
        return "blocked";
      }
      child = win;
      nonce = createDetachedSessionNonce(now, random);
      connected = false;
      pendingReady = true;
      return "opening";
    },
    pushSnapshot(snapshot = getSnapshot?.()) {
      noteChildClosedIfNeeded();
      if (!connected || !nonce) {
        return false;
      }
      return postToChild(TIMESHEET_DETACHED_MESSAGE.SNAPSHOT, {
        detachedSessionNonce: nonce,
        snapshot,
      });
    },
    invalidate(reason = "invalidated") {
      noteChildClosedIfNeeded();
      if (child && !child.closed && nonce) {
        postToChild(TIMESHEET_DETACHED_MESSAGE.INVALIDATED, {
          detachedSessionNonce: nonce,
          reason,
          snapshot: getSnapshot?.() ?? null,
        });
        try {
          child.close?.();
        } catch {
          // ignore
        }
      }
      pendingState.reset();
      clearSession();
    },
    async prepareForPersist() {
      noteChildClosedIfNeeded();
      pendingState.assertAvailable();
      const result = await prepareController.prepareForPersist({
        connected: connected && Boolean(child) && !child.closed && Boolean(nonce),
        nonce,
        sendPrepare(extra) {
          if (!child || child.closed) {
            return { ok: false, error: "target_missing" };
          }
          const sent = postToChild(TIMESHEET_DETACHED_MESSAGE.PREPARE, extra);
          if (!sent) {
            noteChildClosedIfNeeded();
            return {
              ok: false,
              error: !child || child.closed ? "target_missing" : "relay_failed",
            };
          }
          return { ok: true };
        },
      });
      pendingState.assertAvailable();
      return result;
    },
    dispose() {
      removeListener?.("message", handleEvent);
      pendingState.reset();
      clearSession({ notify: false });
    },
  };
}
