export const STORAGE_PERSIST_ASKED_KEY = "conte-rush-storage-persist-asked-c4-150-136";

export async function readPersistentStorageState() {
  const storage = typeof navigator !== "undefined" ? navigator.storage : null;
  if (!storage || typeof storage.persisted !== "function") {
    return { supported: false, persisted: false };
  }
  try {
    const persisted = await storage.persisted();
    return { supported: true, persisted: Boolean(persisted) };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function maybeRequestPersistentStorage({
  storage = typeof navigator !== "undefined" ? navigator.storage : null,
  store = typeof localStorage !== "undefined" ? localStorage : null,
} = {}) {
  if (!storage || typeof storage.persist !== "function") {
    return { supported: false, attempted: false, persisted: false };
  }
  try {
    if (typeof storage.persisted === "function" && (await storage.persisted())) {
      return { supported: true, attempted: false, persisted: true };
    }
    if (store?.getItem?.(STORAGE_PERSIST_ASKED_KEY) === "1") {
      return { supported: true, attempted: false, persisted: false };
    }
    store?.setItem?.(STORAGE_PERSIST_ASKED_KEY, "1");
    const granted = await storage.persist();
    return { supported: true, attempted: true, persisted: Boolean(granted) };
  } catch {
    return { supported: true, attempted: false, persisted: false };
  }
}
