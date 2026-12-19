export const THUMBNAIL_PRIORITY = {
  SELECTED: 0,
  VISIBLE: 1,
  TIMELINE: 2,
};

export const THUMBNAIL_CONCURRENCY = 2;

export function createThumbnailQueue({
  concurrency = THUMBNAIL_CONCURRENCY,
  generate,
} = {}) {
  const limit = Math.max(1, Number(concurrency) || 1);
  const queued = [];
  const queuedById = new Map();
  const inFlight = new Set();
  let generation = 0;
  let active = 0;
  let draining = null;
  let notify = null;

  function sortQueued() {
    queued.sort((left, right) => left.priority - right.priority);
  }

  function signal() {
    const wake = notify;
    notify = null;
    wake?.();
  }

  function wait() {
    return new Promise((resolve) => {
      notify = resolve;
    });
  }

  function enqueue(panel, priority = THUMBNAIL_PRIORITY.VISIBLE) {
    if (!panel?.id) {
      return { queued: false, coalesced: false };
    }
    if (inFlight.has(panel.id)) {
      return { queued: false, coalesced: true };
    }
    const existing = queuedById.get(panel.id);
    if (existing) {
      if (priority < existing.priority) {
        existing.priority = priority;
        existing.panel = panel;
        sortQueued();
      }
      return { queued: false, coalesced: true };
    }
    const job = {
      panelId: panel.id,
      panel,
      priority,
      generation,
    };
    queued.push(job);
    queuedById.set(panel.id, job);
    sortQueued();
    signal();
    return { queued: true, coalesced: false };
  }

  function cancel(panelId) {
    const index = queued.findIndex((job) => job.panelId === panelId);
    if (index !== -1) {
      queued.splice(index, 1);
    }
    queuedById.delete(panelId);
  }

  function bumpGeneration() {
    generation += 1;
    queued.length = 0;
    queuedById.clear();
    inFlight.clear();
    active = 0;
    signal();
    return generation;
  }

  async function runLoop() {
    while (queued.length > 0 || active > 0) {
      while (active < limit && queued.length > 0) {
        const job = queued.shift();
        queuedById.delete(job.panelId);
        if (job.generation !== generation) {
          continue;
        }
        inFlight.add(job.panelId);
        active += 1;
        const startedGeneration = job.generation;
        Promise.resolve()
          .then(() => generate?.(job))
          .catch(() => undefined)
          .finally(() => {
            inFlight.delete(job.panelId);
            if (startedGeneration === generation) {
              active = Math.max(0, active - 1);
            }
            signal();
          });
      }
      if (queued.length === 0 && active === 0) {
        break;
      }
      await wait();
    }
  }

  function drain() {
    if (draining) {
      signal();
      return draining;
    }
    draining = runLoop().finally(() => {
      draining = null;
      if (queued.length > 0 || active > 0) {
        drain();
      }
    });
    return draining;
  }

  return {
    enqueue,
    cancel,
    drain,
    bumpGeneration,
    has(panelId) {
      return queuedById.has(panelId) || inFlight.has(panelId);
    },
    isQueued(panelId) {
      return queuedById.has(panelId);
    },
    isInFlight(panelId) {
      return inFlight.has(panelId);
    },
    queuedCount() {
      return queued.length;
    },
    inFlightCount() {
      return inFlight.size;
    },
    activeCount() {
      return active;
    },
    isDraining() {
      return Boolean(draining);
    },
    snapshot() {
      return queued.map((job) => ({
        panelId: job.panelId,
        priority: job.priority,
      }));
    },
    generation() {
      return generation;
    },
  };
}
