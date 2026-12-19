/**
 * PICTURE-rule outset for provisional auto-acquire drafts.
 * Printed PICTURE rulings stay just inside the crop.
 * One shared calculation for adopted drafts and diagnostic preview.
 */

export const PICTURE_RULE_FRAC_OF_TABLE = 0.004;
export const PICTURE_RULE_FALLBACK_FRAC_OF_PAGE = 0.003;
export const PICTURE_RULE_OUTSET_MULTIPLE = 2.5;

function round6(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 1e6) / 1e6;
}

function isFrame(frame) {
  return (
    Number.isFinite(frame?.x) &&
    Number.isFinite(frame?.y) &&
    Number.isFinite(frame?.width) &&
    Number.isFinite(frame?.height) &&
    frame.width > 0 &&
    frame.height > 0
  );
}

export function estimatePictureRuleThickness(analysis) {
  const width = analysis?.boundary?.width;
  const height = analysis?.boundary?.height;
  const ruleX =
    Number.isFinite(width) && width > 0
      ? width * PICTURE_RULE_FRAC_OF_TABLE
      : PICTURE_RULE_FALLBACK_FRAC_OF_PAGE;
  const ruleY =
    Number.isFinite(height) && height > 0
      ? height * PICTURE_RULE_FRAC_OF_TABLE
      : PICTURE_RULE_FALLBACK_FRAC_OF_PAGE;
  return {
    x: round6(ruleX),
    y: round6(ruleY),
    source:
      Number.isFinite(width) && Number.isFinite(height)
        ? "table-relative-fraction"
        : "page-relative-fallback",
  };
}

export function computePictureRuleOutset(
  rule,
  ruleMultiple = PICTURE_RULE_OUTSET_MULTIPLE,
) {
  const multiple =
    Number.isFinite(ruleMultiple) && ruleMultiple > 0
      ? ruleMultiple
      : PICTURE_RULE_OUTSET_MULTIPLE;
  return {
    x: round6((rule?.x ?? PICTURE_RULE_FALLBACK_FRAC_OF_PAGE) * multiple),
    y: round6((rule?.y ?? PICTURE_RULE_FALLBACK_FRAC_OF_PAGE) * multiple),
    ruleMultiple: multiple,
  };
}

export function expandFrameOutward(frame, amountX, amountY) {
  if (!isFrame(frame)) {
    return null;
  }
  const x = Math.max(0, frame.x - amountX);
  const y = Math.max(0, frame.y - amountY);
  const right = Math.min(1, frame.x + frame.width + amountX);
  const bottom = Math.min(1, frame.y + frame.height + amountY);
  return {
    x: round6(x),
    y: round6(y),
    width: round6(Math.max(0, right - x)),
    height: round6(Math.max(0, bottom - y)),
  };
}

export function applyPictureRuleOutset(frame, analysis) {
  const estimatedRuleThickness = estimatePictureRuleThickness(analysis);
  const appliedOutwardAmount = computePictureRuleOutset(estimatedRuleThickness);
  const expanded = expandFrameOutward(
    frame,
    appliedOutwardAmount.x,
    appliedOutwardAmount.y,
  );
  if (!expanded) {
    return null;
  }
  return {
    frame: expanded,
    raw: {
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
    },
    estimatedRuleThickness,
    appliedOutwardAmount,
  };
}
