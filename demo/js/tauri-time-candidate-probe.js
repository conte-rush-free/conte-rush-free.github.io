/**
 * Isolated Local TIME research probe (no on-screen panel).
 * Live PDF TIME cells via readCutTimeRegions → recognize_time_images → 452 adopt.
 * 481 saved crops stay a separate comparison. No Cut duration write. No jump UI.
 */
import { classifyEngine, adoptVisionLines } from "./time-452-adopt.js";
import { decideDualTimeReads } from "./time-duration-ocr-pilot.js";
import { loadPdfFromFile } from "./pdf-loader.js";
import { AUTO_ACQUIRE_RENDER_SCALE } from "./auto-acquire-panels.js";
import { runSequentialAutoAcquire } from "./auto-acquire-runtime.js";
import { analyzeTableGrid } from "./auto-acquire/detect-table-boundary.js";
import { detectPageFramesDetailed } from "./auto-acquire/detect-picture-frames.js";
import { measureCutPage } from "./cut-boundary.js";
import { readCutTimeRegions } from "./cut-time-region.js";
import { applySharedFormatRows, sharedFormatRows } from "../experiments/shared-format-rows-150-338/template.mjs";

const SHA = "b250440943a9aad1ab973a57c08e1887a9e6ea8aa960d439f7bb45254d347e49";
const SLOTS = [
  { pos: "p20:r2", page: 20, row: 2 },
  { pos: "p48:r5", page: 48, row: 5 },
  { pos: "p75:r4", page: 75, row: 4 },
  { pos: "p97:r5", page: 97, row: 5 },
];
const WANTED = new Set(SLOTS.map((s) => s.pos));

function invoke() {
  return globalThis.__TAURI_INTERNALS__?.invoke;
}

async function report(payload) {
  const call = invoke();
  if (typeof call !== "function") return;
  try {
    await call("local_dev_smoke_report", { payload });
  } catch {
    /* debug command absent on release */
  }
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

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

function pngToPayload(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bytes = imageData.data;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return {
    width: canvas.width,
    height: canvas.height,
    rgbaBase64: btoa(binary),
  };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image ${src}`));
    img.src = src;
  });
}

function removeRejectedResearchUi() {
  document.getElementById("time-candidate-probe-panel")?.remove();
  document.getElementById("time-candidate-geom-overlay")?.remove();
}

function productionState() {
  const cuts = document.querySelectorAll("#cut-list .cut-row").length;
  const panels = document.querySelectorAll("#panel-pool li").length;
  return {
    cutItems: cuts,
    panelItems: panels,
    rushStatus: document.querySelector("#rush-status")?.textContent || "",
    cutRegistered: cuts > 0,
    panelRegistered: panels > 0,
  };
}

async function waitForPdfReady() {
  for (let i = 0; i < 80; i += 1) {
    const scrubber = document.querySelector("#page-scrubber");
    const max = Number(scrubber?.max || 0);
    if (scrubber && !scrubber.disabled && max >= 97) return true;
    await wait(250);
  }
  return false;
}

async function fetchThirdPdfFile() {
  const res = await fetch("./dev-probe/third-162.pdf");
  if (!res.ok) return { file: null, status: res.status };
  const file = new File([await res.arrayBuffer()], "third-162.pdf", { type: "application/pdf" });
  return { file, status: 200 };
}

async function openThirdPdf(file) {
  for (let i = 0; i < 40; i += 1) {
    const input = document.querySelector("#pdf-input");
    if (input && !input.disabled) break;
    await wait(250);
  }
  const input = document.querySelector("#pdf-input");
  if (!input) {
    await report({ kind: "time-candidate", phase: "pdf-input-missing" });
    return false;
  }
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await report({
    kind: "time-candidate",
    phase: "pdf-opened",
    sha: SHA,
    persist: false,
    autoAcquire: false,
  });
  return waitForPdfReady();
}

async function renderDetectPage(pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    await page.render({ canvasContext: context, viewport }).promise;
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    return { imageData, canvas, page, width: canvas.width, height: canvas.height };
  } catch (error) {
    page.cleanup?.();
    throw error;
  }
}

function adoptPair(recognized) {
  const eLines = recognized?.cell?.lines ?? [];
  const gLines = recognized?.ruleBand?.lines ?? [];
  const e = adoptVisionLines(eLines);
  const g = adoptVisionLines(gLines);
  let dual = { ok: false };
  if (e.adoptStatus === "unique" && g.adoptStatus === "unique") {
    dual = decideDualTimeReads(e.adopted, g.adopted);
  }
  return {
    availability: recognized?.availability ?? null,
    rawE: eLines,
    rawG: gLines,
    e,
    g,
    dual: dual.ok === true
      ? { ok: true, text: dual.candidate?.normalized ?? null, frames: dual.candidate?.durationFrames ?? null }
      : { ok: false, text: null, frames: null },
    strike: "unconnected",
    timeIntersection: "unconnected",
  };
}

async function recognizeSaved481() {
  const call = invoke();
  const out = [];
  if (typeof call !== "function") return out;
  for (const slot of SLOTS) {
    const tag = slot.pos.replace(":", "-");
    const eImg = await loadImage(`./dev-probe/ocr-candidates/${tag}-full-E.png`);
    const gImg = await loadImage(`./dev-probe/ocr-candidates/${tag}-full-G.png`);
    const recognized = await call("recognize_time_images", {
      payload: {
        pageNumber: slot.page,
        rowNumber: slot.row,
        cell: pngToPayload(eImg),
        ruleBand: pngToPayload(gImg),
      },
    });
    out.push({ source: "481-saved-crop", pos: slot.pos, ...adoptPair(recognized) });
  }
  return out;
}

async function visionFromReading(reading, source) {
  const call = invoke();
  const pos = `p${reading?.pageNumber}:r${reading?.rowNumber}`;
  const cell = copyRgba(reading?.cellPixels);
  const ruleBand = copyRgba(reading?.rulePixels);
  const crop = {
    pos,
    pageNumber: reading.pageNumber,
    rowNumber: reading.rowNumber,
    reason: reading.reason,
    cell: reading.cell,
    ruleBand: reading.ruleBand,
    cellSize: cell ? { width: cell.width, height: cell.height } : null,
    ruleSize: ruleBand ? { width: ruleBand.width, height: ruleBand.height } : null,
    source,
  };
  if (!cell || !ruleBand || typeof call !== "function") {
    return {
      crop,
      result: {
        source,
        pos,
        crop: false,
        unread: true,
        reason: reading?.reason || (!cell || !ruleBand ? "no-pixels" : "no-invoke"),
      },
    };
  }
  try {
    const recognized = await call("recognize_time_images", {
      payload: {
        pageNumber: reading.pageNumber,
        rowNumber: reading.rowNumber,
        cell,
        ruleBand,
      },
    });
    return {
      crop,
      result: {
        source,
        pos,
        crop: true,
        reason: reading.reason,
        cell: reading.cell,
        rule: reading.ruleBand,
        cellSize: crop.cellSize,
        ruleSize: crop.ruleSize,
        ...adoptPair(recognized),
      },
    };
  } catch (error) {
    return {
      crop,
      result: {
        source,
        pos,
        crop: true,
        unread: true,
        reason: error?.message || String(error),
      },
    };
  }
}

async function recognizeLivePdfTime(file) {
  const loaded = await loadPdfFromFile(file);
  if (loaded.sourcePdfSha256 !== SHA) {
    await report({
      kind: "time-candidate",
      phase: "pdf-sha-mismatch",
      persist: false,
      sha: loaded.sourcePdfSha256,
    });
    return { live: [], crops: [], measureMeta: [] };
  }
  const pageNumbers = Array.from({ length: loaded.pageCount }, (_, i) => i + 1);
  await report({
    kind: "time-candidate",
    phase: "format-scan",
    persist: false,
    autoAcquire: false,
    pageCount: loaded.pageCount,
    note: "既存全頁解析。Cut/Panel登録なし。",
  });
  const outcome = await runSequentialAutoAcquire({
    pageNumbers,
    inspectPage: async (pageNumber) => {
      const page = await loaded.document.getPage(pageNumber);
      try {
        const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
        return { width: Math.floor(viewport.width), height: Math.floor(viewport.height) };
      } finally {
        page.cleanup?.();
      }
    },
    renderPage: (pageNumber) => renderDetectPage(loaded.document, pageNumber),
    detectPage: detectPageFramesDetailed,
    analyzeTableGrid,
    measureCutPage,
    onCutNumberRegion: null,
    onCutTimeRegion: null,
    yieldUi: () => wait(0),
  });
  const gtPages = new Set(SLOTS.map((s) => s.page));
  const measureMeta = (outcome?.cutMeasures ?? [])
    .filter((m) => gtPages.has(m.pageNumber))
    .map((m) => ({
      pageNumber: m.pageNumber,
      ok: m.ok,
      reason: m.reason ?? null,
      rowN: (m.rows ?? []).length,
      timeRegions: (m.timeRegions ?? []).map((t) => ({
        rowNumber: t.rowNumber,
        reason: t.reason,
        cell: t.cell,
      })),
    }));

  const template = sharedFormatRows(outcome?.tableAnalyses ?? []);
  await report({
    kind: "time-candidate",
    phase: "shared-format",
    persist: false,
    autoAcquire: false,
    acquireOk: outcome?.ok === true,
    pages: template.pages ?? outcome?.tableAnalyses?.length ?? null,
    applicable: template.applicable === true,
    reason: template.reason ?? null,
    formatRowCount: template.formatRowCount ?? null,
    inliers: template.inliers ?? null,
    modeCount: template.modeCount ?? null,
  });
  if (outcome?.ok !== true || template.applicable !== true) {
    return {
      live: [],
      crops: [],
      measureMeta,
      templateApplicable: false,
      formatRowCount: template.formatRowCount ?? null,
      templateReason: template.reason ?? outcome?.message ?? "shared-format-inapplicable",
      stopped: true,
    };
  }

  const sharedLive = [];
  const sharedCrops = [];
  for (const slot of SLOTS) {
    const pack = await renderDetectPage(loaded.document, slot.page);
    const grid = (outcome?.tableAnalyses ?? []).find((item) => item.pageNumber === slot.page);
    const placed = applySharedFormatRows(grid, template, null);
    const rows = (placed.bodyRows ?? []).map((row, index) => ({
      top: row.top,
      bottom: row.bottom,
      rowNumber: index + 1,
    }));
    const time = readCutTimeRegions({
      imageData: pack.imageData,
      pageNumber: slot.page,
      pictureLeft: placed.picture?.left,
      pictureRight: placed.picture?.right,
      columns: placed.columns,
      rows,
    });
    const reading = (time.cells ?? []).find((cell) => cell.rowNumber === slot.row);
    pack.canvas.width = 0;
    pack.canvas.height = 0;
    pack.page.cleanup?.();
    if (!reading) {
      sharedLive.push({
        source: "pdf-shared-format-rows",
        pos: slot.pos,
        crop: false,
        unread: true,
        reason: "no-row",
        formatRowCount: placed.formatRowCount ?? rows.length,
        templateApplicable: template.applicable === true,
      });
      continue;
    }
    const seen = await visionFromReading(reading, "pdf-shared-format-rows");
    sharedCrops.push(seen.crop);
    sharedLive.push(seen.result);
  }

  return {
    live: sharedLive,
    crops: sharedCrops,
    measureMeta,
    templateApplicable: template.applicable === true,
    formatRowCount: template.formatRowCount ?? null,
    templateReason: template.reason ?? null,
    stopped: false,
  };
}

async function main() {
  removeRejectedResearchUi();
  for (let i = 0; i < 40; i += 1) {
    if (typeof invoke() === "function") break;
    await wait(250);
  }

  const { file, status } = await fetchThirdPdfFile();
  if (!file) {
    await report({ kind: "time-candidate", phase: "pdf-missing", status });
    return;
  }

  let ready = false;
  try {
    ready = await openThirdPdf(file);
  } catch (pdfError) {
    await report({
      kind: "time-candidate",
      phase: "pdf-error",
      persist: false,
      message: pdfError?.message || String(pdfError),
    });
  }

  const livePack = await recognizeLivePdfTime(file);
  const saved481 = await recognizeSaved481();

  const geomDoc = await fetch("./dev-probe/gt4-452-leaves.json").then((r) => {
    if (!r.ok) throw new Error(`gt4-452-leaves ${r.status}`);
    return r.json();
  });
  const geomSlots = geomDoc.slots || geomDoc;
  const leaf452 = SLOTS.map((slot) => {
    const classified = classifyEngine(geomSlots[slot.pos], "vision", null);
    return {
      source: "452-leaf-saved",
      pos: slot.pos,
      adoptStatus: classified.adoptStatus,
      adopted: classified.adopted,
      recognized: classified.recognized,
      rawLines: (geomSlots[slot.pos]?.leaves || []).flatMap((L) => L.visionLines || []),
    };
  });

  removeRejectedResearchUi();
  await report({
    kind: "time-candidate",
    phase: "ocr-shown",
    sha: SHA,
    persist: false,
    autoAcquire: false,
    protocol: "pdf-readCutTimeRegions + 452-adopt; 481-saved-crop comparison",
    livePdf: livePack.live,
    liveCrops: livePack.crops,
    measureMeta: livePack.measureMeta,
    templateApplicable: livePack.templateApplicable,
    formatRowCount: livePack.formatRowCount,
    templateReason: livePack.templateReason ?? null,
    stopped: livePack.stopped === true,
    saved481,
    leaf452,
  });
  await report({
    kind: "time-candidate",
    phase: "workspace",
    persist: false,
    autoAcquire: false,
    pdfReady: ready,
    pageInfo: document.querySelector("#page-info")?.textContent || "",
    liveN: livePack.live?.length ?? 0,
    ...productionState(),
  });
}

main().catch(async (error) => {
  await report({ kind: "time-candidate", phase: "error", message: error?.message || String(error) });
});
