/**
 * PDF page scrubber bounds and value helpers.
 * Navigation itself stays in the existing goToPage path.
 */

export function pageScrubberBounds(pageCount) {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { min: 1, max: 1, disabled: true };
  }
  return { min: 1, max: pageCount, disabled: false };
}

export function pageScrubberValue(currentPage, pageCount) {
  const bounds = pageScrubberBounds(pageCount);
  if (bounds.disabled || !Number.isInteger(currentPage)) {
    return 1;
  }
  return Math.min(Math.max(currentPage, bounds.min), bounds.max);
}

export function formatPageScrubberLabel(page, pageCount) {
  const bounds = pageScrubberBounds(pageCount);
  if (bounds.disabled) {
    return "";
  }
  return `${pageScrubberValue(page, pageCount)} / ${bounds.max}`;
}

export function previewPageInfoText(value, pageCount, currentPage) {
  const preview = parseScrubberPage(value, pageCount);
  if (preview != null) {
    return formatPageScrubberLabel(preview, pageCount);
  }
  if (!Number.isInteger(pageCount) || pageCount < 1 || !Number.isInteger(currentPage)) {
    return "";
  }
  return formatPageScrubberLabel(currentPage, pageCount);
}

export function parseScrubberPage(value, pageCount) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    return null;
  }
  const bounds = pageScrubberBounds(pageCount);
  if (bounds.disabled) {
    return null;
  }
  return pageScrubberValue(parsed, pageCount);
}

export function applyPageScrubberState(
  element,
  { pageCount = null, currentPage = null, loaded = false } = {},
) {
  if (!element) {
    return element;
  }
  const ready = loaded === true && !pageScrubberBounds(pageCount).disabled;
  const bounds = pageScrubberBounds(ready ? pageCount : null);
  const value = ready ? pageScrubberValue(currentPage, pageCount) : 1;
  element.min = String(bounds.min);
  element.max = String(bounds.max);
  element.step = "1";
  element.value = String(value);
  element.disabled = bounds.disabled;
  if (ready) {
    element.setAttribute("aria-valuetext", `${value} / ${bounds.max}`);
  } else {
    element.removeAttribute("aria-valuetext");
  }
  return element;
}

export function createLivePageRequester({
  goToPage,
  schedule = typeof requestAnimationFrame === "function"
    ? requestAnimationFrame.bind(globalThis)
    : (fn) => setTimeout(fn, 0),
  cancel = typeof cancelAnimationFrame === "function"
    ? cancelAnimationFrame.bind(globalThis)
    : clearTimeout,
} = {}) {
  let scheduledId = 0;
  let pending = null;

  function request(page) {
    if (!Number.isInteger(page)) {
      return { scheduled: false, pending };
    }
    pending = page;
    if (scheduledId) {
      return { scheduled: false, pending };
    }
    scheduledId = schedule(() => {
      scheduledId = 0;
      const target = pending;
      pending = null;
      if (target != null && typeof goToPage === "function") {
        goToPage(target);
      }
    });
    return { scheduled: true, pending };
  }

  function flush() {
    if (scheduledId) {
      cancel(scheduledId);
      scheduledId = 0;
    }
    const target = pending;
    pending = null;
    return target;
  }

  return {
    request,
    flush,
    getPending() {
      return pending;
    },
  };
}
