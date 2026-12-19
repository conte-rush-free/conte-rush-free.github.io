function isNonEmptyString(value) {
  return typeof value === "string" && value.trim() !== "";
}

function isNormalizedRect(item) {
  if (!item || typeof item !== "object") {
    return false;
  }
  for (const key of ["x", "y", "width", "height"]) {
    if (!Number.isFinite(item[key]) || item[key] < 0 || item[key] > 1) {
      return false;
    }
  }
  return item.width > 0 && item.height > 0;
}

export function serializeProvisionalFrame(draft) {
  if (!draft || typeof draft !== "object") {
    return null;
  }
  const id = String(draft.id ?? "").trim();
  if (!id) {
    return null;
  }
  if (!Number.isInteger(draft.pageNumber) || draft.pageNumber < 1) {
    return null;
  }
  if (!isNormalizedRect(draft)) {
    return null;
  }
  const source = String(draft.source ?? "").trim();
  if (!source) {
    return null;
  }
  const frame = {
    id,
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
    source,
  };
  if (draft.pictureRuleOutsetApplied === true) {
    frame.pictureRuleOutsetApplied = true;
  }
  if (isNormalizedRect(draft.raw)) {
    frame.raw = {
      x: draft.raw.x,
      y: draft.raw.y,
      width: draft.raw.width,
      height: draft.raw.height,
    };
  }
  return frame;
}

export function serializeProvisionalFrames(drafts) {
  const frames = [];
  const seen = new Set();
  for (const draft of drafts ?? []) {
    const frame = serializeProvisionalFrame(draft);
    if (!frame || seen.has(frame.id)) {
      continue;
    }
    seen.add(frame.id);
    frames.push(frame);
  }
  return frames;
}

export function validateProvisionalFramesField(value) {
  if (value == null) {
    return { ok: true, frames: [] };
  }
  if (!Array.isArray(value)) {
    return { ok: false, message: "仮Frame一覧が不正です。" };
  }
  const frames = [];
  const seen = new Set();
  for (const item of value) {
    const frame = serializeProvisionalFrame(item);
    if (!frame) {
      return { ok: false, message: "仮Frameの内容が不正です。" };
    }
    if (seen.has(frame.id)) {
      return { ok: false, message: "仮Frame idが重複しています。" };
    }
    seen.add(frame.id);
    frames.push(frame);
  }
  return { ok: true, frames };
}

export function restoreProvisionalFrames(value, { pageCount = null } = {}) {
  const checked =
    value == null
      ? { ok: true, frames: [] }
      : validateProvisionalFramesField(value);
  const source = checked.ok ? checked.frames : [];
  const frames = [];
  let droppedOutOfRange = 0;
  for (const frame of source) {
    if (Number.isInteger(pageCount) && frame.pageNumber > pageCount) {
      droppedOutOfRange += 1;
      continue;
    }
    frames.push({ ...frame });
  }
  return { frames, droppedOutOfRange };
}

export function readProvisionalFrames(state) {
  return restoreProvisionalFrames(state?.provisionalFrames).frames;
}
