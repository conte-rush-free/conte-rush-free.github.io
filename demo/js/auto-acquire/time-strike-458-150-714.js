/** Extracted 150.456–458 strike classifiers. Constants unchanged. Research only. */
import {
  MARK_PARAMETERS,
  darkComponents,
  parametersForRaster,
} from "../cut-boundary.js";
import { TIME_DARK_THRESHOLD } from "../cut-time-region.js";

export const EDGE_TOL = 3;
export const REPEAT_MIN_ROWS = 4;
export const GAP_DARK_STRIKE_MIN = 0.28;

export function darkAt(image, x, y) {
  const i = (y * image.width + x) * 4;
  return Math.min(image.data[i], image.data[i + 1], image.data[i + 2]) < TIME_DARK_THRESHOLD;
}

function componentsIn(image, box, minComponent = 10, inset = 1) {
  const raw = { data: image.data, info: { width: image.width, height: image.height, channels: 4 } };
  const params = { ...parametersForRaster(image.width, MARK_PARAMETERS), minComponent, inset };
  return darkComponents(raw, { x: box.x0, y: box.y0, right: box.x1 + 1, bottom: box.y1 + 1 }, params);
}

function thinBarLike(component, innerWidth, parameters) {
  const fill = component.count / (component.width * component.height);
  return component.width >= innerWidth * parameters.fullWidthRatio && component.height <= parameters.thinHeight && fill <= parameters.thinFill;
}

function rowStrikeSpans(image, cand) {
  const dens = [];
  for (let y = cand.y0; y <= cand.y1; y += 1) {
    let dark = 0;
    for (let x = cand.x0; x <= cand.x1; x += 1) if (darkAt(image, x, y)) dark += 1;
    dens.push(dark / Math.max(1, cand.width));
  }
  const hits = [];
  let start = null;
  for (let i = 0; i < dens.length; i += 1) {
    if (dens[i] >= 0.62) { if (start == null) start = i; }
    else if (start != null) { hits.push([start, i - 1]); start = null; }
  }
  if (start != null) hits.push([start, dens.length - 1]);
  return hits.filter((span) => {
    const h = span[1] - span[0] + 1;
    const mid = (span[0] + span[1]) / 2;
    const notEdge = mid > 4 && mid < dens.length - 4;
    const fill = dens.slice(span[0], span[1] + 1).reduce((a, b) => a + b, 0) / h;
    const neigh = [];
    for (let k = span[0] - 4; k <= span[1] + 4; k += 1) {
      if (k < 0 || k >= dens.length || (k >= span[0] && k <= span[1])) continue;
      neigh.push(dens[k]);
    }
    const neighMean = neigh.length ? neigh.reduce((a, b) => a + b, 0) / neigh.length : 1;
    return h >= 2 && h <= 4 && notEdge && fill >= 0.62 && fill > neighMean + 0.18;
  }).map((span) => ({
    kind: "strike-on-glyph",
    source: "row-density",
    y0: cand.y0 + span[0],
    y1: cand.y0 + span[1],
    mid: cand.y0 + (span[0] + span[1]) / 2,
  }));
}

function barInfo(bar, cand, timeCell, glyphs) {
  const cy = (bar.y + bar.bottom) / 2;
  const cx = (bar.x + bar.right) / 2;
  const overlapsGlyph = glyphs.some((g) => !(g.right < bar.x || g.x > bar.right || g.bottom < bar.y || g.y > bar.bottom));
  const aspect = bar.width / Math.max(1, bar.height);
  const fill = bar.count / (bar.width * bar.height);
  const nearY0 = Math.abs(cy - timeCell.y0) <= EDGE_TOL;
  const nearY1 = Math.abs(cy - timeCell.y1) <= EDGE_TOL;
  const nearX0 = Math.abs(cx - timeCell.x0) <= EDGE_TOL;
  const nearX1 = Math.abs(cx - timeCell.x1) <= EDGE_TOL;
  const nearRowRule = Math.abs(bar.bottom - timeCell.y1) <= 4 || Math.abs(bar.y - cand.y1) <= 3;
  return {
    x: bar.x, y: bar.y, right: bar.right, bottom: bar.bottom,
    width: bar.width, height: bar.height, fill, aspect,
    overlapsGlyph, nearY0, nearY1, nearX0, nearX1, nearRowRule, cy, cx,
  };
}

export function classifyStrikeBaseline(image, cand, timeCell) {
  const comps = componentsIn(image, cand, 10, 1);
  const shortParams = { ...MARK_PARAMETERS, fullWidthRatio: 0.55, thinHeight: 10, thinFill: 0.45 };
  const thins = comps.filter((item) => thinBarLike(item, cand.width, shortParams));
  const glyphs = comps.filter((item) => !thinBarLike(item, cand.width, shortParams) && item.height >= 10);
  const hits = [];
  for (const bar of thins) {
    const info = barInfo(bar, cand, timeCell, glyphs);
    let kind = "unknown-line";
    if (bar.height >= 16 && info.aspect < 3 && info.fill <= 0.15) kind = "oval-or-enclosure";
    else if (info.nearRowRule && bar.height <= 5 && !info.overlapsGlyph) kind = "page-rule";
    else if (info.overlapsGlyph && bar.width >= cand.width * 0.55) kind = "strike-on-glyph";
    else if (!info.overlapsGlyph && bar.width < cand.width * 0.4) kind = "glyph-stroke";
    else if (info.overlapsGlyph && bar.width < cand.width * 0.45) kind = "glyph-stroke";
    hits.push({ kind, source: "thin-bar", ...info });
  }
  if (!hits.some((item) => item.kind === "strike-on-glyph") && cand.height >= 14 && cand.width >= 40) {
    hits.push(...rowStrikeSpans(image, cand));
  }
  return { strikeOnGlyph: hits.some((item) => item.kind === "strike-on-glyph"), hits, glyphs };
}

function isFormatAligned(info, timeCell, format) {
  if (info.nearY0 || info.nearY1 || info.nearX0 || info.nearX1) return "time-cell-edge";
  const hy = format.horizY.some((y) => Math.abs(info.cy - y) <= EDGE_TOL);
  const vx = format.vertX.some((x) => Math.abs(info.cx - x) <= EDGE_TOL);
  if (info.height <= 6 && hy) return "repeated-horizontal";
  if (info.width <= 6 && vx) return "repeated-vertical";
  return null;
}

export function classifyStrikeRuleOnly(image, cand, timeCell, format) {
  const base = classifyStrikeBaseline(image, cand, timeCell);
  const hits = [];
  for (const hit of base.hits) {
    if (hit.kind !== "strike-on-glyph") { hits.push(hit); continue; }
    if (hit.source === "row-density") {
      const nearEdge = Math.abs(hit.mid - timeCell.y0) <= EDGE_TOL || Math.abs(hit.mid - timeCell.y1) <= EDGE_TOL;
      if (nearEdge) {
        hits.push({ ...hit, kind: "format-rule", suppressed: "time-cell-edge" });
        continue;
      }
      hits.push(hit);
      continue;
    }
    const why = isFormatAligned(hit, timeCell, format);
    if (why) hits.push({ ...hit, kind: "format-rule", suppressed: why });
    else hits.push(hit);
  }
  return { strikeOnGlyph: hits.some((item) => item.kind === "strike-on-glyph"), hits, glyphs: base.glyphs };
}

function xRunsAtY(image, cand, y0, y1) {
  const runs = [];
  let start = null;
  for (let x = cand.x0; x <= cand.x1; x += 1) {
    let dark = false;
    for (let y = y0; y <= y1; y += 1) if (darkAt(image, x, y)) { dark = true; break; }
    if (dark) { if (start == null) start = x; }
    else if (start != null) { runs.push({ x0: start, x1: x - 1, width: x - start }); start = null; }
  }
  if (start != null) runs.push({ x0: start, x1: cand.x1, width: cand.x1 - start + 1 });
  return runs;
}

function gapStats(image, cand, glyphs, y0, y1) {
  const gs = [...glyphs].sort((a, b) => a.x - b.x);
  const gaps = [];
  for (let i = 0; i < gs.length - 1; i += 1) {
    const x0 = gs[i].right + 1;
    const x1 = gs[i + 1].x - 1;
    if (x1 >= x0) gaps.push({ x0, x1, width: x1 - x0 + 1 });
  }
  const runs = xRunsAtY(image, cand, y0, y1);
  const longestRun = runs.reduce((m, r) => Math.max(m, r.width), 0);
  if (!gaps.length) {
    return { nGlyphs: gs.length, nGaps: 0, gapDark: null, nRuns: runs.length, longestRun, longestRunFrac: longestRun / Math.max(1, cand.width) };
  }
  let dark = 0;
  let tot = 0;
  for (const g of gaps) {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = g.x0; x <= g.x1; x += 1) {
        tot += 1;
        if (darkAt(image, x, y)) dark += 1;
      }
    }
  }
  return {
    nGlyphs: gs.length, nGaps: gaps.length, gapDark: tot ? dark / tot : null,
    gapPx: tot, gapDarkPx: dark, nRuns: runs.length, longestRun,
    longestRunFrac: longestRun / Math.max(1, cand.width),
  };
}

/** 150.458 condition C */
export function classifyStrikeGlyphGap(image, cand, timeCell, format) {
  const rule = classifyStrikeRuleOnly(image, cand, timeCell, format);
  const hits = [];
  const diagnostics = [];
  for (const hit of rule.hits) {
    if (hit.kind !== "strike-on-glyph" || hit.source !== "row-density") {
      hits.push(hit);
      continue;
    }
    const gstat = gapStats(image, cand, rule.glyphs, hit.y0, hit.y1);
    diagnostics.push({ y0: hit.y0, y1: hit.y1, ...gstat });
    const independent = gstat.nGaps >= 1 && gstat.gapDark != null && gstat.gapDark >= GAP_DARK_STRIKE_MIN;
    const noGapKeep = gstat.nGaps === 0;
    if (independent || noGapKeep) hits.push({ ...hit, gap: gstat });
    else hits.push({ ...hit, kind: "glyph-self-stroke", suppressed: "inter-glyph-gap-pale", gap: gstat });
  }
  return { strikeOnGlyph: hits.some((item) => item.kind === "strike-on-glyph"), hits, diagnostics, glyphs: rule.glyphs };
}

export function pageFormatLines(image, slots) {
  const perSlotH = [];
  const perSlotV = [];
  for (const slot of slots) {
    const cell = slot.timeCell;
    if (!cell) continue;
    const hy = [];
    const vx = [];
    for (let y = cell.y0; y <= cell.y1; y += 1) {
      let dark = 0;
      for (let x = cell.x0; x <= cell.x1; x += 1) if (darkAt(image, x, y)) dark += 1;
      if (dark / Math.max(1, cell.width) >= 0.55) hy.push(y);
    }
    for (let x = cell.x0; x <= cell.x1; x += 1) {
      let dark = 0;
      for (let y = cell.y0; y <= cell.y1; y += 1) if (darkAt(image, x, y)) dark += 1;
      if (dark / Math.max(1, cell.height) >= 0.55) vx.push(x);
    }
    perSlotH.push(hy);
    perSlotV.push(vx);
  }
  function means(arr) {
    const groups = [];
    for (const v of [...arr].sort((a, b) => a - b)) {
      const g = groups.find((item) => Math.abs(item.mean - v) <= EDGE_TOL);
      if (g) { g.sum += v; g.n += 1; g.mean = g.sum / g.n; }
      else groups.push({ sum: v, n: 1, mean: v });
    }
    return groups.map((g) => Math.round(g.mean));
  }
  function repeated(slotLists) {
    const groups = [];
    for (const v of slotLists.flatMap(means)) {
      const g = groups.find((item) => Math.abs(item.mean - v) <= EDGE_TOL);
      if (g) { g.sum += v; g.n += 1; g.mean = g.sum / g.n; }
      else groups.push({ sum: v, n: 1, mean: v });
    }
    const out = [];
    for (const g of groups) {
      const slotsHit = slotLists.map(means).filter((list) => list.some((v) => Math.abs(v - g.mean) <= EDGE_TOL)).length;
      if (slotsHit >= REPEAT_MIN_ROWS) out.push(Math.round(g.mean));
    }
    return out;
  }
  const horizY = repeated(perSlotH);
  const vertX = repeated(perSlotV);
  for (const slot of slots) {
    const cell = slot.timeCell;
    if (!cell) continue;
    for (const y of [cell.y0, cell.y1]) {
      if (!horizY.some((h) => Math.abs(h - y) <= EDGE_TOL)) horizY.push(y);
    }
    for (const x of [cell.x0, cell.x1]) {
      if (!vertX.some((v) => Math.abs(v - x) <= EDGE_TOL)) vertX.push(x);
    }
  }
  return { horizY, vertX };
}
