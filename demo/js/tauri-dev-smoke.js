const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const PHASE_KEY = "conte-rush-tauri-smoke-phase";
const FIRST_KEY = "conte-rush-tauri-smoke-first";

function makePdfFile() {
  const stream =
    "q 0.2 0.55 0.85 rg 48 48 516 696 re f Q\nBT /F1 22 Tf 72 720 Td (TAURI-001) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, index) => {
    offsets.push(out.length);
    out += `${index + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((off) => {
    out += `${String(off).padStart(10, "0")} 00000 n \n`;
  });
  out += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new File([out], "tauri-001.pdf", { type: "application/pdf" });
}

function assignFile(input, file) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function resourceReport() {
  const urls = performance.getEntriesByType("resource").map((entry) => entry.name);
  return {
    hosts: [
      ...new Set(
        urls.map((url) => {
          try {
            return new URL(url).origin;
          } catch {
            return url;
          }
        }),
      ),
    ],
    external: urls.filter(
      (url) =>
        !url.startsWith(location.origin) &&
        !url.startsWith("blob:") &&
        !url.startsWith("data:"),
    ),
    cdn: urls.filter((url) =>
      /jsdelivr|unpkg\.com|esm\.sh|cdnjs|supabase\.co|api\.stripe/i.test(url),
    ),
    vendor: urls.filter((url) => url.includes("/vendor/")),
  };
}

async function report(payload) {
  const invoke = window.__TAURI_INTERNALS__?.invoke;
  if (typeof invoke === "function") {
    await invoke("local_dev_smoke_report", { payload });
  }
}

async function waitFor(predicate, timeoutMs = 20000, label = "condition") {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = predicate();
    if (value) {
      return value;
    }
    await wait(150);
  }
  throw new Error(`timeout waiting for ${label}`);
}

async function runFirstPass() {
  const origConfirm = window.confirm;
  window.confirm = () => true;
  const downloads = [];
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patched() {
    if (this.download && this.href) {
      downloads.push(this.download);
      return;
    }
    return origClick.call(this);
  };

  try {
    await report({
      ok: false,
      phase: "started",
      href: location.href,
      hostname: location.hostname,
      protocol: location.protocol,
    });
    await waitFor(
      () =>
        document.body.getAttribute("data-auth-state") === "allowed" &&
        window.__conteRushRuntime?.source === "tauri-debug",
      20000,
      "tauri-debug gate",
    );

    assignFile(document.getElementById("pdf-input"), makePdfFile());
    await waitFor(
      () =>
        document.body.getAttribute("data-state") === "viewing" &&
        document.getElementById("file-name")?.textContent.includes("tauri-001"),
      20000,
      "pdf render",
    );

    document.getElementById("capture-panel")?.click();
    await waitFor(() => document.querySelector(".panel-select"), 15000, "panel");
    const checkbox = document.querySelector(".panel-select");
    if (checkbox && !checkbox.checked) {
      checkbox.click();
    }

    const number = document.getElementById("cut-number-input");
    const durationSeconds = document.getElementById("cut-duration-seconds");
    const durationFrames = document.getElementById("cut-duration-frames");
    number.value = "10";
    number.dispatchEvent(new Event("input", { bubbles: true }));
    durationSeconds.value = "1";
    durationFrames.value = "12";
    durationSeconds.dispatchEvent(new Event("input", { bubbles: true }));
    durationFrames.dispatchEvent(new Event("input", { bubbles: true }));
    document.getElementById("cut-form")?.requestSubmit();
    await wait(400);

    const detailSeconds = document.getElementById("detail-cut-duration-seconds");
    const detailFrames = document.getElementById("detail-cut-duration-frames");
    detailSeconds.value = "2";
    detailFrames.value = "00";
    detailSeconds.dispatchEvent(new Event("input", { bubbles: true }));
    detailFrames.dispatchEvent(new Event("input", { bubbles: true }));
    document.getElementById("cut-detail-form")?.requestSubmit();
    await wait(300);
    document.querySelector('[data-preset="pan"]')?.click();
    await wait(300);

    document.getElementById("rush-play")?.click();
    await waitFor(() => {
      const status = document.getElementById("rush-status")?.textContent;
      return status && !["未準備", "再生準備中"].includes(status);
    }, 20000, "rush preview");
    await wait(900);
    document.getElementById("rush-pause")?.click();
    await wait(300);
    document.getElementById("export-mp4")?.click();
    await waitFor(
      () =>
        /完了|失敗|エラー|未対応/.test(
          document.getElementById("export-status")?.textContent || "",
        ),
      60000,
      "mp4 export",
    );

    document.getElementById("timesheet-episode").value = "1";
    document.getElementById("timesheet-title").value = "tauri-001";
    document.getElementById("timesheet-preview")?.click();
    await wait(1000);
    document.getElementById("timesheet-cut-export")?.click();
    await wait(800);

    const xdtsRes = await fetch("/fixtures/timesheet/00_BBX_151_0086_lo2.xdts");
    assignFile(
      document.getElementById("xdts-file"),
      new File([await xdtsRes.blob()], "00_BBX_151_0086_lo2.xdts", {
        type: "application/json",
      }),
    );
    await wait(1500);
    document.getElementById("xdts-export")?.click();
    await wait(1000);

    const { listUserProjects, exportConterushArchive, importConterushArchive } =
      await import("/js/project-persistence.js?v=web-stable-1");
    const { parseConterushArchive } = await import("/js/conterush-archive.js");
    const listed = await listUserProjects("dev-local-user");
    const current = listed[0];
    const exported = await exportConterushArchive(
      "dev-local-user",
      current.projectId,
    );
    const parsed = await parseConterushArchive(exported.blob);
    const imported = await importConterushArchive("dev-local-user", exported.blob);

    const first = {
      auth: document.body.getAttribute("data-auth-state"),
      runtime: window.__conteRushRuntime,
      fileName: document.getElementById("file-name")?.textContent,
      panelLabel: document.body.innerText.match(/全\d+件 \/ このページ\d+件/)?.[0],
      cut: {
        number: document.getElementById("detail-cut-number-input")?.value,
        duration: document.getElementById("detail-cut-duration-input")?.value,
      },
      motionStageHidden: document.querySelector(
        '#motion-editor [data-role="stage-wrap"]',
      )?.hidden,
      rush: document.getElementById("rush-status")?.textContent,
      exportStatus: document.getElementById("export-status")?.textContent,
      timesheet: document.getElementById("timesheet-sheet-info")?.textContent,
      xdts: document.getElementById("xdts-sheet-info")?.textContent,
      downloads,
      conterush: {
        exportOk: exported.ok,
        parsedOk: parsed.ok,
        importOk: imported.ok,
      },
      network: resourceReport(),
    };
    sessionStorage.setItem(FIRST_KEY, JSON.stringify(first));
    sessionStorage.setItem(PHASE_KEY, "restore");
    location.reload();
  } catch (error) {
    await report({ ok: false, phase: "first", error: String(error?.message || error) });
  } finally {
    HTMLAnchorElement.prototype.click = origClick;
    window.confirm = origConfirm;
  }
}

async function runRestorePass() {
  try {
    const first = JSON.parse(sessionStorage.getItem(FIRST_KEY) || "null");
    await waitFor(
      () =>
        document.body.getAttribute("data-auth-state") === "allowed" &&
        String(document.getElementById("file-name")?.textContent).includes("tauri-001") &&
        /全[1-9]/.test(document.body.innerText),
      25000,
      "indexeddb restore",
    );
    const restored = {
      auth: document.body.getAttribute("data-auth-state"),
      fileName: document.getElementById("file-name")?.textContent,
      state: document.body.getAttribute("data-state"),
      panelLabel: document.body.innerText.match(/全\d+件 \/ このページ\d+件/)?.[0],
      runtime: window.__conteRushRuntime,
    };
    sessionStorage.removeItem(PHASE_KEY);
    sessionStorage.removeItem(FIRST_KEY);
    await report({
      ok:
        first?.auth === "allowed" &&
        first?.runtime?.source === "tauri-debug" &&
        String(first?.fileName).includes("tauri-001") &&
        first?.cut?.duration === "2+00" &&
        first?.conterush?.importOk &&
        first?.network?.cdn?.length === 0 &&
        first?.network?.external?.length === 0 &&
        String(restored.fileName).includes("tauri-001") &&
        /全[1-9]/.test(restored.panelLabel || ""),
      first,
      restored,
    });
  } catch (error) {
    await report({ ok: false, phase: "restore", error: String(error?.message || error) });
  }
}

if (sessionStorage.getItem(PHASE_KEY) === "restore") {
  await runRestorePass();
} else {
  await runFirstPass();
}
