import { sheetCountForDuration } from "./timesheet-layout.js?v=ts-0";
import { cloneStrokes } from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";

export const TIMESHEET_STALE_MESSAGE =
  "タイムシートの内容が変更されています。手書きを確認してください。";

const MAX_SHEETS_PER_CUT = 200;
export const TIMESHEET_MAX_STROKES_PER_SHEET = 2000;
export const TIMESHEET_MAX_POINTS_PER_STROKE = 20000;
const MAX_STROKES_PER_SHEET = TIMESHEET_MAX_STROKES_PER_SHEET;
const MAX_POINTS_PER_STROKE = TIMESHEET_MAX_POINTS_PER_STROKE;

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isNormalizedCoord(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function clonePose(pose) {
  return {
    x: Number.isFinite(pose?.x) ? pose.x : null,
    y: Number.isFinite(pose?.y) ? pose.y : null,
    scale: Number.isFinite(pose?.scale) ? pose.scale : null,
  };
}

export function hashTimesheetSource(value) {
  const text = JSON.stringify(value ?? null);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function timesheetSourceFingerprintPayload({
  cut,
  timeline,
  motions = [],
  episodeNumber = "",
  title = "",
  sheetIndex = 0,
} = {}) {
  const durationFrames = Number.isInteger(cut?.durationFrames) ? cut.durationFrames : null;
  const placements = [...(timeline?.placements ?? [])]
    .map((placement) => ({
      id: String(placement?.id ?? ""),
      panelId: String(placement?.panelId ?? ""),
      startFrame: Number.isInteger(placement?.startFrame) ? placement.startFrame : null,
      durationFrames: Number.isInteger(placement?.durationFrames)
        ? placement.durationFrames
        : null,
    }))
    .sort((left, right) => {
      const byStart = (left.startFrame ?? 0) - (right.startFrame ?? 0);
      return byStart !== 0 ? byStart : left.id.localeCompare(right.id);
    });
  const motionList = [...(motions ?? [])]
    .map((motion) => ({
      panelId: String(motion?.panelId ?? ""),
      from: clonePose(motion?.from),
      to: clonePose(motion?.to),
      preFixFrames: Number.isInteger(motion?.preFixFrames) ? motion.preFixFrames : 0,
      postFixFrames: Number.isInteger(motion?.postFixFrames) ? motion.postFixFrames : 0,
    }))
    .sort((left, right) => left.panelId.localeCompare(right.panelId));
  return {
    cutId: cut?.id ?? null,
    cutNumber: String(cut?.cutNumber ?? ""),
    durationFrames,
    panelIds: [...(cut?.panelIds ?? [])],
    placements,
    motions: motionList,
    episodeNumber: String(episodeNumber ?? ""),
    title: String(title ?? ""),
    sheetTotal: durationFrames ? sheetCountForDuration(durationFrames) : 0,
    sheetIndex: Math.max(0, Number(sheetIndex) || 0),
  };
}

export function timesheetSourceFingerprint(input) {
  return hashTimesheetSource(timesheetSourceFingerprintPayload(input));
}

export function sanitizeTimesheetStroke(stroke) {
  if (!stroke || typeof stroke !== "object") {
    return null;
  }
  if (stroke.tool != null && stroke.tool !== "pen") {
    return null;
  }
  const width = Number(stroke.width);
  if (!Number.isFinite(width) || width <= 0 || width > 1) {
    return null;
  }
  if (!Array.isArray(stroke.points) || stroke.points.length === 0) {
    return null;
  }
  if (stroke.points.length > MAX_POINTS_PER_STROKE) {
    return null;
  }
  const points = [];
  for (const point of stroke.points) {
    if (!isNormalizedCoord(point?.x) || !isNormalizedCoord(point?.y)) {
      return null;
    }
    points.push({ x: point.x, y: point.y });
  }
  return {
    tool: "pen",
    width,
    points,
  };
}

export function sanitizeTimesheetSheetAnnotation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  if (!Array.isArray(value.strokes)) {
    return null;
  }
  if (value.strokes.length > MAX_STROKES_PER_SHEET) {
    return null;
  }
  const strokes = [];
  for (const stroke of value.strokes) {
    const clean = sanitizeTimesheetStroke(stroke);
    if (!clean) {
      return null;
    }
    strokes.push(clean);
  }
  if (strokes.length === 0) {
    return null;
  }
  const sourceFingerprint = isNonEmptyString(value.sourceFingerprint)
    ? String(value.sourceFingerprint)
    : "";
  return {
    strokes,
    sourceFingerprint,
  };
}

export function sanitizeTimesheetAnnotations(raw) {
  if (raw == null) {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const next = {};
  for (const [cutId, cutValue] of Object.entries(raw)) {
    if (!isNonEmptyString(cutId)) {
      continue;
    }
    const sheetsRaw = cutValue?.sheets && typeof cutValue.sheets === "object"
      ? cutValue.sheets
      : cutValue && typeof cutValue === "object" && !Array.isArray(cutValue)
        ? cutValue
        : null;
    if (!sheetsRaw || Array.isArray(sheetsRaw)) {
      continue;
    }
    const sheets = {};
    for (const [sheetKey, sheetValue] of Object.entries(sheetsRaw)) {
      if (!/^\d+$/.test(sheetKey)) {
        continue;
      }
      const sheetIndex = Number(sheetKey);
      if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex >= MAX_SHEETS_PER_CUT) {
        continue;
      }
      const sheet = sanitizeTimesheetSheetAnnotation(sheetValue);
      if (!sheet) {
        continue;
      }
      sheets[String(sheetIndex)] = sheet;
    }
    if (Object.keys(sheets).length > 0) {
      next[cutId] = { sheets };
    }
  }
  return next;
}

export function serializeTimesheetAnnotations(raw) {
  return sanitizeTimesheetAnnotations(raw);
}

let loadedAnnotations = {};

export function loadTimesheetAnnotations(raw) {
  loadedAnnotations = sanitizeTimesheetAnnotations(raw);
  return loadedAnnotations;
}

export function clearTimesheetAnnotations() {
  loadedAnnotations = {};
}

export function getTimesheetAnnotation(cutId, sheetIndex) {
  if (!isNonEmptyString(cutId)) {
    return null;
  }
  const sheet = loadedAnnotations[cutId]?.sheets?.[String(Math.max(0, Number(sheetIndex) || 0))];
  return sheet
    ? {
        strokes: cloneStrokes(sheet.strokes),
        sourceFingerprint: sheet.sourceFingerprint,
      }
    : null;
}

export function setTimesheetAnnotation(cutId, sheetIndex, { strokes, sourceFingerprint } = {}) {
  if (!isNonEmptyString(cutId)) {
    return;
  }
  const index = String(Math.max(0, Number(sheetIndex) || 0));
  const sheet = sanitizeTimesheetSheetAnnotation({
    strokes,
    sourceFingerprint,
  });
  if (!sheet) {
    removeTimesheetAnnotation(cutId, Number(index));
    return;
  }
  const current = loadedAnnotations[cutId] ?? { sheets: {} };
  loadedAnnotations = {
    ...loadedAnnotations,
    [cutId]: {
      sheets: {
        ...current.sheets,
        [index]: sheet,
      },
    },
  };
}

export function removeTimesheetAnnotation(cutId, sheetIndex) {
  if (!loadedAnnotations[cutId]) {
    return;
  }
  const index = String(Math.max(0, Number(sheetIndex) || 0));
  const sheets = { ...loadedAnnotations[cutId].sheets };
  delete sheets[index];
  if (Object.keys(sheets).length === 0) {
    const next = { ...loadedAnnotations };
    delete next[cutId];
    loadedAnnotations = next;
    return;
  }
  loadedAnnotations = {
    ...loadedAnnotations,
    [cutId]: { sheets },
  };
}

export function removeTimesheetCutAnnotations(cutId) {
  if (!loadedAnnotations[cutId]) {
    return;
  }
  const next = { ...loadedAnnotations };
  delete next[cutId];
  loadedAnnotations = next;
}

export function serializeLoadedTimesheetAnnotations() {
  return serializeTimesheetAnnotations(loadedAnnotations);
}

export function timesheetAnnotationCutIds() {
  return Object.keys(loadedAnnotations);
}
