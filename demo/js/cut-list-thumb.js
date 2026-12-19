/** First registered Panel of a Cut. Panel order is panelIds, not PDF detection order. */
export function cutListThumbnailPanelId(cut) {
  const id = cut?.panelIds?.[0];
  return typeof id === "string" && id ? id : "";
}
