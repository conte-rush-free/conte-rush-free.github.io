/**
 * Session-only Cut form source: manual / review / sidecar.
 * One preparing target at a time. Not written to Project JSON.
 */

export const CUT_FORM_KIND = Object.freeze({
  manual: "manual",
  review: "review",
  sidecar: "sidecar",
});

/** Provisional default for a new Cut form. Not a TIME OCR result. */
export const NEW_CUT_DURATION_FRAMES = 24;

export function emptyCutFormIntent() {
  return {
    kind: CUT_FORM_KIND.manual,
    candidateId: null,
    preparedDraftIds: [],
    place: null,
  };
}

export function reviewCutFormIntent(candidateId, draftIds = [], place = null) {
  return {
    kind: CUT_FORM_KIND.review,
    candidateId,
    preparedDraftIds: [...draftIds],
    place,
  };
}

export function sidecarCutFormIntent(candidateId, draftIds = [], place = null) {
  return {
    kind: CUT_FORM_KIND.sidecar,
    candidateId,
    preparedDraftIds: [...draftIds],
    place,
  };
}

export function formatPlace(pageNumber, rowNumber) {
  if (!Number.isInteger(pageNumber)) return null;
  if (!Number.isInteger(rowNumber)) return `${pageNumber}ページ`;
  return `${pageNumber}ページ${rowNumber}行`;
}

export function formatSelectedPanelSummary(drafts = [], poolCount = 0) {
  const pages = [...new Set(
    drafts.filter((draft) => Number.isInteger(draft?.pageNumber)).map((draft) => draft.pageNumber),
  )].sort((a, b) => a - b);
  const count = drafts.length + (Number(poolCount) || 0);
  const pageText = pages.length > 0
    ? pages.map((page) => `${page}ページ`).join("・")
    : poolCount > 0
      ? "確定Panel"
      : "なし";
  return { count, pages, pageText };
}

export function formatSelectedDraftLine(draft) {
  if (!draft?.id) return "";
  const place = formatPlace(draft.pageNumber, draft.rowNumber);
  return place ? `${place} ${draft.id}` : String(draft.id);
}

export function selectedDraftDisplayItems(drafts = []) {
  return [...drafts]
    .filter((draft) => draft?.id)
    .sort((left, right) => {
      const leftPage = Number.isInteger(left.pageNumber) ? left.pageNumber : Number.POSITIVE_INFINITY;
      const rightPage = Number.isInteger(right.pageNumber) ? right.pageNumber : Number.POSITIVE_INFINITY;
      if (leftPage !== rightPage) return leftPage - rightPage;
      const leftY = Number.isFinite(left.y) ? left.y : Number.POSITIVE_INFINITY;
      const rightY = Number.isFinite(right.y) ? right.y : Number.POSITIVE_INFINITY;
      if (leftY !== rightY) return leftY - rightY;
      const leftX = Number.isFinite(left.x) ? left.x : Number.POSITIVE_INFINITY;
      const rightX = Number.isFinite(right.x) ? right.x : Number.POSITIVE_INFINITY;
      if (leftX !== rightX) return leftX - rightX;
      return String(left.id).localeCompare(String(right.id));
    })
    .map((draft) => ({
      draftId: draft.id,
      pageNumber: Number.isInteger(draft.pageNumber) ? draft.pageNumber : null,
      rowNumber: Number.isInteger(draft.rowNumber) ? draft.rowNumber : null,
      label: formatSelectedDraftLine(draft),
    }));
}

export function formatCutFormTargetLine(intent, selected = { count: 0, pageText: "なし" }) {
  const kind = intent?.kind ?? CUT_FORM_KIND.manual;
  const route = kind === CUT_FORM_KIND.review
    ? "要確認Cut"
    : kind === CUT_FORM_KIND.sidecar
      ? "未確定開始候補"
      : "通常";
  const place = intent?.place ? ` ${intent.place}` : "";
  return `作成対象: ${route}${place} / 選択Panel ${selected.count ?? 0}件（${selected.pageText ?? "なし"}）`;
}

export function validateCutFormIntentCommit({
  intent,
  reviewPreparingId = null,
  sidecarPreparingId = null,
  sidecarPreparedDraftId = null,
  usedDraftIds = [],
} = {}) {
  const used = new Set(usedDraftIds);
  const kind = intent?.kind ?? CUT_FORM_KIND.manual;

  if (kind === CUT_FORM_KIND.manual) {
    if (reviewPreparingId != null || sidecarPreparingId != null) {
      return {
        ok: false,
        message: "確認中の候補と通常作成が混ざっています。候補をもう一度選んでください。",
      };
    }
    return { ok: true, resolve: CUT_FORM_KIND.manual };
  }

  if (kind === CUT_FORM_KIND.review) {
    if (sidecarPreparingId != null) {
      return { ok: false, message: "未確定開始候補の確認が残っています。対象を選び直してください。" };
    }
    if (reviewPreparingId !== intent.candidateId) {
      return { ok: false, message: "確認中の要確認Cutとフォームの対象が一致しません。候補をもう一度選んでください。" };
    }
    const prepared = intent.preparedDraftIds ?? [];
    if (prepared.length > 0 && !prepared.some((id) => used.has(id))) {
      return { ok: false, message: "確認した要確認CutのPanelが選択されていません。候補をもう一度選んでください。" };
    }
    return { ok: true, resolve: CUT_FORM_KIND.review, candidateId: intent.candidateId };
  }

  if (kind === CUT_FORM_KIND.sidecar) {
    if (reviewPreparingId != null) {
      return { ok: false, message: "要確認Cutの確認が残っています。対象を選び直してください。" };
    }
    if (sidecarPreparingId !== intent.candidateId) {
      return { ok: false, message: "確認中の開始候補とフォームの対象が一致しません。候補をもう一度選んでください。" };
    }
    const need = sidecarPreparedDraftId ?? intent.preparedDraftIds?.[0] ?? null;
    if (need && !used.has(need)) {
      return { ok: false, message: "確認した開始候補のPanelが選択されていません。候補をもう一度選んでください。" };
    }
    return { ok: true, resolve: CUT_FORM_KIND.sidecar, candidateId: intent.candidateId };
  }

  return { ok: true, resolve: CUT_FORM_KIND.manual };
}

export function requiredDraftWarning(args = {}) {
  const kind = args.intent?.kind ?? CUT_FORM_KIND.manual;
  const check = validateCutFormIntentCommit(args);
  if (check.ok) return null;
  if (kind === CUT_FORM_KIND.manual) {
    if (args.reviewPreparingId != null || args.sidecarPreparingId != null) {
      return check.message;
    }
    return null;
  }
  if (/選択されていません/.test(check.message ?? "")) {
    return "確認対象に必要なPanelが選択されていません。";
  }
  return check.message;
}
