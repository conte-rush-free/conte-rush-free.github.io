/**
 * Session-only wiring from range-registration review items to the existing
 * Cut form. Nothing here is written to the Project save format.
 */

export const REVIEW_CUT_SESSION_NOTE =
  "要確認の詳細はこのセッションだけ残ります。再読み込み後は仮Frameから手動でCutを作成してください。";

export const REVIEW_CUT_STATES = Object.freeze({
  pending: "pending",
  preparing: "preparing",
  registered: "registered",
});

function place(row) {
  if (!row) return "なし";
  return `${row.pageNumber}ページ${row.rowNumber}行`;
}

export function createRangeReviewSession(plan = {}) {
  return {
    review: [...(plan.review ?? [])],
    held: [...(plan.held ?? [])],
    registrable: [...(plan.registrable ?? [])],
    preparingCandidateId: null,
    resolvedIds: [],
  };
}

export function adoptedDraftIdsFromPanels(panels = []) {
  const ids = new Set();
  for (const panel of panels) {
    const id = panel?.sourceDraftId;
    if (id) ids.add(id);
  }
  return ids;
}

export function unusedReviewDraftIds(item, adoptedDraftIds) {
  const adopted = adoptedDraftIds instanceof Set ? adoptedDraftIds : new Set(adoptedDraftIds ?? []);
  return (item?.draftIds ?? []).filter((id) => !adopted.has(id));
}

export function reviewCutState(item, session, { adoptedDraftIds } = {}) {
  if (!item) return null;
  if ((session?.resolvedIds ?? []).includes(item.candidateId)) return REVIEW_CUT_STATES.registered;
  const drafts = item.draftIds ?? [];
  const adopted = adoptedDraftIds instanceof Set ? adoptedDraftIds : new Set(adoptedDraftIds ?? []);
  if (drafts.length > 0 && drafts.every((id) => adopted.has(id))) return REVIEW_CUT_STATES.registered;
  if (session?.preparingCandidateId === item.candidateId) return REVIEW_CUT_STATES.preparing;
  return REVIEW_CUT_STATES.pending;
}

export function hasCutNumber(existing, cutNumber) {
  const value = String(cutNumber ?? "").trim();
  if (!value) return false;
  if (typeof existing?.has === "function" && !Array.isArray(existing)) return existing.has(value);
  return [...(existing ?? [])].includes(value);
}

export function validateReviewCutCommit({
  cutNumber,
  draftIds,
  existingCutNumbers = [],
  adoptedDraftIds,
} = {}) {
  const number = String(cutNumber ?? "").trim();
  if (!number) return { ok: false, message: "CUT番号を入力してください。" };
  if (hasCutNumber(existingCutNumbers, number)) {
    return { ok: false, message: "同じCUT番号がすでにあります。" };
  }
  const usable = unusedReviewDraftIds({ draftIds }, adoptedDraftIds);
  if (usable.length === 0) {
    return { ok: false, message: "追加できる新しいPanelがありません。" };
  }
  return { ok: true, cutNumber: number, draftIds: usable };
}

export function prepareReviewCut(item, session, { adoptedDraftIds } = {}) {
  if (!item) return { ok: false, message: "要確認のCutがありません。" };
  const state = reviewCutState(item, session, { adoptedDraftIds });
  if (state === REVIEW_CUT_STATES.registered) {
    return { ok: false, message: "この要確認は登録済みです。", state };
  }
  const draftIds = unusedReviewDraftIds(item, adoptedDraftIds);
  if (draftIds.length === 0) {
    return { ok: false, message: "この要確認は登録済みです。", state: REVIEW_CUT_STATES.registered };
  }
  return {
    ok: true,
    state: REVIEW_CUT_STATES.preparing,
    candidateId: item.candidateId,
    cutNumber: item.cutNumber ?? "",
    durationFrames: item.durationFrames ?? 24,
    draftIds,
    startPage: item.start?.pageNumber ?? item.draftPages?.find((page) => Number.isInteger(page)) ?? null,
    candidateCutNumber: item.cutNumber ?? null,
    reviewReasons: item.reviewReasons ?? [],
    session: {
      ...session,
      preparingCandidateId: item.candidateId,
    },
  };
}

export function clearReviewPreparing(session) {
  if (!session) return session;
  return {
    ...session,
    preparingCandidateId: null,
  };
}

export function markReviewCutResolved(session, candidateId) {
  if (!session || candidateId == null) return session;
  const resolvedIds = [...new Set([...(session.resolvedIds ?? []), candidateId])];
  return {
    ...session,
    preparingCandidateId: session.preparingCandidateId === candidateId ? null : session.preparingCandidateId,
    resolvedIds,
  };
}

export function matchReviewCutByDrafts(session, usedDraftIds = []) {
  const used = new Set(usedDraftIds);
  const reviewing = session?.review ?? [];
  if (session?.preparingCandidateId != null) {
    const preparing = reviewing.find((item) => item.candidateId === session.preparingCandidateId);
    if (preparing) return preparing;
  }
  if (used.size === 0) return null;
  return reviewing.find((item) => {
    const drafts = item.draftIds ?? [];
    return drafts.length > 0 && drafts.some((id) => used.has(id));
  }) ?? null;
}

export function formatReviewCutLine(item, state) {
  const status = state === REVIEW_CUT_STATES.registered
    ? "登録済み"
    : state === REVIEW_CUT_STATES.preparing
      ? "確認中"
      : "未処理";
  const reasons = (item?.reviewReasons ?? []).join(" / ");
  return `要確認 ${status} 番号候補${item?.cutNumber ?? "なし"} ${place(item?.start)}–${place(item?.end)} Panel${item?.draftIds?.length ?? 0} 自動登録しない: ${reasons}`;
}

export function reviewSessionCounts(session, { adoptedDraftIds } = {}) {
  const review = session?.review ?? [];
  let pending = 0;
  let preparing = 0;
  let registered = 0;
  for (const item of review) {
    const state = reviewCutState(item, session, { adoptedDraftIds });
    if (state === REVIEW_CUT_STATES.registered) registered += 1;
    else if (state === REVIEW_CUT_STATES.preparing) preparing += 1;
    else pending += 1;
  }
  return {
    automatic: session?.registrable?.length ?? 0,
    review: review.length,
    held: session?.held?.length ?? 0,
    pending,
    preparing,
    registered,
  };
}
