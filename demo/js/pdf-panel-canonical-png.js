/** Canonical annotatable PNG for a PDF Panel. Not the snapshot JPEG cache. */
export const PANEL_CANONICAL_PNG_KIND = "confirmed-png";

export function isCanonicalPngMedia(media) {
  return media?.kind === PANEL_CANONICAL_PNG_KIND && Boolean(media?.blob);
}

/** Snapshot JPEG is never an editor original. Drawing or confirmed-png only. */
export function isEditableConfirmedPanelMedia(panel, media) {
  if (!panel || !media?.blob) {
    return false;
  }
  if (media.kind === "snapshot") {
    return false;
  }
  if (panel.source === "drawing") {
    return true;
  }
  return isCanonicalPngMedia(media);
}

export function canonicalPngRecord(media) {
  if (!isCanonicalPngMedia(media)) {
    return null;
  }
  return {
    kind: PANEL_CANONICAL_PNG_KIND,
    blob: media.blob,
    mimeType: String(media.mimeType ?? media.blob.type ?? "image/png"),
    width: media.width,
    height: media.height,
  };
}
