/**
 * Research 150.240: attach 236–239 number sidecar onto 234 provisional Cuts
 * for the existing Cut list / number inputs. Does not change PHASE3, persist
 * schema, Rush, boundaries, or panel membership. Default OCR is unique-crop
 * reuse only; 239 extra tight OCR is not run on this path.
 */

import { orderCutsForPlayback } from "../cut-order.js";
import {
  assignReadNumbers,
  attachNumberSidecar,
  BANK_IDENTITY,
} from "./cut-number-reading-shadow.js";
import { parseStartRow, TEMPORARY_SCHEMES, temporaryDisplay } from "./cut-number-prediction-shadow.js";
import {
  improvedReadingRecord,
  restoreCrossingsOnlyBank,
} from "./cut-number-reading-improve-shadow.js";

export const NUMBER_UI_STATES = Object.freeze({
  recognized: "recognized",
  predicted: "predicted",
  temporary: "temporary",
  unknown: "unknown",
  edited: "edited",
  bank: "bank",
});

export const SKIP_EXTRA_TIGHT_OCR = true;

function isIdentifiedBank(value) {
  return value === "bank" || value === "identified-bank";
}

export function extraTightOcrPolicy({ uniqueOcrAvailable = false } = {}) {
  return {
    skipExtraTightOcr: SKIP_EXTRA_TIGHT_OCR,
    extraTightOcrCalls: 0,
    reuseUniqueCrop: uniqueOcrAvailable === true,
    reason: uniqueOcrAvailable
      ? "acquire unique-crop OCR を再利用する。239 extra tight OCR は全件実行しない"
      : "unique OCR が無い場合は未読/暫定のままにし、239 extra OCR は起動しない",
  };
}

export function recordsFromUniqueOcr(starts = [], ocrReads = []) {
  return (starts ?? []).map((start) => {
    const parsed = parseStartRow(start.key);
    const startRow = Number.isInteger(start.slot) ? start.slot : parsed.startRow;
    const matched = (ocrReads ?? []).find((read) => (
      read?.pageNumber === start.pageNumber
      && startRow != null
      && read?.rowNumber === startRow
    ));
    const hit = matched?.bankProbe === true && matched?.bankReason !== "circled-star-letter"
      ? null
      : matched;
    const base = improvedReadingRecord({
      start,
      uniqueReason: hit ? "unique" : "unread",
      raw: hit?.raw ?? null,
      confidence: hit?.confidence ?? null,
      starInk: hit?.starInk ?? null,
      method: "unique-crop-reuse-150-240",
      mapMethod: parsed.startRow != null ? "key-row" : "unmapped",
    });
    const identity = hit?.bankIdentity ?? start.bankIdentity ?? base.bankIdentity;
    const reason = hit?.bankReason ?? start.bankReason ?? base.bankReason;
    const withEvidence = {
      ...base,
      bankIdentity: identity ?? base.bankIdentity,
      bankReason: reason ?? base.bankReason,
      evidence: {
        ...base.evidence,
        crossings: hit?.crossings ?? base.evidence?.crossings ?? null,
        starInk: hit?.starInk
          ? { peaks: hit.starInk.peaks, method: hit.starInk.method }
          : base.evidence?.starInk,
      },
    };
    if (isIdentifiedBank(identity)) {
      return restoreCrossingsOnlyBank({
        ...withEvidence,
        integer: null,
        bankIdentity: BANK_IDENTITY.identified,
        bankReason: reason ?? "identified-bank-reuse",
        status: "bank",
      });
    }
    return restoreCrossingsOnlyBank(withEvidence);
  });
}

export function assignmentFromUniqueOcr(starts = [], ocrReads = []) {
  const records = recordsFromUniqueOcr(starts, ocrReads);
  return { ...assignReadNumbers(starts, records), records };
}

export function displayNumberLabel(cut, sidecar) {
  const store = String(cut?.cutNumber ?? "");
  if (!sidecar) return store;
  if (sidecar.state === NUMBER_UI_STATES.edited) {
    return `${store} 編集`;
  }
  if (isIdentifiedBank(sidecar.bankIdentity) || sidecar.state === NUMBER_UI_STATES.bank) {
    return "BANK（要確認）";
  }
  if (sidecar.state === NUMBER_UI_STATES.recognized) {
    if (sidecar.duplicateRecognized) {
      return `${store} 認識候補${sidecar.evidenceNumber}（重複・要確認）`;
    }
    return `${sidecar.evidenceNumber ?? sidecar.recognized} 認識`;
  }
  if (sidecar.state === NUMBER_UI_STATES.predicted) {
    return `${sidecar.evidenceNumber ?? sidecar.predicted} 予測（要確認）`;
  }
  if (sidecar.state === NUMBER_UI_STATES.unknown) {
    return "未読（要確認）";
  }
  return `${sidecar.temporary ?? store} 暫定（要確認）`;
}

export function numberInputTitle(sidecar) {
  if (!sidecar) return "";
  if (sidecar.state === NUMBER_UI_STATES.edited) return "ユーザーが既存UIで編集した番号";
  if (isIdentifiedBank(sidecar.bankIdentity)) return "BANK。Cut番号ではない";
  if (sidecar.duplicateRecognized) {
    return `認識候補 ${sidecar.evidenceNumber} は他Cutと重複。Storeは暫定識別子のまま`;
  }
  if (sidecar.state === NUMBER_UI_STATES.recognized) {
    return `認識 ${sidecar.evidenceNumber}。完全正答とは限らない`;
  }
  if (sidecar.state === NUMBER_UI_STATES.predicted) {
    return `予測 ${sidecar.evidenceNumber}。認識済みではない`;
  }
  if (sidecar.state === NUMBER_UI_STATES.unknown) return "番号未読。要確認";
  return `暫定 ${sidecar.temporary}。実際のCut番号ではない`;
}

export function attachNumberSidecarToSession({
  session,
  cuts = [],
  assignmentRows = [],
  mergedStarts = [],
} = {}) {
  if (!session?.metaByCutId) {
    return { ok: false, attached: 0, unregistered: mergedStarts.length, duplicateRecognized: 0 };
  }
  const plan = cuts.map((cut) => {
    const meta = session.metaByCutId.get(cut.id);
    return {
      startKey: meta?.startKey ?? null,
      cutNumber: cut.cutNumber,
      bankIdentity: meta?.bankIdentity ?? null,
    };
  });
  const attachedRows = attachNumberSidecar(plan, { rows: assignmentRows });
  const recognizedCounts = new Map();
  for (const row of assignmentRows ?? []) {
    if (row.state === "recognized" && /^\d+$/.test(String(row.evidenceNumber ?? ""))) {
      const key = String(row.evidenceNumber);
      recognizedCounts.set(key, (recognizedCounts.get(key) ?? 0) + 1);
    }
  }
  const usedStartKeys = new Set();
  let attached = 0;
  let duplicateRecognized = 0;
  const registeredKeys = new Set();
  cuts.forEach((cut, index) => {
    const meta = session.metaByCutId.get(cut.id);
    if (!meta?.startKey) return;
    if (usedStartKeys.has(meta.startKey)) {
      meta.numberSidecar = {
        state: NUMBER_UI_STATES.unknown,
        duplicateStart: true,
        keepStart: true,
      };
      return;
    }
    usedStartKeys.add(meta.startKey);
    registeredKeys.add(meta.startKey);
    const sidecar = attachedRows[index]?.sidecar ?? {};
    const evidence = sidecar.evidenceNumber ?? null;
    const dup = sidecar.state === "recognized" && evidence && recognizedCounts.get(String(evidence)) > 1;
    if (dup) duplicateRecognized += 1;
    const bank = isIdentifiedBank(sidecar.bankIdentity) || isIdentifiedBank(meta.bankIdentity);
    const state = bank
      ? NUMBER_UI_STATES.bank
      : (sidecar.state ?? NUMBER_UI_STATES.temporary);
    meta.numberSidecar = {
      ...sidecar,
      state,
      recognized: state === NUMBER_UI_STATES.recognized && !dup ? evidence : null,
      predicted: state === NUMBER_UI_STATES.predicted ? evidence : null,
      temporary: state === NUMBER_UI_STATES.temporary
        ? (sidecar.temporary ?? temporaryDisplay({ key: meta.startKey }, attached, TEMPORARY_SCHEMES.paddedToken))
        : null,
      unknown: state === NUMBER_UI_STATES.unknown ? sidecar.unknown : null,
      evidenceNumber: evidence,
      duplicateRecognized: dup === true,
      bankIdentity: sidecar.bankIdentity ?? meta.bankIdentity ?? null,
      documentOrder: Number.isInteger(meta.documentOrder)
        ? meta.documentOrder
        : (sidecar.documentOrder ?? attached),
      storeCutNumber: cut.cutNumber,
      extraTightOcr: false,
    };
    if (sidecar.state === "recognized" && !dup && !bank) {
      meta.numberOrigin = "recognized";
    }
    attached += 1;
  });
  const rowsByKey = new Map((assignmentRows ?? []).map((row) => [row.key, row]));
  const unregistered = (mergedStarts ?? [])
    .filter((start) => !registeredKeys.has(start.key))
    .map((start, index) => ({
      startKey: start.key,
      pageNumber: start.pageNumber,
      keepStart: true,
      state: rowsByKey.get(start.key)?.state ?? "temporary",
      display: rowsByKey.get(start.key)?.display ?? temporaryDisplay(start, index),
      bankIdentity: start.bankIdentity ?? null,
    }));
  session.unregisteredNumberStarts = unregistered;
  session.numberSidecarAttached = true;
  return {
    ok: true,
    attached,
    unregistered: unregistered.length,
    duplicateRecognized,
    storeNumbersUnchanged: true,
    extraTightOcr: false,
    persist: false,
  };
}

export function markNumberEdited(session, cutId, nextDisplay) {
  const meta = session?.metaByCutId?.get?.(cutId);
  if (!meta) return { edited: false };
  const sidecar = meta.numberSidecar ?? {};
  meta.numberSidecar = {
    ...sidecar,
    state: NUMBER_UI_STATES.edited,
    edited: String(nextDisplay ?? "").trim(),
    recognized: null,
    predicted: null,
  };
  if (meta.numberOrigin !== "recognized") meta.numberOrigin = "edited";
  return { edited: true, promoted: false, panelIdsUnchanged: true, rangeUnchanged: true };
}

export function compareDocumentOrderVsPlayback(cuts = [], session) {
  const withOrder = cuts.map((cut, index) => ({
    id: cut.id,
    cutNumber: cut.cutNumber,
    documentOrder: session?.metaByCutId?.get?.(cut.id)?.numberSidecar?.documentOrder ?? index,
  }));
  const physical = [...withOrder].sort((left, right) => left.documentOrder - right.documentOrder);
  const playback = orderCutsForPlayback(cuts);
  let inversions = 0;
  const playbackIndex = new Map(playback.map((cut, index) => [cut.id, index]));
  for (let i = 0; i < physical.length; i += 1) {
    for (let j = i + 1; j < physical.length; j += 1) {
      if ((playbackIndex.get(physical[i].id) ?? 0) > (playbackIndex.get(physical[j].id) ?? 0)) {
        inversions += 1;
      }
    }
  }
  const mixed = cuts.some((cut) => /^\d+$/.test(String(cut.cutNumber)))
    && cuts.some((cut) => !/^\d+$/.test(String(cut.cutNumber)));
  return {
    rushUnchanged: true,
    nextRushNeedsDocumentOrder: inversions > 0,
    inversions,
    mixedDigitAndTemporary: mixed,
    reason: "Cut欄とRushはCut番号の自然順。documentOrderはPDF順として残り、番号順を上書きしない。",
  };
}
