import { assertPdfHash, hashPdfBlob, hashPdfBytes } from "./pdf-source-identity.js?v=p-integrity-1";
import { PANEL_CANONICAL_PNG_KIND } from "./pdf-panel-canonical-png.js?v=cr491-1";
import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
} from "../vendor/fflate/browser.js";

export const CONTERUSH_FORMAT = "conterush";
export const CONTERUSH_FORMAT_VERSION = 1;
export const CONTERUSH_APP = "conte-rush";
export const CONTERUSH_MIME = "application/octet-stream";

const MANIFEST_NAME = "manifest.json";
const PROJECT_NAME = "project.json";
const PDF_NAME = "source.pdf";
const MEDIA_PREFIX = "media/";
const CRITICAL_ENTRY_NAMES = new Set([MANIFEST_NAME, PROJECT_NAME, PDF_NAME]);

const GIB = 1024 * 1024 * 1024;

export const CONTERUSH_LIMITS = Object.freeze({
  maxCompressedBytes: 2 * GIB,
  maxUncompressedBytes: 3 * GIB,
  maxEntryBytes: 1 * GIB,
  maxEntries: 4096,
  maxManifestBytes: 64 * 1024,
  maxProjectJsonBytes: 32 * 1024 * 1024,
  maxMediaEntries: 2500,
});

/* @web-dev:start */
let limitsForTests = null;
/* @web-dev:end */

export function getConterushLimits() {
  /* @web-dev:start */
if (limitsForTests) return limitsForTests;
/* @web-dev:end */
  return CONTERUSH_LIMITS;
}

/* @web-dev:start */
export function setConterushLimitsForTests(patch) {
  limitsForTests = patch == null ? null : { ...CONTERUSH_LIMITS, ...patch };
}


/* @web-dev:end */
function fail(message) {
  return { ok: false, message };
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function isSafeArchivePath(path) {
  if (typeof path !== "string" || path.length === 0 || path.length > 240) {
    return false;
  }
  if (path.includes("\0")) {
    return false;
  }
  if (path.includes("\\") || path.includes("/")) {
    const normalized = path.replace(/\\/g, "/");
    if (path.includes("\\")) {
      return false;
    }
    if (normalized.startsWith("/") || normalized.includes("//")) {
      return false;
    }
  }
  if (path.startsWith("/") || path.startsWith("\\") || /^[a-zA-Z]:/.test(path) || path.includes("://")) {
    return false;
  }
  const normalized = path.replace(/\\/g, "/");
  const parts = normalized.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") {
      return false;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(part)) {
      return false;
    }
  }
  return true;
}

export function sanitizeConterushFileName(projectName) {
  const trimmed = String(projectName ?? "").trim() || "Untitled";
  const base =
    trimmed
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .replace(/^\.+/g, "_")
      .replace(/\.+$/g, "_")
      .replace(/\s+/g, " ")
      .slice(0, 80)
      .trim() || "Untitled";
  return `${base}.conterush`;
}

export function mediaExtension(mimeType, fileName) {
  const fromName = String(fileName ?? "").split(".").pop();
  if (isNonEmptyString(fileName) && fromName && /^[A-Za-z0-9]{1,8}$/.test(fromName)) {
    return fromName.toLowerCase();
  }
  const mime = String(mimeType ?? "").toLowerCase();
  if (mime === "image/png") {
    return "png";
  }
  if (mime === "image/jpeg" || mime === "image/jpg") {
    return "jpg";
  }
  if (mime === "image/webp") {
    return "webp";
  }
  if (mime === "image/gif") {
    return "gif";
  }
  return "bin";
}

export function zipLevelForPath(path) {
  const lower = String(path ?? "").toLowerCase();
  if (
    lower.endsWith(".pdf") ||
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp")
  ) {
    return 0;
  }
  return 6;
}

function readU16(data, offset) {
  if (offset < 0 || offset + 2 > data.length) {
    return null;
  }
  return data[offset] | (data[offset + 1] << 8);
}

function readU32(data, offset) {
  if (offset < 0 || offset + 4 > data.length) {
    return null;
  }
  return (
    (data[offset] |
      (data[offset + 1] << 8) |
      (data[offset + 2] << 16) |
      (data[offset + 3] << 24)) >>>
    0
  );
}

function readU64(data, offset) {
  const lo = readU32(data, offset);
  const hi = readU32(data, offset + 4);
  if (lo == null || hi == null) {
    return null;
  }
  if (hi > 0x1fffff) {
    return Number.POSITIVE_INFINITY;
  }
  return hi * 0x100000000 + lo;
}

function decodeZipName(bytes, utf8) {
  try {
    if (utf8) {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
  } catch {
    return null;
  }
  try {
    return new TextDecoder("latin1").decode(bytes);
  } catch {
    return null;
  }
}

function findEocdOffset(data) {
  const min = Math.max(0, data.length - 22 - 65535);
  for (let i = data.length - 22; i >= min; i -= 1) {
    if (readU32(data, i) === 0x06054b50) {
      const commentLen = readU16(data, i + 20);
      if (commentLen != null && i + 22 + commentLen === data.length) {
        return i;
      }
    }
  }
  return -1;
}

function readZip64Sizes(extra, uncompressed, compressed, localOffset) {
  let nextUncompressed = uncompressed;
  let nextCompressed = compressed;
  let nextOffset = localOffset;
  let cursor = 0;
  while (cursor + 4 <= extra.length) {
    const id = readU16(extra, cursor);
    const size = readU16(extra, cursor + 2);
    if (id == null || size == null || cursor + 4 + size > extra.length) {
      return null;
    }
    if (id === 1) {
      let pos = cursor + 4;
      if (uncompressed === 0xffffffff) {
        nextUncompressed = readU64(extra, pos);
        pos += 8;
      }
      if (compressed === 0xffffffff) {
        nextCompressed = readU64(extra, pos);
        pos += 8;
      }
      if (localOffset === 0xffffffff) {
        nextOffset = readU64(extra, pos);
      }
      if (
        nextUncompressed == null ||
        nextCompressed == null ||
        nextOffset == null
      ) {
        return null;
      }
      return {
        uncompressed: nextUncompressed,
        compressed: nextCompressed,
        localOffset: nextOffset,
      };
    }
    cursor += 4 + size;
  }
  if (
    uncompressed === 0xffffffff ||
    compressed === 0xffffffff ||
    localOffset === 0xffffffff
  ) {
    return null;
  }
  return { uncompressed, compressed, localOffset };
}

function readZipCentralDirectory(data) {
  const eocd = findEocdOffset(data);
  if (eocd < 0) {
    return fail(".conterush を読み込めません。");
  }
  let entryCount = readU16(data, eocd + 10);
  let cdSize = readU32(data, eocd + 12);
  let cdOffset = readU32(data, eocd + 16);
  if (entryCount == null || cdSize == null || cdOffset == null) {
    return fail(".conterush を読み込めません。");
  }
  if (
    entryCount === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff
  ) {
    const locator = eocd - 20;
    if (locator < 0 || readU32(data, locator) !== 0x07064b50) {
      return fail("展開後のサイズが大きすぎます。");
    }
    const zip64Offset = readU64(data, locator + 8);
    if (zip64Offset == null || zip64Offset === Number.POSITIVE_INFINITY) {
      return fail("展開後のサイズが大きすぎます。");
    }
    if (readU32(data, zip64Offset) !== 0x06064b50) {
      return fail(".conterush を読み込めません。");
    }
    entryCount = readU64(data, zip64Offset + 32);
    cdSize = readU64(data, zip64Offset + 40);
    cdOffset = readU64(data, zip64Offset + 48);
    if (
      entryCount == null ||
      cdSize == null ||
      cdOffset == null ||
      entryCount === Number.POSITIVE_INFINITY ||
      cdSize === Number.POSITIVE_INFINITY ||
      cdOffset === Number.POSITIVE_INFINITY
    ) {
      return fail("展開後のサイズが大きすぎます。");
    }
  }
  if (
    !Number.isSafeInteger(entryCount) ||
    !Number.isSafeInteger(cdOffset) ||
    !Number.isSafeInteger(cdSize) ||
    cdOffset + cdSize > data.length
  ) {
    return fail(".conterush を読み込めません。");
  }
  const entries = [];
  let cursor = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (readU32(data, cursor) !== 0x02014b50) {
      return fail(".conterush を読み込めません。");
    }
    const flags = readU16(data, cursor + 8);
    const method = readU16(data, cursor + 10);
    let compressed = readU32(data, cursor + 20);
    let uncompressed = readU32(data, cursor + 24);
    const nameLen = readU16(data, cursor + 28);
    const extraLen = readU16(data, cursor + 30);
    const commentLen = readU16(data, cursor + 32);
    let localOffset = readU32(data, cursor + 42);
    if (
      flags == null ||
      method == null ||
      compressed == null ||
      uncompressed == null ||
      nameLen == null ||
      extraLen == null ||
      commentLen == null ||
      localOffset == null
    ) {
      return fail(".conterush を読み込めません。");
    }
    const headerEnd = cursor + 46 + nameLen + extraLen + commentLen;
    if (headerEnd > cdOffset + cdSize || headerEnd > data.length) {
      return fail(".conterush を読み込めません。");
    }
    const name = decodeZipName(
      data.subarray(cursor + 46, cursor + 46 + nameLen),
      Boolean(flags & 2048),
    );
    if (name == null) {
      return fail("アーカイブ内のパスが不正です。");
    }
    const extra = data.subarray(
      cursor + 46 + nameLen,
      cursor + 46 + nameLen + extraLen,
    );
    const zip64 = readZip64Sizes(extra, uncompressed, compressed, localOffset);
    if (!zip64) {
      return fail("展開後のサイズが大きすぎます。");
    }
    uncompressed = zip64.uncompressed;
    compressed = zip64.compressed;
    localOffset = zip64.localOffset;
    entries.push({
      name,
      method,
      compressedSize: compressed,
      uncompressedSize: uncompressed,
      localOffset,
    });
    cursor = headerEnd;
  }
  return { ok: true, entries };
}

function isDirectoryEntryName(name) {
  return name.endsWith("/") || name.endsWith("\\");
}

function preflightZipDirectory(entries, limits) {
  if (entries.length > limits.maxEntries) {
    return fail("アーカイブのファイル数が多すぎます。");
  }
  const seen = new Set();
  let uncompressedTotal = 0;
  let mediaCount = 0;
  for (const entry of entries) {
    if (isDirectoryEntryName(entry.name)) {
      continue;
    }
    if (seen.has(entry.name)) {
      return fail("同じファイルが重複しています。");
    }
    seen.add(entry.name);
    const classified = classifyEntry(entry.name);
    if (!classified.ok) {
      return classified;
    }
    const declared = Math.max(
      Number(entry.uncompressedSize) || 0,
      Number(entry.compressedSize) || 0,
    );
    if (
      !Number.isFinite(entry.uncompressedSize) ||
      !Number.isFinite(entry.compressedSize) ||
      entry.uncompressedSize < 0 ||
      entry.compressedSize < 0 ||
      declared > limits.maxEntryBytes
    ) {
      return fail("アーカイブ内のファイルが大きすぎます。");
    }
    uncompressedTotal += Number(entry.uncompressedSize) || 0;
    if (uncompressedTotal > limits.maxUncompressedBytes) {
      return fail("展開後のサイズが大きすぎます。");
    }
    if (entry.name === MANIFEST_NAME && entry.uncompressedSize > limits.maxManifestBytes) {
      return fail("manifest.json が大きすぎます。");
    }
    if (entry.name === PROJECT_NAME && entry.uncompressedSize > limits.maxProjectJsonBytes) {
      return fail("project.json が大きすぎます。");
    }
    if (classified.kind === "media") {
      mediaCount += 1;
      if (mediaCount > limits.maxMediaEntries) {
        return fail("media の数が多すぎます。");
      }
    }
  }
  return { ok: true };
}

function compressedArchiveSize(value) {
  if (value instanceof Uint8Array) {
    return value.byteLength;
  }
  if (value instanceof ArrayBuffer) {
    return value.byteLength;
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    return value.size;
  }
  return null;
}

class ConterushArchiveError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConterushArchiveError";
  }
}

function toUint8(value) {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  throw new Error("binary data が不正です。");
}

export async function bytesFromBlobLike(value) {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    return new Uint8Array(await value.arrayBuffer());
  }
  throw new Error("ファイルを読めません。");
}

export function isPdfBytes(bytes) {
  const data = toUint8(bytes);
  return (
    data.length >= 4 &&
    data[0] === 0x25 &&
    data[1] === 0x50 &&
    data[2] === 0x44 &&
    data[3] === 0x46
  );
}

export function zipConterushEntries(files) {
  const data = {};
  for (const [name, entry] of Object.entries(files)) {
    const bytes = entry instanceof Uint8Array ? entry : entry.data;
    const level =
      entry instanceof Uint8Array
        ? zipLevelForPath(name)
        : (entry.level ?? zipLevelForPath(name));
    data[name] = [bytes, { level }];
  }
  return zipSync(data);
}

export function unzipConterushEntries(bytes, { filter } = {}) {
  return unzipSync(toUint8(bytes), filter ? { filter } : undefined);
}

function parseJsonBytes(bytes, label) {
  try {
    return { ok: true, value: JSON.parse(strFromU8(toUint8(bytes))) };
  } catch {
    return fail(`${label} が不正です。`);
  }
}

export function validateConterushManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return fail("manifest.json が不正です。");
  }
  if (manifest.format !== CONTERUSH_FORMAT) {
    return fail("対応していないファイル形式です。");
  }
  if (
    typeof manifest.formatVersion !== "number" ||
    !Number.isInteger(manifest.formatVersion)
  ) {
    return fail("formatVersion が不正です。");
  }
  if (manifest.formatVersion !== CONTERUSH_FORMAT_VERSION) {
    return fail(
      "このバージョンでは開けない .conterush です。ファイルは変更していません。",
    );
  }
  if (manifest.app != null && manifest.app !== CONTERUSH_APP) {
    return fail("対応していないファイル形式です。");
  }
  return { ok: true, manifest };
}

function classifyEntry(path) {
  if (!isSafeArchivePath(path)) {
    return { ok: false, message: "アーカイブ内のパスが不正です。" };
  }
  if (path === MANIFEST_NAME || path === PROJECT_NAME || path === PDF_NAME) {
    return { ok: true, kind: path };
  }
  if (path.startsWith(MEDIA_PREFIX) && path !== MEDIA_PREFIX) {
    const file = path.slice(MEDIA_PREFIX.length);
    if (!file.includes("/") && /^[A-Za-z0-9._-]+$/.test(file)) {
      return { ok: true, kind: "media", file };
    }
  }
  return { ok: false, message: "想定外のファイルが含まれています。" };
}

function omitIdentity(state) {
  const next = { ...(state ?? {}) };
  delete next.userId;
  delete next.projectId;
  return next;
}

export function buildConterushProjectJson(project) {
  const summary = project.summary ?? {};
  const pdf = project.pdf ?? {};
  const media = (project.media ?? []).filter((entry) => entry?.kind !== "snapshot").map((entry) => {
    const ext = mediaExtension(entry.mimeType, entry.fileName);
    const path = `${MEDIA_PREFIX}${entry.panelId}.${ext}`;
    return {
      panelId: entry.panelId,
      kind: entry.kind,
      mimeType: entry.mimeType ?? "",
      fileName: entry.fileName ?? null,
      width: entry.width,
      height: entry.height,
      path,
    };
  });
  return {
    projectName: summary.projectName || "Untitled",
    pdf: {
      fileName: pdf.fileName ?? "",
      fileSize: Number(pdf.fileSize ?? pdf.blob?.size ?? 0) || 0,
      pageCount: pdf.pageCount ?? 0,
    },
    state: omitIdentity(project.state),
    media,
    exported: {
      projectId: project.projectId ?? summary.projectId ?? null,
      createdAt: summary.createdAt ?? null,
      updatedAt: summary.updatedAt ?? null,
      lastExplicitSaveAt: summary.lastExplicitSaveAt ?? null,
    },
  };
}

export async function buildConterushArchiveBytes(project, { exportedAt, sourceSchemaVersion } = {}) {
  if (project.state?.sourcePdfSha256 != null) {
    assertPdfHash(project.state.sourcePdfSha256, await hashPdfBlob(project.pdf?.blob));
  }
  const projectJson = buildConterushProjectJson(project);
  const manifest = {
    format: CONTERUSH_FORMAT,
    formatVersion: CONTERUSH_FORMAT_VERSION,
    exportedAt: exportedAt ?? new Date().toISOString(),
    app: CONTERUSH_APP,
    sourceSchemaVersion:
      sourceSchemaVersion ??
      project.state?.schemaVersion ??
      project.summary?.schemaVersion ??
      2,
  };
  const files = {
    [MANIFEST_NAME]: strToU8(`${JSON.stringify(manifest, null, 2)}\n`),
    [PROJECT_NAME]: strToU8(`${JSON.stringify(projectJson, null, 2)}\n`),
    [PDF_NAME]: await bytesFromBlobLike(project.pdf.blob),
  };
  for (const item of projectJson.media) {
    const entry = (project.media ?? []).find((media) => media.panelId === item.panelId);
    files[item.path] = await bytesFromBlobLike(entry.blob);
  }
  return zipConterushEntries(files);
}

function validateProjectJson(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fail("project.json が不正です。");
  }
  if (typeof value.projectName !== "string") {
    return fail("project.json が不正です。");
  }
  if (!value.pdf || typeof value.pdf !== "object" || Array.isArray(value.pdf)) {
    return fail("PDFのメタデータがありません。");
  }
  if (!isNonEmptyString(value.pdf.fileName)) {
    return fail("PDFのファイル名がありません。");
  }
  if (!Number.isInteger(value.pdf.pageCount) || value.pdf.pageCount < 1) {
    return fail("PDFのページ数が不正です。");
  }
  const state = value.state;
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return fail("project.json の編集状態が不正です。");
  }
  if (
    !Array.isArray(state.panels) ||
    !Array.isArray(state.cuts) ||
    !Array.isArray(state.timelines) ||
    !Array.isArray(state.motions)
  ) {
    return fail("project.json の編集状態が不正です。");
  }
  if (!Array.isArray(value.media)) {
    return fail("media の一覧が不正です。");
  }
  return { ok: true, value };
}

function isAllowedImportedMediaKind(kind) {
  return (
    kind === "drawing" ||
    kind === "upload" ||
    kind === PANEL_CANONICAL_PNG_KIND
  );
}

function validateMediaIndex(media, files) {
  const seen = new Set();
  const expectedPaths = new Set();
  for (const item of media) {
    if (!item || typeof item !== "object") {
      return fail("media の一覧が不正です。");
    }
    if (!isNonEmptyString(item.panelId)) {
      return fail("media の panelId が不正です。");
    }
    if (seen.has(item.panelId)) {
      return fail("media の panelId が重複しています。");
    }
    seen.add(item.panelId);
    if (!isAllowedImportedMediaKind(item.kind)) {
      return fail("media の kind が不正です。");
    }
    if (!isNonEmptyString(item.path) || !item.path.startsWith(MEDIA_PREFIX)) {
      return fail("media のパスが不正です。");
    }
    if (!isSafeArchivePath(item.path)) {
      return fail("アーカイブ内のパスが不正です。");
    }
    if (!files[item.path] || files[item.path].length === 0) {
      return fail("media ファイルがありません。");
    }
    if (!isFiniteNumber(item.width) || item.width <= 0) {
      return fail("Panel画像の幅が不正です。");
    }
    if (!isFiniteNumber(item.height) || item.height <= 0) {
      return fail("Panel画像の高さが不正です。");
    }
    expectedPaths.add(item.path);
  }
  for (const path of Object.keys(files)) {
    if (path.startsWith(MEDIA_PREFIX) && !expectedPaths.has(path)) {
      return fail("想定外のファイルが含まれています。");
    }
  }
  return { ok: true };
}

export async function parseConterushArchive(archive) {
  const limits = getConterushLimits();
  const declaredCompressed = compressedArchiveSize(archive);
  if (declaredCompressed != null && declaredCompressed > limits.maxCompressedBytes) {
    return fail("ファイルが大きすぎます。");
  }

  let packed;
  try {
    packed = await bytesFromBlobLike(archive);
  } catch {
    return fail(".conterush を読み込めません。");
  }
  if (packed.byteLength > limits.maxCompressedBytes) {
    return fail("ファイルが大きすぎます。");
  }

  const directory = readZipCentralDirectory(packed);
  if (!directory.ok) {
    return directory;
  }
  const preflight = preflightZipDirectory(directory.entries, limits);
  if (!preflight.ok) {
    return preflight;
  }

  let files;
  try {
    files = unzipConterushEntries(packed, {
      filter(file) {
        const declared = Math.max(Number(file.originalSize) || 0, Number(file.size) || 0);
        if (declared > limits.maxEntryBytes) {
          throw new ConterushArchiveError("アーカイブ内のファイルが大きすぎます。");
        }
        if (file.name && !isDirectoryEntryName(file.name) && !isSafeArchivePath(file.name)) {
          throw new ConterushArchiveError("アーカイブ内のパスが不正です。");
        }
        return true;
      },
    });
  } catch (error) {
    if (error?.name === "ConterushArchiveError") {
      return fail(error.message);
    }
    return fail(".conterush を読み込めません。");
  }

  const allowed = {};
  let uncompressedTotal = 0;
  for (const [path, bytes] of Object.entries(files)) {
    if (isDirectoryEntryName(path)) {
      continue;
    }
    const classified = classifyEntry(path);
    if (!classified.ok) {
      return classified;
    }
    if (bytes.byteLength > limits.maxEntryBytes) {
      return fail("アーカイブ内のファイルが大きすぎます。");
    }
    uncompressedTotal += bytes.byteLength;
    if (uncompressedTotal > limits.maxUncompressedBytes) {
      return fail("展開後のサイズが大きすぎます。");
    }
    if (path === MANIFEST_NAME && bytes.byteLength > limits.maxManifestBytes) {
      return fail("manifest.json が大きすぎます。");
    }
    if (path === PROJECT_NAME && bytes.byteLength > limits.maxProjectJsonBytes) {
      return fail("project.json が大きすぎます。");
    }
    allowed[path] = bytes;
  }

  if (!allowed[MANIFEST_NAME]) {
    return fail("manifest.json がありません。");
  }
  if (!allowed[PROJECT_NAME]) {
    return fail("project.json がありません。");
  }
  if (!allowed[PDF_NAME]) {
    return fail("source.pdf がありません。");
  }

  const manifestParsed = parseJsonBytes(allowed[MANIFEST_NAME], "manifest.json");
  if (!manifestParsed.ok) {
    return manifestParsed;
  }
  const manifestChecked = validateConterushManifest(manifestParsed.value);
  if (!manifestChecked.ok) {
    return manifestChecked;
  }

  const projectParsed = parseJsonBytes(allowed[PROJECT_NAME], "project.json");
  if (!projectParsed.ok) {
    return projectParsed;
  }
  const projectChecked = validateProjectJson(projectParsed.value);
  if (!projectChecked.ok) {
    return projectChecked;
  }
  if (projectChecked.value.media.length > limits.maxMediaEntries) {
    return fail("media の数が多すぎます。");
  }

  const pdfBytes = allowed[PDF_NAME];
  if (!isPdfBytes(pdfBytes)) {
    return fail("source.pdf が PDF ではありません。");
  }

  if (projectChecked.value.state.sourcePdfSha256 != null) {
    try { assertPdfHash(projectChecked.value.state.sourcePdfSha256, await hashPdfBytes(pdfBytes)); }
    catch (error) { return fail(error.message); }
  }
  const mediaChecked = validateMediaIndex(projectChecked.value.media, allowed);
  if (!mediaChecked.ok) {
    return mediaChecked;
  }

  const media = projectChecked.value.media.map((item) => ({
    panelId: item.panelId,
    kind: item.kind,
    mimeType: String(item.mimeType ?? ""),
    fileName: item.fileName ?? null,
    width: item.width,
    height: item.height,
    path: item.path,
    bytes: allowed[item.path],
  }));

  return {
    ok: true,
    manifest: manifestChecked.manifest,
    project: projectChecked.value,
    pdfBytes,
    media,
  };
}
