export function yieldForPaint(raf = globalThis.requestAnimationFrame) {
  if (typeof raf !== "function") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    raf(() => resolve());
  });
}
