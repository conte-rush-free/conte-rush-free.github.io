export const DIAG_LOG_KEY = "conte-rush-diag-v1";
export const DIAG_LOG_LIMIT = 80;

const memoryEntries = [];

function clip(value, max = 200) {
  const text = String(value ?? "");
  if (text.length <= max) {
    return text;
  }
  return text.slice(0, max);
}

function readStored() {
  if (typeof localStorage === "undefined") {
    return [];
  }
  try {
    const raw = localStorage.getItem(DIAG_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStored(entries) {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(DIAG_LOG_KEY, JSON.stringify(entries));
  } catch {
    // Diagnostics must not block production saves.
  }
}

function bounded(entries) {
  if (entries.length <= DIAG_LOG_LIMIT) {
    return entries;
  }
  return entries.slice(entries.length - DIAG_LOG_LIMIT);
}

export function recordDiagEvent({
  operation,
  error,
  projectId = null,
  schemaVersion = null,
  extra = null,
} = {}) {
  const entry = {
    t: new Date().toISOString(),
    op: clip(operation || "unknown", 80),
    name: clip(error?.name || "", 80),
    message: clip(error?.message || extra || "", 200),
    projectId: projectId ? clip(projectId, 80) : null,
    schemaVersion:
      typeof schemaVersion === "number" && Number.isFinite(schemaVersion)
        ? schemaVersion
        : null,
  };
  memoryEntries.push(entry);
  while (memoryEntries.length > DIAG_LOG_LIMIT) {
    memoryEntries.shift();
  }
  writeStored(bounded([...readStored(), entry]));
  return entry;
}

export function listDiagEvents() {
  const stored = readStored();
  if (stored.length > 0) {
    return bounded(stored);
  }
  return [...memoryEntries];
}

export function clearDiagEvents() {
  memoryEntries.length = 0;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(DIAG_LOG_KEY);
    } catch {
      // ignore
    }
  }
}

export function formatDiagExport(events = listDiagEvents()) {
  return JSON.stringify(
    {
      app: "conte-rush",
      exportedAt: new Date().toISOString(),
      events,
    },
    null,
    2,
  );
}
