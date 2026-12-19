export const CROP_PRIORITY = {
  RUSH_CURRENT: 0,
  RUSH_SOON: 1,
  INTERACTIVE: 1,
  THUMBNAIL: 2,
};

export function createPanelCropScheduler() {
  let seq = 0;
  const queued = [];
  const active = new Map();
  let pumping = false;
  let inFlight = null;

  function enqueue({ key = null, priority = CROP_PRIORITY.INTERACTIVE, run } = {}) {
    if (key && active.has(key)) {
      const existing = active.get(key);
      if (priority < existing.priority) existing.priority = priority;
      return existing.promise;
    }
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const job = {
      key,
      priority,
      seq: seq++,
      run,
      resolve,
      reject,
      promise,
      cancelled: false,
    };
    if (key) active.set(key, job);
    queued.push(job);
    try {
      const log = (typeof window !== "undefined" && window.__c4Cold138Log) || null;
      log?.({
        type: "crop-enqueue",
        key,
        priority,
        queued: queued.filter((item) => !item.cancelled).length,
        inFlight: inFlight?.key ?? null,
      });
    } catch {
      // probe only
    }
    void pump();
    return promise;
  }

  function retain(prefix, keys) {
    const keep = new Set(keys ?? []);
    for (let index = queued.length - 1; index >= 0; index -= 1) {
      const job = queued[index];
      if (job === inFlight || !job.key?.startsWith(prefix) || keep.has(job.key)) continue;
      queued.splice(index, 1);
      active.delete(job.key);
      job.cancelled = true;
      job.resolve({ cancelled: true });
    }
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (queued.length > 0) {
        queued.sort((left, right) => left.priority - right.priority || left.seq - right.seq);
        const job = queued.shift();
        if (!job || job.cancelled) continue;
        inFlight = job;
        const started = (typeof performance !== "undefined" && performance.now()) || Date.now();
        try {
          const log = (typeof window !== "undefined" && window.__c4Cold138Log) || null;
          log?.({
            type: "crop-start",
            key: job.key,
            priority: job.priority,
            queued: queued.filter((item) => !item.cancelled).length,
            inFlight: job.key,
          });
          job.resolve(await job.run());
          log?.({
            type: "crop-end",
            key: job.key,
            priority: job.priority,
            ms: ((typeof performance !== "undefined" && performance.now()) || Date.now()) - started,
            ok: true,
          });
        } catch (error) {
          try {
            const log = (typeof window !== "undefined" && window.__c4Cold138Log) || null;
            log?.({
              type: "crop-end",
              key: job.key,
              priority: job.priority,
              ms: ((typeof performance !== "undefined" && performance.now()) || Date.now()) - started,
              ok: false,
              message: String(error?.message ?? error),
            });
          } catch {
            // probe only
          }
          job.reject(error);
        } finally {
          if (job.key) active.delete(job.key);
          if (inFlight === job) inFlight = null;
        }
      }
    } finally {
      pumping = false;
      if (queued.length > 0) void pump();
    }
  }

  return {
    enqueue,
    retain,
    inFlightKey() {
      return inFlight?.key ?? null;
    },
    queuedKeys() {
      return queued.filter((job) => !job.cancelled).map((job) => job.key);
    },
  };
}
