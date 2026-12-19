/**
 * Session-only unconfirmed Cut-start candidates from cutColumnSidecar.
 * Not 116 review Cuts. Never written to the Project save format.
 * Click prepares the same-row unused draft; Cut create stays on the existing form.
 */

export const SIDECAR_START_HEADING = "未確定のCut開始候補";
export const SIDECAR_START_NOTE =
  "開始位置の候補です。Cut番号・終了位置・Panel構成は確定していません。";
export const SIDECAR_START_SESSION_NOTE =
  "開始候補の詳細はこのセッションだけ残ります。再読み込み後は仮Frameから手動でCutを作成してください。";
export const SIDECAR_START_WINDOW_NOTE =
  "開始候補はこの解析範囲で仮Frameを取得したあとに表示します。";

export const SIDECAR_START_STATES = Object.freeze({
  pending: "pending",
  preparing: "preparing",
  created: "created",
  dismissed: "dismissed",
});

export function sidecarStartCandidateId(pageNumber, rowNumber) {
  return `${pageNumber}:${rowNumber}`;
}

export function createSidecarStartSession() {
  return {
    captured: false,
    pdfIdentity: "",
    projectId: null,
    windowKey: null,
    candidates: [],
    preparingCandidateId: null,
    preparingDraftId: null,
    createdIds: [],
    dismissedIds: [],
  };
}

export function windowKeysMatch(left, right) {
  if (!left || !right) return false;
  return left.pdfIdentity === right.pdfIdentity
    && left.pdfIdentity !== ""
    && left.researchPageMin === right.researchPageMin
    && left.researchPageMax === right.researchPageMax
    && left.startPageMin === right.startPageMin
    && left.startPageMax === right.startPageMax
    && left.renderScale === right.renderScale;
}

export function integerOcrForRow(reads, pageNumber, rowNumber) {
  for (const read of reads ?? []) {
    if (read?.pageNumber !== pageNumber || read?.rowNumber !== rowNumber) continue;
    if (read.kind === "integer" && Number.isInteger(read.integer) && read.integer >= 1) {
      return read.integer;
    }
  }
  return null;
}

export function extraSidecarCandidatesFromPages(pages = []) {
  const extras = [];
  const seen = new Set();
  for (const facts of pages ?? []) {
    const sidecar = facts?.cutColumnSidecar;
    if (!sidecar) continue;
    for (const cand of sidecar.candidates ?? []) {
      if (cand?.existingResearchCandidate === true) continue;
      const pageNumber = cand.pageNumber ?? facts.pageNumber ?? sidecar.pageNumber;
      const rowNumber = cand.rowNumber;
      if (!Number.isInteger(pageNumber) || !Number.isInteger(rowNumber)) continue;
      const candidateId = sidecarStartCandidateId(pageNumber, rowNumber);
      if (seen.has(candidateId)) continue;
      seen.add(candidateId);
      extras.push({
        candidateId,
        pageNumber,
        rowNumber,
        top: cand.top ?? null,
        bottom: cand.bottom ?? null,
        cell: {
          top: cand.top ?? null,
          bottom: cand.bottom ?? null,
          left: sidecar.sharedColumn?.left ?? null,
          right: sidecar.sharedColumn?.right ?? null,
        },
        origin: cand.origin ?? null,
        relation: sidecar.relation ?? null,
        existingResearchCandidate: false,
      });
    }
  }
  extras.sort((a, b) => (
    a.pageNumber !== b.pageNumber ? a.pageNumber - b.pageNumber : a.rowNumber - b.rowNumber
  ));
  return extras;
}

export function snapshotSidecarStartCandidates({
  pages = [],
  numberReads = [],
  pdfIdentity = "",
  projectId = null,
  windowKey = null,
} = {}) {
  const candidates = extraSidecarCandidatesFromPages(pages).map((item) => ({
    ...item,
    numberInteger: integerOcrForRow(numberReads, item.pageNumber, item.rowNumber),
  }));
  return {
    captured: true,
    pdfIdentity: String(pdfIdentity ?? ""),
    projectId: projectId ?? null,
    windowKey: windowKey ?? null,
    candidates,
    preparingCandidateId: null,
    preparingDraftId: null,
    createdIds: [],
    dismissedIds: [],
  };
}

export function sidecarStartPreview(session, ctx = {}) {
  if (!session?.captured) {
    return { show: false, noteOnly: false, reason: "not-captured", candidates: [], note: null };
  }
  if ((session.pdfIdentity || "") !== String(ctx.pdfIdentity ?? "")
    || (session.projectId ?? null) !== (ctx.projectId ?? null)) {
    return { show: false, noteOnly: false, reason: "foreign", candidates: [], note: null };
  }
  if (!windowKeysMatch(session.windowKey, ctx.windowKey)) {
    return {
      show: false,
      noteOnly: true,
      reason: "window-mismatch",
      candidates: [],
      note: SIDECAR_START_WINDOW_NOTE,
    };
  }
  if ((session.candidates ?? []).length === 0) {
    return { show: false, noteOnly: false, reason: "empty", candidates: [], note: null };
  }
  return {
    show: true,
    noteOnly: false,
    reason: "ready",
    candidates: session.candidates,
    note: SIDECAR_START_SESSION_NOTE,
  };
}

export function sidecarStartState(item, session) {
  if (!item) return null;
  if ((session?.createdIds ?? []).includes(item.candidateId)) return SIDECAR_START_STATES.created;
  if ((session?.dismissedIds ?? []).includes(item.candidateId)) return SIDECAR_START_STATES.dismissed;
  if (session?.preparingCandidateId === item.candidateId) return SIDECAR_START_STATES.preparing;
  return SIDECAR_START_STATES.pending;
}

export function draftsOnSidecarRow(drafts, candidate) {
  const pageNumber = candidate?.pageNumber;
  const top = candidate?.top;
  const bottom = candidate?.bottom;
  if (!Number.isInteger(pageNumber) || !Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) {
    return [];
  }
  return (drafts ?? []).filter((draft) => {
    if (draft?.pageNumber !== pageNumber) return false;
    const cy = draft.y + (Number.isFinite(draft.height) ? draft.height / 2 : 0);
    return Number.isFinite(cy) && cy >= top && cy < bottom;
  });
}

export function unusedSameRowDraft(drafts, candidate, adoptedDraftIds) {
  const adopted = adoptedDraftIds instanceof Set ? adoptedDraftIds : new Set(adoptedDraftIds ?? []);
  const unused = draftsOnSidecarRow(drafts, candidate).filter((draft) => draft?.id && !adopted.has(draft.id));
  if (unused.length <= 1) return unused[0] ?? null;
  const mid = ((candidate.top ?? 0) + (candidate.bottom ?? 0)) / 2;
  return unused.slice().sort((left, right) => {
    const ly = left.y + left.height / 2;
    const ry = right.y + right.height / 2;
    return Math.abs(ly - mid) - Math.abs(ry - mid);
  })[0] ?? null;
}

export function prepareSidecarStart(item, session, {
  drafts = [],
  adoptedDraftIds,
  pdfIdentity = "",
  projectId = null,
  windowKey = null,
} = {}) {
  if (!item) return { ok: false, message: "開始候補がありません。" };
  if (!session?.captured) return { ok: false, message: "開始候補はまだ取得していません。" };
  if ((session.pdfIdentity || "") !== String(pdfIdentity ?? "")
    || (session.projectId ?? null) !== (projectId ?? null)) {
    return { ok: false, message: "この開始候補は現在のPDFではありません。" };
  }
  if (!windowKeysMatch(session.windowKey, windowKey)) {
    return { ok: false, message: SIDECAR_START_WINDOW_NOTE };
  }
  const state = sidecarStartState(item, session);
  if (state === SIDECAR_START_STATES.created) {
    return { ok: false, message: "この開始候補は登録済みです。", state };
  }
  const rowDrafts = draftsOnSidecarRow(drafts, item);
  if (rowDrafts.length === 0) {
    return { ok: false, message: "この行の仮Frameがありません。" };
  }
  const draft = unusedSameRowDraft(drafts, item, adoptedDraftIds);
  if (!draft) {
    return {
      ok: false,
      message: "この行の仮FrameはすでにCutに使われています。外してから確認してください。",
    };
  }
  return {
    ok: true,
    state: SIDECAR_START_STATES.preparing,
    candidateId: item.candidateId,
    cutNumber: item.numberInteger != null ? String(item.numberInteger) : "",
    durationFrames: 24,
    draftIds: [draft.id],
    startPage: item.pageNumber,
    session: {
      ...session,
      preparingCandidateId: item.candidateId,
      preparingDraftId: draft.id,
      dismissedIds: (session.dismissedIds ?? []).filter((id) => id !== item.candidateId),
    },
  };
}

export function dismissSidecarStart(session, candidateId) {
  if (!session || candidateId == null) return session;
  if ((session.createdIds ?? []).includes(candidateId)) return session;
  const dismissedIds = [...new Set([...(session.dismissedIds ?? []), candidateId])];
  const clearing = session.preparingCandidateId === candidateId;
  return {
    ...session,
    preparingCandidateId: clearing ? null : session.preparingCandidateId,
    preparingDraftId: clearing ? null : session.preparingDraftId,
    dismissedIds,
  };
}

export function restoreSidecarStart(session, candidateId) {
  if (!session || candidateId == null) return session;
  return {
    ...session,
    dismissedIds: (session.dismissedIds ?? []).filter((id) => id !== candidateId),
  };
}

export function markSidecarStartCreated(session, candidateId) {
  if (!session || candidateId == null) return session;
  const createdIds = [...new Set([...(session.createdIds ?? []), candidateId])];
  return {
    ...session,
    preparingCandidateId: session.preparingCandidateId === candidateId ? null : session.preparingCandidateId,
    preparingDraftId: session.preparingCandidateId === candidateId ? null : session.preparingDraftId,
    createdIds,
    dismissedIds: (session.dismissedIds ?? []).filter((id) => id !== candidateId),
  };
}

export function clearSidecarStartPreparing(session) {
  if (!session) return session;
  return {
    ...session,
    preparingCandidateId: null,
    preparingDraftId: null,
  };
}

export function matchSidecarStartForCommit(session, usedDraftIds = []) {
  const preparingId = session?.preparingCandidateId;
  const preparedDraftId = session?.preparingDraftId;
  if (preparingId == null || !preparedDraftId) return null;
  const used = new Set(usedDraftIds);
  if (!used.has(preparedDraftId)) return null;
  return (session.candidates ?? []).find((item) => item.candidateId === preparingId) ?? null;
}

export function formatSidecarStartLine(item, state) {
  const status = state === SIDECAR_START_STATES.created
    ? "登録済み"
    : state === SIDECAR_START_STATES.preparing
      ? "確認中"
      : state === SIDECAR_START_STATES.dismissed
        ? "無視"
        : "未確認";
  const number = item?.numberInteger != null ? ` 番号候補${item.numberInteger}` : "";
  return `未確定の開始候補 ${status} ${item?.pageNumber}ページ${item?.rowNumber}行${number}`;
}

export function sidecarStartCounts(session) {
  const candidates = session?.candidates ?? [];
  let pending = 0;
  let preparing = 0;
  let created = 0;
  let dismissed = 0;
  for (const item of candidates) {
    const state = sidecarStartState(item, session);
    if (state === SIDECAR_START_STATES.created) created += 1;
    else if (state === SIDECAR_START_STATES.dismissed) dismissed += 1;
    else if (state === SIDECAR_START_STATES.preparing) preparing += 1;
    else pending += 1;
  }
  return {
    captured: session?.captured === true,
    total: candidates.length,
    pending,
    preparing,
    created,
    dismissed,
  };
}
