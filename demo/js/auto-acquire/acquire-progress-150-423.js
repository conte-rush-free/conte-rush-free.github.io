/**
 * Auto-acquire progress and remaining-time estimate.
 * Percent comes from finished work units, not elapsed clock.
 * 150.422 Cut 1 OCR: at most the first 30 pages, and it may stop early.
 */

export const ACQUIRE_PROGRESS_PAGE_OCR_LIMIT = 30;

/** Node research timings (150.419 / 150.422, third PDF). Used only after live samples exist. */
export const ACQUIRE_PROGRESS_PRIORS_MS = {
  detectPageMs: 132,
  preanalyzePageMs: 203,
  ocrItemMs: 357,
  assembleMs: 41,
  registerMs: 50,
  saveMs: 50,
  inspectPageMs: 8,
};

const PHASE_LABEL = {
  load: "PDFを読み込んでいます",
  inspect: "PDFページを確認しています",
  detect: "共通フォーマットを取得しています",
  preanalyze: "仮Panelと開始印を解析しています",
  ocr: "Cut 1の番号を読んでいます",
  assemble: "Cut範囲を組み立てています",
  register: "Cutを登録中",
  save: "保存しています",
  done: "解析が完了しました",
};

const BAR_WIDTH = 16;

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function progressBar(percent) {
  const shown = clamp(Math.round(Number(percent) || 0), 0, 100);
  const filled = Math.round((shown / 100) * BAR_WIDTH);
  return `${"█".repeat(filled)}${"░".repeat(BAR_WIDTH - filled)}`;
}

export function formatElapsed(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return `経過 ${sec}秒`;
}

export function formatRemaining(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 500) return "残り 計算中";
  const sec = Math.round(ms / 1000);
  if (sec <= 0) return "残り 計算中";
  return `残り 約${sec}秒`;
}

export function formatAcquireProgressView(view = {}) {
  const lines = [view.headline || PHASE_LABEL.detect];
  if (view.countLine) lines.push(view.countLine);
  const percent = Number.isFinite(view.percent) ? view.percent : 0;
  lines.push(`${progressBar(percent)} ${percent}%`);
  if (view.elapsedLine) lines.push(view.elapsedLine);
  if (view.remainingLine) lines.push(view.remainingLine);
  return lines.join("\n");
}

function avg(samples) {
  if (!samples.length) return null;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

/**
 * Refreshes only the elapsed-time label. Percent stays on the tracker view
 * and is not advanced by the clock.
 */
export function createAcquireElapsedDisplay({
  tracker,
  getElapsedLine,
  onElapsed,
  intervalMs = 250,
  setIntervalFn = globalThis.setInterval?.bind(globalThis),
  clearIntervalFn = globalThis.clearInterval?.bind(globalThis),
} = {}) {
  let timer = 0;
  let stopped = true;
  function elapsedLine() {
    if (typeof getElapsedLine === "function") {
      return getElapsedLine() ?? "";
    }
    return tracker?.view()?.elapsedLine ?? "";
  }
  function stop() {
    stopped = true;
    if (!timer || typeof clearIntervalFn !== "function") {
      timer = 0;
      return;
    }
    clearIntervalFn(timer);
    timer = 0;
  }
  function start() {
    stop();
    stopped = false;
    if (
      typeof setIntervalFn !== "function" ||
      (typeof getElapsedLine !== "function" && typeof tracker?.view !== "function")
    ) {
      return stop;
    }
    timer = setIntervalFn(() => {
      if (stopped) {
        return;
      }
      onElapsed?.(elapsedLine());
    }, intervalMs);
    return stop;
  }
  return { start, stop };
}

export function createAcquireProgressTracker({
  pageCount = 0,
  now = () => performance.now(),
  priors = ACQUIRE_PROGRESS_PRIORS_MS,
  startedAt = now(),
} = {}) {
  const pages = Math.max(0, Number(pageCount) || 0);
  const ocrPageCap = pages > 0 ? Math.min(ACQUIRE_PROGRESS_PAGE_OCR_LIMIT, pages) : ACQUIRE_PROGRESS_PAGE_OCR_LIMIT;
  const sampleStartedAt = now();
  const units = {
    load: 1,
    inspect: 0,
    detect: pages,
    preanalyze: pages,
    ocr: ocrPageCap,
    assemble: 1,
    register: Math.max(1, pages),
    save: 1,
  };
  const done = {
    load: 0,
    inspect: 0,
    detect: 0,
    preanalyze: 0,
    ocr: 0,
    assemble: 0,
    register: 0,
    save: 0,
  };
  const samples = {
    inspect: [],
    detect: [],
    preanalyze: [],
    ocr: [],
    register: [],
  };
  const lastAt = {
    inspect: sampleStartedAt,
    detect: sampleStartedAt,
    preanalyze: sampleStartedAt,
    ocr: sampleStartedAt,
    register: sampleStartedAt,
  };
  let phase = pages ? "load" : "load";
  let maxPercent = 0;
  let finished = false;
  let ocrExpectedKnown = false;
  let ocrStoppedEarly = false;

  function totalUnits() {
    return Object.values(units).reduce((a, b) => a + b, 0);
  }

  function completedUnits() {
    let n = 0;
    for (const key of Object.keys(units)) n += Math.min(done[key], units[key]);
    return n;
  }

  function rawPercent() {
    const total = totalUnits();
    if (total <= 0) return 0;
    return (completedUnits() / total) * 100;
  }

  function setPhase(next) {
    if (finished) return;
    phase = next;
  }

  function noteDuration(kind, at) {
    const elapsed = at - lastAt[kind];
    lastAt[kind] = at;
    if (elapsed > 0 && elapsed < 120000) samples[kind].push(elapsed);
  }

  function bump(kind, count, at = now()) {
    if (finished) return;
    const prev = done[kind];
    done[kind] = Math.min(units[kind] || count, Math.max(prev, count));
    if (done[kind] > prev && samples[kind]) {
      if (prev === 0) lastAt[kind] = at;
      else {
        const steps = done[kind] - prev;
        for (let i = 0; i < steps; i += 1) noteDuration(kind, at);
      }
    }
    setPhase(kind);
  }

  function remainingMs() {
    const livePages = samples.detect.length + samples.preanalyze.length;
    if (livePages < 2 && samples.ocr.length < 2) return null;
    const rest = (kind, left, live, prior) => {
      if (left <= 0) return 0;
      if (live.length >= 1) return left * avg(live);
      if (livePages >= 2 && Number.isFinite(prior)) return left * prior;
      return null;
    };
    const parts = [
      rest("inspect", Math.max(0, units.inspect - done.inspect), samples.inspect, priors.inspectPageMs),
      rest("detect", Math.max(0, units.detect - done.detect), samples.detect, priors.detectPageMs),
      rest("preanalyze", Math.max(0, units.preanalyze - done.preanalyze), samples.preanalyze, priors.preanalyzePageMs),
      rest("ocr", Math.max(0, units.ocr - done.ocr), samples.ocr, priors.ocrItemMs),
      rest("register", Math.max(0, units.register - done.register), samples.register, priors.registerMs),
    ];
    if (parts.some((p) => p == null)) return null;
    let ms = parts.reduce((a, b) => a + b, 0);
    if (done.assemble < units.assemble) ms += priors.assembleMs;
    if (done.save < units.save) ms += priors.saveMs;
    if (!(ms > 0)) return null;
    return ms;
  }

  function countLine() {
    if (phase === "ocr") {
      return `番号 ${done.ocr} / ${Math.max(units.ocr, 1)}`;
    }
    if (phase === "register") {
      return `${done.register} / ${Math.max(units.register, 1)}`;
    }
    if (phase === "detect" || phase === "inspect" || phase === "preanalyze") {
      const current = done[phase] ?? 0;
      const total = pages || units[phase] || 0;
      return `${current} / ${total}ページ`;
    }
    if (phase === "load") return pages ? `0 / ${pages}ページ` : null;
    if (pages) return `${pages} / ${pages}ページ`;
    return null;
  }

  function view() {
    const elapsed = now() - startedAt;
    let percent = finished ? 100 : Math.min(99, Math.floor(rawPercent()));
    percent = Math.max(maxPercent, percent);
    maxPercent = percent;
    return {
      phase,
      headline: PHASE_LABEL[phase] ?? PHASE_LABEL.detect,
      countLine: countLine(),
      percent,
      bar: progressBar(percent),
      elapsedMs: elapsed,
      elapsedLine: formatElapsed(elapsed),
      remainingMs: finished ? 0 : remainingMs(),
      remainingLine: finished ? "残り 約0秒" : formatRemaining(remainingMs()),
      pageCount: pages,
      done: { ...done },
      units: { ...units },
      ocrStoppedEarly,
      finished,
    };
  }

  return {
    markLoaded() {
      if (finished) return view();
      done.load = 1;
      setPhase(pages ? "inspect" : "detect");
      return view();
    },
    noteInspect(currentPage) {
      done.inspect = Math.max(done.inspect, Number(currentPage) || 0);
      setPhase("inspect");
      return view();
    },
    noteDetect(currentPage) {
      bump("detect", Number(currentPage) || 0);
      return view();
    },
    notePreanalyze(currentPage) {
      bump("preanalyze", Number(currentPage) || 0);
      return view();
    },
    noteOcr({ done: ocrDone = 0, total = null, stoppedAt = null } = {}) {
      if (Number.isInteger(total) && total >= 0) {
        units.ocr = ocrStoppedEarly ? Math.max(ocrDone, units.ocr) : Math.max(total, ocrDone, 1);
        ocrExpectedKnown = true;
      }
      bump("ocr", Number(ocrDone) || 0);
      if (stoppedAt) {
        ocrStoppedEarly = true;
        units.ocr = Math.max(done.ocr, 1);
      }
      if (!ocrExpectedKnown && done.ocr > units.ocr) units.ocr = done.ocr;
      return view();
    },
    markAssemble() {
      if (done.preanalyze === 0) units.preanalyze = 0;
      if (done.ocr === 0) units.ocr = 0;
      else if (done.ocr < units.ocr) units.ocr = done.ocr;
      done.assemble = 1;
      setPhase("assemble");
      return view();
    },
    noteRegister({ done: registerDone = 0, total = null } = {}) {
      if (Number.isInteger(total) && total >= 0) {
        units.register = Math.max(total, registerDone, 1);
      }
      bump("register", Number(registerDone) || 0);
      return view();
    },
    markRegister() {
      if (finished) return view();
      setPhase("register");
      return view();
    },
    markSave() {
      if (finished) return view();
      if (done.register < units.register) {
        units.register = Math.max(done.register, 1);
        done.register = units.register;
      }
      setPhase("save");
      return view();
    },
    markDone() {
      finished = true;
      for (const key of Object.keys(units)) done[key] = units[key];
      phase = "done";
      maxPercent = 100;
      return view();
    },
    view,
  };
}
