import { parseDurationInput } from "./duration.js?v=fw-1";

const REASON_MATCH = "一致";
const REASON_MISMATCH = "不一致";
const REASON_INVALID = "形式不正";
const REASON_UNREAD = "未読";
const REASON_FAILED = "認識失敗";
const REASON_UNSUPPORTED = "非対応OS";

function copyRgba(pixels) {
  const width = pixels?.width;
  const height = pixels?.height;
  const source = pixels?.data;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || !source) {
    return null;
  }
  const bytes = new Uint8Array(source);
  if (bytes.length !== width * height * 4) return null;
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return { width, height, rgbaBase64: btoa(binary) };
}

function singleLine(image) {
  const lines = Array.isArray(image?.lines) ? image.lines.map((line) => String(line)) : [];
  return lines;
}

export function decideTimeDurationCandidate({
  pageNumber = null,
  rowNumber = null,
  availability = null,
  cell = null,
  ruleBand = null,
} = {}) {
  const cellRaw = singleLine(cell);
  const ruleRaw = singleLine(ruleBand);
  const result = {
    pageNumber,
    rowNumber,
    cellRaw,
    ruleRaw,
    cellFrames: null,
    ruleFrames: null,
    reason: REASON_FAILED,
    candidate: null,
  };
  const statuses = [cell?.status, ruleBand?.status];
  if (availability === "unsupported" || statuses.includes("unsupported")) {
    result.reason = REASON_UNSUPPORTED;
    return result;
  }
  if (availability !== "supported" || statuses.some((status) => status !== "ok" && status !== "unread")) {
    result.reason = REASON_FAILED;
    return result;
  }
  if (statuses.includes("unread") || cellRaw.length === 0 || ruleRaw.length === 0) {
    result.reason = REASON_UNREAD;
    return result;
  }
  if (cellRaw.length !== 1 || ruleRaw.length !== 1) {
    result.reason = REASON_INVALID;
    return result;
  }
  const cellParsed = parseDurationInput(cellRaw[0]);
  const ruleParsed = parseDurationInput(ruleRaw[0]);
  result.cellFrames = cellParsed.ok ? cellParsed.durationFrames : null;
  result.ruleFrames = ruleParsed.ok ? ruleParsed.durationFrames : null;
  if (!cellParsed.ok || !ruleParsed.ok) {
    result.reason = REASON_INVALID;
    return result;
  }
  if (cellParsed.durationFrames !== ruleParsed.durationFrames) {
    result.reason = REASON_MISMATCH;
    return result;
  }
  result.reason = REASON_MATCH;
  result.candidate = { durationFrames: cellParsed.durationFrames };
  return result;
}

function failedCandidate(pageNumber, rowNumber) {
  return decideTimeDurationCandidate({
    pageNumber,
    rowNumber,
    availability: "error",
    cell: { status: "error", lines: [] },
    ruleBand: { status: "error", lines: [] },
  });
}

export function createTimeDurationCandidateSession(invoke) {
  const jobs = [];
  let finished = false;
  return {
    onCutTimeRegion(reading) {
      if (finished || typeof invoke !== "function") return;
      const pageNumber = reading?.pageNumber ?? null;
      const rowNumber = reading?.rowNumber ?? null;
      const cell = copyRgba(reading?.cellPixels);
      const ruleBand = copyRgba(reading?.rulePixels);
      if (!cell || !ruleBand) {
        jobs.push(Promise.resolve(failedCandidate(pageNumber, rowNumber)));
        return;
      }
      jobs.push(Promise.resolve()
        .then(() => invoke("recognize_time_images", {
          payload: { pageNumber, rowNumber, cell, ruleBand },
        }))
        .then((recognized) => {
          if (recognized?.pageNumber !== pageNumber || recognized?.rowNumber !== rowNumber) {
            return failedCandidate(pageNumber, rowNumber);
          }
          return decideTimeDurationCandidate(recognized);
        })
        .catch(() => failedCandidate(pageNumber, rowNumber)));
    },
    finish() {
      finished = true;
      const pending = jobs.splice(0);
      return Promise.all(pending);
    },
  };
}
