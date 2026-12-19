// Content identity belongs to the acquired bytes, never filename/size/pdf.js ID.
const blobHashes = new WeakMap();
export class PdfSourceIdentityError extends Error {
  constructor(reason) {
    super("現在のPDFと保存された原本の一致を確認できないため、処理を中止しました。");
    this.name = "PdfSourceIdentityError";
    this.reason = reason;
  }
}

export async function hashPdfBytes(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hashPdfBlob(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    return Promise.reject(new PdfSourceIdentityError("source-unavailable"));
  }
  // Blob is immutable. Cache only this object, never a DB key/name/size.
  if (!blobHashes.has(blob)) {
    const pending = blob.arrayBuffer().then(hashPdfBytes);
    blobHashes.set(blob, pending);
    pending.catch(() => blobHashes.delete(blob));
  }
  return blobHashes.get(blob);
}

export function assertPdfHash(expected, actual) {
  if (expected != null && (!/^[a-f0-9]{64}$/.test(expected) || expected !== actual)) {
    throw new PdfSourceIdentityError("source-mismatch");
  }
}

export function assertCurrentPdfSource(expected, getCurrent) {
  const current = getCurrent?.();
  if (!expected?.userId || !expected?.projectId || !/^[a-f0-9]{64}$/.test(expected?.sha256 ?? "") ||
      !current || ["userId", "projectId", "generation", "sha256"].some((key) => current[key] !== expected[key])) {
    throw new PdfSourceIdentityError("source-generation-changed");
  }
}

export async function verifyPdfSource(pdf, expected, getCurrent) {
  assertCurrentPdfSource(expected, getCurrent);
  const actual = await hashPdfBlob(pdf?.blob);
  assertCurrentPdfSource(expected, getCurrent);
  assertPdfHash(expected.sha256, actual);
  return pdf;
}

export async function readVerifiedPdfSource(expected, getCurrent, read) {
  assertCurrentPdfSource(expected, getCurrent);
  const pdf = await read(expected.userId, expected.projectId);
  return verifyPdfSource(pdf, expected, getCurrent);
}
