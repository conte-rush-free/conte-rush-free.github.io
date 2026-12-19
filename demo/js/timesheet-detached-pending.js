import { DetachedTimesheetPrepareError } from "./timesheet-detached-prepare.js?v=p-as-m31";

// Status knowledge, not a second ink model. ACK/RESULT still owns incorporation.
export function createDetachedPendingState(onChange) {
  let active = false;
  let lost = false;
  let sequence = -1;
  const incorporated = new Set();
  function update(next) {
    if (active === next) return;
    active = next;
    onChange?.();
  }
  return {
    hasPending: () => active || lost,
    receive(message, nonce, projectSessionId = "") {
      if (!nonce || message.detachedSessionNonce !== nonce ||
          (message.projectSessionId ?? "") !== projectSessionId ||
          !Number.isSafeInteger(message.sequence) || message.sequence <= sequence) return;
      sequence = message.sequence;
      update(Boolean(message.active));
      if (!message.active) incorporated.clear();
    },
    incorporated(requestId, ok) {
      if (ok) incorporated.add(requestId);
    },
    closing(message) {
      const ids = message.pendingRequestIds;
      const knownCommitted = Array.isArray(ids) && ids.length > 0 && ids.every((id) => incorporated.has(id));
      if (message.pending === false || knownCommitted) update(false);
      this.close(Boolean(message.pending) && !knownCommitted);
    },
    close(pendingAtClose = false) {
      const wasPending = active || lost || pendingAtClose;
      lost = wasPending;
      sequence = -1;
      update(wasPending);
    },
    assertAvailable() {
      if (lost) throw new DetachedTimesheetPrepareError("child-closed-pending");
    },
    reset() {
      lost = false;
      sequence = -1;
      incorporated.clear();
      update(false);
    },
  };
}
