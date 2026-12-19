export const EXPORT_PHASE = {
  idle: "idle",
  preparing: "preparing",
  encoding: "encoding",
  finalizing: "finalizing",
  completed: "completed",
  cancelled: "cancelled",
  error: "error",
};

export const EXPORT_ACTIVE_PHASES = new Set([
  EXPORT_PHASE.preparing,
  EXPORT_PHASE.encoding,
  EXPORT_PHASE.finalizing,
]);

const ALLOWED_TRANSITIONS = {
  [EXPORT_PHASE.idle]: [EXPORT_PHASE.preparing],
  [EXPORT_PHASE.preparing]: [
    EXPORT_PHASE.encoding,
    EXPORT_PHASE.cancelled,
    EXPORT_PHASE.error,
  ],
  [EXPORT_PHASE.encoding]: [
    EXPORT_PHASE.finalizing,
    EXPORT_PHASE.cancelled,
    EXPORT_PHASE.error,
  ],
  [EXPORT_PHASE.finalizing]: [
    EXPORT_PHASE.completed,
    EXPORT_PHASE.cancelled,
    EXPORT_PHASE.error,
  ],
  [EXPORT_PHASE.completed]: [EXPORT_PHASE.preparing],
  [EXPORT_PHASE.cancelled]: [EXPORT_PHASE.preparing],
  [EXPORT_PHASE.error]: [EXPORT_PHASE.preparing],
};

export const EXPORT_PROGRESS_THROTTLE_MS = 100;

export const EXPORT_SWITCH_POLICY = "block";
export const EXPORT_LOGOUT_POLICY = "cancel-then-await";

export const EXPORT_BLOCK_MESSAGES = {
  switchProject: "書き出し中はプロジェクトを切り替えできません。",
  save: "書き出し中は保存できません。",
  duplicate: "書き出し中は複製できません。",
  exportArchive: "書き出し中はプロジェクトを書き出せません。",
  importArchive: "書き出し中はプロジェクトを読み込めません。",
  deleteProject: "書き出し中はプロジェクトを削除できません。",
  newProject: "書き出し中は新しいプロジェクトを作れません。",
  replacePdf: "書き出し中はPDFを差し替えできません",
};

export function createExportJobState(overrides = {}) {
  return {
    phase: EXPORT_PHASE.idle,
    currentFrame: 0,
    totalFrames: 0,
    progress01: 0,
    message: "",
    error: null,
    fileName: "",
    elapsedMs: 0,
    byteSize: 0,
    generation: 0,
    ...overrides,
  };
}

export function isExportJobActive(phase) {
  return EXPORT_ACTIVE_PHASES.has(phase);
}

export function canStartExport(phase) {
  return !isExportJobActive(phase);
}

export function exportProgress01({
  phase,
  currentFrame = 0,
  totalFrames = 0,
} = {}) {
  if (phase === EXPORT_PHASE.completed) {
    return 1;
  }
  if (phase === EXPORT_PHASE.finalizing) {
    return 1;
  }
  if (phase === EXPORT_PHASE.encoding && totalFrames > 0) {
    return Math.min(1, Math.max(0, currentFrame / totalFrames));
  }
  return 0;
}

export function canTransitionExportJob(from, to) {
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

export function transitionExportJob(state, phase, extras = {}) {
  const current = state ?? createExportJobState();
  if (!canTransitionExportJob(current.phase, phase)) {
    throw new Error(`export job cannot move ${current.phase} → ${phase}`);
  }
  const next = {
    ...current,
    ...extras,
    phase,
  };
  if (phase === EXPORT_PHASE.preparing) {
    next.generation = current.generation + 1;
    next.error = extras.error ?? null;
    next.elapsedMs = extras.elapsedMs ?? 0;
    next.byteSize = extras.byteSize ?? 0;
    next.currentFrame = extras.currentFrame ?? 0;
  }
  if (phase === EXPORT_PHASE.cancelled || phase === EXPORT_PHASE.error) {
    next.progress01 = exportProgress01(next);
  } else {
    next.progress01 = exportProgress01(next);
  }
  if (phase !== EXPORT_PHASE.error) {
    next.error = extras.error ?? null;
  }
  return next;
}

export function applyExportProgress(state, progress = {}) {
  const current = state ?? createExportJobState();
  const phase = progress.phase ?? current.phase;
  const currentFrame = Number.isFinite(progress.currentFrame)
    ? progress.currentFrame
    : current.currentFrame;
  const totalFrames = Number.isFinite(progress.totalFrames)
    ? progress.totalFrames
    : current.totalFrames;
  const next = {
    ...current,
    ...progress,
    phase,
    currentFrame: Math.max(0, currentFrame),
    totalFrames: Math.max(0, totalFrames),
  };
  next.progress01 = exportProgress01(next);
  return next;
}

export function createProgressThrottle(
  onProgress,
  { minIntervalMs = EXPORT_PROGRESS_THROTTLE_MS, now = () => Date.now() } = {},
) {
  let lastAt = 0;
  let lastPayload = null;
  let pending = null;

  function shouldEmit(progress, force) {
    if (force || !lastPayload) {
      return true;
    }
    if (progress.phase !== lastPayload.phase) {
      return true;
    }
    if (
      progress.phase === EXPORT_PHASE.encoding &&
      progress.currentFrame === progress.totalFrames &&
      progress.totalFrames > 0
    ) {
      return true;
    }
    return now() - lastAt >= minIntervalMs;
  }

  return {
    emit(progress, { force = false } = {}) {
      if (!shouldEmit(progress, force)) {
        lastPayload = progress;
        pending = progress;
        return false;
      }
      lastAt = now();
      lastPayload = progress;
      pending = null;
      onProgress?.(progress);
      return true;
    },
    flush() {
      if (!pending) {
        return;
      }
      lastAt = now();
      lastPayload = pending;
      onProgress?.(pending);
      pending = null;
    },
  };
}

export function isCancelledSignal(signal, shouldCancel) {
  return Boolean(signal?.aborted || shouldCancel?.());
}

export function formatExportByteSize(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) {
    return `${Math.round(n)} B`;
  }
  if (n < 1024 * 1024) {
    return `${Math.round(n / 1024)} KB`;
  }
  const mb = n / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

export function formatExportElapsed(ms) {
  const total = Math.max(0, Math.round(Number(ms) || 0) / 1000);
  if (total < 10) {
    return `${total.toFixed(1)}秒`;
  }
  return `${Math.round(total)}秒`;
}

export function formatExportStatus(job) {
  if (!job) {
    return "";
  }
  if (job.phase === EXPORT_PHASE.preparing) {
    return "MP4を準備しています";
  }
  if (job.phase === EXPORT_PHASE.encoding) {
    const total = job.totalFrames;
    const current = job.currentFrame;
    const percent = total > 0 ? Math.floor((100 * current) / total) : 0;
    return `MP4を書き出しています\n${current} / ${total}f\n${percent}%`;
  }
  if (job.phase === EXPORT_PHASE.finalizing) {
    return "MP4を組み立てています…";
  }
  if (job.phase === EXPORT_PHASE.completed) {
    const parts = ["書き出し完了"];
    if (job.fileName) {
      parts.push(job.fileName);
    }
    const facts = [];
    if (job.totalFrames > 0) {
      facts.push(`${job.totalFrames}f`);
    }
    if (job.byteSize > 0) {
      facts.push(formatExportByteSize(job.byteSize));
    }
    if (job.elapsedMs > 0) {
      facts.push(formatExportElapsed(job.elapsedMs));
    }
    if (facts.length > 0) {
      parts.push(facts.join(" / "));
    }
    return parts.join("\n");
  }
  if (job.phase === EXPORT_PHASE.cancelled) {
    return "書き出しをキャンセルしました";
  }
  if (job.phase === EXPORT_PHASE.error) {
    return job.message || "書き出しに失敗しました。";
  }
  return job.message || "";
}
