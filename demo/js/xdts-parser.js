import { FRAMES_PER_SECOND } from "./duration.js";

export const XDTS_PREAMBLE = "exchangeDigitalTimeSheet Save Data";
export const XDTS_NULL_CELL = "SYMBOL_NULL_CELL";
export const XDTS_MAX_BYTES = 2 * 1024 * 1024;
export const XDTS_MAX_DURATION_FRAMES = 144 * 50;
export const XDTS_MAX_TRACKS = 48;
export const XDTS_MAX_EVENTS_PER_TRACK = 8000;
export const XDTS_MAX_VALUE_LENGTH = 64;
export const XDTS_MAX_NAME_LENGTH = 80;
export const XDTS_SUPPORTED_VERSION = 5;

function fail(message) {
  return { ok: false, message, warnings: [] };
}

function asFiniteInteger(value) {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || !Number.isFinite(value)) {
      return null;
    }
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || !Number.isFinite(parsed)) {
      return null;
    }
    return parsed;
  }
  return null;
}

function clipString(raw, max) {
  const text = String(raw ?? "");
  if (text.length <= max) {
    return text;
  }
  return text.slice(0, max);
}

function stripPreamble(text) {
  const trimmed = String(text ?? "").replace(/^\uFEFF/, "");
  const firstBreak = trimmed.search(/\r?\n/);
  if (firstBreak === -1) {
    return { preamble: "", jsonText: trimmed.trim() };
  }
  const firstLine = trimmed.slice(0, firstBreak).trim();
  if (firstLine === XDTS_PREAMBLE) {
    return {
      preamble: firstLine,
      jsonText: trimmed.slice(firstBreak + 1).trim(),
    };
  }
  return { preamble: "", jsonText: trimmed.trim() };
}

function headerField(header, key) {
  if (!header || typeof header !== "object" || Array.isArray(header)) {
    return "";
  }
  const value = header[key];
  if (value == null) {
    return "";
  }
  return clipString(value, XDTS_MAX_NAME_LENGTH);
}

function namesForField(timeTable, fieldId) {
  const headers = Array.isArray(timeTable?.timeTableHeaders)
    ? timeTable.timeTableHeaders
    : [];
  const match = headers.find((item) => item && item.fieldId === fieldId);
  return Array.isArray(match?.names) ? match.names : [];
}

function eventValue(dataList, warnings, loc) {
  if (!Array.isArray(dataList) || dataList.length === 0) {
    warnings.push(`${loc}: 値の無いイベントを無視しました。`);
    return { skip: true };
  }
  const first = dataList[0];
  const values = Array.isArray(first?.values) ? first.values : [];
  const raw = values.length > 0 ? values[0] : "";
  if (raw == null) {
    return { value: "", clear: false };
  }
  const text = clipString(raw, XDTS_MAX_VALUE_LENGTH);
  if (text === XDTS_NULL_CELL) {
    return { value: null, clear: true };
  }
  return { value: text, clear: false };
}

function parseTrack(track, { fieldId, names, durationFrames, warnings, loc }) {
  if (!track || typeof track !== "object" || Array.isArray(track)) {
    return fail(`${loc}: track が不正です。`);
  }
  const trackNo = asFiniteInteger(track.trackNo);
  if (trackNo == null || trackNo < 0) {
    return fail(`${loc}: trackNo が不正です。`);
  }
  const name = clipString(names[trackNo] ?? `track-${fieldId}-${trackNo}`, XDTS_MAX_NAME_LENGTH);
  const frames = Array.isArray(track.frames) ? track.frames : [];
  if (frames.length > XDTS_MAX_EVENTS_PER_TRACK) {
    return fail(
      `${loc}: イベントが多すぎます（上限 ${XDTS_MAX_EVENTS_PER_TRACK}）。`,
    );
  }
  const events = [];
  const seen = new Set();
  for (let i = 0; i < frames.length; i += 1) {
    const item = frames[i];
    const eventLoc = `${loc} track ${trackNo} event ${i}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return fail(`${eventLoc}: 形が不正です。`);
    }
    const frame = asFiniteInteger(item.frame);
    if (frame == null) {
      return fail(`${eventLoc}: frame が整数ではありません。`);
    }
    if (frame < 0) {
      return fail(`${eventLoc}: 負の frame は扱えません。`);
    }
    if (seen.has(frame)) {
      warnings.push(`${eventLoc}: frame ${frame} が重複しているので後着を使います。`);
    }
    seen.add(frame);
    const parsedValue = eventValue(item.data, warnings, eventLoc);
    if (parsedValue.skip) {
      continue;
    }
    const beyondDuration = frame >= durationFrames;
    if (beyondDuration) {
      warnings.push(
        `${name}: frame ${frame} は duration ${durationFrames} の外なので描画しません。`,
      );
    }
    events.push({
      frame,
      value: parsedValue.value,
      clear: Boolean(parsedValue.clear),
      beyondDuration,
    });
  }
  events.sort((a, b) => a.frame - b.frame);
  return {
    ok: true,
    track: {
      id: `${fieldId}:${trackNo}`,
      fieldId,
      trackNo,
      name,
      events,
    },
  };
}

export function parseXdts(text, { fileName = "", byteLength = 0 } = {}) {
  const warnings = [];
  if (byteLength > XDTS_MAX_BYTES || String(text ?? "").length > XDTS_MAX_BYTES) {
    return fail(`XDTSが大きすぎます（上限 ${XDTS_MAX_BYTES} バイト）。`);
  }
  const source = stripPreamble(text);
  if (!source.jsonText) {
    return fail("XDTSが空です。");
  }
  let data;
  try {
    data = JSON.parse(source.jsonText);
  } catch {
    return fail("XDTSのJSONを解釈できません。");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return fail("XDTSのルートがオブジェクトではありません。");
  }
  const version = asFiniteInteger(data.version);
  if (version == null) {
    warnings.push("version が無いので、構造が読める範囲だけ解釈します。");
  } else if (version !== XDTS_SUPPORTED_VERSION) {
    warnings.push(
      `XDTS version ${version} は未検証です。v${XDTS_SUPPORTED_VERSION} として読める項目だけ使います。`,
    );
  }
  const timeTables = Array.isArray(data.timeTables) ? data.timeTables : null;
  if (!timeTables || timeTables.length < 1) {
    return fail("timeTables がありません。");
  }
  if (timeTables.length > 1) {
    warnings.push("複数の timeTables があります。先頭だけを使います。");
  }
  const table = timeTables[0];
  if (!table || typeof table !== "object" || Array.isArray(table)) {
    return fail("timeTables[0] が不正です。");
  }
  const durationFrames = asFiniteInteger(table.duration);
  if (durationFrames == null) {
    return fail("duration が整数ではありません。");
  }
  if (durationFrames < 0) {
    return fail("duration が負です。");
  }
  if (durationFrames === 0) {
    return fail("duration が 0 です。");
  }
  if (durationFrames > XDTS_MAX_DURATION_FRAMES) {
    return fail(
      `duration ${durationFrames} が長すぎます（上限 ${XDTS_MAX_DURATION_FRAMES} frame）。`,
    );
  }
  const fpsRaw =
    table.fps ??
    table.frameRate ??
    data.fps ??
    data.frameRate ??
    data.header?.fps ??
    data.header?.frameRate;
  let fps = FRAMES_PER_SECOND;
  if (fpsRaw != null) {
    const parsedFps = asFiniteInteger(fpsRaw);
    if (parsedFps == null || parsedFps < 1) {
      warnings.push("fps メタデータが不正なので 24fps として扱います。");
    } else if (parsedFps !== FRAMES_PER_SECOND) {
      warnings.push(
        `XDTS の fps は ${parsedFps} です。Timesheet v0 は ${FRAMES_PER_SECOND}fps のみなので、frame 数はそのまま 24fps 紙面へ置きます。`,
      );
      fps = parsedFps;
    } else {
      fps = parsedFps;
    }
  }
  const fields = Array.isArray(table.fields) ? table.fields : [];
  const tracks = [];
  for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
    const field = fields[fieldIndex];
    if (!field || typeof field !== "object" || Array.isArray(field)) {
      return fail(`fields[${fieldIndex}] が不正です。`);
    }
    const fieldId = asFiniteInteger(field.fieldId);
    if (fieldId == null || fieldId < 0) {
      return fail(`fields[${fieldIndex}].fieldId が不正です。`);
    }
    const fieldTracks = Array.isArray(field.tracks) ? field.tracks : [];
    const names = namesForField(table, fieldId);
    for (let trackIndex = 0; trackIndex < fieldTracks.length; trackIndex += 1) {
      if (tracks.length >= XDTS_MAX_TRACKS) {
        return fail(`track が多すぎます（上限 ${XDTS_MAX_TRACKS}）。`);
      }
      const parsed = parseTrack(fieldTracks[trackIndex], {
        fieldId,
        names,
        durationFrames,
        warnings,
        loc: `field ${fieldId}`,
      });
      if (!parsed.ok) {
        return parsed;
      }
      tracks.push(parsed.track);
    }
  }

  return {
    ok: true,
    message: "",
    warnings,
    sourceName: String(fileName ?? ""),
    preamble: source.preamble,
    version: version ?? null,
    extraTopKeys: Object.keys(data).filter(
      (key) => !["header", "timeTables", "version"].includes(key),
    ),
    metadata: {
      episode: headerField(data.header, "episode"),
      title: headerField(data.header, "title"),
      cut: headerField(data.header, "cut"),
      scene: headerField(data.header, "scene"),
      name: clipString(table.name ?? "", XDTS_MAX_NAME_LENGTH),
      durationFrames,
      fps,
    },
    tracks,
  };
}

export function parseXdtsFile(fileText, file) {
  return parseXdts(fileText, {
    fileName: file?.name ?? "",
    byteLength: file?.size ?? String(fileText ?? "").length,
  });
}
