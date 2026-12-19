import { FRAMES_PER_SECOND, formatDuration } from "./duration.js";
import {
  TIMESHEET_FRAMES_PER_SHEET,
  frameToPaper,
  markBoxForFrame,
  sheetCountForDuration,
  sheetCutFrameRange,
} from "./timesheet-layout.js";

export const TRACK_KIND = {
  action: "action",
  cell: "cell",
  camera: "camera",
  unknown: "unknown",
};

export const PAPER_MARK = {
  number: "number",
  continue: "continue",
  emptyStart: "empty-start",
};

export const PAPER_EMPTY_MARK = "×〜";
export const PAPER_INBETWEEN_MARK = "・";
export const PAPER_HIDDEN_VALUES = new Set(["BG"]);
export const PAPER_HIDDEN_TRACKS = new Set(["撮影処理"]);

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const KNOWN_TRACKS = [
  { match: (name) => name === "美術", kind: TRACK_KIND.action, letter: "A" },
  { match: (name) => name === "AB", kind: TRACK_KIND.action, letter: "A" },
  { match: (name) => name === "撮影処理", kind: TRACK_KIND.action, letter: "B" },
  { match: (name) => name === "修PAN", kind: TRACK_KIND.camera, letter: null },
  {
    match: (name) => /^カメラ/.test(name),
    kind: TRACK_KIND.camera,
    letter: null,
  },
];

function nextFreeLetter(used) {
  return LETTERS.find((letter) => !used.has(letter)) ?? null;
}

export function mapXdtsTrack(name, fieldId, used) {
  const known = KNOWN_TRACKS.find((item) => item.match(name));
  if (known) {
    if (known.kind === TRACK_KIND.action && known.letter) {
      used.action.add(known.letter);
    }
    if (known.kind === TRACK_KIND.cell && known.letter) {
      used.cell.add(known.letter);
    }
    if (known.kind === TRACK_KIND.camera) {
      used.camera += 1;
    }
    return {
      kind: known.kind,
      letter: known.letter,
      mapped: true,
      render: true,
    };
  }
  const actionLetter = nextFreeLetter(used.action);
  if (actionLetter) {
    used.action.add(actionLetter);
    return {
      kind: TRACK_KIND.unknown,
      assignedKind: TRACK_KIND.action,
      letter: actionLetter,
      mapped: false,
      render: true,
    };
  }
  const cellLetter = nextFreeLetter(used.cell);
  if (cellLetter) {
    used.cell.add(cellLetter);
    return {
      kind: TRACK_KIND.unknown,
      assignedKind: TRACK_KIND.cell,
      letter: cellLetter,
      mapped: false,
      render: true,
    };
  }
  return {
    kind: TRACK_KIND.unknown,
    assignedKind: null,
    letter: null,
    mapped: false,
    render: false,
  };
}

export function buildXdtsTimesheet(parsed) {
  if (!parsed?.ok) {
    return {
      ok: false,
      message: parsed?.message ?? "XDTSを解釈できません。",
      warnings: parsed?.warnings ?? [],
    };
  }
  const warnings = [...(parsed.warnings ?? [])];
  const fps = parsed.metadata.fps || FRAMES_PER_SECOND;
  if (fps !== FRAMES_PER_SECOND) {
    warnings.push(
      `内部紙面は ${FRAMES_PER_SECOND}fps です。XDTS fps=${fps} の時刻は frame 番号のまま置きます。`,
    );
  }
  const used = {
    action: new Set(),
    cell: new Set(),
    camera: 0,
  };
  const tracks = [];
  let cameraWithEvents = 0;
  for (const track of parsed.tracks) {
    const mapping = mapXdtsTrack(track.name, track.fieldId, used);
    const kind = mapping.assignedKind ?? mapping.kind;
    if (!mapping.mapped) {
      if (mapping.render) {
        warnings.push(
          `未知のトラック「${track.name}」を ${kind.toUpperCase()} ${mapping.letter} に仮置きします。`,
        );
      } else {
        warnings.push(
          `未知のトラック「${track.name}」は v0 の列に入りきらないので描画しません。`,
        );
      }
    }
    const inRangeEvents = track.events.filter(
      (event) => !event.beyondDuration && !event.clear && event.value,
    );
    if (kind === TRACK_KIND.camera && inRangeEvents.length > 0) {
      cameraWithEvents += 1;
    }
    tracks.push({
      ...track,
      kind: mapping.kind,
      renderKind: mapping.render ? kind : TRACK_KIND.unknown,
      letter: mapping.letter,
      render: mapping.render,
      mapped: mapping.mapped,
    });
  }
  if (cameraWithEvents > 1) {
    warnings.push(
      "CAMERA に載る値が複数トラックにあります。v0 は同じ CAMERA 列へ重ねて書きます。",
    );
  }
  const durationFrames = parsed.metadata.durationFrames;
  const sheetTotal = sheetCountForDuration(durationFrames);
  return {
    ok: true,
    message: "",
    warnings,
    sourceName: parsed.sourceName,
    version: parsed.version,
    fps: FRAMES_PER_SECOND,
    sourceFps: fps,
    durationFrames,
    sheetTotal,
    metadata: parsed.metadata,
    header: {
      episodeNumber: parsed.metadata.episode,
      title: parsed.metadata.title,
      cutNumber: parsed.metadata.cut,
      durationLabel: formatDuration(durationFrames),
      sheetTotal,
    },
    tracks,
  };
}

export function xdtsEventsForSheet(track, sheetIndex, durationFrames) {
  const { startFrame, lastFrame } = sheetCutFrameRange(sheetIndex);
  const sheetLast = Math.min(lastFrame, durationFrames - 1);
  return (track.events ?? []).filter((event) => {
    if (event.beyondDuration || event.clear || !event.value) {
      return false;
    }
    return event.frame >= startFrame && event.frame <= sheetLast;
  });
}

export function isPaperHiddenValue(value) {
  return PAPER_HIDDEN_VALUES.has(String(value ?? ""));
}

export function isPaperHiddenTrack(name) {
  return PAPER_HIDDEN_TRACKS.has(String(name ?? ""));
}

function inDurationEvents(events, durationFrames) {
  const unique = [];
  for (const event of events ?? []) {
    if (event.beyondDuration || event.frame < 0 || event.frame >= durationFrames) {
      continue;
    }
    const last = unique[unique.length - 1];
    if (last && last.frame === event.frame) {
      unique[unique.length - 1] = event;
    } else {
      unique.push(event);
    }
  }
  return unique.sort((a, b) => a.frame - b.frame);
}

export function exposureIntervals(events, durationFrames) {
  const unique = inDurationEvents(events, durationFrames);
  const intervals = [];
  for (let i = 0; i < unique.length; i += 1) {
    const event = unique[i];
    const next = unique[i + 1];
    const lastFrame = next ? next.frame - 1 : durationFrames - 1;
    if (lastFrame < event.frame) {
      continue;
    }
    const empty = Boolean(event.clear) || event.value == null || event.value === "";
    intervals.push({
      startFrame: event.frame,
      lastFrame,
      value: empty ? null : String(event.value),
      empty,
    });
  }
  return intervals;
}

function pushMark(marks, track, section, frame, kind, value) {
  const box = markBoxForFrame(frame, section, track.letter ?? "A");
  if (!box) {
    return;
  }
  marks.push({
    kind,
    trackId: track.id,
    name: track.name,
    section,
    letter: track.letter,
    value: value ?? "",
    frame,
    paperRow: frameToPaper(frame).displayRow,
    ...box,
  });
}

function paperMarksForExpandedTrack(marks, track, section, sheetIndex, durationFrames) {
  const { startFrame, lastFrame } = sheetCutFrameRange(sheetIndex);
  const sheetLast = Math.min(lastFrame, durationFrames - 1);
  for (const interval of exposureIntervals(track.events, durationFrames)) {
    if (interval.empty) {
      if (interval.startFrame >= startFrame && interval.startFrame <= sheetLast) {
        pushMark(
          marks,
          track,
          section,
          interval.startFrame,
          PAPER_MARK.emptyStart,
          PAPER_EMPTY_MARK,
        );
      }
      continue;
    }
    if (isPaperHiddenValue(interval.value)) {
      continue;
    }
    const from = Math.max(interval.startFrame, startFrame);
    const to = Math.min(interval.lastFrame, sheetLast);
    for (let frame = from; frame <= to; frame += 1) {
      const isTrueStart = frame === interval.startFrame;
      const isSheetHead = frame === startFrame && interval.startFrame < startFrame;
      if (isTrueStart || isSheetHead) {
        pushMark(marks, track, section, frame, PAPER_MARK.number, interval.value);
      } else {
        pushMark(marks, track, section, frame, PAPER_MARK.continue, "");
      }
    }
  }
}

function paperMarksForSparseTrack(marks, track, section, sheetIndex, durationFrames) {
  for (const event of xdtsEventsForSheet(track, sheetIndex, durationFrames)) {
    if (isPaperHiddenValue(event.value)) {
      continue;
    }
    pushMark(marks, track, section, event.frame, PAPER_MARK.number, event.value);
  }
}

export function paperMarksForSheet(model, sheetIndex) {
  if (!model?.ok) {
    return [];
  }
  const marks = [];
  for (const track of model.tracks) {
    if (!track.render || isPaperHiddenTrack(track.name)) {
      continue;
    }
    const section = track.renderKind;
    if (
      section !== TRACK_KIND.action &&
      section !== TRACK_KIND.cell &&
      section !== TRACK_KIND.camera
    ) {
      continue;
    }
    if (section === TRACK_KIND.camera) {
      paperMarksForSparseTrack(marks, track, section, sheetIndex, model.durationFrames);
      continue;
    }
    paperMarksForExpandedTrack(marks, track, section, sheetIndex, model.durationFrames);
  }
  return marks;
}

export function textMarksForSheet(model, sheetIndex) {
  return paperMarksForSheet(model, sheetIndex);
}

export function buildXdtsSheetView(model, sheetIndex) {
  if (!model?.ok) {
    return null;
  }
  if (sheetIndex < 0 || sheetIndex >= model.sheetTotal) {
    return null;
  }
  const { startFrame, lastFrame } = sheetCutFrameRange(sheetIndex);
  return {
    sheetIndex,
    sheetNumber: sheetIndex + 1,
    sheetTotal: model.sheetTotal,
    startFrame,
    lastFrame,
    header: {
      ...model.header,
      sheetLabel: `${sheetIndex + 1} / ${model.sheetTotal}`,
    },
    marks: Array.from({ length: TIMESHEET_FRAMES_PER_SHEET }, () => ({
      kind: "empty",
    })),
    cameraClips: [],
    textMarks: textMarksForSheet(model, sheetIndex),
  };
}

export function summarizeXdtsTimesheet(model) {
  if (!model?.ok) {
    return {
      fileName: "",
      cut: "",
      durationLabel: "",
      trackCount: 0,
      warnings: model?.warnings ?? [],
      message: model?.message ?? "",
    };
  }
  return {
    fileName: model.sourceName,
    cut: model.metadata.cut,
    scene: model.metadata.scene,
    name: model.metadata.name,
    durationFrames: model.durationFrames,
    durationLabel: model.header.durationLabel,
    trackCount: model.tracks.length,
    sheetTotal: model.sheetTotal,
    warnings: model.warnings,
    tracks: model.tracks.map((track) => ({
      name: track.name,
      kind: track.renderKind,
      letter: track.letter,
      eventCount: track.events.filter((event) => !event.beyondDuration).length,
    })),
  };
}
