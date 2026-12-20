import { STORAGE_UPGRADE_BLOCKED_MESSAGE } from "./persist-errors.js?v=web-stable-1";
import { hashPdfBlob, hashPdfBytes, assertPdfHash, assertCurrentPdfSource, verifyPdfSource, readVerifiedPdfSource } from "./pdf-source-identity.js?v=p-integrity-1";
import {
  buildConterushArchiveBytes,
  parseConterushArchive,
  sanitizeConterushFileName,
/* @web-dev:start */
  setConterushLimitsForTests,
/* @web-dev:end */
} from "./conterush-archive.js?v=web-stable-1";
/* @web-dev:start */
import {
  clearPersistFaults,
  createQuotaPersistError,
  setPersistReadFault,
  setPersistWriteFault,
  throwIfPersistReadFault,
  throwIfPersistWriteFault,
} from "./persist-fault.js";

/* @web-dev:end */
import { deriveSaveKind } from "./save-status.js";
import { withCanonicalDurations } from "./timeline-timing.js";
import {
  serializeProvisionalFrames,
  validateProvisionalFramesField,
} from "./provisional-frames.js";
import {
  serializeAutoAcquire,
  validateAutoAcquireField,
} from "./auto-acquire-state.js";
import { sanitizeTimesheetAnnotations } from "./timesheet-annotations.js?v=p-integrity-1";
import { isMediaPanel, isPdfPanel, sourceDraftIdOf } from "./panel-store.js?v=panel-link-002";
import { PANEL_CANONICAL_PNG_KIND } from "./pdf-panel-canonical-png.js?v=cr491-1";
import { panelSnapshotGeometry } from "./panel-snapshot-pilot.js";
import {
  assertCanOpenExisting,
  assertCanPersist,
  canOpenExisting as policyCanOpenExisting,
  canPersist as policyCanPersist,
  createProjectAccessBlockedError,
  isDemoSession,
} from "./production-permission-policy.js?v=p15-1";
import { isDemoPersistTarget } from "./demo-session.js?v=p15-0";

/* @web-dev:start */
export {
  clearPersistFaults,
  createQuotaPersistError,
  setPersistReadFault,
  setPersistWriteFault,
};


/* @web-dev:end */
export const DRAFT_SCHEMA_VERSION = 2;
export const MIN_STATE_SCHEMA_VERSION = 1;
export const PROJECT_SCHEMA_VERSION = 2;
export const SNAPSHOT_SCHEMA_VERSION = 3;
export const PANEL_SNAPSHOT_KIND = "snapshot";
export { PANEL_CANONICAL_PNG_KIND };
export const UNSUPPORTED_SCHEMA_MESSAGE =
  "未対応のschemaVersionです。保存データを上書きしません。";
export const DRAFT_DB_NAME = "conte-rush-web-demo-150-682";
// Connection barrier: old version-2 clients must close before newer facts can be saved.
// Record schemas/stores are unchanged; never downgrade or rebuild user data.
export const DRAFT_DB_VERSION = 3;
export const DRAFT_AUTOSAVE_MS = 750;
// After a failed persist, retry the latest revision at 2s, 8s, then 30s.
// At most three automatic retries. New schedule() cancels the retry timer,
// resets the attempt counter, and uses the normal debounce instead.
export const DRAFT_RETRY_DELAYS_MS = Object.freeze([2000, 8000, 30000]);
export const RECOVERED_PROJECT_NAME = "Recovered Project";

const PDF_STORE = "pdf";
const STATE_STORE = "state";
const MEDIA_STORE = "media";
const META_STORE = "meta";
const PROJECTS_STORE = "projects";

let dbPromise = null;
/* @web-dev:start */
let testDb = null;
/* @web-dev:end */
let opChain = Promise.resolve();
/* @web-dev:start */
let copyProjectTestHook = null;
let importProjectTestHook = null;
let persistSnapshotTestHook = null;


/* @web-dev:end */
function withLock(fn) {
  const run = opChain.then(fn, fn);
  opChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isBlobValue(value) {
  return typeof Blob !== "undefined" && value instanceof Blob && value.size > 0;
}

function optionalInkLayerFields(entry) {
  const extra = {};
  for (const key of ["paperBlob", "inkBlob"]) {
    if (entry[key] == null) {
      continue;
    }
    if (!isBlobValue(entry[key])) {
      return { ok: false, message: "Panel画像のレイヤーが不正です。" };
    }
    extra[key] = entry[key];
  }
  return { ok: true, extra };
}

export function isQuotaError(error) {
  return (
    error?.name === "QuotaExceededError" ||
    error?.code === 22 ||
    error?.name === "NS_ERROR_DOM_QUOTA_REACHED"
  );
}

export function isSupportedStateSchemaVersion(version) {
  return (
    version === MIN_STATE_SCHEMA_VERSION ||
    version === DRAFT_SCHEMA_VERSION ||
    version === SNAPSHOT_SCHEMA_VERSION
  );
}

export function isSupportedProjectSchemaVersion(version) {
  return (
    version == null ||
    version === PROJECT_SCHEMA_VERSION ||
    version === SNAPSHOT_SCHEMA_VERSION
  );
}

export function isFuturePersistenceSchema({ state, summary } = {}) {
  const stateVersion = state?.schemaVersion;
  const projectVersion = summary?.schemaVersion;
  return (
    (typeof stateVersion === "number" && stateVersion > SNAPSHOT_SCHEMA_VERSION) ||
    (typeof projectVersion === "number" && projectVersion > SNAPSHOT_SCHEMA_VERSION)
  );
}

function unsupportedSchemaError() {
  const error = new Error(UNSUPPORTED_SCHEMA_MESSAGE);
  error.name = "UnsupportedSchemaError";
  return error;
}

function isIsolatedFromPersistedProjects(userId, projectId) {
  return isDemoSession() || isDemoPersistTarget(userId, projectId);
}

function assertPersistedProjectReadable(userId, projectId) {
  if (isIsolatedFromPersistedProjects(userId, projectId) || !policyCanOpenExisting()) {
    throw createProjectAccessBlockedError();
  }
  assertCanOpenExisting();
}

function assertPersistedProjectWritable(userId, projectId) {
  if (isIsolatedFromPersistedProjects(userId, projectId)) {
    throw createProjectAccessBlockedError();
  }
  assertCanPersist();
}

export function createProjectId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `project-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function projectRecordKey(userId, projectId) {
  return `${userId}::${projectId}`;
}

export function legacyMediaKey(userId, panelId) {
  return `${userId}::${panelId}`;
}

export function projectMediaKey(userId, projectId, panelId) {
  return `${userId}::${projectId}::${panelId}`;
}

function splitStorageKey(key) {
  return String(key ?? "").split("::");
}

export function isLegacyMediaKeyForUser(key, userId) {
  const parts = splitStorageKey(key);
  return parts.length === 2 && parts[0] === userId;
}

export function isProjectMediaKeyFor(key, userId, projectId) {
  const parts = splitStorageKey(key);
  return parts.length === 3 && parts[0] === userId && parts[1] === projectId;
}

function legacyMediaKeyRange(userId) {
  return IDBKeyRange.bound(`${userId}::`, `${userId}::\uffff`);
}

function projectMediaKeyRange(userId, projectId) {
  const prefix = `${userId}::${projectId}::`;
  return IDBKeyRange.bound(prefix, `${prefix}\uffff`);
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB error"));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction error"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/* @web-dev:start */
export function setCopyProjectTestHook(hook) {
  copyProjectTestHook = typeof hook === "function" ? hook : null;
}

export function setImportProjectTestHook(hook) {
  importProjectTestHook = typeof hook === "function" ? hook : null;
}

export function setPersistSnapshotTestHook(hook) {
  persistSnapshotTestHook = typeof hook === "function" ? hook : null;
}

async function runCopyProjectTestHook(stage, context) {
  if (typeof copyProjectTestHook !== "function") {
    return;
  }
  await copyProjectTestHook(stage, context);
}

async function runImportProjectTestHook(stage, context) {
  if (typeof importProjectTestHook !== "function") {
    return;
  }
  await importProjectTestHook(stage, context);
}

export function setDraftDbForTests(db) {
  testDb = db ?? null;
  dbPromise = db ? Promise.resolve(db) : null;
}

export function resetDraftDbForTests() {
  testDb = null;
  dbPromise = null;
  copyProjectTestHook = null;
  importProjectTestHook = null;
  persistSnapshotTestHook = null;
  opChain = Promise.resolve();
  setConterushLimitsForTests(null);
}


/* @web-dev:end */
export function openDraftDb() {
/* @web-dev:start */
  if (testDb) {
    return Promise.resolve(testDb);
  }
/* @web-dev:end */
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available."));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DRAFT_DB_NAME, DRAFT_DB_VERSION);
      let abandoned = false;
      request.onblocked = () => {
        abandoned = true;
        dbPromise = null;
        reject(Object.assign(new Error(STORAGE_UPGRADE_BLOCKED_MESSAGE), { name: "StorageUpgradeBlockedError" }));
      };
      request.onupgradeneeded = () => {
        if (abandoned) { request.transaction.abort(); return; }
        const db = request.result;
        if (!db.objectStoreNames.contains(PDF_STORE)) {
          db.createObjectStore(PDF_STORE);
        }
        if (!db.objectStoreNames.contains(STATE_STORE)) {
          db.createObjectStore(STATE_STORE);
        }
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE);
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE);
        }
        if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
          db.createObjectStore(PROJECTS_STORE);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (abandoned) { db.close(); return; }
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("IndexedDB open failed."));
      };
    });
  }
  return dbPromise;
}

function clonePose(pose) {
  return {
    x: pose.x,
    y: pose.y,
    scale: pose.scale,
  };
}

function serializePanelRecord(panel) {
  const copy = { ...panel };
  delete copy.sourceDraftId;
  if (isMediaPanel(panel)) {
    return copy;
  }
  const sourceDraftId = sourceDraftIdOf(panel?.sourceDraftId);
  if (sourceDraftId) {
    copy.sourceDraftId = sourceDraftId;
  }
  return copy;
}

export function serializeProjectState({
  userId,
  projectId,
  currentPage,
  panels,
  cuts,
  timelines,
  motions,
  metadata,
  provisionalFrames,
  autoAcquire,
  timesheetAnnotations,
  sourcePdfSha256,
  researchTrace,
}) {
  const annotations = sanitizeTimesheetAnnotations(timesheetAnnotations);
  const completedAcquire = serializeAutoAcquire(autoAcquire);
  return {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    userId,
    projectId: projectId ?? null,
    updatedAt: new Date().toISOString(),
    currentPage,
    ...(sourcePdfSha256 != null ? { sourcePdfSha256 } : {}),
    panels: (panels ?? []).map(serializePanelRecord),
    cuts: (cuts ?? []).map((cut) => ({
      id: cut.id,
      cutNumber: cut.cutNumber,
      durationFrames: cut.durationFrames,
      panelIds: [...(cut.panelIds ?? [])],
      ...(Number.isInteger(cut.documentOrder) ? { documentOrder: cut.documentOrder } : {}),
      ...(Number.isInteger(cut.pageNumber) ? { pageNumber: cut.pageNumber } : {}),
      ...(Number.isInteger(cut.rowIndex) ? { rowIndex: cut.rowIndex } : {}),
      ...(cut.reviewState ? { reviewState: cut.reviewState } : {}),
      ...(cut.numberOrigin ? { numberOrigin: cut.numberOrigin } : {}),
      ...(Number.isInteger(cut.recognizedNumber) ? { recognizedNumber: cut.recognizedNumber } : {}),
      ...(cut.numberConflict ? { numberConflict: cut.numberConflict } : {}),
      ...(cut.startKey ? { startKey: cut.startKey } : {}),
      ...(typeof cut.insertBeforeCutId === "string"
        && cut.insertBeforeCutId
        && cut.insertBeforeCutId !== cut.id
        ? { insertBeforeCutId: cut.insertBeforeCutId }
        : {}),
    })),
    timelines: (timelines ?? []).map((timeline) => {
      const cut = (cuts ?? []).find((item) => item.id === timeline.cutId);
      const canonical = withCanonicalDurations(
        timeline.placements ?? [],
        cut?.durationFrames,
      );
      return {
        cutId: timeline.cutId,
        placements: canonical.map((item) => ({
          id: item.id,
          panelId: item.panelId,
          startFrame: item.startFrame,
          durationFrames: item.durationFrames,
        })),
      };
    }),
    motions: (motions ?? []).map((set) => ({
      cutId: set.cutId,
      motions: (set.motions ?? []).map((motion) => ({
        panelId: motion.panelId,
        from: clonePose(motion.from),
        to: clonePose(motion.to),
        preFixFrames: motion.preFixFrames,
        postFixFrames: motion.postFixFrames,
      })),
    })),
    metadata: {
      timesheetEpisode: String(metadata?.timesheetEpisode ?? ""),
      timesheetTitle: String(metadata?.timesheetTitle ?? ""),
      selectedCutId: metadata?.selectedCutId ?? null,
      ...(metadata?.cutListMode === "pdf" ? { cutListMode: "pdf" } : {}),
      ...(metadata?.timesheetShowCellNumbers === false
        ? { timesheetShowCellNumbers: false }
        : {}),
    },
    provisionalFrames: serializeProvisionalFrames(provisionalFrames),
    ...(completedAcquire ? { autoAcquire: completedAcquire } : {}),
    ...(Object.keys(annotations).length > 0
      ? { timesheetAnnotations: annotations }
      : {}),
    ...(Array.isArray(researchTrace) && researchTrace.length > 0
      ? { researchTrace }
      : {}),
  };
}

function fail(message) {
  return { ok: false, message };
}

function validatePdfPanel(panel) {
  if (!isNonEmptyString(panel.id)) {
    return fail("Panel idがありません。");
  }
  if (!Number.isInteger(panel.pageNumber) || panel.pageNumber < 1) {
    return fail("PanelのpageNumberが不正です。");
  }
  for (const key of ["x", "y", "width", "height"]) {
    if (!isFiniteNumber(panel[key]) || panel[key] < 0 || panel[key] > 1) {
      return fail("Panelの座標が不正です。");
    }
  }
  if (panel.source !== "manual" && panel.source !== "auto") {
    return fail("PDF Panelのsourceが不正です。");
  }
  return { ok: true };
}

function validateMediaPanel(panel) {
  if (!isNonEmptyString(panel.id)) {
    return fail("Panel idがありません。");
  }
  if (panel.source !== "drawing" && panel.source !== "upload") {
    return fail("画像Panelのsourceが不正です。");
  }
  return { ok: true };
}

function validatePose(pose) {
  if (!pose) {
    return fail("画角がありません。");
  }
  if (!isFiniteNumber(pose.x) || !isFiniteNumber(pose.y)) {
    return fail("画角の位置が不正です。");
  }
  if (pose.x < 0 || pose.x > 1 || pose.y < 0 || pose.y > 1) {
    return fail("画角の位置は 0〜1 にしてください。");
  }
  if (!isFiniteNumber(pose.scale) || pose.scale < 1) {
    return fail("scale は 1 以上にしてください。");
  }
  return { ok: true };
}

export function validateDraft(
  record,
  expectedUserId,
  expectedProjectId = null,
  options = {},
) {
  const requirePdf = options.requirePdf !== false;
  const requireMediaBlobs = options.requireMediaBlobs !== false;
  if (!record || typeof record !== "object") {
    return fail("保存データがありません。");
  }
  const { pdf, state, media } = record;
  if (requirePdf) {
    if (!pdf || !isBlobValue(pdf.blob)) {
      return fail("PDF Blobがありません。");
    }
    if (!isNonEmptyString(pdf.fileName)) {
      return fail("PDFのファイル名がありません。");
    }
    if (!Number.isInteger(pdf.pageCount) || pdf.pageCount < 1) {
      return fail("PDFのページ数が不正です。");
    }
  } else if (pdf?.pageCount != null && (!Number.isInteger(pdf.pageCount) || pdf.pageCount < 1)) {
    return fail("PDFのページ数が不正です。");
  }
  if (!state || typeof state !== "object") {
    return fail("編集状態がありません。");
  }
  if (!isSupportedStateSchemaVersion(state.schemaVersion)) {
    return fail("未対応のschemaVersionです。");
  }
  if (!isNonEmptyString(state.userId) || state.userId !== expectedUserId) {
    return fail("userIdが一致しません。");
  }
  if (
    expectedProjectId &&
    isNonEmptyString(state.projectId) &&
    state.projectId !== expectedProjectId
  ) {
    return fail("projectIdが一致しません。");
  }
  if (!Number.isInteger(state.currentPage) || state.currentPage < 1) {
    return fail("currentPageが不正です。");
  }
  const pageCount = Number.isInteger(pdf?.pageCount) ? pdf.pageCount : null;
  if (pageCount != null && state.currentPage > pageCount) {
    return fail("currentPageがページ数を超えています。");
  }

  const panels = Array.isArray(state.panels) ? state.panels : null;
  const cuts = Array.isArray(state.cuts) ? state.cuts : null;
  const timelines = Array.isArray(state.timelines) ? state.timelines : null;
  const motions = Array.isArray(state.motions) ? state.motions : null;
  if (!panels || !cuts || !timelines || !motions) {
    return fail("編集状態の配列が不正です。");
  }

  const panelIds = new Set();
  const mediaPanels = new Set();
  for (const panel of panels) {
    if (!panel || typeof panel !== "object") {
      return fail("Panelが不正です。");
    }
    if (panelIds.has(panel.id)) {
      return fail("Panel idが重複しています。");
    }
    const checked =
      panel.source === "drawing" || panel.source === "upload"
        ? validateMediaPanel(panel)
        : validatePdfPanel(panel);
    if (!checked.ok) {
      return checked;
    }
    panelIds.add(panel.id);
    if (panel.source === "drawing" || panel.source === "upload") {
      mediaPanels.add(panel.id);
    }
  }

  const mediaEntries = Array.isArray(media) ? media : [];
  const mediaByPanelId = new Map();
  const snapshotsByPanelId = new Map();
  const missingMediaIds = [];
  const panelsById = new Map(panels.map((panel) => [panel.id, panel]));
  for (const entry of mediaEntries) {
    if (!entry || !isNonEmptyString(entry.panelId)) {
      return fail("Panel画像のidが不正です。");
    }
    if (
      mediaByPanelId.has(entry.panelId) ||
      snapshotsByPanelId.has(entry.panelId) ||
      missingMediaIds.includes(entry.panelId)
    ) {
      return fail("Panel画像idが重複しています。");
    }
    if (entry.kind === PANEL_CANONICAL_PNG_KIND) {
      const panel = panelsById.get(entry.panelId);
      if (!panel || !isPdfPanel(panel) || mediaPanels.has(entry.panelId)) {
        return fail("PDF Panelの正式画像が不正です。");
      }
      if (!isBlobValue(entry.blob)) {
        if (requireMediaBlobs) {
          return fail("Panel画像のBlobがありません。");
        }
        missingMediaIds.push(entry.panelId);
        continue;
      }
      if (!isFiniteNumber(entry.width) || entry.width <= 0) {
        return fail("Panel画像の幅が不正です。");
      }
      if (!isFiniteNumber(entry.height) || entry.height <= 0) {
        return fail("Panel画像の高さが不正です。");
      }
      const layers = optionalInkLayerFields(entry);
      if (!layers.ok) {
        return fail(layers.message);
      }
      mediaByPanelId.set(entry.panelId, {
        kind: PANEL_CANONICAL_PNG_KIND,
        blob: entry.blob,
        mimeType: String(entry.mimeType ?? entry.blob.type ?? "image/png"),
        width: entry.width,
        height: entry.height,
        ...layers.extra,
      });
      continue;
    }
    if (entry.kind === PANEL_SNAPSHOT_KIND) {
      const panel = panelsById.get(entry.panelId);
      const geometry = panel ? panelSnapshotGeometry(panel) : "";
      const pdfIdentity = String(state.sourcePdfSha256 ?? "");
      const matches =
        panel &&
        !mediaPanels.has(entry.panelId) &&
        isNonEmptyString(entry.pdfIdentity) &&
        isNonEmptyString(entry.geometry) &&
        entry.geometry === geometry &&
        (!pdfIdentity || entry.pdfIdentity === pdfIdentity) &&
        isBlobValue(entry.blob) &&
        isFiniteNumber(entry.width) &&
        entry.width > 0 &&
        isFiniteNumber(entry.height) &&
        entry.height > 0;
      if (matches) {
        snapshotsByPanelId.set(entry.panelId, {
          panelId: entry.panelId,
          kind: PANEL_SNAPSHOT_KIND,
          blob: entry.blob,
          mimeType: String(entry.mimeType ?? entry.blob.type ?? "image/jpeg"),
          width: entry.width,
          height: entry.height,
          pdfIdentity: entry.pdfIdentity,
          geometry: entry.geometry,
          scale: entry.scale,
          quality: entry.quality,
        });
      }
      continue;
    }
    if (!mediaPanels.has(entry.panelId)) {
      return fail("存在しないPanelの画像があります。");
    }
    if (entry.kind !== "drawing" && entry.kind !== "upload") {
      return fail("Panel画像のkindが不正です。");
    }
    if (!isBlobValue(entry.blob)) {
      if (requireMediaBlobs) {
        return fail("Panel画像のBlobがありません。");
      }
      missingMediaIds.push(entry.panelId);
      continue;
    }
    if (!isFiniteNumber(entry.width) || entry.width <= 0) {
      return fail("Panel画像の幅が不正です。");
    }
    if (!isFiniteNumber(entry.height) || entry.height <= 0) {
      return fail("Panel画像の高さが不正です。");
    }
    const layers = optionalInkLayerFields(entry);
    if (!layers.ok) {
      return fail(layers.message);
    }
    mediaByPanelId.set(entry.panelId, {
      kind: entry.kind,
      blob: entry.blob,
      mimeType: String(entry.mimeType ?? entry.blob.type ?? ""),
      width: entry.width,
      height: entry.height,
      ...layers.extra,
    });
  }
  for (const panelId of mediaPanels) {
    if (!mediaByPanelId.has(panelId)) {
      if (requireMediaBlobs) {
        return fail("手描き/Upload Panelの画像がありません。");
      }
      if (!missingMediaIds.includes(panelId)) {
        missingMediaIds.push(panelId);
      }
    }
  }

  const cutIds = new Set();
  const cutNumbers = new Set();
  for (const cut of cuts) {
    if (!cut || !isNonEmptyString(cut.id)) {
      return fail("Cut idがありません。");
    }
    if (cutIds.has(cut.id)) {
      return fail("Cut idが重複しています。");
    }
    const unreadCut = cut.numberOrigin === "unread" && Number.isInteger(cut.documentOrder);
    if (!isNonEmptyString(cut.cutNumber)) {
      if (!unreadCut) return fail("CUT番号がありません。");
    } else if (cutNumbers.has(cut.cutNumber)) {
      return fail("CUT番号が重複しています。");
    }
    if (!Number.isInteger(cut.durationFrames) || cut.durationFrames < 1) {
      return fail("Cutの総尺が不正です。");
    }
    if (!Array.isArray(cut.panelIds)) {
      return fail("CutのPanel一覧が不正です。");
    }
    const seenMembers = new Set();
    for (const panelId of cut.panelIds) {
      if (!panelIds.has(panelId)) {
        return fail("Cutが存在しないPanelを参照しています。");
      }
      if (seenMembers.has(panelId)) {
        return fail("Cut内のPanel idが重複しています。");
      }
      seenMembers.add(panelId);
    }
    cutIds.add(cut.id);
    if (isNonEmptyString(cut.cutNumber)) cutNumbers.add(cut.cutNumber);
  }

  const timelineCutIds = new Set();
  for (const timeline of timelines) {
    if (!timeline || !isNonEmptyString(timeline.cutId)) {
      return fail("TimelineのcutIdがありません。");
    }
    if (!cutIds.has(timeline.cutId)) {
      return fail("Timelineが存在しないCutを参照しています。");
    }
    if (timelineCutIds.has(timeline.cutId)) {
      return fail("TimelineのcutIdが重複しています。");
    }
    timelineCutIds.add(timeline.cutId);
    const cut = cuts.find((item) => item.id === timeline.cutId);
    const placements = Array.isArray(timeline.placements) ? timeline.placements : null;
    if (!cut || !placements) {
      return fail("Timelineの配置が不正です。");
    }
    const placementIds = new Set();
    for (const placement of placements) {
      if (!placement || !isNonEmptyString(placement.id)) {
        return fail("placementにidがありません。");
      }
      if (placementIds.has(placement.id)) {
        return fail("placement idが重複しています。");
      }
      if (!cut.panelIds.includes(placement.panelId)) {
        return fail("TimelineがCutに所属していないPanelを参照しています。");
      }
      if (!Number.isInteger(placement.startFrame)) {
        return fail("開始フレームは整数にしてください。");
      }
      if (
        placement.startFrame < 0 ||
        placement.startFrame >= cut.durationFrames
      ) {
        return fail("開始フレームが総尺の範囲外です。");
      }
      if (
        placement.durationFrames !== undefined &&
        placement.durationFrames !== null
      ) {
        if (
          !Number.isInteger(placement.durationFrames) ||
          placement.durationFrames < 1
        ) {
          return fail("尺は 1 フレーム以上の整数にしてください。");
        }
        if (
          placement.startFrame + placement.durationFrames >
          cut.durationFrames
        ) {
          return fail("配置が総尺の範囲外です。");
        }
      }
      placementIds.add(placement.id);
    }
  }

  const motionCutIds = new Set();
  for (const set of motions) {
    if (!set || !isNonEmptyString(set.cutId)) {
      return fail("MotionのcutIdがありません。");
    }
    if (!cutIds.has(set.cutId)) {
      return fail("Motionが存在しないCutを参照しています。");
    }
    if (motionCutIds.has(set.cutId)) {
      return fail("MotionのcutIdが重複しています。");
    }
    motionCutIds.add(set.cutId);
    const cut = cuts.find((item) => item.id === set.cutId);
    if (!Array.isArray(set.motions) || !cut) {
      return fail("Motion一覧が不正です。");
    }
    const panelSeen = new Set();
    for (const motion of set.motions) {
      if (!motion || !isNonEmptyString(motion.panelId)) {
        return fail("MotionのPanelがありません。");
      }
      if (!panelIds.has(motion.panelId)) {
        return fail("Motionが存在しないPanelを参照しています。");
      }
      if (!cut.panelIds.includes(motion.panelId)) {
        return fail("MotionがCutに所属していないPanelを参照しています。");
      }
      if (panelSeen.has(motion.panelId)) {
        return fail("同一Cut内のMotionが重複しています。");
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
        return fail("前FIXは0以上の整数にしてください。");
      }
      if (
        motion.postFixFrames !== undefined &&
        motion.postFixFrames !== null &&
        !(Number.isInteger(motion.postFixFrames) && motion.postFixFrames >= 0)
      ) {
        return fail("後FIXは0以上の整数にしてください。");
      }
      panelSeen.add(motion.panelId);
    }
  }

  const selectedCutId = state.metadata?.selectedCutId ?? null;
  if (selectedCutId && !cutIds.has(selectedCutId)) {
    return fail("selectedCutIdが不正です。");
  }

  const provisional = validateProvisionalFramesField(state.provisionalFrames);
  if (!provisional.ok) {
    return fail(provisional.message);
  }

  const autoAcquire = validateAutoAcquireField(state.autoAcquire);
  if (!autoAcquire.ok) {
    return fail(autoAcquire.message);
  }
  if (autoAcquire.autoAcquire) {
    state.autoAcquire = autoAcquire.autoAcquire;
  } else {
    delete state.autoAcquire;
  }

  if (state.timesheetAnnotations != null) {
    state.timesheetAnnotations = sanitizeTimesheetAnnotations(state.timesheetAnnotations);
  }

  return {
    ok: true,
    missingMediaIds,
    draft: {
      pdf: {
        blob: pdf?.blob ?? null,
        fileName: pdf?.fileName ?? "",
        fileSize: Number.isFinite(pdf?.fileSize)
          ? pdf.fileSize
          : isBlobValue(pdf?.blob)
            ? pdf.blob.size
            : 0,
        pageCount: Number.isInteger(pdf?.pageCount) ? pdf.pageCount : 0,
      },
      state,
      mediaByPanelId,
      snapshots: [...snapshotsByPanelId.values()],
    },
  };
}

export function applyDraftToStores(draft, stores) {
  const { panelStore, panelMediaStore, cutStore, timelineStore, motionStore } =
    stores;
  for (const panel of draft.state.panels) {
    if (!panelStore.restore(panel)) {
      throw new Error("Panelを復元できませんでした。");
    }
  }
  for (const [panelId, media] of draft.mediaByPanelId) {
    if (!panelMediaStore.set(panelId, media)) {
      throw new Error("Panel画像を復元できませんでした。");
    }
  }
  for (const cut of draft.state.cuts) {
    if (!cutStore.restore(cut)) {
      throw new Error("Cutを復元できませんでした。");
    }
  }
  for (const timeline of draft.state.timelines) {
    const cut = cutStore.getById(timeline.cutId);
    const result = timelineStore.restorePlacements(
      timeline.cutId,
      timeline.placements,
      cut,
    );
    if (!result.ok) {
      throw new Error(result.message || "Timelineを復元できませんでした。");
    }
  }
  for (const set of draft.state.motions) {
    for (const motion of set.motions) {
      const result = motionStore.upsert(set.cutId, motion);
      if (!result.ok) {
        throw new Error(result.message || "Motionを復元できませんでした。");
      }
    }
  }
}

export function chooseRecoveredProjectName({ state, pdf } = {}) {
  const title = String(state?.metadata?.timesheetTitle ?? "").trim();
  if (title) {
    return title;
  }
  const fileName = String(pdf?.fileName ?? "").trim();
  if (fileName) {
    return fileName;
  }
  return RECOVERED_PROJECT_NAME;
}

export const LARGE_PROJECT_COPY_WARN_BYTES = 80 * 1024 * 1024;

export function cloneStoredBlob(blob) {
  if (!isBlobValue(blob)) {
    return blob;
  }
  return blob.slice(0, blob.size, blob.type || "");
}

export function nextCopiedProjectName(name) {
  const base = String(name ?? "").trim() || "Untitled";
  return `${base} のコピー`;
}

export function shouldWarnLargeProjectCopy(
  byteSize,
  threshold = LARGE_PROJECT_COPY_WARN_BYTES,
) {
  return Number(byteSize) >= threshold;
}

export function formatProjectByteSize(bytes) {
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

export function estimateProjectBytes({ pdf, state, media } = {}) {
  const pdfSize = Number(pdf?.fileSize ?? pdf?.blob?.size ?? 0) || 0;
  const mediaSize = (media ?? []).reduce(
    (sum, entry) => sum + (Number(entry?.blob?.size ?? entry?.media?.blob?.size ?? 0) || 0),
    0,
  );
  const panels = Array.isArray(state?.panels) ? state.panels.length : 0;
  const cuts = Array.isArray(state?.cuts) ? state.cuts.length : 0;
  const placements = (state?.timelines ?? []).reduce(
    (sum, timeline) => sum + (timeline?.placements?.length ?? 0),
    0,
  );
  const stateEstimate = panels * 220 + cuts * 420 + placements * 90 + 256;
  return pdfSize + mediaSize + stateEstimate;
}

export function buildProjectSummary({
  userId,
  projectId,
  pdf,
  state,
  media,
  existing,
  now,
  projectName,
}) {
  const stamp = now ?? new Date().toISOString();
  const name =
    projectName ||
    existing?.projectName ||
    chooseRecoveredProjectName({ state, pdf });
  return {
    projectId,
    userId,
    projectName: name,
    episode: String(state?.metadata?.timesheetEpisode ?? existing?.episode ?? ""),
    title: String(state?.metadata?.timesheetTitle ?? existing?.title ?? ""),
    fileName: String(pdf?.fileName ?? existing?.fileName ?? ""),
    fileSize: Number(pdf?.fileSize ?? pdf?.blob?.size ?? existing?.fileSize ?? 0) || 0,
    pageCount: Number(pdf?.pageCount ?? existing?.pageCount ?? 0) || 0,
    cutCount: Array.isArray(state?.cuts) ? state.cuts.length : existing?.cutCount ?? 0,
    panelCount: Array.isArray(state?.panels)
      ? state.panels.length
      : existing?.panelCount ?? 0,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: stamp,
    lastExplicitSaveAt: existing?.lastExplicitSaveAt ?? null,
    lastBackupExportAt: existing?.lastBackupExportAt ?? null,
    schemaVersion:
      state?.schemaVersion === SNAPSHOT_SCHEMA_VERSION
        ? SNAPSHOT_SCHEMA_VERSION
        : PROJECT_SCHEMA_VERSION,
    byteSizeEstimate: estimateProjectBytes({ pdf, state, media }),
  };
}

function mapMediaValue(_key, value) {
  if (!value) {
    return null;
  }
  return {
    panelId: value.panelId,
    kind: value.kind,
    blob: value.blob,
    mimeType: value.mimeType,
    width: value.width,
    height: value.height,
    ...(value.pdfIdentity != null ? { pdfIdentity: value.pdfIdentity } : {}),
    ...(value.geometry != null ? { geometry: value.geometry } : {}),
    ...(value.scale != null ? { scale: value.scale } : {}),
    ...(value.quality != null ? { quality: value.quality } : {}),
  };
}

function readCursor(request, filterFn) {
  return new Promise((resolve, reject) => {
    const items = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(items);
        return;
      }
      if (!filterFn || filterFn(cursor.key, cursor.value)) {
        const mapped = mapMediaValue(cursor.key, cursor.value);
        if (mapped) {
          items.push(mapped);
        }
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error("media read failed"));
  });
}

async function deleteMatchingMedia(db, range, filterFn) {
  const tx = db.transaction(MEDIA_STORE, "readwrite");
  const store = tx.objectStore(MEDIA_STORE);
  const request = store.openCursor(range);
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) {
      return;
    }
    if (!filterFn || filterFn(cursor.key, cursor.value)) {
      cursor.delete();
    }
    cursor.continue();
  };
  await transactionDone(tx);
}

async function deleteMediaForProject(db, userId, projectId) {
  await deleteMatchingMedia(db, projectMediaKeyRange(userId, projectId));
}

async function deleteLegacyMediaForUser(db, userId) {
  await deleteMatchingMedia(
    db,
    legacyMediaKeyRange(userId),
    (key) => isLegacyMediaKeyForUser(key, userId),
  );
}

export async function readLegacyDraft(userId) {
  if (!isNonEmptyString(userId)) {
    return null;
  }
  const db = await openDraftDb();
  const tx = db.transaction([PDF_STORE, STATE_STORE, MEDIA_STORE], "readonly");
  const pdf = await requestToPromise(tx.objectStore(PDF_STORE).get(userId));
  const state = await requestToPromise(tx.objectStore(STATE_STORE).get(userId));
  const media = await readCursor(
    tx.objectStore(MEDIA_STORE).openCursor(legacyMediaKeyRange(userId)),
    (key) => isLegacyMediaKeyForUser(key, userId),
  );
  await transactionDone(tx);
  if (!pdf && !state && media.length === 0) {
    return null;
  }
  return { pdf, state, media };
}

export async function readProject(userId, projectId) {
  assertPersistedProjectReadable(userId, projectId);
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return null;
  }
/* @web-dev:start */
  throwIfPersistReadFault();
/* @web-dev:end */
  const key = projectRecordKey(userId, projectId);
  const db = await openDraftDb();
  const tx = db.transaction(
    [PDF_STORE, STATE_STORE, MEDIA_STORE, PROJECTS_STORE],
    "readonly",
  );
  const pdf = await requestToPromise(tx.objectStore(PDF_STORE).get(key));
  const state = await requestToPromise(tx.objectStore(STATE_STORE).get(key));
  const summary = await requestToPromise(tx.objectStore(PROJECTS_STORE).get(key));
  const media = await readCursor(
    tx.objectStore(MEDIA_STORE).openCursor(projectMediaKeyRange(userId, projectId)),
    (mediaKey) => isProjectMediaKeyFor(mediaKey, userId, projectId),
  );
  await transactionDone(tx);
  if (!pdf && !state && media.length === 0 && !summary) {
    return null;
  }
  return { projectId, pdf, state, media, summary };
}

// Dedicated readonly PDF boundary: no flush, state reload or persistence side effect.
export async function readVerifiedProjectPdf(expected, getCurrent) {
  return readVerifiedPdfSource(expected, getCurrent, async (userId, projectId) => {
    assertPersistedProjectReadable(userId, projectId);
  /* @web-dev:start */
  throwIfPersistReadFault();
/* @web-dev:end */
    const db = await openDraftDb();
    const tx = db.transaction(PDF_STORE, "readonly");
    const pdf = await requestToPromise(tx.objectStore(PDF_STORE).get(projectRecordKey(userId, projectId)));
    await transactionDone(tx);
    return pdf;
  });
}

export async function readUserMeta(userId) {
  if (isIsolatedFromPersistedProjects(userId) || !policyCanOpenExisting()) {
    return null;
  }
  if (!isNonEmptyString(userId)) {
    return null;
  }
  const db = await openDraftDb();
  const tx = db.transaction(META_STORE, "readonly");
  const meta = await requestToPromise(tx.objectStore(META_STORE).get(userId));
  await transactionDone(tx);
  return meta ?? null;
}

export async function writeUserMeta(userId, patch) {
  assertPersistedProjectWritable(userId);
  if (!isNonEmptyString(userId)) {
    return null;
  }
  const db = await openDraftDb();
  const tx = db.transaction(META_STORE, "readwrite");
  const store = tx.objectStore(META_STORE);
  const previous = (await requestToPromise(store.get(userId))) ?? {};
  const next = {
    userId,
    lastActiveProjectId: Object.hasOwn(patch, "lastActiveProjectId")
      ? patch.lastActiveProjectId ?? null
      : previous.lastActiveProjectId ?? null,
    schemaVersion: PROJECT_SCHEMA_VERSION,
  };
  store.put(next, userId);
  await transactionDone(tx);
  return next;
}

export async function listUserProjects(userId) {
  if (isIsolatedFromPersistedProjects(userId) || !policyCanOpenExisting()) {
    return [];
  }
  if (!isNonEmptyString(userId)) {
    return [];
  }
  const db = await openDraftDb();
  const tx = db.transaction(PROJECTS_STORE, "readonly");
  const prefix = `${userId}::`;
  const items = [];
  await new Promise((resolve, reject) => {
    const request = tx.objectStore(PROJECTS_STORE).openCursor(
      IDBKeyRange.bound(prefix, `${prefix}\uffff`),
    );
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      const parts = splitStorageKey(cursor.key);
      if (parts.length === 2 && parts[0] === userId && cursor.value) {
        items.push(cursor.value);
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error("projects read failed"));
  });
  await transactionDone(tx);
  return items.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
}

export async function writeProjectPdf(userId, projectId, pdf) {
  assertPersistedProjectWritable(userId, projectId);
  const db = await openDraftDb();
  const tx = db.transaction(PDF_STORE, "readwrite");
  tx.objectStore(PDF_STORE).put(
    {
      blob: pdf.blob,
      fileName: pdf.fileName,
      fileSize: pdf.fileSize,
      pageCount: pdf.pageCount,
    },
    projectRecordKey(userId, projectId),
  );
  await transactionDone(tx);
}

export async function writeProjectState(userId, projectId, state) {
  assertPersistedProjectWritable(userId, projectId);
  const db = await openDraftDb();
  const tx = db.transaction(STATE_STORE, "readwrite");
  tx.objectStore(STATE_STORE).put(state, projectRecordKey(userId, projectId));
  await transactionDone(tx);
}

export async function writeProjectSummary(userId, projectId, summary) {
  assertPersistedProjectWritable(userId, projectId);
  const db = await openDraftDb();
  const tx = db.transaction(PROJECTS_STORE, "readwrite");
  tx.objectStore(PROJECTS_STORE).put(summary, projectRecordKey(userId, projectId));
  await transactionDone(tx);
}

async function readStoredSummary(userId, projectId) {
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return null;
  }
  const db = await openDraftDb();
  const tx = db.transaction(PROJECTS_STORE, "readonly");
  const summary = await requestToPromise(
    tx.objectStore(PROJECTS_STORE).get(projectRecordKey(userId, projectId)),
  );
  await transactionDone(tx);
  return summary ?? null;
}

async function assertWritableSchema(userId, projectId) {
  const db = await openDraftDb();
  const key = projectRecordKey(userId, projectId);
  const tx = db.transaction([STATE_STORE, PROJECTS_STORE], "readonly");
  const state = await requestToPromise(tx.objectStore(STATE_STORE).get(key));
  const summary = await requestToPromise(tx.objectStore(PROJECTS_STORE).get(key));
  await transactionDone(tx);
  if (isFuturePersistenceSchema({ state, summary })) {
    throw unsupportedSchemaError();
  }
}

export async function syncProjectMedia(userId, projectId, entries, previouslySavedIds) {
  assertPersistedProjectWritable(userId, projectId);
  const db = await openDraftDb();
  const nextIds = new Set(entries.map((entry) => entry.panelId));
  const tx = db.transaction(MEDIA_STORE, "readwrite");
  const store = tx.objectStore(MEDIA_STORE);
  for (const entry of entries) {
    const previous = previouslySavedIds.get(entry.panelId);
    if (previous === entry.media.blob) {
      continue;
    }
    store.put(
      {
        userId,
        projectId,
        panelId: entry.panelId,
        kind: entry.media.kind,
        blob: entry.media.blob,
        mimeType: entry.media.mimeType,
        width: entry.media.width,
        height: entry.media.height,
        ...(entry.media.pdfIdentity != null ? { pdfIdentity: entry.media.pdfIdentity } : {}),
        ...(entry.media.geometry != null ? { geometry: entry.media.geometry } : {}),
        ...(entry.media.scale != null ? { scale: entry.media.scale } : {}),
        ...(entry.media.quality != null ? { quality: entry.media.quality } : {}),
        ...(entry.media.paperBlob != null ? { paperBlob: entry.media.paperBlob } : {}),
        ...(entry.media.inkBlob != null ? { inkBlob: entry.media.inkBlob } : {}),
      },
      projectMediaKey(userId, projectId, entry.panelId),
    );
  }
  for (const panelId of previouslySavedIds.keys()) {
    if (!nextIds.has(panelId)) {
      store.delete(projectMediaKey(userId, projectId, panelId));
    }
  }
  await transactionDone(tx);
  const nextSaved = new Map();
  for (const entry of entries) {
    nextSaved.set(entry.panelId, entry.media.blob);
  }
  return nextSaved;
}

function snapshotMediaRecord(userId, projectId, entry) {
  return {
    userId,
    projectId,
    panelId: entry.panelId,
    kind: PANEL_SNAPSHOT_KIND,
    blob: entry.blob,
    mimeType: entry.mimeType || entry.blob?.type || "image/jpeg",
    width: entry.width,
    height: entry.height,
    pdfIdentity: entry.pdfIdentity,
    geometry: entry.geometry,
    scale: entry.scale,
    quality: entry.quality,
  };
}

export async function putProjectSnapshotMedia(userId, projectId, entries) {
  assertPersistedProjectWritable(userId, projectId);
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    throw new Error("固定JPEGの保存先がありません。");
  }
  const batch = (entries ?? []).filter((entry) => entry?.panelId && isBlobValue(entry.blob));
  if (batch.length === 0) {
    return 0;
  }
  await assertWritableSchema(userId, projectId);
  const db = await openDraftDb();
  const tx = db.transaction(MEDIA_STORE, "readwrite");
  const store = tx.objectStore(MEDIA_STORE);
  for (const entry of batch) {
    store.put(
      snapshotMediaRecord(userId, projectId, entry),
      projectMediaKey(userId, projectId, entry.panelId),
    );
  }
  await transactionDone(tx);
  return batch.length;
}

export async function deleteProjectSnapshotMedia(userId, projectId, panelId) {
  assertPersistedProjectWritable(userId, projectId);
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId) || !isNonEmptyString(panelId)) {
    return false;
  }
  const db = await openDraftDb();
  const key = projectMediaKey(userId, projectId, panelId);
  const tx = db.transaction(MEDIA_STORE, "readwrite");
  const store = tx.objectStore(MEDIA_STORE);
  const current = await requestToPromise(store.get(key));
  if (current?.kind === PANEL_SNAPSHOT_KIND) {
    store.delete(key);
  }
  await transactionDone(tx);
  return current?.kind === PANEL_SNAPSHOT_KIND;
}

export async function deleteProject(userId, projectId) {
  assertPersistedProjectWritable(userId, projectId);
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return;
  }
  const db = await openDraftDb();
  await deleteMediaForProject(db, userId, projectId);
  const key = projectRecordKey(userId, projectId);
  const tx = db.transaction(
    [PDF_STORE, STATE_STORE, PROJECTS_STORE, META_STORE],
    "readwrite",
  );
  tx.objectStore(PDF_STORE).delete(key);
  tx.objectStore(STATE_STORE).delete(key);
  tx.objectStore(PROJECTS_STORE).delete(key);
  const meta = await requestToPromise(tx.objectStore(META_STORE).get(userId));
  if (meta?.lastActiveProjectId === projectId) {
    tx.objectStore(META_STORE).put(
      {
        userId,
        lastActiveProjectId: null,
        schemaVersion: PROJECT_SCHEMA_VERSION,
      },
      userId,
    );
  }
  await transactionDone(tx);
}

export async function renameProject(userId, projectId, name) {
  assertPersistedProjectWritable(userId, projectId);
  const projectName = String(name ?? "").trim();
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return { ok: false, message: "プロジェクトが見つかりません。" };
  }
  if (!projectName) {
    return { ok: false, message: "名前を入力してください。" };
  }
  return withLock(async () => {
    const db = await openDraftDb();
    const key = projectRecordKey(userId, projectId);
    const tx = db.transaction(PROJECTS_STORE, "readwrite");
    const existing = await requestToPromise(tx.objectStore(PROJECTS_STORE).get(key));
    if (!existing) {
      await transactionDone(tx);
      return { ok: false, message: "プロジェクトが見つかりません。" };
    }
    const next = {
      ...existing,
      projectName,
      updatedAt: new Date().toISOString(),
    };
    tx.objectStore(PROJECTS_STORE).put(next, key);
    await transactionDone(tx);
    return { ok: true, summary: next };
  });
}

export async function markExplicitSave(userId, projectId, savedAt = new Date().toISOString()) {
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return { ok: false, message: "プロジェクトが見つかりません。" };
  }
  return withLock(async () => {
    const project = await readProject(userId, projectId);
    if (!project?.summary) {
      return { ok: false, message: "プロジェクトが見つかりません。" };
    }
    if (isFuturePersistenceSchema(project)) {
      return {
        ok: false,
        future: true,
        message: "このバージョンでは保存できないプロジェクトです。保存データは変更していません。",
      };
    }
    const summary = {
      ...project.summary,
      lastExplicitSaveAt: savedAt,
      updatedAt: savedAt,
    };
    await writeProjectSummary(userId, projectId, summary);
    return { ok: true, summary };
  });
}

export async function markBackupExport(userId, projectId, exportedAt = new Date().toISOString()) {
  if (!policyCanPersist() || isIsolatedFromPersistedProjects(userId, projectId)) {
    return { ok: true, skipped: true };
  }
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return { ok: false, message: "プロジェクトが見つかりません。" };
  }
  return withLock(async () => {
    const project = await readProject(userId, projectId);
    if (!project?.summary) {
      return { ok: false, message: "プロジェクトが見つかりません。" };
    }
    if (isFuturePersistenceSchema(project)) {
      return {
        ok: false,
        future: true,
        message: "このバージョンでは保存できないプロジェクトです。保存データは変更していません。",
      };
    }
    const summary = {
      ...project.summary,
      lastBackupExportAt: exportedAt,
    };
    await writeProjectSummary(userId, projectId, summary);
    return { ok: true, summary };
  });
}

async function deleteIncompleteCopy(userId, destId, sourceProjectId) {
  const meta = await readUserMeta(userId);
  await deleteProject(userId, destId);
  if (meta?.lastActiveProjectId === destId) {
    await writeUserMeta(userId, { lastActiveProjectId: sourceProjectId });
  }
}

export async function copyProject(
  userId,
  sourceProjectId,
  { projectName, switchToCopy = false } = {},
) {
  assertPersistedProjectWritable(userId, sourceProjectId);
  if (!isNonEmptyString(userId) || !isNonEmptyString(sourceProjectId)) {
    return { ok: false, copied: false, message: "プロジェクトが見つかりません。" };
  }
  const name = String(projectName ?? "").trim();
  if (!name) {
    return { ok: false, copied: false, message: "名前を入力してください。" };
  }
  const inspected = await inspectProjectForOpen(userId, sourceProjectId);
  if (!inspected.ok) {
    return { ...inspected, copied: false };
  }
  const destId = createProjectId();
  return withLock(async () => {
    try {
      const source = inspected.project;
      const now = new Date().toISOString();
      const pdf = source.pdf
        ? {
            blob: cloneStoredBlob(source.pdf.blob),
            fileName: source.pdf.fileName,
            fileSize: source.pdf.fileSize,
            pageCount: source.pdf.pageCount,
          }
        : null;
      const destState = {
        ...source.state,
        userId,
        projectId: destId,
        updatedAt: now,
      };
      const mediaEntries = (source.media ?? []).map((entry) => ({
        panelId: entry.panelId,
        media: {
          kind: entry.kind,
          blob: cloneStoredBlob(entry.blob),
          mimeType: entry.mimeType,
          width: entry.width,
          height: entry.height,
          ...(entry.pdfIdentity != null ? { pdfIdentity: entry.pdfIdentity } : {}),
          ...(entry.geometry != null ? { geometry: entry.geometry } : {}),
          ...(entry.scale != null ? { scale: entry.scale } : {}),
          ...(entry.quality != null ? { quality: entry.quality } : {}),
        },
      }));
      if (pdf) {
        await writeProjectPdf(userId, destId, pdf);
      }
/* @web-dev:start */
      await runCopyProjectTestHook("pdf", { userId, destId, sourceProjectId });
/* @web-dev:end */
      await writeProjectState(userId, destId, destState);
/* @web-dev:start */
      await runCopyProjectTestHook("state", { userId, destId, sourceProjectId });
/* @web-dev:end */
      await syncProjectMedia(userId, destId, mediaEntries, new Map());
/* @web-dev:start */
      await runCopyProjectTestHook("media", { userId, destId, sourceProjectId });
/* @web-dev:end */
      const summary = buildProjectSummary({
        userId,
        projectId: destId,
        pdf,
        state: destState,
        media: mediaEntries.map((entry) => ({ blob: entry.media.blob })),
        existing: {
          createdAt: now,
          lastExplicitSaveAt: switchToCopy ? now : null,
        },
        projectName: name,
        now,
      });
      await writeProjectSummary(userId, destId, summary);
/* @web-dev:start */
      await runCopyProjectTestHook("summary", { userId, destId, sourceProjectId });
/* @web-dev:end */
      const checked = await inspectProjectForOpen(userId, destId);
      if (!checked.ok) {
        await deleteIncompleteCopy(userId, destId, sourceProjectId);
        return { ...checked, copied: false, projectId: destId, sourceProjectId };
      }
      if (switchToCopy) {
        await writeUserMeta(userId, { lastActiveProjectId: destId });
      }
      return {
        ok: true,
        copied: true,
        projectId: destId,
        sourceProjectId,
        switched: Boolean(switchToCopy),
        summary,
      };
    } catch (error) {
      try {
        await deleteIncompleteCopy(userId, destId, sourceProjectId);
      } catch (cleanupError) {
        console.error(cleanupError);
      }
      throw error;
    }
  });
}

async function commitProjectRecords(userId, projectId, built) {
  const db = await openDraftDb();
  const key = projectRecordKey(userId, projectId);
  const tx = db.transaction(
    [PDF_STORE, STATE_STORE, MEDIA_STORE, PROJECTS_STORE],
    "readwrite",
  );
  tx.objectStore(PDF_STORE).put(
    {
      blob: built.pdf.blob,
      fileName: built.pdf.fileName,
      fileSize: built.pdf.fileSize,
      pageCount: built.pdf.pageCount,
    },
    key,
  );
  tx.objectStore(STATE_STORE).put(built.state, key);
  const mediaStore = tx.objectStore(MEDIA_STORE);
  for (const entry of built.media ?? []) {
    mediaStore.put(
      {
        userId,
        projectId,
        panelId: entry.panelId,
        kind: entry.kind,
        blob: entry.blob,
        mimeType: entry.mimeType,
        width: entry.width,
        height: entry.height,
      },
      projectMediaKey(userId, projectId, entry.panelId),
    );
  }
  tx.objectStore(PROJECTS_STORE).put(built.summary, key);
  await transactionDone(tx);
}

async function rollbackImportedProject(userId, destId, previousLastActive) {
  await deleteProject(userId, destId);
  await writeUserMeta(userId, { lastActiveProjectId: previousLastActive ?? null });
}

function buildImportedProject(userId, projectId, parsed, now) {
  const exportedState = parsed.project.state ?? {};
  const state = {
    ...exportedState,
    schemaVersion: exportedState.schemaVersion,
    userId,
    projectId,
    updatedAt: now,
    metadata: {
      ...(exportedState.metadata ?? {}),
      timesheetEpisode: String(
        exportedState.metadata?.timesheetEpisode ?? parsed.project.episode ?? "",
      ),
      timesheetTitle: String(
        exportedState.metadata?.timesheetTitle ?? parsed.project.title ?? "",
      ),
      selectedCutId: exportedState.metadata?.selectedCutId ?? null,
      ...(exportedState.metadata?.timesheetShowCellNumbers === false
        ? { timesheetShowCellNumbers: false }
        : {}),
    },
  };
  const pdfBlob = new Blob([parsed.pdfBytes], { type: "application/pdf" });
  const pdf = {
    blob: cloneStoredBlob(pdfBlob) ?? pdfBlob,
    fileName: parsed.project.pdf.fileName,
    fileSize: parsed.pdfBytes.byteLength,
    pageCount: parsed.project.pdf.pageCount,
  };
  const media = parsed.media.map((entry) => {
    const blob = new Blob([entry.bytes], {
      type: entry.mimeType || "application/octet-stream",
    });
    return {
      panelId: entry.panelId,
      kind: entry.kind,
      blob: cloneStoredBlob(blob) ?? blob,
      mimeType: entry.mimeType,
      width: entry.width,
      height: entry.height,
    };
  });
  const summary = buildProjectSummary({
    userId,
    projectId,
    pdf,
    state,
    media,
    existing: {
      createdAt: now,
      lastExplicitSaveAt: now,
      lastBackupExportAt: null,
    },
    projectName: String(parsed.project.projectName ?? "").trim() || "Untitled",
    now,
  });
  return { pdf, state, media, summary };
}

export async function exportConterushArchive(userId, projectId, { expectedSource, getCurrentSource } = {}) {
  if (expectedSource) assertCurrentPdfSource(expectedSource, getCurrentSource);
  const inspected = await inspectProjectForOpen(userId, projectId);
  if (!inspected.ok) {
    return { ...inspected, exported: false };
  }
  if (expectedSource) await verifyPdfSource(inspected.project.pdf, expectedSource, getCurrentSource);
  const bytes = await buildConterushArchiveBytes(inspected.project, {
    sourceSchemaVersion: inspected.project.state?.schemaVersion ?? DRAFT_SCHEMA_VERSION,
  });
  if (expectedSource) assertCurrentPdfSource(expectedSource, getCurrentSource);
  return {
    ok: true,
    exported: true,
    projectId,
    fileName: sanitizeConterushFileName(inspected.project.summary?.projectName),
    blob: new Blob([bytes], { type: "application/octet-stream" }),
  };
}

export async function importConterushArchive(userId, archive, { now } = {}) {
  assertPersistedProjectWritable(userId);
  if (!isNonEmptyString(userId)) {
    return { ok: false, imported: false, message: "ログインしてください。" };
  }
  const parsed = await parseConterushArchive(archive);
  if (!parsed.ok) {
    return { ...parsed, imported: false };
  }
  const destId = createProjectId();
  const stamp = now ?? new Date().toISOString();
  parsed.project.state.sourcePdfSha256 = await hashPdfBytes(parsed.pdfBytes);
  const built = buildImportedProject(userId, destId, parsed, stamp);
  const checked = validateDraft(
    {
      pdf: built.pdf,
      state: built.state,
      media: built.media,
    },
    userId,
    destId,
  );
  if (!checked.ok) {
    return { ok: false, imported: false, message: checked.message };
  }
  const previousMeta = await readUserMeta(userId);
  const previousLastActive = previousMeta?.lastActiveProjectId ?? null;
  return withLock(async () => {
    try {
      await commitProjectRecords(userId, destId, built);
/* @web-dev:start */
      await runImportProjectTestHook("commit", { userId, destId });
/* @web-dev:end */
      const inspected = await inspectProjectForOpen(userId, destId);
      if (!inspected.ok) {
        await rollbackImportedProject(userId, destId, previousLastActive);
        return { ...inspected, imported: false };
      }
      await writeUserMeta(userId, { lastActiveProjectId: destId });
      return {
        ok: true,
        imported: true,
        projectId: destId,
        summary: built.summary,
        draft: inspected.draft,
        project: inspected.project,
      };
    } catch (error) {
      try {
        await rollbackImportedProject(userId, destId, previousLastActive);
      } catch (cleanupError) {
        console.error(cleanupError);
      }
      throw error;
    }
  });
}

export async function repairActiveProject(userId) {
  if (!isNonEmptyString(userId)) {
    return { projectId: null, repaired: false };
  }
  return withLock(async () => {
    const listed = await listUserProjects(userId);
    const meta = await readUserMeta(userId);
    const current = meta?.lastActiveProjectId ?? null;
    if (current && listed.some((item) => item.projectId === current)) {
      return { projectId: current, repaired: false };
    }
    const nextId = listed[0]?.projectId ?? null;
    if (!policyCanPersist()) {
      return { projectId: nextId, repaired: false };
    }
    await writeUserMeta(userId, { lastActiveProjectId: nextId });
    return { projectId: nextId, repaired: true };
  });
}

export async function deleteProjectAndRepair(userId, projectId) {
  if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
    return { deletedProjectId: projectId, wasActive: false, nextProjectId: null };
  }
  const meta = await readUserMeta(userId);
  const wasActive = meta?.lastActiveProjectId === projectId;
  await deleteProject(userId, projectId);
  if (!wasActive) {
    return {
      deletedProjectId: projectId,
      wasActive: false,
      nextProjectId: meta?.lastActiveProjectId ?? null,
    };
  }
  const repaired = await repairActiveProject(userId);
  return {
    deletedProjectId: projectId,
    wasActive: true,
    nextProjectId: repaired.projectId,
  };
}

export async function inspectProjectForOpen(userId, projectId, options = {}) {
  const requirePdf = options.requirePdf !== false;
  const requireMediaBlobs = options.requireMediaBlobs !== false;
  try {
    if (isIsolatedFromPersistedProjects(userId, projectId) || !policyCanOpenExisting()) {
      return {
        ok: false,
        reason: "access-blocked",
        message: createProjectAccessBlockedError().message,
      };
    }
    if (!isNonEmptyString(userId) || !isNonEmptyString(projectId)) {
      return { ok: false, reason: "not-found", message: "プロジェクトが見つかりません。" };
    }
    const project = await readProject(userId, projectId);
    if (!project) {
      return { ok: false, reason: "not-found", message: "プロジェクトが見つかりません。" };
    }
    if (isFuturePersistenceSchema(project)) {
      return {
        ok: false,
        future: true,
        reason: "future-schema",
        message: "このバージョンでは開けないプロジェクトです。保存データは変更していません。",
      };
    }
    const pdfMissing = !project.pdf || !isBlobValue(project.pdf.blob);
    if (requirePdf && pdfMissing) {
      const expectedFileName = String(
        project.summary?.fileName || project.pdf?.fileName || "",
      );
      const expectedFileSize =
        Number(project.summary?.fileSize || project.pdf?.fileSize || 0) || 0;
      const stateChecked = project.state
        ? validateDraft(
            {
              pdf: {
                fileName: expectedFileName,
                fileSize: expectedFileSize,
                pageCount:
                  project.summary?.pageCount || project.pdf?.pageCount || null,
                blob: null,
              },
              state: project.state,
              media: project.media ?? [],
            },
            userId,
            projectId,
            { requirePdf: false, requireMediaBlobs: false },
          )
        : { ok: false, message: "編集状態がありません。" };
      return {
        ok: false,
        reason: "pdf-unavailable",
        canReconnect: Boolean(expectedFileName && expectedFileSize),
        expectedFileName,
        expectedFileSize,
        pageCount: Number(project.summary?.pageCount || project.pdf?.pageCount || 0) || 0,
        stateOk: Boolean(stateChecked.ok),
        projectId,
        message: stateChecked.ok
          ? "元のPDFが見つからないか壊れています。編集データは残っています。"
          : stateChecked.message || "PDF Blobがありません。",
      };
    }
    if (!pdfMissing && project.state) {
      const sourcePdfSha256 = await hashPdfBlob(project.pdf.blob);
      try { assertPdfHash(project.state.sourcePdfSha256, sourcePdfSha256); }
      catch (error) { return { ok: false, reason: "source-mismatch", message: error.message }; }
      // Lazy derivation for legacy data; never write merely to inspect/open.
      project.state = { ...project.state, sourcePdfSha256 };
    }
    const checked = validateDraft(
      {
        pdf: project.pdf,
        state: project.state,
        media: project.media ?? [],
      },
      userId,
      projectId,
      { requirePdf, requireMediaBlobs },
    );
    if (!checked.ok) {
      const reason = /PDF/.test(checked.message || "")
        ? "pdf-unavailable"
        : "state-invalid";
      return { ok: false, reason, message: checked.message || "プロジェクトを開けません。" };
    }
    return {
      ok: true,
      project,
      draft: checked.draft,
      missingMediaIds: checked.missingMediaIds ?? [],
    };
  } catch (error) {
    return {
      ok: false,
      reason: "storage-read",
      message: error?.message || "端末内の保存データを読み込めませんでした。",
    };
  }
}

export async function openProjectSafely({
  userId,
  targetProjectId,
  currentProjectId,
  prepareProjectSwitch,
  applyDraft,
  inspectOptions,
} = {}) {
  if (isIsolatedFromPersistedProjects(userId, targetProjectId) || !policyCanOpenExisting()) {
    return {
      ok: false,
      switched: false,
      reason: "access-blocked",
      message: createProjectAccessBlockedError().message,
    };
  }
  const inspected = await inspectProjectForOpen(
    userId,
    targetProjectId,
    inspectOptions,
  );
  if (!inspected.ok) {
    return { ...inspected, switched: false };
  }
  if (targetProjectId === currentProjectId) {
    await writeUserMeta(userId, { lastActiveProjectId: targetProjectId });
    return { ok: true, switched: false, projectId: targetProjectId };
  }

  const previousId = currentProjectId || null;
  if (typeof prepareProjectSwitch === "function") {
    try {
      await prepareProjectSwitch();
    } catch (error) {
      // No navigation has happened: preserve current RAM and metadata.
      return { ok: false, switched: false, reason: "persist-failed", message: error?.message || "作業を保存できませんでした。" };
    }
  }

  try {
    await writeUserMeta(userId, { lastActiveProjectId: targetProjectId });
    const applied = await applyDraft?.(
      inspected.draft,
      inspected.project,
      inspected,
    );
    if (!applied?.ok) {
      throw new Error(applied?.message || "プロジェクトを開けませんでした。");
    }
    return { ok: true, switched: true, projectId: targetProjectId };
  } catch (error) {
    let restoredPrevious = false;
    if (previousId) {
      await writeUserMeta(userId, { lastActiveProjectId: previousId });
      const previous = await inspectProjectForOpen(
        userId,
        previousId,
        inspectOptions,
      );
      if (previous.ok) {
        try {
          const restored = await applyDraft?.(
            previous.draft,
            previous.project,
            previous,
          );
          restoredPrevious = Boolean(restored?.ok);
        } catch (restoreError) {
          console.error(restoreError);
        }
      }
    }
    return {
      ok: false,
      switched: false,
      restoredPrevious,
      message: error?.message || "プロジェクトを開けませんでした。",
    };
  }
}

export function createProjectOpGate() {
  let busy = false;
  return {
    isBusy() {
      return busy;
    },
    async run(fn) {
      if (busy) {
        return { ok: false, busy: true, message: "別のプロジェクト操作が完了するまで待ってください。" };
      }
      busy = true;
      try {
        return await fn();
      } finally {
        busy = false;
      }
    },
  };
}

async function deleteLegacyDraft(userId) {
  const db = await openDraftDb();
  await deleteLegacyMediaForUser(db, userId);
  const tx = db.transaction([PDF_STORE, STATE_STORE], "readwrite");
  tx.objectStore(PDF_STORE).delete(userId);
  tx.objectStore(STATE_STORE).delete(userId);
  await transactionDone(tx);
}

function legacyDraftHasContent(legacy) {
  return Boolean(legacy?.pdf || legacy?.state || (legacy?.media ?? []).length > 0);
}

function buildMigratedProject(userId, projectId, legacy, now) {
  const state = {
    ...(legacy.state ?? {}),
    schemaVersion: DRAFT_SCHEMA_VERSION,
    userId,
    projectId,
  };
  const pdf = legacy.pdf
    ? {
        blob: legacy.pdf.blob,
        fileName: legacy.pdf.fileName,
        fileSize: Number.isFinite(legacy.pdf.fileSize)
          ? legacy.pdf.fileSize
          : legacy.pdf.blob?.size,
        pageCount: legacy.pdf.pageCount,
      }
    : null;
  const media = (legacy.media ?? []).map((entry) => ({
    panelId: entry.panelId,
    kind: entry.kind,
    blob: entry.blob,
    mimeType: entry.mimeType,
    width: entry.width,
    height: entry.height,
  }));
  const summary = buildProjectSummary({
    userId,
    projectId,
    pdf,
    state,
    media,
    now,
    projectName: chooseRecoveredProjectName({ state, pdf }),
  });
  return { pdf, state, media, summary };
}

function deleteLegacyMediaInStore(mediaStore, userId) {
  return new Promise((resolve, reject) => {
    const request = mediaStore.openCursor(legacyMediaKeyRange(userId));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      if (isLegacyMediaKeyForUser(cursor.key, userId)) {
        cursor.delete();
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error("legacy media delete failed"));
  });
}

async function commitMigratedProjectAndDeleteLegacy(userId, projectId, built) {
  const db = await openDraftDb();
  const key = projectRecordKey(userId, projectId);
  const tx = db.transaction(
    [PDF_STORE, STATE_STORE, MEDIA_STORE, PROJECTS_STORE, META_STORE],
    "readwrite",
  );
  if (built.pdf) {
    tx.objectStore(PDF_STORE).put(
      {
        blob: built.pdf.blob,
        fileName: built.pdf.fileName,
        fileSize: built.pdf.fileSize,
        pageCount: built.pdf.pageCount,
      },
      key,
    );
  }
  tx.objectStore(STATE_STORE).put(built.state, key);
  const mediaStore = tx.objectStore(MEDIA_STORE);
  for (const entry of built.media ?? []) {
    mediaStore.put(
      {
        userId,
        projectId,
        panelId: entry.panelId,
        kind: entry.kind,
        blob: entry.blob,
        mimeType: entry.mimeType,
        width: entry.width,
        height: entry.height,
      },
      projectMediaKey(userId, projectId, entry.panelId),
    );
  }
  tx.objectStore(PROJECTS_STORE).put(built.summary, key);
  tx.objectStore(META_STORE).put(
    {
      userId,
      lastActiveProjectId: projectId,
      schemaVersion: PROJECT_SCHEMA_VERSION,
    },
    userId,
  );
  tx.objectStore(PDF_STORE).delete(userId);
  tx.objectStore(STATE_STORE).delete(userId);
  await deleteLegacyMediaInStore(mediaStore, userId);
  await transactionDone(tx);
}

export async function migrateLegacyUserDraft(userId, options = {}) {
  if (!policyCanPersist()) {
    return { migrated: false };
  }
  if (!isNonEmptyString(userId)) {
    return { migrated: false };
  }
  return withLock(async () => {
    const legacy = await readLegacyDraft(userId);
    if (!legacyDraftHasContent(legacy)) {
      return { migrated: false };
    }
    const meta = await readUserMeta(userId);
    if (meta?.lastActiveProjectId) {
      const active = await readProject(userId, meta.lastActiveProjectId);
      if (active?.pdf?.blob && active?.state) {
        await deleteLegacyDraft(userId);
        return {
          migrated: false,
          cleanedLegacy: true,
          projectId: meta.lastActiveProjectId,
        };
      }
    }
    const projectId = options.createProjectId?.() ?? createProjectId();
    const built = buildMigratedProject(userId, projectId, legacy, options.now);
    const checked = validateDraft(
      {
        pdf: built.pdf,
        state: built.state,
        media: built.media,
      },
      userId,
      projectId,
    );
    if (!checked.ok) {
      throw new Error(checked.message || "移行後の検証に失敗しました。");
    }
    try {
      options.afterCopy?.();
      await commitMigratedProjectAndDeleteLegacy(userId, projectId, built);
      return { migrated: true, projectId };
    } catch (error) {
      try {
        await deleteProject(userId, projectId);
      } catch (cleanupError) {
        console.error(cleanupError);
      }
      throw error;
    }
  });
}

export async function readActiveProject(userId) {
  if (isIsolatedFromPersistedProjects(userId) || !policyCanOpenExisting()) {
    return null;
  }
  if (!isNonEmptyString(userId)) {
    return null;
  }
  await migrateLegacyUserDraft(userId);
  const repaired = await repairActiveProject(userId);
  const projectId = repaired.projectId;
  if (!projectId) {
    return null;
  }
  const project = await readProject(userId, projectId);
  if (!project) {
    return null;
  }
  return { ...project, projectId };
}

export async function readUserDraft(userId) {
  const active = await readActiveProject(userId);
  if (!active) {
    return null;
  }
  return {
    projectId: active.projectId,
    pdf: active.pdf,
    state: active.state,
    media: active.media,
    summary: active.summary,
  };
}

async function persistProjectSnapshot({
  userId,
  projectId,
  pdf,
  state,
  mediaEntries,
  previouslySavedIds,
  existingSummary,
}) {
  assertPersistedProjectWritable(userId, projectId);
/* @web-dev:start */
  if (typeof persistSnapshotTestHook === "function") {
    await persistSnapshotTestHook({ userId, projectId, state, pdf });
  }
/* @web-dev:end */
/* @web-dev:start */
  throwIfPersistWriteFault();
/* @web-dev:end */
  await assertWritableSchema(userId, projectId);
  if (pdf) {
    await writeProjectPdf(userId, projectId, pdf);
  }
  await writeProjectState(userId, projectId, state);
  const savedMedia = await syncProjectMedia(
    userId,
    projectId,
    mediaEntries,
    previouslySavedIds,
  );
  const mediaForEstimate = mediaEntries.map((entry) => ({
    blob: entry.media?.blob,
  }));
  const existing = existingSummary ?? (await readStoredSummary(userId, projectId));
  const summary = buildProjectSummary({
    userId,
    projectId,
    pdf: pdf ?? {
      fileName: existing?.fileName,
      fileSize: existing?.fileSize,
      pageCount: existing?.pageCount,
    },
    state,
    media: mediaForEstimate,
    existing,
  });
  await writeProjectSummary(userId, projectId, summary);
  return { savedMedia, summary };
}

export function createDraftController({
  debounceMs = DRAFT_AUTOSAVE_MS,
  retryDelaysMs = DRAFT_RETRY_DELAYS_MS,
  scheduleTimer = (fn, ms) => setTimeout(fn, ms),
  cancelTimer = (id) => clearTimeout(id),
  canPersist = policyCanPersist,
  getUserId,
  getProjectId,
  hasSession,
  collectState,
  collectMedia,
  usesSnapshotSchema = () => false,
  hasUncommittedVisibleProduction = () => false,
  onError,
  onStatusChange,
}) {
  let timer = 0;
  let retryTimer = 0;
  let retryAttempt = 0;
  let pending = false;
  let writing = false;
  let savedMediaIds = new Map();
  let lastErrorAt = 0;
  let lastError = null;
  let cachedSummary = null;
  let dirtyRevision = 0;
  let savedRevision = 0;
  let lastPersistedAt = null;
  let writeChain = Promise.resolve();
  const retryDelays = Array.isArray(retryDelaysMs) ? retryDelaysMs : DRAFT_RETRY_DELAYS_MS;

  function snapshotState(state) {
    if (!state || !usesSnapshotSchema?.()) {
      return state;
    }
    if (state.schemaVersion === SNAPSHOT_SCHEMA_VERSION) {
      return state;
    }
    return { ...state, schemaVersion: SNAPSHOT_SCHEMA_VERSION };
  }

  function enqueueWrite(op) {
    const run = writeChain.then(op, op);
    writeChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function needsPersist() {
    return Boolean(
      canPersist() &&
        getUserId() &&
        getProjectId?.() &&
        hasSession() &&
        (pending || dirtyRevision > savedRevision),
    );
  }

  function visibleProductionPending() {
    try {
      return Boolean(hasUncommittedVisibleProduction?.());
    } catch {
      return false;
    }
  }

  function getSnapshot() {
    const hasProject = Boolean(getUserId() && getProjectId?.() && hasSession());
    const hasUncommittedVisibleProduction = visibleProductionPending();
    return {
      pending,
      writing,
      dirtyRevision,
      savedRevision,
      lastError,
      lastPersistedAt,
      retryAttempt,
      hasUncommittedVisibleProduction,
      lastExplicitSaveAt: cachedSummary?.lastExplicitSaveAt ?? null,
      lastBackupExportAt: cachedSummary?.lastBackupExportAt ?? null,
      kind: deriveSaveKind({
        hasProject,
        writing,
        pending,
        dirtyRevision,
        savedRevision,
        lastError,
        hasUncommittedVisibleProduction,
      }),
    };
  }

  function notifyStatus() {
    onStatusChange?.(getSnapshot());
  }

  function clearDebounceTimer() {
    if (timer) {
      cancelTimer(timer);
      timer = 0;
    }
  }

  function clearRetryTimer() {
    if (retryTimer) {
      cancelTimer(retryTimer);
      retryTimer = 0;
    }
  }

  function scheduleRetry() {
    if (retryAttempt >= retryDelays.length) {
      return;
    }
    const userId = getUserId();
    const projectId = getProjectId?.();
    if (!userId || !projectId || !hasSession() || !canPersist()) {
      return;
    }
    clearRetryTimer();
    const delay = Number(retryDelays[retryAttempt]) || 0;
    retryTimer = scheduleTimer(() => {
      retryTimer = 0;
      if (getUserId() !== userId || getProjectId?.() !== projectId || !hasSession() || !canPersist()) {
        return;
      }
      if (!needsPersist()) {
        return;
      }
      retryAttempt += 1;
      return flush();
    }, delay);
  }

  function reportError(error) {
    lastError = error;
    pending = true;
    const now = Date.now();
    if (now - lastErrorAt > 8000) {
      lastErrorAt = now;
      onError?.(error);
    }
    notifyStatus();
    scheduleRetry();
  }

  function cancel() {
    pending = false;
    clearDebounceTimer();
    clearRetryTimer();
  }

  function resetTracking() {
    dirtyRevision = 0;
    savedRevision = 0;
    lastError = null;
    lastErrorAt = 0;
    writing = false;
    retryAttempt = 0;
    lastPersistedAt = null;
    clearRetryTimer();
  }

  function rememberMedia(entries) {
    savedMediaIds = new Map(
      entries.map((entry) => [entry.panelId, entry.media.blob]),
    );
  }

  function forgetMedia() {
    savedMediaIds = new Map();
    cachedSummary = null;
    resetTracking();
    notifyStatus();
  }

  function markCleanFromSummary(summary) {
    cachedSummary = summary ?? cachedSummary;
    lastError = null;
    lastErrorAt = 0;
    writing = false;
    pending = false;
    dirtyRevision = 0;
    savedRevision = 0;
    retryAttempt = 0;
    clearRetryTimer();
    lastPersistedAt = summary?.updatedAt ?? lastPersistedAt;
    notifyStatus();
  }

  async function persistCapturedSnapshot() {
    const userId = getUserId();
    const projectId = getProjectId?.();
    if (!userId || !projectId || !hasSession() || !canPersist()) {
      pending = false;
      writing = false;
      notifyStatus();
      return;
    }
    const revision = dirtyRevision;
    pending = false;
    writing = true;
    notifyStatus();
    const state = snapshotState(collectState());
    const media = collectMedia();
    const previouslySavedIds = savedMediaIds;
    const existingSummary = cachedSummary;
    try {
      await withLock(async () => {
        const result = await persistProjectSnapshot({
          userId,
          projectId,
          pdf: null,
          state,
          mediaEntries: media,
          previouslySavedIds,
          existingSummary,
        });
        if (getUserId() === userId && getProjectId?.() === projectId) {
          savedMediaIds = result.savedMedia;
          cachedSummary = result.summary;
          lastPersistedAt = result.summary?.updatedAt ?? lastPersistedAt;
          lastError = null;
          lastErrorAt = 0;
          retryAttempt = 0;
          clearRetryTimer();
          if (revision > savedRevision) {
            savedRevision = revision;
          }
        }
      });
    } finally {
      writing = false;
      notifyStatus();
    }
  }

  async function persistIfNeeded() {
    if (!needsPersist()) {
      return;
    }
    await persistCapturedSnapshot();
  }

  function writeNow() {
    return enqueueWrite(persistIfNeeded);
  }

  async function flush() {
    clearDebounceTimer();
    clearRetryTimer();
    if (!canPersist()) {
      pending = false;
      notifyStatus();
      return;
    }
    try {
      await writeNow();
      while (needsPersist()) {
        await writeNow();
      }
    } catch (error) {
      reportError(error);
    }
  }

  async function flushOrThrow() {
    if (!canPersist()) {
      clearDebounceTimer();
      clearRetryTimer();
      pending = false;
      notifyStatus();
      return;
    }
    clearRetryTimer();
    await flush();
    if (pending || dirtyRevision > savedRevision) {
      throw lastError || new Error("作業の保存に失敗したため続行できません。");
    }
  }

  function schedule() {
    if (!getUserId() || !getProjectId?.() || !hasSession() || !canPersist()) {
      return;
    }
    pending = true;
    dirtyRevision += 1;
    retryAttempt = 0;
    notifyStatus();
    clearDebounceTimer();
    clearRetryTimer();
    timer = scheduleTimer(() => {
      timer = 0;
      void flush();
    }, debounceMs);
  }

  async function prepareProjectSwitch() {
    await flushOrThrow();
    cancel();
    forgetMedia();
  }

  async function replacePdf(pdf) {
    const userId = getUserId();
    const projectId = getProjectId?.();
    if (!userId || !projectId) {
      return;
    }
    cancel();
    const revision = dirtyRevision;
    return enqueueWrite(async () => {
      if (!canPersist()) {
        writing = false;
        notifyStatus();
        return;
      }
      writing = true;
      notifyStatus();
      try {
        await withLock(async () => {
          if (getUserId() !== userId || getProjectId?.() !== projectId || !hasSession() || !canPersist()) {
            return;
          }
          const state = snapshotState(collectState());
          const media = collectMedia();
          const result = await persistProjectSnapshot({
            userId,
            projectId,
            pdf,
            state,
            mediaEntries: media,
            previouslySavedIds: new Map(),
            existingSummary: cachedSummary,
          });
          savedMediaIds = result.savedMedia;
          cachedSummary = result.summary;
          lastPersistedAt = result.summary?.updatedAt ?? lastPersistedAt;
          lastError = null;
          lastErrorAt = 0;
          retryAttempt = 0;
          clearRetryTimer();
          if (revision > savedRevision) {
            savedRevision = revision;
          }
        });
      } catch (error) {
        reportError(error);
      } finally {
        writing = false;
        notifyStatus();
      }
    });
  }

  function rememberSummary(summary) {
    cachedSummary = summary ?? null;
  }

  function getSummary() {
    return cachedSummary;
  }

  function notePersistSuccess(summary) {
    if (summary) {
      cachedSummary = summary;
      lastPersistedAt = summary.updatedAt ?? lastPersistedAt;
    }
    lastError = null;
    lastErrorAt = 0;
    retryAttempt = 0;
    notifyStatus();
  }

  function acceptRestored(summary) {
    cancel();
    markCleanFromSummary(summary);
  }

  function refreshStatus() {
    notifyStatus();
  }

  return {
    schedule,
    flush,
    flushOrThrow,
    cancel,
    prepareProjectSwitch,
    replacePdf,
    rememberMedia,
    forgetMedia,
    rememberSummary,
    getSummary,
    getSnapshot,
    notePersistSuccess,
    acceptRestored,
    refreshStatus,
  };
}
