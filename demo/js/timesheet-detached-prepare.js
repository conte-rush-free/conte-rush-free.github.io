export const TIMESHEET_DETACHED_PREPARE_TIMEOUT_MS = 8000;

export class DetachedTimesheetPrepareError extends Error {
  constructor(reason = "failed", message = "detached-timesheet-prepare-failed") {
    super(message);
    this.name = "DetachedTimesheetPrepareError";
    this.reason = reason;
  }
}

export function createTimesheetDetachedPrepareController({
  timeoutMs = TIMESHEET_DETACHED_PREPARE_TIMEOUT_MS,
  createRequestId,
  setTimeoutFn = globalThis.setTimeout?.bind(globalThis),
  clearTimeoutFn = globalThis.clearTimeout?.bind(globalThis),
} = {}) {
  let inFlight = null;
  const waiters = new Map();

  function fail(reason) {
    return new DetachedTimesheetPrepareError(reason);
  }

  function settle(requestId, payload) {
    const waiter = waiters.get(requestId);
    if (!waiter) {
      return false;
    }
    waiters.delete(requestId);
    if (waiter.timer && typeof clearTimeoutFn === "function") {
      clearTimeoutFn(waiter.timer);
    }
    waiter.resolve(payload);
    return true;
  }

  function cancel(requestId, error) {
    const waiter = waiters.get(requestId);
    if (!waiter) {
      return false;
    }
    waiters.delete(requestId);
    if (waiter.timer && typeof clearTimeoutFn === "function") {
      clearTimeoutFn(waiter.timer);
    }
    waiter.reject(error);
    return true;
  }

  function waitForAck(requestId) {
    return new Promise((resolve, reject) => {
      const timer =
        typeof setTimeoutFn === "function"
          ? setTimeoutFn(() => {
              waiters.delete(requestId);
              reject(fail("timeout"));
            }, timeoutMs)
          : 0;
      waiters.set(requestId, { resolve, reject, timer });
    });
  }

  function handlePrepared(message, nonce) {
    if (!message || message.requestId == null) {
      return false;
    }
    if (nonce && message.detachedSessionNonce !== nonce) {
      return false;
    }
    return settle(message.requestId, message);
  }

  async function prepareForPersist({
    connected,
    nonce,
    sendPrepare,
  } = {}) {
    if (inFlight) {
      return inFlight;
    }
    inFlight = (async () => {
      if (!connected || !nonce) {
        return { ok: true, skipped: true };
      }
      const requestId = createRequestId();
      const ackPromise = waitForAck(requestId);
      let sent;
      try {
        sent = await sendPrepare({
          detachedSessionNonce: nonce,
          requestId,
        });
      } catch {
        settle(requestId, { requestId, ok: false, reason: "relay_failed" });
        throw fail("relay_failed");
      }
      if (!sent?.ok) {
        const errorCode = sent?.error || "relay_failed";
        if (errorCode === "target_missing") {
          settle(requestId, { requestId, ok: true, skipped: true });
          return { ok: true, skipped: true };
        }
        settle(requestId, { requestId, ok: false, reason: errorCode });
        throw fail(errorCode);
      }
      const ack = await ackPromise;
      if (!ack || ack.ok === false) {
        throw fail(ack?.reason || "prepare_failed");
      }
      return { ok: true, skipped: Boolean(ack.skipped), requestId };
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    prepareForPersist,
    handlePrepared,
    getDebugState() {
      return {
        inFlight: Boolean(inFlight),
        waiterCount: waiters.size,
      };
    },
  };
}

export async function finalizeDetachedInkAndWait({
  finishInProgress,
  listPendingIds,
  waitForPending,
} = {}) {
  finishInProgress?.();
  const ids = typeof listPendingIds === "function" ? listPendingIds() : [];
  if (!ids.length) {
    return { ok: true, finalized: false };
  }
  if (typeof waitForPending !== "function") {
    return { ok: false, reason: "propagation_failed" };
  }
  const results = await waitForPending(ids);
  const failed = (results ?? []).find((result) => result && result.ok === false);
  if (failed) {
    return { ok: false, reason: failed.reason || "propagation_failed" };
  }
  return { ok: true, finalized: true };
}
