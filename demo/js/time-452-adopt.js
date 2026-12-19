/**
 * 150.452 adoption helpers copied from /tmp/time-452-out/serve.mjs.
 * Research Local only. Does not write Cut duration.
 */

export function extractFormTokens(text) {
  const t = String(text || "").replace(/＋/g, "+");
  const out = [];
  const re = /(\d+)\+(\d+)/g;
  let m;
  while ((m = re.exec(t))) {
    const frames = Number(m[2]);
    out.push({ raw: `${m[1]}+${m[2]}`, framesOk: frames >= 0 && frames <= 23 });
  }
  return out;
}

export function fullStringForm(text) {
  const t = String(text || "").replace(/＋/g, "+").replace(/\s+/g, "");
  const m = t.match(/^([0-9]+)\+([0-9]+)$/);
  if (!m) return null;
  const frames = Number(m[2]);
  return frames >= 0 && frames <= 23 ? t : null;
}

export function classifyEngine(slotGeom, engine, gt) {
  const inTime = new Set(["in-TIME", "crosses-TIME-left", "crosses-TIME-right"]);
  const tokens = (slotGeom.leaves || []).map((L) => {
    if (engine === "vision") {
      const lines = L.visionLines || [];
      const forms = lines.map(fullStringForm).filter(Boolean);
      const rec = lines.flatMap((line) => extractFormTokens(line).filter((t) => t.framesOk).map((t) => t.raw));
      return {
        leafId: L.id,
        strikeOnGlyph: L.strikeOnGlyph,
        timeRelation: L.timeRelation,
        adoptedForms: forms,
        recognizedTokens: [...new Set(rec)],
        rawLines: lines,
        joined: lines.join(""),
      };
    }
    const text = engine === "paddleUsual" ? L.paddleUsual : L.paddleClip;
    const full = fullStringForm(text);
    const rec = extractFormTokens(text).filter((t) => t.framesOk).map((t) => t.raw);
    return {
      leafId: L.id,
      strikeOnGlyph: L.strikeOnGlyph,
      timeRelation: L.timeRelation,
      adoptedForms: full ? [full] : [],
      recognizedTokens: rec,
      rawLines: [text],
      joined: text,
    };
  });
  const adoptPool = tokens.filter((t) => t.adoptedForms.length && !t.strikeOnGlyph && inTime.has(t.timeRelation));
  const distinct = [...new Set(adoptPool.flatMap((t) => t.adoptedForms))];
  let adopted = null;
  let adoptStatus = "未読";
  if (distinct.length === 1) {
    adopted = distinct[0];
    adoptStatus = "unique";
  } else if (distinct.length > 1) adoptStatus = "multiple";
  else if (tokens.some((t) => t.adoptedForms.length && t.strikeOnGlyph)) adoptStatus = "strike-only-form";
  else if (tokens.some((t) => t.adoptedForms.length && !inTime.has(t.timeRelation))) adoptStatus = "outside-TIME-only";
  else if (tokens.some((t) => t.recognizedTokens.length)) adoptStatus = "token-not-whole-line";
  else adoptStatus = "未読";
  const recognized = [...new Set(tokens.flatMap((t) => t.recognizedTokens))];
  if (!gt) return { adopted, adoptStatus, recognized, class: null, tokens };
  return { adopted, adoptStatus, recognized, class: null, tokens };
}

/** 452 line protocol on a Vision line list only. No strike / TIME-leaf flags. */
export function adoptVisionLines(lines) {
  const texts = (lines ?? []).map((line) => String(line));
  const forms = texts.map(fullStringForm).filter(Boolean);
  const rec = [...new Set(texts.flatMap((line) => extractFormTokens(line).filter((t) => t.framesOk).map((t) => t.raw)))];
  const distinct = [...new Set(forms)];
  let adopted = null;
  let adoptStatus = "未読";
  if (distinct.length === 1) {
    adopted = distinct[0];
    adoptStatus = "unique";
  } else if (distinct.length > 1) adoptStatus = "multiple";
  else if (rec.length) adoptStatus = "token-not-whole-line";
  else adoptStatus = "未読";
  return { adopted, adoptStatus, recognized: rec, rawLines: texts };
}
