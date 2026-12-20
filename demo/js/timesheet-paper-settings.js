export const TIMESHEET_PAPER_SETTINGS_KEY = "conte-rush-timesheet-paper-settings-150-682";
export const DEFAULT_TIMESHEET_PAPER_COLOR = "#87cefa";
export const TIMESHEET_PAPER_PALETTE_EMPTY_SLOTS = 4;

const HEX6 = /^#?[0-9a-fA-F]{6}$/;

let currentColor = DEFAULT_TIMESHEET_PAPER_COLOR;
let palette = [];
const listeners = new Set();

function clampChannel(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return 0;
  }
  return Math.min(255, Math.max(0, Math.round(n)));
}

export function normalizeTimesheetPaperHex(value, fallback = DEFAULT_TIMESHEET_PAPER_COLOR) {
  const text = String(value ?? "").trim();
  if (!HEX6.test(text)) {
    return fallback;
  }
  const hex = text.startsWith("#") ? text.slice(1) : text;
  return `#${hex.toLowerCase()}`;
}

export function timesheetPaperHexToRgb(hex) {
  const value = normalizeTimesheetPaperHex(hex);
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  };
}

export function timesheetPaperRgbToHex(rgb = {}) {
  const r = clampChannel(rgb.r);
  const g = clampChannel(rgb.g);
  const b = clampChannel(rgb.b);
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

export function parseTimesheetPaperSettings(raw, fallbackColor = DEFAULT_TIMESHEET_PAPER_COLOR) {
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }
  const color = normalizeTimesheetPaperHex(data?.color, fallbackColor);
  const seen = new Set();
  const nextPalette = [];
  for (const entry of Array.isArray(data?.palette) ? data.palette : []) {
    const hex = normalizeTimesheetPaperHex(entry, "");
    if (!hex || seen.has(hex)) {
      continue;
    }
    seen.add(hex);
    nextPalette.push(hex);
  }
  return { color, palette: nextPalette };
}

export function timesheetPaperPaletteEmptyCount(registeredCount) {
  const n = Math.max(0, Math.floor(Number(registeredCount) || 0));
  const step = TIMESHEET_PAPER_PALETTE_EMPTY_SLOTS;
  let capacity = step;
  while (capacity <= n) {
    capacity += step;
  }
  return capacity - n;
}

function readStore(store) {
  if (!store || typeof store.getItem !== "function") {
    return null;
  }
  try {
    return store.getItem(TIMESHEET_PAPER_SETTINGS_KEY);
  } catch {
    return null;
  }
}

function writeStore(store, payload) {
  if (!store || typeof store.setItem !== "function") {
    return;
  }
  try {
    store.setItem(TIMESHEET_PAPER_SETTINGS_KEY, JSON.stringify(payload));
  } catch {
    // Keep the in-memory color even if quota or private mode blocks write.
  }
}

function notify() {
  for (const listener of listeners) {
    listener(currentColor);
  }
}

function persist(store = typeof localStorage !== "undefined" ? localStorage : null) {
  writeStore(store, { color: currentColor, palette });
}

export function getTimesheetPaperColor() {
  return currentColor;
}

export function listTimesheetPaperPalette() {
  return [...palette];
}

export function hydrateTimesheetPaperSettings(
  store = typeof localStorage !== "undefined" ? localStorage : null,
) {
  const parsed = parseTimesheetPaperSettings(readStore(store));
  currentColor = parsed.color;
  palette = parsed.palette;
  return { color: currentColor, palette: listTimesheetPaperPalette() };
}

export function setTimesheetPaperColor(
  hex,
  store = typeof localStorage !== "undefined" ? localStorage : null,
) {
  const next = normalizeTimesheetPaperHex(hex, currentColor);
  if (next === currentColor) {
    return currentColor;
  }
  currentColor = next;
  persist(store);
  notify();
  return currentColor;
}

export function addTimesheetPaperSwatch(
  hex = currentColor,
  store = typeof localStorage !== "undefined" ? localStorage : null,
) {
  const next = normalizeTimesheetPaperHex(hex, currentColor);
  palette = [next, ...palette.filter((entry) => entry !== next)];
  persist(store);
  notify();
  return listTimesheetPaperPalette();
}

export function removeTimesheetPaperSwatch(
  hex,
  store = typeof localStorage !== "undefined" ? localStorage : null,
) {
  const target = normalizeTimesheetPaperHex(hex, "");
  if (!target) {
    return listTimesheetPaperPalette();
  }
  const next = palette.filter((entry) => entry !== target);
  if (next.length === palette.length) {
    return listTimesheetPaperPalette();
  }
  palette = next;
  persist(store);
  notify();
  return listTimesheetPaperPalette();
}

export function isTimesheetPaperColorRegistered(
  hex = currentColor,
) {
  const target = normalizeTimesheetPaperHex(hex, "");
  return Boolean(target) && palette.includes(target);
}

export function renderTimesheetPaperPalette(paletteEl) {
  if (!paletteEl?.ownerDocument?.createElement) {
    return;
  }
  const doc = paletteEl.ownerDocument;
  paletteEl.replaceChildren();
  for (const hex of listTimesheetPaperPalette()) {
    const swatch = doc.createElement("button");
    swatch.type = "button";
    swatch.className = "timesheet-paper-swatch";
    swatch.style.background = hex;
    swatch.dataset.paperColor = hex;
    swatch.setAttribute("aria-label", `用紙色 ${hex}`);
    swatch.title = hex;
    paletteEl.appendChild(swatch);
  }
  const emptyCount = timesheetPaperPaletteEmptyCount(listTimesheetPaperPalette().length);
  for (let i = 0; i < emptyCount; i += 1) {
    const empty = doc.createElement("button");
    empty.type = "button";
    empty.className = "timesheet-paper-swatch timesheet-paper-swatch-empty";
    empty.dataset.paperAdd = "1";
    empty.setAttribute("aria-label", "現在の用紙色をパレットに登録");
    empty.title = "登録";
    paletteEl.appendChild(empty);
  }
}

export function resetTimesheetPaperColor(
  store = typeof localStorage !== "undefined" ? localStorage : null,
) {
  return setTimesheetPaperColor(DEFAULT_TIMESHEET_PAPER_COLOR, store);
}

export function subscribeTimesheetPaperColor(listener) {
  if (typeof listener !== "function") {
    return () => {};
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetTimesheetPaperSettingsForTests() {
  currentColor = DEFAULT_TIMESHEET_PAPER_COLOR;
  palette = [];
  listeners.clear();
}

hydrateTimesheetPaperSettings();

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (event) => {
    if (event.key !== TIMESHEET_PAPER_SETTINGS_KEY) {
      return;
    }
    hydrateTimesheetPaperSettings();
    notify();
  });
}

export function bindTimesheetPaperColorControls(
  {
    colorInput,
    redInput,
    greenInput,
    blueInput,
    addButton,
    removeButton,
    resetButton,
    paletteEl,
  } = {},
  { onChange } = {},
) {
  let syncing = false;

  function paintPalette() {
    renderTimesheetPaperPalette(paletteEl);
  }

  function syncInputs() {
    syncing = true;
    const hex = getTimesheetPaperColor();
    const rgb = timesheetPaperHexToRgb(hex);
    if (colorInput) {
      colorInput.value = hex;
    }
    if (redInput) {
      redInput.value = String(rgb.r);
    }
    if (greenInput) {
      greenInput.value = String(rgb.g);
    }
    if (blueInput) {
      blueInput.value = String(rgb.b);
    }
    if (removeButton) {
      removeButton.disabled = !isTimesheetPaperColorRegistered();
    }
    paintPalette();
    syncing = false;
  }

  function applyHex(hex) {
    setTimesheetPaperColor(hex);
    syncInputs();
    onChange?.(getTimesheetPaperColor());
  }

  function applyRgb() {
    applyHex(
      timesheetPaperRgbToHex({
        r: redInput?.value,
        g: greenInput?.value,
        b: blueInput?.value,
      }),
    );
  }

  colorInput?.addEventListener("input", () => {
    if (!syncing) {
      applyHex(colorInput.value);
    }
  });
  for (const input of [redInput, greenInput, blueInput]) {
    input?.addEventListener("change", () => {
      if (!syncing) {
        applyRgb();
      }
    });
  }
  addButton?.addEventListener("click", () => {
    addTimesheetPaperSwatch();
    syncInputs();
  });
  removeButton?.addEventListener("click", () => {
    if (!isTimesheetPaperColorRegistered()) {
      return;
    }
    removeTimesheetPaperSwatch(getTimesheetPaperColor());
    syncInputs();
  });
  resetButton?.addEventListener("click", () => {
    applyHex(DEFAULT_TIMESHEET_PAPER_COLOR);
  });
  paletteEl?.addEventListener("click", (event) => {
    const empty = event.target?.closest?.("[data-paper-add]");
    if (empty) {
      addTimesheetPaperSwatch();
      syncInputs();
      return;
    }
    const swatch = event.target?.closest?.("[data-paper-color]");
    if (!swatch) {
      return;
    }
    applyHex(swatch.dataset.paperColor);
  });

  const unsubscribe = subscribeTimesheetPaperColor(() => {
    syncInputs();
    onChange?.(getTimesheetPaperColor());
  });
  syncInputs();
  return () => unsubscribe();
}
