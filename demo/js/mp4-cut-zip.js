import { Zip, ZipPassThrough } from "../vendor/fflate/browser.js";
import {
  exportCutFileName,
  exportFileName,
  mp4CutExportFolderName,
  uniqueOccupiedName,
} from "./mp4-exporter.js?v=p-mp4-cut-1&cr721=1&cr745=1";

export const MP4_CUT_ZIP_MIME = "application/zip";
export const MP4_CUT_ZIP_STORE = 0;

export function exportCutsZipFileName(pdfFileName) {
  const together = exportFileName(pdfFileName);
  if (together.toLowerCase().endsWith("-rush.mp4")) {
    return `${together.slice(0, -"-rush.mp4".length)}-cuts.zip`;
  }
  if (together.toLowerCase().endsWith(".mp4")) {
    return `${together.slice(0, -4)}-cuts.zip`;
  }
  return `${together}-cuts.zip`;
}

export function mp4CutZipEntryName(folderName, fileName) {
  const folder = mp4CutExportFolderName(folderName);
  const base = String(fileName ?? "").replace(/^[/\\]+/, "");
  if (!base || base.includes("/") || base.includes("\\") || base.includes("\0")) {
    throw new Error("ZIPエントリ名が不正です。");
  }
  return `${folder}/${base}`;
}

export function uniqueMp4CutZipEntry(folderName, desiredFileName, occupied) {
  const fileName = uniqueOccupiedName(desiredFileName, occupied);
  occupied.add(fileName);
  return mp4CutZipEntryName(folderName, fileName);
}

export async function mp4BlobToStoredBytes(blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") {
    throw new Error("export-bytes-missing");
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export function createStoredZipBuilder() {
  const parts = [];
  let failed = null;
  const zip = new Zip((err, data) => {
    if (err) {
      failed = err;
      return;
    }
    if (data && data.length) {
      parts.push(data);
    }
  });
  return {
    addStored(entryName, bytes) {
      if (failed) {
        throw failed;
      }
      const name = String(entryName ?? "");
      if (!name || name.includes("\\") || name.includes("\0")) {
        throw new Error("ZIPエントリ名が不正です。");
      }
      const file = new ZipPassThrough(name);
      zip.add(file);
      file.push(bytes, true);
    },
    finish() {
      if (failed) {
        throw failed;
      }
      zip.end();
      if (failed) {
        throw failed;
      }
      return new Blob(parts, { type: MP4_CUT_ZIP_MIME });
    },
    discard() {
      parts.length = 0;
      try {
        zip.terminate();
      } catch {
        /* already finished or unused */
      }
    },
  };
}

export function plannedCutZipFileName(cutNumber) {
  return exportCutFileName(cutNumber);
}
