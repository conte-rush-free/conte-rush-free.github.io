// CUT-column boundary measurement for provisional Frames.
// Dark pixels can suggest a cut start. They do not read a cut number or a duration.

export const DARK_THRESHOLD = 160;
export const INK_CORE = 80;
export const REFERENCE_RASTER_WIDTH = 1457;

export const MARK_PARAMETERS = {
  inset: 4,
  minComponent: 80,
  topSeed: 80,
  topJoin: 110,
  joinGap: 20,
  fullWidthRatio: 0.8,
  thinHeight: 48,
  thinFill: 0.2,
  markMinWidth: 24,
  markMaxWidth: 78,
  markMinHeight: 36,
  markMaxHeight: 120,
  markMaxTop: 55,
  markMinDark: 350,
  minContentHeight: 80,
};

const COLUMN_GAP = 0.015;

function scaleLinear(value, ratio) {
  return Math.max(1, Math.round(value * ratio));
}

function scaleArea(value, ratio) {
  return Math.max(1, Math.round(value * ratio * ratio));
}

export function parametersForRaster(width, parameters = MARK_PARAMETERS) {
  const ratio = width > 0 ? width / REFERENCE_RASTER_WIDTH : 1;
  if (Math.abs(ratio - 1) < 0.01) return parameters;
  return {
    ...parameters,
    inset: scaleLinear(parameters.inset, ratio),
    minComponent: scaleArea(parameters.minComponent, ratio),
    topSeed: scaleLinear(parameters.topSeed, ratio),
    topJoin: scaleLinear(parameters.topJoin, ratio),
    joinGap: scaleLinear(parameters.joinGap, ratio),
    thinHeight: scaleLinear(parameters.thinHeight, ratio),
    markMinWidth: scaleLinear(parameters.markMinWidth, ratio),
    markMaxWidth: scaleLinear(parameters.markMaxWidth, ratio),
    markMinHeight: scaleLinear(parameters.markMinHeight, ratio),
    markMaxHeight: scaleLinear(parameters.markMaxHeight, ratio),
    markMaxTop: scaleLinear(parameters.markMaxTop, ratio),
    markMinDark: scaleArea(parameters.markMinDark, ratio),
    minContentHeight: scaleLinear(parameters.minContentHeight, ratio),
  };
}

export function darkComponents(raw, cell, parameters = MARK_PARAMETERS) {
  const { data, info } = raw;
  const channels = info.channels || 4;
  const x0 = Math.ceil(cell.x + parameters.inset);
  const x1 = Math.floor(cell.right - parameters.inset);
  const y0 = Math.ceil(cell.y + parameters.inset);
  const y1 = Math.floor(cell.bottom - parameters.inset);
  const width = x1 - x0 + 1;
  const height = y1 - y0 + 1;
  if (width <= 0 || height <= 0) return [];
  const shade = new Uint8Array(width * height);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = (y * info.width + x) * channels;
      const min = Math.min(data[index], data[index + 1], data[index + 2]);
      if (min < INK_CORE) shade[(y - y0) * width + (x - x0)] = 2;
      else if (min < DARK_THRESHOLD) shade[(y - y0) * width + (x - x0)] = 1;
    }
  }
  const separate = parameters.linkGray === false;
  const seen = new Uint8Array(shade.length);
  const components = [];
  const stack = [];
  function neighbors(point) {
    const x = point % width;
    const y = Math.floor(point / width);
    const found = [];
    for (const next of [point - 1, point + 1, point - width, point + width]) {
      if (next < 0 || next >= shade.length) continue;
      const nextX = next % width;
      const nextY = Math.floor(next / width);
      if (Math.abs(nextX - x) + Math.abs(nextY - y) === 1) found.push(next);
    }
    return found;
  }
  function addComponent(seed, ink) {
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let count = 0;
    stack.push(seed);
    seen[seed] = 1;
    while (stack.length) {
      const point = stack.pop();
      const x = point % width;
      const y = Math.floor(point / width);
      count += 1;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (const next of neighbors(point)) {
        if (seen[next] || shade[next] === 0) continue;
        if (!separate) {
          seen[next] = 1;
          stack.push(next);
          continue;
        }
        if (ink && shade[next] === 1 && shade[point] === 2) {
          seen[next] = 1;
          const nextX = next % width;
          const nextY = Math.floor(next / width);
          count += 1;
          minX = Math.min(minX, nextX);
          maxX = Math.max(maxX, nextX);
          minY = Math.min(minY, nextY);
          maxY = Math.max(maxY, nextY);
          continue;
        }
        if (shade[next] !== (ink ? 2 : 1)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count < parameters.minComponent) return;
    components.push({
      x: x0 + minX,
      y: y0 + minY,
      right: x0 + maxX,
      bottom: y0 + maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      count,
      fromTop: y0 + minY - cell.y,
      ink,
    });
  }
  for (let index = 0; index < shade.length; index += 1) {
    if (!separate && shade[index] !== 0 && !seen[index]) addComponent(index, true);
    else if (separate && shade[index] === 2 && !seen[index]) addComponent(index, true);
  }
  if (!separate) return components;
  for (let index = 0; index < shade.length; index += 1) {
    if (shade[index] === 1 && !seen[index]) addComponent(index, false);
  }
  return components;
}

function thinBar(component, innerWidth, parameters) {
  const fill = component.count / (component.width * component.height);
  return component.width >= innerWidth * parameters.fullWidthRatio
    && component.height <= parameters.thinHeight
    && fill <= parameters.thinFill;
}

function separated(a, b) {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.right, b.right));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.bottom, b.bottom));
  return Math.max(dx, dy);
}

function joinLimit(component, other, parameters) {
  const fragment = component.count < parameters.minComponent || other.count < parameters.minComponent;
  return fragment ? Math.max(1, Math.round(parameters.joinGap / 10)) : parameters.joinGap;
}

function clusterMark(components, parameters) {
  const cluster = [];
  const waiting = components.filter((component) => component.fromTop <= parameters.topSeed);
  while (waiting.length) {
    const component = waiting.pop();
    cluster.push(component);
    for (let index = components.length - 1; index >= 0; index -= 1) {
      const other = components[index];
      if (cluster.includes(other) || waiting.includes(other)) continue;
      if (other.fromTop > parameters.topJoin) continue;
      if (separated(component, other) <= joinLimit(component, other, parameters)) waiting.push(other);
    }
  }
  if (!cluster.length) return { shaped: false, mark: null };
  const mark = {
    x: Math.min(...cluster.map((item) => item.x)),
    y: Math.min(...cluster.map((item) => item.y)),
    right: Math.max(...cluster.map((item) => item.right)),
    bottom: Math.max(...cluster.map((item) => item.bottom)),
    darkCount: cluster.reduce((sum, item) => sum + item.count, 0),
    componentCount: cluster.length,
  };
  mark.width = mark.right - mark.x + 1;
  mark.height = mark.bottom - mark.y + 1;
  mark.fromTop = Math.min(...cluster.map((item) => item.fromTop));
  const shaped = mark.width >= parameters.markMinWidth
    && mark.width <= parameters.markMaxWidth
    && mark.height >= parameters.markMinHeight
    && mark.height <= parameters.markMaxHeight
    && mark.fromTop <= parameters.markMaxTop
    && mark.darkCount >= parameters.markMinDark;
  return { shaped, mark };
}

export function inspectNumberMark(components, innerWidth, parameters = MARK_PARAMETERS) {
  const usable = (components ?? []).filter((component) => !thinBar(component, innerWidth, parameters));
  const ink = clusterMark(usable.filter((component) => component.ink !== false), parameters);
  const gray = clusterMark(usable.filter((component) => component.ink === false), parameters);
  if (ink.shaped) return ink;
  if (gray.shaped) return gray;
  return ink.mark ? ink : gray;
}

export function selectNumberMark(components, innerWidth, parameters = MARK_PARAMETERS) {
  const inspected = inspectNumberMark(components, innerWidth, parameters);
  return inspected.shaped ? inspected.mark : null;
}

function boxesOverlap(a, b) {
  return Math.min(a.right, b.right) > Math.max(a.x, b.x)
    && Math.min(a.bottom, b.bottom) > Math.max(a.y, b.y);
}

export function classifyStart(row, parameters = MARK_PARAMETERS) {
  const digits = (row.cutReads ?? []).filter((item) => item.classification === "cut" && item.text);
  const others = (row.otherReads ?? []).filter((item) => item.text);
  const distinct = [...new Set(digits.map((item) => item.text))];
  const mark = selectNumberMark(row.components, row.innerWidth, parameters);
  const otherInk = (row.components ?? []).some((component) => !thinBar(component, row.innerWidth, parameters)
    && (!mark || !boxesOverlap(component, mark)));
  if (distinct.length > 1) {
    return { evidence: "unresolved", mark, otherInk, number: null };
  }
  if (distinct.length === 1) {
    return { evidence: "recognized-start", mark, otherInk, number: distinct[0] };
  }
  const conflicts = mark ? others.filter((item) => item.box && boxesOverlap(item.box, mark)) : [];
  if (conflicts.length) {
    return { evidence: "unresolved", mark, otherInk, number: null };
  }
  if (mark) {
    return { evidence: "visual-start-candidate", mark, otherInk, number: null };
  }
  return { evidence: "no-start-evidence", mark: null, otherInk, number: null };
}

export function groupRows(rows) {
  const judged = [];
  const cuts = [];
  let open = null;
  for (const row of rows ?? []) {
    const start = classifyStart(row);
    let role = "unresolved";
    if (start.evidence === "recognized-start" || start.evidence === "visual-start-candidate") {
      role = "cut-start";
      open = {
        pageNumber: row.pageNumber,
        startEvidence: start.evidence,
        number: start.evidence === "recognized-start"
          ? { text: start.number, state: "read" }
          : { text: null, state: "unread" },
        frameIds: [...(row.frameIds ?? [])],
      };
      cuts.push(open);
    } else if (start.evidence === "no-start-evidence" && open && open.pageNumber === row.pageNumber) {
      role = "cut-continuation";
      open.frameIds.push(...(row.frameIds ?? []));
    } else {
      role = "unresolved";
      open = null;
    }
    judged.push({
      pageNumber: row.pageNumber,
      frameIds: [...(row.frameIds ?? [])],
      role,
      startEvidence: start.evidence,
      number: start.number,
    });
  }
  return { rows: judged, cuts };
}

export function locateCutColumn({ pictureLeft, pictureRight, columns } = {}) {
  if (!Number.isFinite(pictureLeft) || !Number.isFinite(pictureRight) || pictureRight <= pictureLeft) {
    return null;
  }
  const pictureWidth = pictureRight - pictureLeft;
  const leftOfPicture = (columns ?? []).filter((column) =>
    Number.isFinite(column?.left)
    && Number.isFinite(column?.right)
    && column.right > column.left
    && column.right <= pictureLeft + COLUMN_GAP
    && column.left < pictureLeft
    && (column.right - column.left) < pictureWidth * 0.5
  );
  if (leftOfPicture.length === 0) return null;
  const distance = (column) => Math.abs(pictureLeft - column.right);
  const nearest = Math.min(...leftOfPicture.map(distance));
  const closest = leftOfPicture.filter((column) => Math.abs(distance(column) - nearest) <= 0.002);
  if (closest.length !== 1) return null;
  return { left: closest[0].left, right: closest[0].right };
}

export function measureCutPage({
  imageData,
  pageNumber,
  pictureLeft,
  pictureRight,
  columns,
  rows,
  parameters,
} = {}) {
  const width = imageData?.width;
  const height = imageData?.height;
  const cut = locateCutColumn({ pictureLeft, pictureRight, columns });
  if (!cut || !width || !height || !imageData?.data) {
    return {
    pageNumber,
    ok: false,
    reason: "CUT列を一意に決められない",
    rows: [],
    rasterHeight: Number.isFinite(height) ? height : null,
  };
  }
  const used = parameters ?? parametersForRaster(width);
  const raw = { data: imageData.data, info: { width, channels: 4 } };
  const measuredRows = [];
  for (const row of rows ?? []) {
    if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom) || row.bottom <= row.top) continue;
    const y0 = row.top * height;
    const y1 = row.bottom * height;
    if (y1 - y0 < used.minContentHeight) continue;
    const cell = {
      x: cut.left * width,
      right: cut.right * width,
      y: y0,
      bottom: y1,
    };
    const components = darkComponents(raw, cell, used);
    measuredRows.push({
      pageNumber,
      top: row.top,
      bottom: row.bottom,
      innerWidth: cell.right - cell.x - used.inset * 2,
      components,
      cutReads: [],
      otherReads: [],
    });
  }
  return {
    pageNumber,
    ok: true,
    rasterHeight: height,
    cutColumn: { left: cut.left, right: cut.right },
    rows: measuredRows,
  };
}

function intervalOverlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function matchDraftsToCutRows(drafts, measures) {
  const rows = [];
  for (const page of measures ?? []) {
    if (!page?.ok) continue;
    for (const row of page.rows ?? []) rows.push(row);
  }
  const chosen = [];
  for (const draft of drafts ?? []) {
    if (!draft?.id || !Number.isFinite(draft.y) || !Number.isFinite(draft.height)) continue;
    const y0 = draft.y;
    const y1 = draft.y + draft.height;
    let best = null;
    let bestOverlap = 0;
    let tie = false;
    for (const row of rows) {
      if (row.pageNumber !== draft.pageNumber) continue;
      const amount = intervalOverlap(y0, y1, row.top, row.bottom);
      if (amount <= 0) continue;
      if (!best || amount > bestOverlap + 1e-6) {
        best = row;
        bestOverlap = amount;
        tie = false;
      } else if (Math.abs(amount - bestOverlap) <= 1e-6) {
        tie = true;
      }
    }
    if (best && !tie) chosen.push({ draft, row: best, overlap: bestOverlap });
  }
  const byRow = new Map();
  for (const pair of chosen) {
    const key = `${pair.row.pageNumber}:${pair.row.top}:${pair.row.bottom}`;
    const list = byRow.get(key) ?? [];
    list.push(pair);
    byRow.set(key, list);
  }
  const matched = [];
  for (const list of byRow.values()) {
    list.sort((left, right) => right.overlap - left.overlap || String(left.draft.id).localeCompare(String(right.draft.id)));
    if (list.length > 1 && Math.abs(list[0].overlap - list[1].overlap) <= 1e-6) continue;
    matched.push(list[0]);
  }
  matched.sort((left, right) =>
    left.row.pageNumber - right.row.pageNumber
    || left.row.top - right.row.top
    || String(left.draft.id).localeCompare(String(right.draft.id))
  );
  return matched;
}

const RANGE_STARTS = new Set(["visual-start-candidate", "recognized-start"]);
const CLOSED_RANGE_ENDS = new Set(["next-start-same-page", "next-page-starts"]);

export const RAW_SHORTFALL_PX = 40;

function rowKey(pageNumber, row) {
  return `${pageNumber}:${row.top}:${row.bottom}`;
}

function rawGapPx(draft, row, rasterHeight) {
  const rawHeight = draft?.raw?.height;
  if (!Number.isFinite(rawHeight) || !Number.isFinite(rasterHeight) || rasterHeight <= 0) return null;
  if (!Number.isFinite(row?.top) || !Number.isFinite(row?.bottom) || row.bottom <= row.top) return null;
  const contentPx = (row.bottom - row.top) * rasterHeight;
  const rawPx = rawHeight * rasterHeight;
  return Math.round(rawPx - contentPx);
}

function pagesFromMeasures(measures) {
  const byPage = new Map();
  for (const measure of measures ?? []) {
    if (!measure?.ok || !Number.isInteger(measure.pageNumber)) continue;
    const page = byPage.get(measure.pageNumber) ?? {
      pageNumber: measure.pageNumber,
      rasterHeight: null,
      rows: [],
    };
    if (page.rasterHeight == null && Number.isFinite(measure.rasterHeight)) {
      page.rasterHeight = measure.rasterHeight;
    }
    for (const row of measure.rows ?? []) page.rows.push({ ...row, pageNumber: measure.pageNumber });
    byPage.set(measure.pageNumber, page);
  }
  return [...byPage.values()].sort((left, right) => left.pageNumber - right.pageNumber);
}

function closeEvidence(range, pages) {
  const last = range.rows.at(-1);
  const page = pages.find((item) => item.pageNumber === last.pageNumber);
  const index = page?.rows.indexOf(last) ?? -1;
  if (index >= 0 && index < page.rows.length - 1) {
    return RANGE_STARTS.has(page.rows[index + 1].evidence) ? "next-start-same-page" : null;
  }
  const nextPage = pages.find((item) => item.pageNumber === last.pageNumber + 1);
  if (!nextPage?.rows.length) return null;
  return RANGE_STARTS.has(nextPage.rows[0].evidence) ? "next-page-starts" : null;
}

function assignmentFromRange(range, pages) {
  const draftIds = [];
  for (const row of range.rows) {
    const id = row.draft?.id;
    if (id && !draftIds.includes(id)) draftIds.push(id);
  }
  const start = range.rows[0];
  const endEvidence = closeEvidence(range, pages);
  const page = pages.find((item) => item.pageNumber === start.pageNumber);
  const rawGap = range.rows.length === 1 ? rawGapPx(start.draft, start, page?.rasterHeight) : null;
  const gapKnown = Number.isFinite(rawGap);
  const closed = CLOSED_RANGE_ENDS.has(endEvidence);
  const confirmed = range.rows.length === 1
    && draftIds.length === 1
    && RANGE_STARTS.has(start.evidence)
    && closed
    && gapKnown;
  return {
    draftIds,
    boundary: "estimated",
    number: null,
    startEvidence: start.evidence,
    reason: "CUT欄上端の塊による推定。番号は未読",
    rangeState: confirmed ? "confirmed" : "unknown",
    autoCandidate: confirmed && rawGap < RAW_SHORTFALL_PX,
    endEvidence: closed ? endEvidence : null,
    contentRowCount: range.rows.length,
    rawGap: gapKnown ? rawGap : null,
  };
}

export function boundaryAssignmentsFromMeasures(drafts, measures) {
  const pages = pagesFromMeasures(measures);
  const flat = pages.flatMap((page) => page.rows);
  const matched = matchDraftsToCutRows(drafts, pages.map((page) => ({
    pageNumber: page.pageNumber,
    ok: true,
    rows: page.rows,
  })));
  const draftByKey = new Map();
  for (const pair of matched) draftByKey.set(rowKey(pair.row.pageNumber, pair.row), pair.draft);
  const grouped = groupRows(flat.map((row) => ({
    pageNumber: row.pageNumber,
    frameIds: draftByKey.get(rowKey(row.pageNumber, row)) ? [draftByKey.get(rowKey(row.pageNumber, row)).id] : [],
    components: row.components,
    innerWidth: row.innerWidth,
    cutReads: [],
    otherReads: [],
  })));
  const annotatedPages = pages.map((page) => ({
    ...page,
    rows: page.rows.map((row) => {
      const index = flat.indexOf(row);
      const judged = grouped.rows[index];
      return {
        ...row,
        evidence: judged?.startEvidence ?? null,
        role: judged?.role ?? "unresolved",
        draft: draftByKey.get(rowKey(row.pageNumber, row)) ?? null,
      };
    }),
  }));
  const ranges = [];
  let current = null;
  for (const page of annotatedPages) {
    for (const row of page.rows) {
      if (row.role === "cut-start") {
        current = { rows: [row] };
        ranges.push(current);
      } else if (
        row.role === "cut-continuation"
        && current
        && current.rows[0].pageNumber === row.pageNumber
      ) {
        current.rows.push(row);
      } else {
        current = null;
      }
    }
  }
  return ranges
    .map((range) => assignmentFromRange(range, annotatedPages))
    .filter((assignment) => assignment.draftIds.length > 0);
}
