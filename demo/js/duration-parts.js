import {
  formatDuration,
  framesToParts,
  parseDurationInput,
} from "./duration.js?v=fw-1";

export function joinDurationParts(secondsRaw, framesRaw) {
  const seconds = String(secondsRaw ?? "").trim();
  const frames = String(framesRaw ?? "").trim();
  if (!seconds && !frames) {
    return "";
  }
  return `${seconds || "0"}+${frames || "0"}`;
}

export function parseDurationParts(secondsRaw, framesRaw) {
  return parseDurationInput(joinDurationParts(secondsRaw, framesRaw));
}

export function readDurationFields(secondsEl, framesEl, combinedEl) {
  const duration = parseDurationParts(secondsEl?.value, framesEl?.value);
  if (combinedEl) {
    combinedEl.value = duration.ok
      ? formatDuration(duration.durationFrames)
      : joinDurationParts(secondsEl?.value, framesEl?.value);
  }
  return duration;
}

export function applyDurationParts(secondsEl, framesEl, combinedEl, durationFrames) {
  if (!secondsEl || !framesEl) {
    return;
  }
  if (durationFrames == null || durationFrames === "") {
    secondsEl.value = "";
    framesEl.value = "";
    if (combinedEl) {
      combinedEl.value = "";
    }
    return;
  }
  const parts = framesToParts(Number(durationFrames));
  secondsEl.value = String(parts.seconds);
  framesEl.value = String(parts.frames).padStart(2, "0");
  if (combinedEl) {
    combinedEl.value = formatDuration(Number(durationFrames));
  }
}

export function syncDurationParts(secondsEl, framesEl, combinedEl) {
  if (!combinedEl) {
    return;
  }
  combinedEl.value = joinDurationParts(secondsEl?.value, framesEl?.value);
}
