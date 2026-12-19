/**
 * 150.408 isolated recompose, 150.412 split.
 * Pre-analysis reads the page once. Cut ranges are assembled from that snapshot.
 * 150.407 preserve: shared-format-simple-acquire-150-407.preserve.js
 */
import { preanalyzeSharedFormat } from "./shared-format-preanalyze-150-412.js";
import { assembleCutsFromPreanalysis } from "./shared-format-assemble-150-412.js";

export const RECOMPOSE_CONNECTED = Object.freeze([
  {
    name: "inspectSharedFormatPage / inspectCutColumnPiece / inspectNumberMark",
    judges: "CUT欄セル内の開始印",
    input: "共通フォーマット列0 × 本文5段",
    sharedCoords: true,
    role: "事前解析",
  },
  {
    name: "combineSupplies pre-join-seed (assembleRangeBoundaries)",
    judges: "結合前の成分が残る空slotの補完候補",
    input: "inspectSharedFormatPage.passingSeeds",
    sharedCoords: true,
    role: "範囲構築。再ラスタしない",
  },
  {
    name: "sharedCutColumnFallback",
    judges: "表外枠が取れないページのCUT欄印",
    input: "共通CUT列と本文段",
    sharedCoords: true,
    role: "事前解析",
  },
  {
    name: "isPicRightIntrusion / measureCutPicContinuity / classifySharedPicIntrusion",
    judges: "PIC侵入の既存幾何と連続。Bのみ開始保留",
    input: "共通CUT/PICと inspectMark",
    sharedCoords: true,
    role: "事前解析。候補は残す",
  },
  {
    name: "pageStrike",
    judges: "取り消し線 span",
    input: "共通列・PIC・5段",
    sharedCoords: true,
    role: "事前解析。開始リストは消さない",
  },
  {
    name: "limitStartTops / basicRegistration / rangeStrikeSummary",
    judges: "PDF順の範囲とPanel所属。取り消しは所属から除外",
    input: "事前解析の開始・Panel・strike",
    sharedCoords: true,
    role: "範囲構築と割り当て",
  },
  {
    name: "createCutNumberOcrSession / extractCutNumberRegion / classifyCutNumberRaw",
    judges: "共通CUT欄各段の既存番号OCRと丸数字正規化",
    input: "共通列0のセル矩形と unique crop",
    sharedCoords: true,
    role: "事前解析。開始判定には使わない",
  },
  {
    name: "案C TIME矩形 / recognize_time_images / chooseDurationRead",
    judges: "各段の尺候補OCR",
    input: "共通TIME欄の既存E/G作物",
    sharedCoords: true,
    role: "事前解析。最終Cut尺にはまだしない",
  },
  {
    name: "trimRangeByLastDuration / identifyCutOne",
    judges: "基本範囲内の最後の有効尺で終端。PDF順の最初の正規化1より前は登録しない",
    input: "事前解析の開始・尺存在・番号OCR",
    sharedCoords: true,
    role: "範囲構築。再ラスタしない",
  },
  {
    name: "assignDurationTargets (案C)",
    judges: "Cut終端の有効TIME段を選ぶ",
    input: "事前解析のTIME読みと取り消し除外",
    sharedCoords: true,
    role: "範囲確定後の選択。再OCRしない",
  },
]);

export const RECOMPOSE_DETACHED = Object.freeze([
  {
    name: "leadingNarrowColumns / recoverFusedCutColumn / annotateResearchPage columns",
    reason: "ページ表の列でCUTを再推定する。位置正本は共通列0。",
  },
  {
    name: "halfSpanFormat / sharedTableTopRepairs",
    reason: "ページ罫で段・外枠をやり直す。",
  },
  {
    name: "runProvisionalDevPipeline strong-run / Plan C / independent locals",
    reason: "ページ表の行に紐づく開始増補。記載判定ではなく位置補完。",
  },
  {
    name: "recoverUncoveredFormatMarks",
    reason: "未被覆印の位置補完。共通段の印検出と重複する。",
  },
  {
    name: "BANK suppress",
    reason: "simpleSharedFormat経路ではBANK抑制を開始判定に使わない。",
  },
]);

export { preanalyzeSharedFormat, assembleCutsFromPreanalysis };

export async function runRecomposedSharedFormatAcquire(options = {}) {
  const pre = await preanalyzeSharedFormat(options);
  if (!pre.applied) return pre;
  if (typeof options.onAcquireProgress === "function") {
    options.onAcquireProgress({ phase: "assemble" });
  }
  return assembleCutsFromPreanalysis(pre, {
    connected: RECOMPOSE_CONNECTED,
    detached: RECOMPOSE_DETACHED,
  });
}
