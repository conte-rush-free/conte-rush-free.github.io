export const CUT_ROW_HEIGHT_PX = 28;
export const PANEL_ROW_HEIGHT_PX = 200;
export const VIRTUAL_OVERSCAN = 8;

export function visibleRange({
  scrollTop = 0,
  viewportHeight = 0,
  itemCount = 0,
  itemHeight = CUT_ROW_HEIGHT_PX,
  overscan = VIRTUAL_OVERSCAN,
} = {}) {
  const count = Math.max(0, Number(itemCount) || 0);
  const height = Math.max(1, Number(itemHeight) || 1);
  const view = Math.max(0, Number(viewportHeight) || 0);
  const top = Math.max(0, Number(scrollTop) || 0);
  if (count === 0) {
    return { start: 0, end: 0, padTop: 0, padBottom: 0, totalHeight: 0 };
  }
  const start = Math.max(0, Math.floor(top / height) - overscan);
  const visibleCount = Math.ceil(view / height) + 1;
  const end = Math.min(count, start + visibleCount + overscan);
  return {
    start,
    end,
    padTop: start * height,
    padBottom: Math.max(0, (count - end) * height),
    totalHeight: count * height,
  };
}

export function scrollTopForIndex(
  index,
  {
    viewportHeight = 0,
    itemHeight = CUT_ROW_HEIGHT_PX,
    currentScrollTop = 0,
  } = {},
) {
  const height = Math.max(1, Number(itemHeight) || 1);
  const view = Math.max(0, Number(viewportHeight) || 0);
  const current = Math.max(0, Number(currentScrollTop) || 0);
  const top = Math.max(0, Number(index) || 0) * height;
  const bottom = top + height;
  if (top < current) {
    return top;
  }
  if (view > 0 && bottom > current + view) {
    return Math.max(0, bottom - view);
  }
  return current;
}

export function estimateNaiveRowDomCount(itemCount, nodesPerRow) {
  return Math.max(0, Number(itemCount) || 0) * Math.max(0, Number(nodesPerRow) || 0);
}
