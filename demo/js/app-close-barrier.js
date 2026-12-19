export const APP_CLOSE_REQUESTED_EVENT = "conte-rush/app/close-requested";
export const CONFIRM_APP_CLOSE_COMMAND = "confirm_app_close";

export function needsCloseFlush(snapshot) {
  if (!snapshot) {
    return false;
  }
  const dirtyRevision = Number(snapshot.dirtyRevision) || 0;
  const savedRevision = Number(snapshot.savedRevision) || 0;
  return Boolean(
    snapshot.pending || snapshot.writing || dirtyRevision > savedRevision ||
    snapshot.hasUncommittedVisibleProduction || snapshot.lastError,
  );
}

export function shouldContinueSessionTeardown(flushResult) {
  return !flushResult || flushResult.ok !== false;
}

export function createAppCloseBarrier({
  canFlush = () => true,
  getSnapshot,
  flushOrThrow,
  confirmClose,
  onFailure,
} = {}) {
  let closed = false;
  let inFlight = null;
  let flushCalls = 0;
  let confirmCalls = 0;

  function shouldFlushNow() {
    if (typeof canFlush === "function" && !canFlush()) {
      return false;
    }
    if (typeof getSnapshot === "function") {
      return needsCloseFlush(getSnapshot());
    }
    return true;
  }

  async function runClose() {
    if (closed) {
      return { ok: true, alreadyClosed: true };
    }
    if (shouldFlushNow()) {
      if (typeof flushOrThrow !== "function") {
        throw new Error("作業の保存に失敗したため続行できません。");
      }
      flushCalls += 1;
      await flushOrThrow();
    }
    if (typeof confirmClose === "function") {
      confirmCalls += 1;
      await confirmClose();
    }
    closed = true;
    return { ok: true, closed: true };
  }

  function handleCloseRequested() {
    if (closed) {
      return Promise.resolve({ ok: true, alreadyClosed: true });
    }
    if (inFlight) {
      return inFlight;
    }
    inFlight = runClose()
      .catch((error) => {
        onFailure?.(error);
        return { ok: false, error };
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  return {
    handleCloseRequested,
    getDebugState() {
      return {
        closed,
        flushCalls,
        confirmCalls,
        inFlight: Boolean(inFlight),
      };
    },
  };
}

export function bindLocalAppCloseListener({
  listen,
  handleCloseRequested,
} = {}) {
  if (typeof listen !== "function" || typeof handleCloseRequested !== "function") {
    return () => {};
  }
  let unlisten = () => {};
  void Promise.resolve(
    listen(APP_CLOSE_REQUESTED_EVENT, () => {
      void handleCloseRequested();
    }),
  ).then((fn) => {
    if (typeof fn === "function") {
      unlisten = fn;
    }
  });
  return () => unlisten();
}
