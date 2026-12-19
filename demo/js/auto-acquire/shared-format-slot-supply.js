/**
 * 150.360 localhost path.
 * Shared CUT-column observations use the same pre-join seed rule as 150.355.
 * This module does not read ground truth or expected counts.
 */
import { darkComponents, inspectNumberMark, parametersForRaster } from "../cut-boundary.js";
import { inspectCutColumnPiece } from "../cut-start-composite.js";
import { applySharedFormatRows } from "../../experiments/shared-format-rows-150-338/template.mjs";
import { shapeGateReport } from "../../experiments/shared-format-cut-plan-150-349/plan.mjs";

function thinBar(component, innerWidth, parameters) {
  const fill = component.count / (component.width * component.height);
  return component.width >= innerWidth * parameters.fullWidthRatio
    && component.height <= parameters.thinHeight
    && fill <= parameters.thinFill;
}

function markView(mark) {
  if (!mark) return null;
  return {
    x: mark.x,
    y: mark.y,
    right: mark.right,
    bottom: mark.bottom,
    width: mark.width,
    height: mark.height,
    darkCount: mark.darkCount ?? mark.count ?? null,
    fromTop: mark.fromTop == null ? null : Math.round(mark.fromTop),
  };
}

export function inspectSharedFormatPage({
  imageData,
  grid,
  template,
  pageNumber,
  pictureLocated = false,
} = {}) {
  if (!template?.applicable || !imageData?.data) return { observations: [] };
  const placed = applySharedFormatRows(grid, template, null);
  const column = placed.columns?.[0];
  const parameters = parametersForRaster(imageData.width);
  const body = (placed.bodyRows ?? []).map((row, index) => ({
    slot: index + 1,
    top: row.top,
    bottom: row.bottom,
  }));
  if (!column || !(column.right > column.left)) {
    return { observations: [], rows: body, pageHeight: imageData.height };
  }
  const raw = { data: imageData.data, info: { width: imageData.width, channels: 4 } };
  const observations = body.map((row) => {
    const cell = {
      x: column.left * imageData.width,
      right: column.right * imageData.width,
      y: row.top * imageData.height,
      bottom: row.bottom * imageData.height,
    };
    const inspected = inspectCutColumnPiece({
      imageData,
      cell,
      parameters,
      pictureLocated,
    });
    const innerWidth = cell.right - cell.x - parameters.inset * 2;
    const components = darkComponents(raw, cell, parameters);
    const joined = inspectNumberMark(components, innerWidth, parameters);
    const passingSeeds = components
      .filter((component) => component.ink !== false && !thinBar(component, innerWidth, parameters) && component.fromTop <= parameters.topSeed)
      .filter((component) => shapeGateReport({
        width: component.width,
        height: component.height,
        darkCount: component.count,
        fromTop: component.fromTop,
      }, parameters).shaped)
      .sort((a, b) => a.fromTop - b.fromTop || b.count - a.count)
      .map((component) => ({
        x: component.x,
        y: component.y,
        right: component.right,
        bottom: component.bottom,
        width: component.width,
        height: component.height,
        darkCount: component.count,
        fromTop: Math.round(component.fromTop),
      }));
    return {
      pageNumber,
      pageHeight: imageData.height,
      slot: row.slot,
      top: row.top,
      bottom: row.bottom,
      boundaryOk: grid?.boundary?.ok === true,
      inspectCandidate: inspected.candidate === true,
      inspectOrigin: inspected.origin ?? null,
      inspectMark: markView(inspected.mark),
      joinedShaped: joined.shaped === true,
      joinedFailed: shapeGateReport(joined.mark, parameters).failed,
      passingSeeds,
    };
  });
  return { observations, rows: body, pageHeight: imageData.height };
}
