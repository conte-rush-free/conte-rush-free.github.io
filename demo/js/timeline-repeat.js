import { createPlacementId } from "./timeline-store.js?v=web-cards-1";
import { asciiDigits } from "./ascii-digits.js?v=fw-1";

export function parseHoldFrames(raw) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: "holdFramesを入力してください。" };
  }
  if (!/^[0-9]+$/.test(trimmed)) {
    return {
      ok: false,
      message: "holdFramesは1以上の整数で入力してください。",
    };
  }
  const holdFrames = Number(trimmed);
  if (!Number.isInteger(holdFrames) || holdFrames < 1) {
    return {
      ok: false,
      message: "holdFramesは1以上の整数で入力してください。",
    };
  }
  return { ok: true, holdFrames };
}

export function collapseConsecutive(placements) {
  const sorted = [...(placements ?? [])].sort((a, b) => {
    if (a.startFrame !== b.startFrame) {
      return a.startFrame - b.startFrame;
    }
    return String(a.id ?? "").localeCompare(String(b.id ?? ""));
  });
  const collapsed = [];
  for (const placement of sorted) {
    const previous = collapsed[collapsed.length - 1];
    if (previous && previous.panelId === placement.panelId) {
      const previousEnd =
        previous.startFrame +
        (Number.isInteger(previous.durationFrames) ? previous.durationFrames : 0);
      const nextEnd =
        placement.startFrame +
        (Number.isInteger(placement.durationFrames) ? placement.durationFrames : 0);
      if (Number.isInteger(previous.durationFrames) || Number.isInteger(placement.durationFrames)) {
        const end = Math.max(
          previousEnd || previous.startFrame + 1,
          nextEnd || placement.startFrame + 1,
        );
        previous.durationFrames = Math.max(1, end - previous.startFrame);
      }
      continue;
    }
    collapsed.push({ ...placement });
  }
  return collapsed;
}

export function expandRepeat(sequence, holdFrames, durationFrames) {
  if (!Array.isArray(sequence) || sequence.length === 0) {
    return { ok: false, message: "所属Panelがありません。" };
  }
  if (!Number.isInteger(holdFrames) || holdFrames < 1) {
    return {
      ok: false,
      message: "holdFramesは1以上の整数で入力してください。",
    };
  }
  if (!Number.isInteger(durationFrames) || durationFrames < 1) {
    return { ok: false, message: "総尺が不正です。" };
  }

  const generated = [];
  let t = 0;
  let index = 0;
  while (t < durationFrames) {
    const span = Math.min(holdFrames, durationFrames - t);
    generated.push({
      id: createPlacementId(),
      panelId: sequence[index % sequence.length],
      startFrame: t,
      durationFrames: span,
    });
    t += holdFrames;
    index += 1;
  }

  return { ok: true, placements: collapseConsecutive(generated) };
}
