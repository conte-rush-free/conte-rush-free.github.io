const FONTKIT_URL = new URL(
  "../vendor/pdf-lib-fontkit/fontkit.es.min.js",
  import.meta.url,
).href;
const LOCAL_FONT_URL = new URL(
  "../vendor/timesheet-font/NotoSansJP-subset.otf?v=ts-02",
  import.meta.url,
).href;

let cachedBytes = null;
let cachedSource = "";
let fontkitMod = null;

async function fetchFontBytes(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`font HTTP ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength < 1024) {
    throw new Error("font too small");
  }
  return new Uint8Array(buffer);
}

export async function loadTimesheetPdfFont(pdfDoc) {
  if (typeof pdfDoc?.registerFontkit !== "function") {
    return { ok: false, message: "fontkit を登録できません。" };
  }
  try {
    if (!cachedBytes) {
      cachedBytes = await fetchFontBytes(LOCAL_FONT_URL);
      cachedSource = "vendor/timesheet-font/NotoSansJP-subset.otf";
    }
    if (!fontkitMod) {
      fontkitMod = await import(FONTKIT_URL);
    }
    pdfDoc.registerFontkit(fontkitMod.default ?? fontkitMod);
    const font = await pdfDoc.embedFont(cachedBytes, { subset: true });
    return { ok: true, font, source: cachedSource };
  } catch (error) {
    return {
      ok: false,
      message: `日本語フォントの埋め込みに失敗しました。${error?.message ?? ""}`.trim(),
    };
  }
}
