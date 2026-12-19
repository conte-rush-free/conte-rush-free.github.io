/**
 * Dev-only 150.265. One boundary per picture row, and unofficial margin-circle
 * stays a candidate but is not a boundary. Does not rewrite start keys.
 * Default OFF. Production registration does not import this module.
 */

export const CUT_ROW_LOCK_SHADOW_GLOBAL = "__CONTE_RUSH_CUT_ROW_LOCK_SHADOW";

const SNAP = 0.02;

export function isRowLockShadowEnabled(options = {}) {
  if (options.hostAllowed === false) return false;
  if (options.rowLock === false) return false;
  if (options.rowLock === true) return true;
  try {
    return globalThis[CUT_ROW_LOCK_SHADOW_GLOBAL] === true;
  } catch {
    return false;
  }
}

export function isUnofficialMarginCircle(start) {
  return start?.officialCandidate === false && start?.origin === "margin-circle";
}

/** 150.284. A clipped circle whose expanded body is a larger mark than the
 *  in-column fragment. markMinDark stays unchanged. */
export function marginCircleRestorable(start) {
  const growth = start?.marginGrowth;
  if (!growth) return false;
  const { insideDark, insideWidth, expandedDark, expandedWidth } = growth;
  if (!(insideDark > 0) || !(insideWidth > 0)) return false;
  return expandedDark >= insideDark * 2 && expandedWidth >= insideWidth * 1.5;
}

function claimedPanel(start, panels) {
  const pagePanels = panels.filter((panel) => panel.page === Number(start.pageNumber));
  let best = null;
  let bestOv = 0;
  let y1 = Number(start.bottom);
  if (!Number.isFinite(y1) || y1 <= start.top) y1 = start.top + 1e-4;
  for (const panel of pagePanels) {
    const ov = overlap(panel.y, panel.y + panel.height, start.top, y1);
    if (ov > bestOv) {
      bestOv = ov;
      best = panel;
    }
  }
  if (best && bestOv > 0) return best;
  for (const panel of pagePanels) {
    if (panel.y - SNAP <= start.top && start.top <= panel.y + panel.height) return panel;
  }
  return null;
}

function soleOnPrintedRow(start, starts, panels) {
  const panel = claimedPanel(start, panels);
  if (!panel) return false;
  return !starts.some((other) => {
    if (other === start || other.key === start.key) return false;
    const claimed = claimedPanel(other, panels);
    return claimed?.id === panel.id;
  });
}

export function formatIdentity(start) {
  const key = String(start?.key ?? "");
  const prov = /^prov-(\d+)-r(\d+)$/.exec(key);
  if (prov) return `${prov[1]}:${prov[2]}`;
  return key;
}

/** localKey that names a different row is reported and left as its own key. */
export function localKeyMismatches(starts = []) {
  const rows = [];
  for (const start of starts) {
    const localKey = start?.localKey;
    if (!localKey) continue;
    const identity = formatIdentity(start);
    if (localKey !== start.key && localKey !== identity) {
      rows.push({ key: start.key, localKey, formatIdentity: identity });
    }
  }
  return rows;
}

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function sortPanels(panels) {
  return [...panels].sort((a, b) => (
    a.page - b.page || a.y - b.y || String(a.id).localeCompare(String(b.id))
  ));
}

function sortStarts(starts) {
  return [...starts].sort((a, b) => (
    a.pageNumber - b.pageNumber || a.top - b.top || String(a.key).localeCompare(String(b.key))
  ));
}

export function partitionBoundaryStarts(starts = [], panels = []) {
  const marginKept = [];
  const adopted = [];
  const pending = [];
  for (const start of starts) {
    if (!isUnofficialMarginCircle(start)) adopted.push(start);
    else if (marginCircleRestorable(start)) pending.push(start);
    else marginKept.push(start);
  }
  for (const start of pending) {
    if (soleOnPrintedRow(start, starts, panels)) adopted.push(start);
    else marginKept.push(start);
  }
  return { adopted, marginKept };
}

/**
 * The start closest to the picture top is the only boundary on that row.
 * Other starts on the same picture stay in `held` and do not receive panels.
 */
export function assignByPictureRow(panels = [], starts = []) {
  const orderedPanels = sortPanels(panels);
  const byPage = new Map();
  for (const panel of orderedPanels) {
    const list = byPage.get(panel.page) ?? [];
    list.push(panel);
    byPage.set(panel.page, list);
  }
  const claims = new Map(orderedPanels.map((panel) => [panel.id, []]));
  const unbound = [];
  for (const start of sortStarts(starts)) {
    const pagePanels = byPage.get(Number(start.pageNumber)) ?? [];
    let best = null;
    let bestOv = 0;
    let y1 = Number(start.bottom);
    if (!Number.isFinite(y1) || y1 <= start.top) y1 = start.top + 1e-4;
    for (const panel of pagePanels) {
      const ov = overlap(panel.y, panel.y + panel.height, start.top, y1);
      if (ov > bestOv) {
        bestOv = ov;
        best = panel;
      }
    }
    if (!best || bestOv <= 0) {
      for (const panel of pagePanels) {
        if (panel.y - SNAP <= start.top && start.top <= panel.y + panel.height) {
          const dist = Math.abs(start.top - panel.y);
          if (!best || dist < bestOv) {
            best = panel;
            bestOv = dist;
          }
        }
      }
      if (!best) {
        unbound.push(start.key);
        continue;
      }
    }
    claims.get(best.id).push(start);
  }
  const boundary = new Map();
  const held = [];
  for (const panel of orderedPanels) {
    const group = claims.get(panel.id) ?? [];
    if (group.length === 0) continue;
    group.sort((a, b) => (
      Math.abs(a.top - panel.y) - Math.abs(b.top - panel.y)
      || a.top - b.top
      || String(a.key).localeCompare(String(b.key))
    ));
    boundary.set(panel.id, group[0]);
    for (const extra of group.slice(1)) {
      held.push({
        key: extra.key,
        kept: true,
        boundary: false,
        sameRowAs: group[0].key,
        panel: panel.id,
      });
    }
  }
  const owners = new Map();
  let current = null;
  for (const panel of orderedPanels) {
    if (boundary.has(panel.id)) current = boundary.get(panel.id);
    owners.set(panel.id, current ? current.key : null);
  }
  return { owners, held, unbound };
}

export function applyRowLockShadow({ starts = [], drafts = [] } = {}) {
  const panels = (drafts ?? []).filter((draft) => draft?.id).map((draft) => ({
    id: draft.id,
    page: Number(draft.pageNumber),
    y: Number(draft.y),
    height: Number(draft.height ?? 0),
  }));
  const { adopted, marginKept } = partitionBoundaryStarts(starts, panels);
  const { owners, held, unbound } = assignByPictureRow(panels, adopted);
  const allowed = new Set(adopted.map((start) => start.key));
  const assignments = [];
  for (const panel of sortPanels(panels)) {
    const cutKey = owners.get(panel.id) ?? null;
    if (cutKey && !allowed.has(cutKey)) {
      throw new Error(`row-lock assigned ${panel.id} to ${cutKey}, which is not a boundary key`);
    }
    if (!cutKey) {
      assignments.push({
        panelId: panel.id,
        cutKey: null,
        assigned: false,
        membershipClass: "B",
        autoCount: 0,
        reason: "before-first-picture-row-boundary",
      });
      continue;
    }
    assignments.push({
      panelId: panel.id,
      cutKey,
      assigned: true,
      membershipClass: "A",
      autoCount: 1,
      reason: "picture-row-boundary",
    });
  }
  const assigned = assignments.filter((row) => row.assigned).length;
  return {
    enabled: true,
    mode: "picture-row",
    productRegister: 0,
    marginKept: marginKept.map((start) => start.key),
    sameRowHeld: held,
    unboundStarts: unbound,
    localKeyMismatches: localKeyMismatches(starts),
    assignments,
    assigned,
    unassigned: assignments.length - assigned,
    duplicateMembership: 0,
    boundaryKeys: [...allowed],
  };
}
