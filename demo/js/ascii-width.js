const FULLWIDTH_ASCII = /[\uFF01-\uFF5E]/g;
const EXCLUDED_NUMERIC_IDS = new Set(["timesheet-episode", "timesheet-title"]);
const EXCLUDED_NUMERIC_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "email",
  "file",
  "hidden",
  "password",
  "radio",
  "range",
  "reset",
  "search",
  "submit",
  "url",
]);

export function toHalfWidthAlphanumeric(value) {
  return String(value ?? "")
    .replace(FULLWIDTH_ASCII, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
}

export function isComposingInput(event, target) {
  return Boolean(event?.isComposing || target?.isComposing);
}

export function isNumericHalfWidthCandidate({
  id = "",
  type = "text",
  inputMode = "",
} = {}) {
  if (EXCLUDED_NUMERIC_IDS.has(id)) {
    return false;
  }
  const normalizedType = String(type || "text").toLowerCase();
  if (EXCLUDED_NUMERIC_TYPES.has(normalizedType)) {
    return false;
  }
  if (normalizedType === "number") {
    return true;
  }
  const mode = String(inputMode || "").toLowerCase();
  if (mode === "numeric" || mode === "decimal") {
    return true;
  }
  return (
    id === "cut-number-input" ||
    id === "detail-cut-number-input" ||
    id === "rush-range-start" ||
    id === "rush-range-end"
  );
}

export function isNumericHalfWidthField(el) {
  if (!el || typeof el !== "object") {
    return false;
  }
  const nodeName = String(el.nodeName || "").toUpperCase();
  const isInput =
    nodeName === "INPUT" ||
    (typeof HTMLInputElement === "function" && el instanceof HTMLInputElement);
  if (!isInput) {
    return false;
  }
  if (el.id && EXCLUDED_NUMERIC_IDS.has(el.id)) {
    return false;
  }
  if (typeof el.closest === "function" && el.closest("#timesheet-episode, #timesheet-title")) {
    return false;
  }
  return isNumericHalfWidthCandidate({
    id: el.id,
    type: el.type,
    inputMode: el.inputMode || el.getAttribute?.("inputmode") || "",
  });
}

export function applyHalfWidthAlphanumeric(el) {
  if (!isNumericHalfWidthField(el) || el.isComposing) {
    return false;
  }
  const current = el.value;
  const next = toHalfWidthAlphanumeric(current);
  if (next === current) {
    return false;
  }
  const start = el.selectionStart;
  const end = el.selectionEnd;
  el.value = next;
  if (typeof start === "number" && typeof end === "number" && el.type !== "number") {
    const delta = next.length - current.length;
    const nextStart = Math.max(0, Math.min(next.length, start + delta));
    const nextEnd = Math.max(0, Math.min(next.length, end + delta));
    try {
      el.setSelectionRange(nextStart, nextEnd);
    } catch {
      /* type=number may reject selection */
    }
  }
  el.dispatchEvent?.(new Event("input", { bubbles: true }));
  return true;
}

export function bindNumericHalfWidthInputs(root = document) {
  if (!root?.addEventListener) {
    return;
  }
  const onCommit = (event) => {
    const target = event.target;
    if (isComposingInput(event, target)) {
      return;
    }
    applyHalfWidthAlphanumeric(target);
  };
  root.addEventListener("compositionend", onCommit, true);
  root.addEventListener("change", onCommit, true);
  root.addEventListener("blur", onCommit, true);
  root.addEventListener(
    "input",
    (event) => {
      if (isComposingInput(event, event.target)) {
        return;
      }
      applyHalfWidthAlphanumeric(event.target);
    },
    true,
  );
  root.addEventListener(
    "paste",
    (event) => {
      const target = event.target;
      if (!isNumericHalfWidthField(target) || isComposingInput(event, target)) {
        return;
      }
      if (String(target.type || "").toLowerCase() === "number") {
        return;
      }
      const text = event.clipboardData?.getData("text");
      if (text == null) {
        return;
      }
      event.preventDefault();
      const converted = toHalfWidthAlphanumeric(text);
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      const next = `${target.value.slice(0, start)}${converted}${target.value.slice(end)}`;
      target.value = next;
      const cursor = start + converted.length;
      try {
        target.setSelectionRange(cursor, cursor);
      } catch {
        /* ignore */
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
    },
    true,
  );
}
