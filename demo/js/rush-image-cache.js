export const RUSH_SCALE = 2;
export const DEFAULT_RUSH_CACHE_LIMIT = 64;

export function createRushImageCache({
  maxItems = DEFAULT_RUSH_CACHE_LIMIT,
} = {}) {
  const items = new Map();
  const limit = Math.max(1, Number(maxItems) || DEFAULT_RUSH_CACHE_LIMIT);

  function revoke(entry) {
    if (entry?.url) {
      URL.revokeObjectURL(entry.url);
    }
  }

  function evictIfNeeded(keepId) {
    while (items.size > limit) {
      const oldest = items.keys().next().value;
      if (oldest == null || oldest === keepId) {
        break;
      }
      revoke(items.get(oldest));
      items.delete(oldest);
    }
  }

  function get(panelId) {
    const entry = items.get(panelId);
    if (!entry) {
      return null;
    }
    items.delete(panelId);
    items.set(panelId, entry);
    return entry;
  }

  function has(panelId) {
    return items.has(panelId);
  }

  function set(panelId, value) {
    const previous = items.get(panelId);
    if (previous && previous !== value) {
      revoke(previous);
    }
    if (items.has(panelId)) {
      items.delete(panelId);
    }
    items.set(panelId, value);
    evictIfNeeded(panelId);
  }

  function remove(panelId) {
    const previous = items.get(panelId);
    revoke(previous);
    items.delete(panelId);
  }

  function clear() {
    for (const entry of items.values()) {
      revoke(entry);
    }
    items.clear();
  }

  return {
    get,
    has,
    set,
    delete: remove,
    clear,
    size() {
      return items.size;
    },
    keys() {
      return [...items.keys()];
    },
  };
}
