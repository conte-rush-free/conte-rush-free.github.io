// Composite cut-start candidates. Existing mark thresholds stay in cut-boundary.js.
// A candidate is not a registered Cut, and a number sequence cannot create one.

import {
  DARK_THRESHOLD,
  INK_CORE,
  MARK_PARAMETERS,
  darkComponents,
  inspectNumberMark,
  parametersForRaster,
} from "./cut-boundary.js?v=phase3-cut160-reprise-046b";
import { otsuThreshold } from "./auto-acquire/detect-frames.js";
import {
  BODY_Y0_FRAC,
  BODY_Y1_FRAC,
  VERTICAL_BODY_INK_FRAC,
} from "./auto-acquire/detect-page-grid.js";
import { leftNarrowColumn, probeCutLayout } from "./cut-layout-probe.js";

const NEAR_LIMIT = 1.15;
const SPLIT_WIDTH = 0.7;
const ENCLOSED_FILL = { min: 0.1, max: 0.35 };

function thinBar(component, innerWidth, parameters) {
  const fill = component.count / (component.width * component.height);
  return component.width >= innerWidth * parameters.fullWidthRatio
    && component.height <= parameters.thinHeight
    && fill <= parameters.thinFill;
}

function lineTone(data, width, channels, y, x0, x1) {
  let dark = 0;
  let gray = 0;
  let sum = 0;
  let count = 0;
  const step = Math.max(1, Math.round((x1 - x0) / 400));
  for (let x = x0; x <= x1; x += step) {
    const offset = (y * width + x) * channels;
    const value = Math.min(data[offset], data[offset + 1], data[offset + 2]);
    sum += value;
    count += 1;
    if (value < INK_CORE) dark += 1;
    else if (value < DARK_THRESHOLD) gray += 1;
  }
  return {
    dark: count ? dark / count : 0,
    gray: count ? gray / count : 0,
    mean: count ? sum / count : 255,
  };
}

export function restorePictureWashRows(imageData, rows, span) {
  if (!imageData?.data || !span || !(rows?.length > 1)) return rows ?? [];
  const height = imageData.height;
  const width = imageData.width;
  const channels = 4;
  const left = Math.round(span.left * width);
  const right = Math.round(span.right * width);
  const mid = Math.round((left + right) / 2);
  if (right - left < 40) return rows;
  const parameters = parametersForRaster(width);
  const ruleWindow = Math.max(4, parameters.inset * 2);
  const restored = rows.map((row) => ({ ...row }));
  for (let index = 1; index < restored.length; index += 1) {
    const previous = restored[index - 1];
    const row = restored[index];
    const y0 = Math.round(previous.bottom * height);
    const y1 = Math.round(row.top * height);
    if (y1 - y0 <= parameters.thinHeight || y1 >= Math.round(row.bottom * height)) continue;
    let ruleY = null;
    let ruleDark = 0;
    for (let y = y0; y < Math.min(y0 + ruleWindow, y1); y += 1) {
      const tone = lineTone(imageData.data, width, channels, y, left, right);
      if (tone.dark > ruleDark) {
        ruleDark = tone.dark;
        ruleY = y;
      }
    }
    if (ruleY == null || ruleDark < 0.4) continue;
    const below = ruleY + 2;
    if (below >= y1) continue;
    const upperEnd = Math.min(y1 - 1, below + Math.round((y1 - below) / 3));
    const lowerStart = Math.max(below, y1 - 1 - Math.round((y1 - below) / 3));
    const leftUpper = lineTone(imageData.data, width, channels, upperEnd, left, mid);
    const rightUpper = lineTone(imageData.data, width, channels, upperEnd, mid, right);
    let leftUpperMean = 0;
    let leftLowerMean = 0;
    let samples = 0;
    for (let y = below; y <= upperEnd; y += Math.max(1, Math.round((upperEnd - below) / 4))) {
      leftUpperMean += lineTone(imageData.data, width, channels, y, left, mid).mean;
      samples += 1;
    }
    let lowerSamples = 0;
    for (let y = lowerStart; y < y1; y += Math.max(1, Math.round((y1 - lowerStart) / 4))) {
      leftLowerMean += lineTone(imageData.data, width, channels, y, left, mid).mean;
      lowerSamples += 1;
    }
    if (!samples || !lowerSamples) continue;
    leftUpperMean /= samples;
    leftLowerMean /= lowerSamples;
    const sided = leftUpper.gray - rightUpper.gray;
    if (sided < 0.45 || leftLowerMean - leftUpperMean < 30) continue;
    row.top = (ruleY + 1) / height;
  }
  return restored;
}

function onlyTooTall(mark, parameters) {
  if (!mark) return false;
  return mark.width >= parameters.markMinWidth
    && mark.width <= parameters.markMaxWidth
    && mark.height > parameters.markMaxHeight
    && mark.fromTop <= parameters.markMaxTop
    && mark.darkCount >= parameters.markMinDark;
}

function enclosed(mark) {
  if (!mark?.width || !mark?.height) return false;
  const fill = mark.darkCount / (mark.width * mark.height);
  return fill >= ENCLOSED_FILL.min && fill <= ENCLOSED_FILL.max;
}

function componentSeparation(left, right) {
  const dx = Math.max(0, Math.max(left.x, right.x) - Math.min(left.right, right.right));
  const dy = Math.max(0, Math.max(left.y, right.y) - Math.min(left.bottom, right.bottom));
  return Math.max(dx, dy);
}

function groupedMarks(components, parameters) {
  const groups = [];
  for (const component of components ?? []) {
    const group = groups.find((item) => item.some((other) => {
      if (component.ink !== other.ink) return false;
      const fragment = component.count < parameters.minComponent || other.count < parameters.minComponent;
      const limit = fragment ? Math.max(1, Math.round(parameters.joinGap / 10)) : parameters.joinGap;
      return componentSeparation(other, component) <= limit;
    }));
    if (group) group.push(component);
    else groups.push([component]);
  }
  return groups.map((group) => {
    const mark = {
      x: Math.min(...group.map((item) => item.x)),
      right: Math.max(...group.map((item) => item.right)),
      y: Math.min(...group.map((item) => item.y)),
      bottom: Math.max(...group.map((item) => item.bottom)),
      darkCount: group.reduce((sum, item) => sum + item.count, 0),
    };
    mark.width = mark.right - mark.x + 1;
    mark.height = mark.bottom - mark.y + 1;
    return mark;
  });
}

export function openMarkTouchingRow(components, rowTop, parameters, innerWidth) {
  const usable = (components ?? []).filter((component) => !thinBar(component, innerWidth, parameters));
  const touching = groupedMarks(usable, parameters).filter((mark) => {
    const gap = rowTop - mark.bottom;
    return mark.width >= parameters.markMinWidth
      && mark.width <= parameters.markMaxWidth
      && mark.height >= parameters.markMinHeight
      && mark.height <= parameters.markMaxHeight
      && mark.darkCount >= parameters.markMinDark
      && enclosed(mark)
      && gap >= 0
      && gap <= parameters.joinGap;
  });
  return touching.length === 1 ? touching[0] : null;
}

function nearOfficialShape(mark, parameters) {
  if (!mark) return false;
  return mark.fromTop <= parameters.markMaxTop
    && mark.width >= parameters.markMinWidth * SPLIT_WIDTH
    && mark.width <= parameters.markMaxWidth * NEAR_LIMIT
    && mark.height >= parameters.markMinHeight * SPLIT_WIDTH
    && mark.height <= parameters.markMaxHeight * NEAR_LIMIT;
}

export function leadingNarrowColumns(columns) {
  const sorted = (columns ?? [])
    .filter((column) => Number.isFinite(column?.left) && Number.isFinite(column?.right) && column.right > column.left)
    .sort((left, right) => left.left - right.left);
  if (sorted.length === 0) return [];
  const widest = Math.max(...sorted.map((column) => column.right - column.left));
  const band = [];
  for (const column of sorted) {
    const width = column.right - column.left;
    const narrow = width < widest * 0.5 && column.right < 0.25;
    const close = band.length === 0 || column.left - band.at(-1).right < 0.03;
    if (narrow && close) band.push(column);
    else if (band.length > 0) break;
  }
  return band;
}

export function recoverFusedCutColumn({ imageData, columns } = {}) {
  if (!imageData?.data || !imageData.width || !imageData.height) return null;
  if (leadingNarrowColumns(columns).length > 0) return null;
  const sorted = (columns ?? [])
    .filter((column) => Number.isFinite(column?.left) && Number.isFinite(column?.right) && column.right > column.left)
    .sort((left, right) => left.left - right.left);
  const first = sorted[0];
  if (!first || first.left > 0.1 || first.right - first.left < 0.2) return null;
  const width = imageData.width;
  const height = imageData.height;
  const gray = new Uint8Array(width * height);
  for (let index = 0; index < gray.length; index += 1) {
    const offset = index * 4;
    gray[index] = Math.round((imageData.data[offset] * 299 + imageData.data[offset + 1] * 587 + imageData.data[offset + 2] * 114) / 1000);
  }
  const ink = otsuThreshold(gray);
  const y0 = Math.floor(height * BODY_Y0_FRAC);
  const y1 = Math.min(height, Math.floor(height * BODY_Y1_FRAC));
  const span = Math.max(1, y1 - y0);
  const maxThickness = Math.max(2, Math.round(width * 0.012));
  const xStart = Math.ceil(first.left * width) + maxThickness;
  const xEnd = Math.min(Math.floor(first.right * width), Math.floor(width * 0.2) - 1);
  const bands = [];
  let run = null;
  const finish = () => {
    if (run && run.end - run.start + 1 <= maxThickness) bands.push(run);
    run = null;
  };
  for (let x = xStart; x <= xEnd; x += 1) {
    let count = 0;
    for (let y = y0; y < y1; y += 1) if (gray[y * width + x] <= ink) count += 1;
    if (count / span >= VERTICAL_BODY_INK_FRAC) {
      if (!run) run = { start: x, end: x, x };
      else {
        run.end = x;
        if (count > (run.count ?? 0)) run.x = x;
        run.count = count;
      }
    } else finish();
  }
  finish();
  if (bands.length !== 1) return null;
  const recovered = { left: first.left, right: bands[0].x / width };
  if (!leftNarrowColumn([recovered, { left: 0.5, right: 0.95 }])) return null;
  return recovered;
}

export function linkDraftsToRows(rows, drafts) {
  return (rows ?? []).map((row) => {
    const overlaps = (drafts ?? []).filter((draft) => {
      if (draft.pageNumber !== row.pageNumber) return false;
      if (!Number.isFinite(draft.y) || !Number.isFinite(draft.height)) return false;
      const overlap = Math.min(row.bottom, draft.y + draft.height) - Math.max(row.top, draft.y);
      return overlap > 0;
    });
    return {
      ...row,
      draftIds: overlaps.map((draft) => draft.id),
      draftRects: overlaps.map((draft) => ({
        id: draft.id,
        x: draft.x,
        y: draft.y,
        width: draft.width,
        height: draft.height,
      })),
      draftLink: overlaps.length === 1 ? "matched" : overlaps.length === 0 ? "missing" : "ambiguous",
    };
  });
}

export function inspectCutColumnPiece({
  imageData,
  cell,
  parameters = MARK_PARAMETERS,
  pictureLocated = false,
} = {}) {
  if (!imageData?.data || !cell) {
    return { candidate: false, origin: "unread", reasons: ["CUT欄の上端に囲みがない"], mark: null, shaped: false };
  }
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const innerWidth = cell.right - cell.x - parameters.inset * 2;
  const components = darkComponents(raw, cell, parameters);
  let inspected = inspectNumberMark(components, innerWidth, parameters);
  if (!inspected.shaped && onlyTooTall(inspected.mark, parameters)) {
    const separated = inspectNumberMark(
      darkComponents(raw, cell, { ...parameters, linkGray: false }),
      innerWidth,
      parameters,
    );
    if (separated.shaped) inspected = separated;
  }
  const thinBarInTopBand = components.some((component) =>
    thinBar(component, innerWidth, parameters) && component.fromTop <= parameters.topJoin
  );
  return {
    ...classifyCompositeObservation({
      pictureLocated,
      columnRole: "cut-column",
      shaped: inspected.shaped,
      mark: inspected.mark,
      thinBarInTopBand,
      parameters,
    }),
    mark: inspected.mark,
    shaped: inspected.shaped,
  };
}

export function classifyCompositeObservation({
  pictureLocated = false,
  columnRole = "cut-column",
  shaped = false,
  mark = null,
  thinBarInTopBand = false,
  parameters = MARK_PARAMETERS,
} = {}) {
  if (shaped && columnRole === "cut-column") {
    return {
      candidate: true,
      origin: pictureLocated ? "existing-mark" : "cut-column-mark",
      reasons: [
        pictureLocated
          ? "従来の開始印"
          : "絵の列は未確定だが、CUT欄の中で既存の開始印の条件を満たす",
      ],
    };
  }
  const enclosedBlob = enclosed(mark) && nearOfficialShape(mark, parameters);
  const splitCircle = columnRole === "cut-column" && thinBarInTopBand && enclosedBlob;
  const overflowCircle = columnRole === "adjacent-narrow"
    && enclosedBlob
    && mark.darkCount >= parameters.markMinDark;
  if (!pictureLocated && (splitCircle || overflowCircle)) {
    return {
      candidate: true,
      origin: "composite",
      reasons: [
        splitCircle ? "CUT列の中で円が分かれ、既存の開始印の幅に届かない" : "隣の細い列にはみ出した囲みで、既存の開始印の幅か高さを少し超える",
        "終了位置は未確定",
      ],
    };
  }
  return {
    candidate: false,
    origin: "unread",
    reasons: mark ? ["開始印の形から外れている"] : ["CUT欄の上端に囲みがない"],
  };
}

export function measureCompositeRows({
  imageData,
  pageNumber,
  columns,
  rows,
  pictureLeft,
  pictureRight,
  drafts,
  boundaryTop,
} = {}) {
  const parameters = parametersForRaster(imageData?.width ?? 0);
  const pictureLocated = Boolean(pictureLeft != null && pictureRight != null && leftNarrowColumn(columns)
    && probeCutLayout({ columns, pictureLeft, pictureRight }).columnMode === "existing-picture");
  const recovered = recoverFusedCutColumn({ imageData, columns });
  const bands = (leadingNarrowColumns(columns).length > 0
    ? leadingNarrowColumns(columns)
    : (recovered ? [recovered] : [])
  ).map((column, index) => ({
    ...column,
    role: index === 0 ? "cut-column" : "adjacent-narrow",
  }));
  const span = (columns ?? []).reduce((box, column) => {
    if (!Number.isFinite(column?.left) || !Number.isFinite(column?.right)) return box;
    return {
      left: Math.min(box.left, column.left),
      right: Math.max(box.right, column.right),
    };
  }, { left: 1, right: 0 });
  const opened = restorePictureWashRows(imageData, rows, span.right > span.left ? span : null);
  const linked = linkDraftsToRows((opened ?? []).map((row, index) => ({
    ...row,
    pageNumber,
    rowNumber: row.rowNumber ?? index + 1,
  })), drafts);
  if (!imageData?.data || bands.length === 0) {
    return linked.map((row) => ({
      ...row,
      pictureLocated,
      observations: [],
      candidate: false,
      origin: "unread",
    }));
  }
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const measured = linked.map((row) => {
    const observations = [];
    for (const band of bands) {
      if (!Number.isFinite(row.top) || !Number.isFinite(row.bottom) || row.bottom <= row.top) continue;
      const cell = {
        x: band.left * imageData.width,
        right: band.right * imageData.width,
        y: row.top * imageData.height,
        bottom: row.bottom * imageData.height,
      };
      const components = darkComponents(raw, cell, parameters);
      const innerWidth = cell.right - cell.x - parameters.inset * 2;
      let inspected = inspectNumberMark(components, innerWidth, parameters);
      if (!inspected.shaped && onlyTooTall(inspected.mark, parameters)) {
        const separated = inspectNumberMark(
          darkComponents(raw, cell, { ...parameters, linkGray: false }),
          innerWidth,
          parameters,
        );
        if (separated.shaped) inspected = separated;
      }
      const thinBarInTopBand = components.some((component) =>
        thinBar(component, innerWidth, parameters) && component.fromTop <= parameters.topJoin
      );
      const decision = classifyCompositeObservation({
        pictureLocated,
        columnRole: band.role,
        shaped: inspected.shaped,
        mark: inspected.mark,
        thinBarInTopBand,
        parameters,
      });
      observations.push({
        columnRole: band.role,
        column: { left: band.left, right: band.right },
        shaped: inspected.shaped,
        mark: inspected.mark,
        thinBarInTopBand,
        ...decision,
      });
    }
    const chosen = observations.find((item) => item.candidate) ?? observations[0] ?? null;
    return {
      ...row,
      pictureLocated,
      cell: chosen?.mark ? {
        column: chosen.column,
        mark: chosen.mark,
      } : null,
      observations,
      candidate: Boolean(chosen?.candidate),
      origin: chosen?.origin ?? "unread",
      reasons: chosen?.reasons ?? ["CUT欄の上端に囲みがない"],
    };
  });
  if (!Number.isFinite(boundaryTop)) return measured;
  const column = bands[0];
  let above = boundaryTop;
  for (const row of measured) {
    const nextAbove = Number.isFinite(row.bottom) ? row.bottom : above;
    if (!row.candidate && Number.isFinite(row.top) && row.top > above) {
      const cell = {
        x: column.left * imageData.width,
        right: column.right * imageData.width,
        y: above * imageData.height,
        bottom: row.top * imageData.height,
      };
      const innerWidth = cell.right - cell.x - parameters.inset * 2;
      const mark = openMarkTouchingRow(darkComponents(raw, cell, parameters), cell.bottom, parameters, innerWidth);
      if (mark) {
        row.candidate = true;
        row.origin = column.role === "cut-column" ? "cut-column-mark" : row.origin;
        row.reasons = ["行の上端の罫線に接する開始印"];
        row.cell = { column: { left: column.left, right: column.right }, mark };
      }
    }
    above = nextAbove;
  }
  return measured;
}

export function attachCandidateNumbers(rows, numberReads) {
  const reads = new Map((numberReads ?? []).map((read) => [`${read.pageNumber}:${read.rowNumber}`, read]));
  const numbered = (rows ?? []).map((row) => {
    if (!row.candidate) {
      return { ...row, number: { value: null, origin: "unread", raw: null } };
    }
    const read = reads.get(`${row.pageNumber}:${row.rowNumber}`);
    if (read?.kind === "integer" && Number.isInteger(read.integer)) {
      return {
        ...row,
        number: { value: read.integer, origin: "ocr", raw: read.raw == null ? String(read.integer) : String(read.raw) },
      };
    }
    return { ...row, number: { value: null, origin: "unread", raw: read?.raw ?? null } };
  });
  const candidates = numbered.filter((row) => row.candidate);
  for (const row of candidates) {
    if (row.number.origin === "ocr") continue;
    const previous = [...candidates].reverse().find((item) => item.number.origin === "ocr" && item.pageNumber * 1000 + item.rowNumber < row.pageNumber * 1000 + row.rowNumber);
    const next = candidates.find((item) => item.number.origin === "ocr" && item.pageNumber * 1000 + item.rowNumber > row.pageNumber * 1000 + row.rowNumber);
    if (!previous || !next) continue;
    const between = candidates.filter((item) => {
      const order = item.pageNumber * 1000 + item.rowNumber;
      return order > previous.pageNumber * 1000 + previous.rowNumber
        && order < next.pageNumber * 1000 + next.rowNumber;
    });
    if (between.length === 1 && between[0] === row && next.number.value === previous.number.value + 2) {
      row.number = {
        value: previous.number.value + 1,
        origin: "inferred",
        raw: null,
      };
    }
  }
  return numbered;
}
