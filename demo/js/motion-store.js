import { asciiDigits } from "./ascii-digits.js?v=fw-1";

function clonePose(pose) {
  return {
    x: pose.x,
    y: pose.y,
    scale: pose.scale,
  };
}

export function fixFramesOf(motion) {
  const pre = motion?.preFixFrames;
  const post = motion?.postFixFrames;
  return {
    preFixFrames: Number.isInteger(pre) && pre >= 0 ? pre : 0,
    postFixFrames: Number.isInteger(post) && post >= 0 ? post : 0,
  };
}

export function isLegacyPanelMotion(motion) {
  return Boolean(motion?.panelId);
}

export function isCutMotion(motion) {
  return Boolean(motion && !motion.panelId && motion.from && motion.to);
}

export function isLegacyMotionSet(set) {
  return (set?.motions ?? []).some(isLegacyPanelMotion);
}

export function cutMotionOf(set) {
  if (!set || isLegacyMotionSet(set)) {
    return null;
  }
  const motion = (set.motions ?? []).find(isCutMotion);
  return motion ? cloneMotion(motion) : null;
}

function cloneMotion(motion) {
  const { preFixFrames, postFixFrames } = fixFramesOf(motion);
  const cloned = {
    from: clonePose(motion.from),
    to: clonePose(motion.to),
    preFixFrames,
    postFixFrames,
  };
  if (motion.panelId) {
    cloned.panelId = motion.panelId;
  }
  return cloned;
}

function cloneSet(set) {
  return {
    cutId: set.cutId,
    motions: set.motions.map(cloneMotion),
  };
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function validatePose(pose) {
  if (!pose) {
    return { ok: false, message: "画角がありません。" };
  }
  if (!isFiniteNumber(pose.x) || !isFiniteNumber(pose.y)) {
    return { ok: false, message: "画角の位置が不正です。" };
  }
  if (pose.x < 0 || pose.x > 1 || pose.y < 0 || pose.y > 1) {
    return { ok: false, message: "画角の位置は 0〜1 にしてください。" };
  }
  if (!isFiniteNumber(pose.scale) || pose.scale < 1) {
    return { ok: false, message: "scale は 1 以上にしてください。" };
  }
  return { ok: true };
}

export function parseFixFrames(raw) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: "FIXは0以上の整数で入力してください。" };
  }
  if (!/^[0-9]+$/.test(trimmed)) {
    return { ok: false, message: "FIXは0以上の整数で入力してください。" };
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 0) {
    return { ok: false, message: "FIXは0以上の整数で入力してください。" };
  }
  return { ok: true, value };
}

export function deriveMotionWindow(panelStart, panelLast, motion) {
  const { preFixFrames, postFixFrames } = fixFramesOf(motion);
  return {
    panelStart,
    panelLast,
    preFixFrames,
    postFixFrames,
    motionStart: panelStart + preFixFrames,
    motionLast: panelLast - postFixFrames,
  };
}

export function canFitMotionWindow(panelStart, panelLast, motion) {
  if (!canSampleMotion(panelStart, panelLast)) {
    return false;
  }
  const { motionStart, motionLast } = deriveMotionWindow(
    panelStart,
    panelLast,
    motion,
  );
  return canSampleMotion(motionStart, motionLast);
}

export function validateMotionWindowForRanges(ranges, motion) {
  const applicable = (ranges ?? []).filter((range) =>
    canSampleMotion(range.startFrame, range.lastFrame),
  );
  for (const range of applicable) {
    if (!canFitMotionWindow(range.startFrame, range.lastFrame, motion)) {
      return {
        ok: false,
        message:
          "Motion本体が2フレーム未満になるため、前FIX/後FIXを保存できません。",
      };
    }
  }
  return { ok: true };
}

export function validateMotion(motion) {
  if (motion?.panelId !== undefined && motion?.panelId !== null && !motion.panelId) {
    return { ok: false, message: "Panelが見つかりません。" };
  }
  const from = validatePose(motion.from);
  if (!from.ok) {
    return from;
  }
  const to = validatePose(motion.to);
  if (!to.ok) {
    return to;
  }
  if (
    motion.preFixFrames !== undefined &&
    motion.preFixFrames !== null &&
    !(Number.isInteger(motion.preFixFrames) && motion.preFixFrames >= 0)
  ) {
    return { ok: false, message: "前FIXは0以上の整数にしてください。" };
  }
  if (
    motion.postFixFrames !== undefined &&
    motion.postFixFrames !== null &&
    !(Number.isInteger(motion.postFixFrames) && motion.postFixFrames >= 0)
  ) {
    return { ok: false, message: "後FIXは0以上の整数にしてください。" };
  }
  return { ok: true };
}

export function posesEqual(a, b, epsilon = 0.0001) {
  if (!a || !b) {
    return false;
  }
  return (
    Math.abs(a.x - b.x) <= epsilon &&
    Math.abs(a.y - b.y) <= epsilon &&
    Math.abs(a.scale - b.scale) <= epsilon
  );
}

export function motionsEqual(a, b) {
  if (!a || !b) {
    return false;
  }
  const af = fixFramesOf(a);
  const bf = fixFramesOf(b);
  return (
    (a.panelId ?? null) === (b.panelId ?? null) &&
    posesEqual(a.from, b.from) &&
    posesEqual(a.to, b.to) &&
    af.preFixFrames === bf.preFixFrames &&
    af.postFixFrames === bf.postFixFrames
  );
}

export function motionLabel(from, to) {
  if (!from || !to) {
    return "Motionなし";
  }
  const pan = Math.hypot(to.x - from.x, to.y - from.y) > 0.02;
  const zoomIn = to.scale > from.scale + 0.04;
  const zoomOut = to.scale < from.scale - 0.04;
  if (pan && zoomIn) {
    return "PAN+TU";
  }
  if (pan && zoomOut) {
    return "PAN+TB";
  }
  if (zoomIn) {
    return "TU";
  }
  if (zoomOut) {
    return "TB";
  }
  if (pan) {
    return "PAN";
  }
  return "静止";
}

export function canSampleMotion(startFrame, lastFrame) {
  return (
    Number.isInteger(startFrame) &&
    Number.isInteger(lastFrame) &&
    lastFrame - startFrame >= 1
  );
}

export function samplePose(from, to, localFrame, startFrame, lastFrame) {
  if (!canSampleMotion(startFrame, lastFrame) || !from || !to) {
    return null;
  }
  let t = (localFrame - startFrame) / (lastFrame - startFrame);
  if (t < 0) {
    t = 0;
  }
  if (t > 1) {
    t = 1;
  }
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    scale: from.scale + (to.scale - from.scale) * t,
  };
}

export function sampleMotionOnRange(
  from,
  to,
  localFrame,
  panelStart,
  panelLast,
  motion,
) {
  if (!canFitMotionWindow(panelStart, panelLast, motion) || !from || !to) {
    return null;
  }
  const { motionStart, motionLast } = deriveMotionWindow(
    panelStart,
    panelLast,
    motion,
  );
  if (localFrame < motionStart) {
    return clonePose(from);
  }
  if (localFrame > motionLast) {
    return clonePose(to);
  }
  return samplePose(from, to, localFrame, motionStart, motionLast);
}

export const MIN_MOTION_SCALE = 1;
export const MAX_MOTION_SCALE_INPUT = 16;

export function motionProgress(localFrame, startFrame, lastFrame) {
  if (!canSampleMotion(startFrame, lastFrame)) {
    return null;
  }
  const t = (localFrame - startFrame) / (lastFrame - startFrame);
  if (t < 0) {
    return 0;
  }
  if (t > 1) {
    return 1;
  }
  return t;
}

export function resolveMotionAtFrame({
  motion,
  localFrame,
  startFrame,
  lastFrame,
} = {}) {
  if (!motion) {
    return null;
  }
  return sampleMotionOnRange(
    motion.from,
    motion.to,
    localFrame,
    startFrame,
    lastFrame,
    motion,
  );
}

export function scaleToPercent(scale) {
  const value = Number(scale);
  if (!Number.isFinite(value)) {
    return 100;
  }
  return Math.round(value * 100);
}

export function formatNormCoord(value) {
  if (!Number.isFinite(value)) {
    return "";
  }
  return String(Math.round(value * 1000) / 1000);
}

export function parseNormCoordInput(raw, label) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: `${label}を入力してください。` };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    return { ok: false, message: `${label}は有限の数値にしてください。` };
  }
  if (value < 0 || value > 1) {
    return { ok: false, message: `${label}は 0〜1 にしてください。` };
  }
  return { ok: true, value };
}

export function parseScalePercentInput(raw) {
  const trimmed = asciiDigits(String(raw ?? "").trim());
  if (!trimmed) {
    return { ok: false, message: "Scaleを入力してください。" };
  }
  const percent = Number(trimmed);
  if (!Number.isFinite(percent)) {
    return { ok: false, message: "Scaleは有限の数値にしてください。" };
  }
  const scale = percent / 100;
  if (scale < MIN_MOTION_SCALE) {
    return { ok: false, message: "Scaleは 100% 以上にしてください。" };
  }
  if (scale > MAX_MOTION_SCALE_INPUT) {
    return {
      ok: false,
      message: `Scaleは ${MAX_MOTION_SCALE_INPUT * 100}% 以下にしてください。`,
    };
  }
  return { ok: true, scale, percent };
}

export function createMotionStore() {
  const sets = new Map();

  function ensureSet(cutId) {
    let current = sets.get(cutId);
    if (!current) {
      current = { cutId, motions: [] };
      sets.set(cutId, current);
    }
    return current;
  }

  function prune(cutId) {
    const current = sets.get(cutId);
    if (current && current.motions.length === 0) {
      sets.delete(cutId);
    }
  }

  function get(cutId, panelId) {
    const current = sets.get(cutId);
    const motion = current?.motions.find((item) => item.panelId === panelId);
    return motion ? cloneMotion(motion) : null;
  }

  function getCut(cutId) {
    return cutMotionOf(sets.get(cutId));
  }

  function isLegacyCut(cutId) {
    return isLegacyMotionSet(sets.get(cutId));
  }

  function listByCutId(cutId) {
    const current = sets.get(cutId);
    return current ? current.motions.map(cloneMotion) : [];
  }

  function listAll() {
    return [...sets.values()].map(cloneSet);
  }

  function upsert(cutId, motion) {
    const checked = validateMotion(motion);
    if (!checked.ok) {
      return checked;
    }
    const current = ensureSet(cutId);
    const next = cloneMotion(motion);
    if (!next.panelId) {
      if (isLegacyMotionSet(current) && current.motions.length > 0) {
        return {
          ok: false,
          message: "旧形式のPanel MotionがあるCutへ、Cut Motionを自動では書き込みません。",
        };
      }
      current.motions = [next];
      return { ok: true, motion: cloneMotion(next) };
    }
    if (current.motions.some(isCutMotion)) {
      return {
        ok: false,
        message: "Cut MotionがあるCutへ、旧形式のPanel Motionは書き込みません。",
      };
    }
    const index = current.motions.findIndex((item) => item.panelId === next.panelId);
    if (index === -1) {
      current.motions.push(next);
    } else {
      current.motions[index] = next;
    }
    return { ok: true, motion: cloneMotion(next) };
  }

  function upsertCut(cutId, motion) {
    return upsert(cutId, {
      from: motion.from,
      to: motion.to,
      preFixFrames: motion.preFixFrames,
      postFixFrames: motion.postFixFrames,
    });
  }

  function removeCut(cutId) {
    const current = sets.get(cutId);
    if (!current || isLegacyMotionSet(current)) {
      return false;
    }
    return sets.delete(cutId);
  }

  function remove(cutId, panelId) {
    const current = sets.get(cutId);
    if (!current || !isLegacyMotionSet(current)) {
      return false;
    }
    const next = current.motions.filter((item) => item.panelId !== panelId);
    if (next.length === current.motions.length) {
      return false;
    }
    current.motions = next;
    prune(cutId);
    return true;
  }

  function removeByCutId(cutId) {
    return sets.delete(cutId);
  }

  function removePanelFromAll(panelId) {
    for (const cutId of [...sets.keys()]) {
      remove(cutId, panelId);
    }
  }

  function clear() {
    sets.clear();
  }

  return {
    get,
    getCut,
    isLegacyCut,
    listByCutId,
    listAll,
    upsert,
    upsertCut,
    remove,
    removeCut,
    removeByCutId,
    removePanelFromAll,
    clear,
  };
}
