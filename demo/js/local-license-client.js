/**
 * JS adapter for the Tauri Rust license gate.
 * Ed25519 checks stay in Rust. This module only maps the status DTO.
 */

export function productionPermissionsFromLicense(status) {
  const state = status?.state ?? "never_activated";
  return {
    state,
    canOpenExisting: Boolean(status?.canOpenExisting),
    canEdit: Boolean(status?.canEdit),
    canExport: Boolean(status?.canExport),
    needsActivation: Boolean(status?.needsActivation),
    shouldWarn: Boolean(status?.shouldWarn),
    messageCode: status?.messageCode ?? "never_activated",
    lastVerifiedAt: status?.lastVerifiedAt ?? null,
    graceRemainingDays:
      typeof status?.graceRemainingDays === "number" ? status.graceRemainingDays : null,
    userId: status?.userId ?? null,
    access: status?.access ?? null,
  };
}

export function localLicenseUserId(status) {
  const userId = String(status?.userId ?? "").trim();
  return userId || null;
}

export function shouldEnterProductionShell(status) {
  return productionPermissionsFromLicense(status).canOpenExisting === true;
}

export function licenseRuntimeSnapshot(status) {
  const permissions = productionPermissionsFromLicense(status);
  return {
    localLicense: true,
    source: "tauri-license",
    permissions,
  };
}
