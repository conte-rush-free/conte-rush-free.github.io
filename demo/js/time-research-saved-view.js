/**
 * Display-only hook for saved TIME research (150.451 / 458 / 481 / 484).
 * Does not write Cut duration, Timeline, or Project stores.
 * Does not join printed pN:rM slots to Cut membership.
 * Live OCR is not invoked.
 */

export const SAVED_TIME_RESEARCH_BASE = "/experiments/time-research-484";
export const SAVED_TIME_RESEARCH_PDF_SHA256 =
  "b250440943a9aad1ab973a57c08e1887a9e6ea8aa960d439f7bb45254d347e49";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function leafKind(leaf) {
  if (leaf?.A === true) return "取消候補";
  const st = leaf?.st;
  if (st === "ok") return "認識候補";
  if (st === "unread") return "未読";
  if (st === "error") return "失敗";
  return "不明";
}

function dualKind(row) {
  if (!row) return "E/G双読 未実施";
  if (row.dualOk === true && row.readText) return "双読候補（未確定尺）";
  return "双読 未読";
}

let catalog = null;
let dualByPos = new Map();
let loadError = null;
let loadPromise = null;

function loadSaved() {
  if (catalog || loadError) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = Promise.all([
    fetch(`${SAVED_TIME_RESEARCH_BASE}/catalog.json`, { cache: "no-store" }).then((r) => {
      if (!r.ok) throw new Error(`catalog ${r.status}`);
      return r.json();
    }),
    fetch(`${SAVED_TIME_RESEARCH_BASE}/results.json`, { cache: "no-store" }).then((r) => {
      if (!r.ok) throw new Error(`results ${r.status}`);
      return r.json();
    }),
  ])
    .then(([cat, dual]) => {
      catalog = cat;
      dualByPos = new Map();
      for (const row of dual?.results ?? []) {
        if (row?.lastMark) dualByPos.set(row.lastMark, row);
      }
    })
    .catch((err) => {
      loadError = err;
      catalog = null;
    });
  return loadPromise;
}

function liveOcrStatus() {
  const hasTauri = typeof globalThis.__TAURI_INTERNALS__?.invoke === "function";
  return {
    hasTauri,
    text: hasTauri
      ? "ライブOCR: Local（Tauri）経路あり。この画面は Web プレビュー用で、確定尺へは書きません。"
      : "ライブOCR: このWebプレビューでは実行できません。既存の尺OCRは Mac Local の Vision IPC か、swift / Paddle の研究ランナーです。18479 の静的配信にその接続はありません。新規サーバーは増設していません。",
  };
}

function renderPage(pageNumber, pdfSha) {
  const root = document.querySelector("#time-research-saved-page");
  const shaEl = document.querySelector("#time-research-saved-sha");
  const liveEl = document.querySelector("#time-research-live-ocr");
  if (liveEl) liveEl.textContent = liveOcrStatus().text;
  if (!root) return;

  if (loadError) {
    root.textContent = `保存済み研究を読めません: ${loadError.message || loadError}`;
    return;
  }
  if (!catalog) {
    root.textContent = "保存済み研究を読み込み中…";
    return;
  }

  const researchSha = String(catalog.sha256 || SAVED_TIME_RESEARCH_PDF_SHA256);
  const shaOk = !pdfSha || pdfSha === researchSha;
  if (shaEl) {
    shaEl.textContent = shaOk
      ? `保存済み研究 PDF SHA 一致（事前計算。ライブOCRではない）`
      : `このPDFのSHAが研究パックと不一致のため表示しない`;
  }
  if (!shaOk) {
    root.textContent = "Cut尺へは書き込みません。所属も結びません。";
    return;
  }

  const slots = (catalog.slots ?? []).filter((s) => s.page === pageNumber);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    root.textContent = "PDFページを表示すると、その頁の保存済みTIME段が出ます。";
    return;
  }
  if (slots.length === 0) {
    root.innerHTML = `<p>頁 ${esc(pageNumber)} に保存済みTIME段はありません（表紙など）。印刷スロット p頁:r段。Cutには結びません。</p>`;
    return;
  }

  const parts = [`<p>頁 ${esc(pageNumber)} ・ ${slots.length} 段。認識候補 / 取消候補 / 未読を区別。確定尺へ未反映。Cut所属は未接続。</p>`];
  for (const slot of slots) {
    const dual = dualByPos.get(slot.pos);
    const dualLine = slot.eg
      ? `${dualKind(dual)} E=${esc(dual?.fullE || "（空）")} G=${esc(dual?.fullG || "（空）")} 値=${esc(dual?.readText || "未読")}`
      : "E/G双読 未実施（481は30件のみ）";
    const leaves = (slot.leaves ?? []).map((lf) => {
      const img = lf.crop
        ? `<img alt="" src="${SAVED_TIME_RESEARCH_BASE}/crops-451/${esc(lf.crop)}" loading="lazy">`
        : "";
      return `<li><span class="time-saved-kind">${esc(leafKind(lf))}</span> ${esc(lf.id)} st=${esc(lf.st)} A取消=${lf.A ? "あり" : "なし"} B罫線除外=${lf.B ? "あり" : "なし"} text=${esc(lf.tx || "（空）")} ${img}</li>`;
    }).join("");
    parts.push(
      `<article class="time-saved-slot"><h4>${esc(slot.pos)}</h4><p>${dualLine}</p><ul>${leaves}</ul></article>`,
    );
  }
  root.innerHTML = parts.join("");
}

export function refreshSavedTimeResearchView({ pageNumber = null, pdfSha = "" } = {}) {
  const root = document.querySelector("#time-research-saved-page");
  if (!root) return;
  void loadSaved().then(() => renderPage(pageNumber, pdfSha));
}

export function mountSavedTimeResearchView() {
  const liveEl = document.querySelector("#time-research-live-ocr");
  if (liveEl) liveEl.textContent = liveOcrStatus().text;
  const openBtn = document.querySelector("#time-research-saved-open");
  openBtn?.addEventListener("click", () => {
    const url = `${SAVED_TIME_RESEARCH_BASE}/index.html?v=484`;
    const opened = window.open(url, "conte-rush-time-research-484");
    const status = document.querySelector("#time-research-saved-status");
    if (status) {
      status.textContent = opened
        ? "全段ビューアを開きました（保存済み表示。Cut尺へ未保存）。"
        : "ポップアップがブロックされた場合は許可してください。";
    }
  });
  void loadSaved();
}
