export function hasUncommittedVisibleProductionEdit(inspectors = {}) {
  return Object.values(inspectors).some((inspect) => {
    if (typeof inspect !== "function") {
      return false;
    }
    try {
      return Boolean(inspect());
    } catch {
      return false;
    }
  });
}
