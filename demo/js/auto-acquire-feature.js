/**
 * Product Auto-acquire feature boundary.
 * Independent of localhost gates and temporary development bypass.
 * Live github.io stays on the previous deploy until an explicit Pages dispatch.
 */
export function isAutoAcquireEnabled() {
  return true;
}
