/**
 * Persistent Auto-acquire one-shot state.
 * Only durable outcomes are serialized: absent = not started, completed = finished.
 * RUNNING and FAILED are RAM-only and must never appear in a project snapshot.
 */

import { serializeProvisionalFrames } from "./provisional-frames.js";

export const AUTO_ACQUIRE_STATUS_NOT_STARTED = "not_started";
export const AUTO_ACQUIRE_STATUS_COMPLETED = "completed";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function readAutoAcquireStatus(state) {
  if (!isPlainObject(state) || state.autoAcquire == null) {
    return AUTO_ACQUIRE_STATUS_NOT_STARTED;
  }
  return state.autoAcquire.status === AUTO_ACQUIRE_STATUS_COMPLETED
    ? AUTO_ACQUIRE_STATUS_COMPLETED
    : AUTO_ACQUIRE_STATUS_NOT_STARTED;
}

export function isAutoAcquireCompleted(state) {
  return readAutoAcquireStatus(state) === AUTO_ACQUIRE_STATUS_COMPLETED;
}

export function serializeAutoAcquire(value) {
  if (value == null) {
    return undefined;
  }
  const status =
    typeof value === "string" ? value : isPlainObject(value) ? value.status : null;
  if (status !== AUTO_ACQUIRE_STATUS_COMPLETED) {
    return undefined;
  }
  return { status: AUTO_ACQUIRE_STATUS_COMPLETED };
}

export function validateAutoAcquireField(value) {
  if (value == null) {
    return { ok: true, autoAcquire: undefined };
  }
  if (!isPlainObject(value) || value.status !== AUTO_ACQUIRE_STATUS_COMPLETED) {
    return { ok: false, message: "自動取得の状態が不正です。" };
  }
  return { ok: true, autoAcquire: { status: AUTO_ACQUIRE_STATUS_COMPLETED } };
}

export function completeAutoAcquire(projectState, provisionalFrames) {
  const source = isPlainObject(projectState) ? projectState : {};
  return {
    ...source,
    provisionalFrames: serializeProvisionalFrames(provisionalFrames),
    autoAcquire: { status: AUTO_ACQUIRE_STATUS_COMPLETED },
  };
}

export function applyAutoAcquireResult(projectState, result) {
  if (!result || result.ok !== true) {
    return {
      ok: false,
      persist: false,
      state: isPlainObject(projectState) ? projectState : {},
    };
  }
  return {
    ok: true,
    persist: true,
    state: completeAutoAcquire(projectState, result.provisionalFrames),
  };
}
