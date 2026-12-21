/**
 * Isolated Web demo boot for 150.682.
 * Reuses confirmed Mac UI and existing demo-session / permission controls.
 * Does not start paid Gate, license, persist, restore, or the Mac updater.
 */

import { applyFreeMacProductDefaults } from "./free-mac-product.js?v=cr507=1&cr681=1&cr682=1&cr683=1&cr719=1&cr745=1";
import {
  PERMISSION_SOURCE,
  bindProductionPermissions,
} from "./production-permission-policy.js?v=p15-1";
import {
  startIsolatedDemoSession,
  syncProductionPermissionUi,
} from "./app.js?v=cr681=1&cr682=1&cr683=1&cr710=1&cr719=1&cr745=1";
import { bindFreeMacAppMenu } from "./free-mac-app-menu.js?v=cr681=1&cr682=1&cr683=1&cr719=1&cr745=1";

globalThis.__CONTE_RUSH_WEB_DEMO = true;
applyFreeMacProductDefaults();

function showDemoShell() {
  document.body.dataset.authState = "unauthenticated";
  document.body.dataset.access = "none";
  document.body.dataset.sessionMode = "demo";
  document.querySelector("#auth-gate")?.setAttribute("hidden", "");
  document.querySelector("#account-legal")?.setAttribute("hidden", "");
  document.querySelector("#account-logout")?.setAttribute("hidden", "");
  document.querySelector("#account-portal")?.setAttribute("hidden", "");
  document.querySelector("#account-email")?.setAttribute("hidden", "");
  document.querySelector("#account-access")?.setAttribute("hidden", "");
  document.querySelector("#projects-button")?.setAttribute("hidden", "");
  document.querySelector("#save-status")?.setAttribute("hidden", "");
  document.querySelector("#save-backup-hint")?.setAttribute("hidden", "");
  document.querySelector("#persist-retry-button")?.setAttribute("hidden", "");
}

function waitForAppShellLayout() {
  const shell = document.querySelector(".app-shell") || document.querySelector("main.app");
  if (shell) {
    void shell.offsetHeight;
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}

async function startDemo() {
  showDemoShell();
  bindProductionPermissions({
    nextSource: PERMISSION_SOURCE.WEB,
  });
  await waitForAppShellLayout();
  startIsolatedDemoSession();
  bindFreeMacAppMenu();
  await syncProductionPermissionUi();
  showDemoShell();
}

showDemoShell();
void startDemo().catch((error) => {
  console.error(error);
  showDemoShell();
  const status = document.querySelector("#status");
  if (status) {
    status.textContent = `起動エラー: ${error.message || error}`;
  }
});
