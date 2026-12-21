/**
 * Free Mac header menu. Version information and the existing updater entry.
 */

import { FREE_MAC_APP_VERSION } from "./free-mac-product.js?v=cr507=1&cr681=1&cr682=1&cr683=1&cr719=1&cr745=1";

const LICENSE_DOCS = [
  { href: "legal/ocr-third-party.txt", label: "OCR 第三者ライセンス" },
  { href: "legal/ocr-LICENSE-Apache-2.0.txt", label: "Apache License 2.0（OCR）" },
  { href: "legal/ocr-LICENSE-MIT.txt", label: "MIT License（OCR）" },
  { href: "vendor/pdfjs-dist/LICENSE", label: "PDF.js" },
  { href: "legal/third-party/pdfjs-NOTICE.md", label: "PDF.js NOTICE" },
  { href: "vendor/pdf-lib/LICENSE.md", label: "pdf-lib" },
  { href: "vendor/pdf-lib-fontkit/LICENSE", label: "fontkit" },
  { href: "vendor/pako/LICENSE", label: "pako MIT" },
  { href: "vendor/pako/ZLIB.txt", label: "pako Zlib" },
  { href: "vendor/fflate/LICENSE", label: "fflate" },
  { href: "vendor/mediabunny/LICENSE", label: "mediabunny" },
  { href: "legal/third-party/mediabunny-SOURCE.txt", label: "mediabunny ソース案内" },
  { href: "vendor/timesheet-font/OFL.txt", label: "Noto Sans JP（OFL）" },
  { href: "vendor/tauri-api/LICENSE-MIT", label: "Tauri API MIT" },
  { href: "vendor/tauri-api/LICENSE-APACHE-2.0", label: "Tauri API Apache-2.0" },
  { href: "vendor/tauri-plugin-process/LICENSE.spdx", label: "Tauri plugin-process" },
  { href: "vendor/tauri-plugin-updater/LICENSE.spdx", label: "Tauri plugin-updater" },
  { href: "vendor/tauri-api/external/tslib/LICENSE", label: "tslib" },
];

async function readAppVersion() {
  const invoke = globalThis.__TAURI_INTERNALS__?.invoke;
  if (typeof invoke === "function") {
    try {
      const version = await invoke("plugin:app|version");
      if (version) {
        return String(version);
      }
    } catch {
      // Fall through to the packaged version when the runtime query is unavailable.
    }
  }
  return FREE_MAC_APP_VERSION;
}

function closeMenu(button, menu) {
  if (!menu || !button) {
    return;
  }
  menu.hidden = true;
  button.setAttribute("aria-expanded", "false");
}

function openMenu(button, menu) {
  if (!menu || !button) {
    return;
  }
  menu.hidden = false;
  button.setAttribute("aria-expanded", "true");
}

function overlayParts() {
  return {
    overlay: document.querySelector("#app-info-overlay"),
    titleEl: document.querySelector("#app-info-title"),
    bodyEl: document.querySelector("#app-info-body"),
    card: document.querySelector("#app-info-overlay .app-info-card"),
  };
}

function showInfoOverlay({ title, bodyHtml, licenseView = false }) {
  const { overlay, titleEl, bodyEl, card } = overlayParts();
  if (!overlay || !titleEl || !bodyEl) {
    return;
  }
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  card?.classList.toggle("is-license", licenseView);
  overlay.hidden = false;
}

function hideInfoOverlay() {
  const { overlay, card } = overlayParts();
  if (overlay) {
    overlay.hidden = true;
  }
  card?.classList.remove("is-license");
}

function showVersionInfo(version) {
  showInfoOverlay({
    title: "バージョン情報",
    bodyHtml:
      `<p>conte-rush</p>` +
      `<p>Version ${version}</p>` +
      `<p>Developed by MOOK.Hary</p>` +
      `<p><button id="app-info-third-party" type="button">第三者ライセンス</button></p>`,
  });
}

function showLicenseIndex() {
  const items = LICENSE_DOCS.map(
    (item) =>
      `<li><button type="button" class="app-info-license-link" data-license-href="${item.href}">${item.label}</button></li>`,
  ).join("");
  showInfoOverlay({
    title: "第三者ライセンス",
    licenseView: true,
    bodyHtml:
      `<p><button id="app-info-back-version" type="button">バージョン情報へ戻る</button></p>` +
      `<ul class="app-info-license-list">${items}</ul>`,
  });
}

async function showLicenseDocument(href, label) {
  const { overlay, titleEl, bodyEl, card } = overlayParts();
  if (!overlay || !titleEl || !bodyEl) {
    return;
  }
  titleEl.textContent = label;
  card?.classList.add("is-license");
  bodyEl.replaceChildren();
  const back = document.createElement("p");
  const backButton = document.createElement("button");
  backButton.id = "app-info-back-licenses";
  backButton.type = "button";
  backButton.textContent = "一覧へ戻る";
  back.append(backButton);
  const pre = document.createElement("pre");
  pre.className = "app-info-license-text";
  pre.textContent = "読み込んでいます…";
  bodyEl.append(back, pre);
  overlay.hidden = false;
  try {
    const response = await fetch(href);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    pre.textContent = await response.text();
  } catch {
    pre.textContent = "ライセンス文書を開けませんでした。";
  }
}

export function bindFreeMacAppMenu() {
  const button = document.querySelector("#app-brand-button");
  const menu = document.querySelector("#app-brand-menu");
  const versionItem = document.querySelector("#app-menu-version");
  const updateItem = document.querySelector("#update-check-button");
  const closeButton = document.querySelector("#app-info-close");
  const overlay = document.querySelector("#app-info-overlay");
  const bodyEl = document.querySelector("#app-info-body");
  if (!button || !menu) {
    return () => {};
  }

  let currentVersion = FREE_MAC_APP_VERSION;

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (menu.hidden) {
      openMenu(button, menu);
    } else {
      closeMenu(button, menu);
    }
  });

  versionItem?.addEventListener("click", () => {
    closeMenu(button, menu);
    void readAppVersion().then((version) => {
      currentVersion = version;
      showVersionInfo(version);
    });
  });

  bodyEl?.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (target.id === "app-info-third-party") {
      showLicenseIndex();
      return;
    }
    if (target.id === "app-info-back-version") {
      showVersionInfo(currentVersion);
      return;
    }
    if (target.id === "app-info-back-licenses") {
      showLicenseIndex();
      return;
    }
    const licenseButton = target.closest("[data-license-href]");
    if (licenseButton) {
      const href = licenseButton.getAttribute("data-license-href");
      const label = licenseButton.textContent || "第三者ライセンス";
      if (href) {
        void showLicenseDocument(href, label);
      }
    }
  });

  updateItem?.addEventListener("click", () => {
    closeMenu(button, menu);
  });

  closeButton?.addEventListener("click", () => {
    hideInfoOverlay();
  });
  overlay?.addEventListener("click", (event) => {
    if (event.target === overlay) {
      hideInfoOverlay();
    }
  });

  document.addEventListener("click", (event) => {
    if (!menu.hidden && !menu.contains(event.target) && event.target !== button) {
      closeMenu(button, menu);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu(button, menu);
      hideInfoOverlay();
    }
  });

  return () => {
    closeMenu(button, menu);
    hideInfoOverlay();
  };
}
