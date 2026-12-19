/**
 * 150.414 range rules on pre-analysis.
 * Basic ranges come from start marks. Duration presence may shorten the end.
 * Cut 1 OCR may withhold earlier starts from registration.
 */

function pdfOrder(left, right) {
  return Number(left.pageNumber) - Number(right.pageNumber)
    || Number(left.slot ?? left.top ?? 0) - Number(right.slot ?? right.top ?? 0)
    || String(left.key ?? left.draftId ?? "").localeCompare(String(right.key ?? right.draftId ?? ""));
}

/** Existing TIME-mark detector only. OCR success is not presence. */
export function durationPresenceOf(slot, { excluded = false } = {}) {
  if (excluded) {
    return { kind: "strike-excluded", valid: false };
  }
  if (!slot) {
    return { kind: "undetermined", valid: false, reason: "no-time-slot" };
  }
  const state = slot.presence?.state;
  if (state === "mark") return { kind: "present", valid: true, state };
  if (state === "empty") return { kind: "absent", valid: false, state };
  if (state === "no-column" || state === "unreadable") {
    return { kind: "undetermined", valid: false, state };
  }
  return { kind: "undetermined", valid: false, reason: "presence-missing" };
}

/**
 * Last present duration row in the basic range.
 * Does not shrink when presence is undetermined (including OCR-unrun with no detector result).
 * Strike-excluded duration is not a valid end.
 */
export function trimRangeByLastDuration({
  panelIds = [],
  timeSlots = [],
  excludedDraftIds = [],
} = {}) {
  const excluded = new Set(excludedDraftIds);
  const byId = new Map((timeSlots ?? []).map((slot) => [slot.draftId, slot]));
  const rows = (panelIds ?? []).map((id, index) => {
    const slot = byId.get(id) ?? null;
    const presence = durationPresenceOf(slot, { excluded: excluded.has(id) });
    return {
      draftId: id,
      index,
      slot,
      userPosition: slot?.userPosition ?? null,
      presence,
    };
  });
  const present = rows.filter((row) => row.presence.kind === "present");
  const undetermined = rows.filter((row) => row.presence.kind === "undetermined");
  const lastPresent = present.at(-1) ?? null;
  const afterLast = lastPresent
    ? rows.slice(lastPresent.index + 1)
    : [];
  const undeterminedAfterLast = afterLast.some((row) => row.presence.kind === "undetermined");
  const basicEnd = rows.at(-1) ?? null;
  const unchanged = (outcome, note) => ({
    changed: false,
    outcome,
    note,
    panelIds: [...panelIds],
    beforeEnd: basicEnd?.userPosition ?? null,
    afterEnd: basicEnd?.userPosition ?? null,
    durationAt: lastPresent?.userPosition ?? null,
  });

  if (rows.length === 0) {
    return unchanged("empty-range", "基本範囲に行がない");
  }
  if (undetermined.length > 0 && (!lastPresent || undeterminedAfterLast)) {
    return unchanged(
      "undetermined",
      lastPresent && undeterminedAfterLast
        ? "最終尺の後に未判定行があるため縮めない"
        : "尺の存在を断定できないため基本範囲を維持",
    );
  }
  if (!lastPresent) {
    return unchanged("no-duration", "有効な尺記載がない。基本範囲は変更しない");
  }
  if (lastPresent.index === rows.length - 1) {
    return {
      changed: false,
      outcome: "duration-at-basic-end",
      note: "最終尺が基本範囲の末尾",
      panelIds: [...panelIds],
      beforeEnd: basicEnd.userPosition,
      afterEnd: lastPresent.userPosition,
      durationAt: lastPresent.userPosition,
    };
  }
  return {
    changed: true,
    outcome: "trimmed-to-last-duration",
    note: "基本範囲内の最後の有効尺行を終端にした",
    panelIds: panelIds.slice(0, lastPresent.index + 1),
    releasedPanelIds: panelIds.slice(lastPresent.index + 1),
    beforeEnd: basicEnd.userPosition,
    afterEnd: lastPresent.userPosition,
    durationAt: lastPresent.userPosition,
  };
}

function numberReadFor(start, numberReads = []) {
  return (numberReads ?? []).find((row) => (
    row.userPosition === start.userPosition
    || (row.pageNumber === start.pageNumber && row.rowNumber === start.slot)
  )) ?? null;
}

function normalizedInteger(read) {
  return Number.isInteger(read?.integer) && read.integer > 0 ? read.integer : null;
}

/**
 * First PDF-order normalized 1 among adopted starts.
 * Does not use later 1s, neighbor-2, or sequence fill.
 */
export function identifyCutOne({ starts = [], numberReads = [] } = {}) {
  const ordered = [...starts].sort(pdfOrder);
  const ones = ordered.flatMap((start, index) => {
    const read = numberReadFor(start, numberReads);
    return normalizedInteger(read) === 1 ? [{ start, read, index }] : [];
  });
  if (ones.length === 0) {
    return {
      identified: false,
      pending: true,
      reason: "cut-1-unread-or-absent",
      cutOneKey: null,
      withheldKeys: [],
    };
  }
  const chosen = ones[0];
  const cutOne = chosen.start;
  const withheld = ordered.filter((start) => pdfOrder(start, cutOne) < 0);
  return {
    identified: true,
    pending: false,
    reason: "first-normalized-1",
    cutOneKey: cutOne.key,
    cutOnePosition: cutOne.userPosition,
    laterOnesIgnored: ones.filter((row) => row.start.key !== cutOne.key).map((row) => row.start.userPosition),
    withheldKeys: withheld.map((start) => start.key),
    withheldPositions: withheld.map((start) => start.userPosition),
  };
}

export function applyRangeRules({
  cuts = [],
  starts = [],
  assignments = [],
  timeSlots = [],
  excludedDraftIds = [],
  numberReads = [],
} = {}) {
  const durationTrims = cuts.map((cut) => {
    const trim = trimRangeByLastDuration({
      panelIds: cut.panelIds ?? [],
      timeSlots,
      excludedDraftIds,
    });
    return {
      startKey: cut.startKey,
      userPosition: cut.userPosition ?? null,
      ...trim,
    };
  });
  const keptByStart = new Map(durationTrims.map((row) => [row.startKey, new Set(row.panelIds)]));
  const released = new Set(durationTrims.flatMap((row) => row.releasedPanelIds ?? []));
  const cutOne = identifyCutOne({ starts, numberReads });
  const withheldBefore = new Set(cutOne.withheldKeys ?? []);
  const nextAssignments = assignments.map((row) => {
    if (withheldBefore.has(row.cutKey)) {
      return {
        ...row,
        cutKey: null,
        assigned: false,
        membershipClass: "before-cut-1",
        withheldBeforeCutOne: true,
      };
    }
    if (released.has(row.panelId) && row.assigned) {
      return {
        ...row,
        cutKey: null,
        assigned: false,
        membershipClass: "after-duration-end",
        releasedByDuration: true,
      };
    }
    const kept = keptByStart.get(row.cutKey);
    if (row.assigned && kept && !kept.has(row.panelId)) {
      return {
        ...row,
        cutKey: null,
        assigned: false,
        membershipClass: "after-duration-end",
        releasedByDuration: true,
      };
    }
    return row;
  });
  const nextCuts = cuts
    .filter((cut) => !withheldBefore.has(cut.startKey))
    .map((cut) => ({
      ...cut,
      panelIds: [...(keptByStart.get(cut.startKey) ?? cut.panelIds ?? [])],
      panelCount: (keptByStart.get(cut.startKey) ?? cut.panelIds ?? []).length,
    }));
  return {
    cuts: nextCuts,
    assignments: nextAssignments,
    durationTrims,
    cutOne,
    withheldBeforeCutOne: (starts ?? []).filter((start) => withheldBefore.has(start.key)),
  };
}
