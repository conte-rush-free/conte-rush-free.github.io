# 第三者ライセンス（150.644 公開用パッケージ）

実行時コード・OCR 重み・フォントバイナリは未改変。このファイルと `legal/`・各 `LICENSE*` が増分。

---

## OCR

一次記録: `legal/ocr-third-party.txt`（150.639 製品 `legal/` から複写）

| 資産 | 配布元 | 版 / revision | ライセンス | 全文 |
|---|---|---|---|---|
| `demo/dev-ocr/inference.onnx` | PaddlePaddle Hugging Face `PP-OCRv6_medium_rec_onnx` | `50c7eacafc52fa7bcf4194e8cd08e46f8558504b` | Apache-2.0 | `legal/ocr-LICENSE-Apache-2.0.txt` |
| `demo/dev-ocr/dict.json` | 公式 inference.yml の character_dict を JSON 化。重み未改変 | 同上 | Apache-2.0 | 同上 |
| ONNX Runtime Web | Microsoft npm `onnxruntime-web` | 1.30.0 | MIT | `legal/ocr-LICENSE-MIT.txt`（モジュール先頭にも著作権） |

---

## ブラウザライブラリ

| パッケージ | 版 | 著作権表示 | 条件 | 入手先 |
|---|---|---|---|---|
| pdfjs-dist | 4.10.38 | Apache-2.0。`demo/vendor/pdfjs-dist/LICENSE` | 公式 npm ルートに NOTICE ファイルは無い（unpkg 2026-12-20 照合）。`NOTICE.md` に記録 | npm `pdfjs-dist@4.10.38` |
| pdf-lib | 1.17.1 | MIT。Copyright (c) 2019 Andrew Dillon | LICENSE.md | MANIFEST.json |
| @pdf-lib/fontkit | 1.1.1 | MIT | LICENSE | MANIFEST.json |
| pako | 2.1.0 | npm `license`: `(MIT AND Zlib)`。MIT: Vitaly Puzrin / Andrei Tuputcyn（`LICENSE`）。Zlib: Jean-loup Gailly / Mark Adler、zlib 1.2.8 移植（`ZLIB.txt` = 公式 `lib/zlib/README`） | 両全文を同梱 | https://github.com/nodeca/pako/tree/2.1.0 |
| mediabunny | 1.51.0 | MPL-2.0。`LICENSE` | 実行形式 `mediabunny.min.mjs`。ソースは npm / git tag（`SOURCE.txt`） | https://www.npmjs.com/package/mediabunny/v/1.51.0 および https://github.com/Vanilagy/mediabunny/tree/v1.51.0 |
| fflate | 0.8.3 | MIT。Copyright (c) 2026 Arjun Barrett | LICENSE | https://github.com/101arrowz/fflate |
| Noto Sans JP subset | 2.004 name table | SIL OFL 1.1。Adobe 2014–2021。商標 Noto / Google | `OFL.txt`。フォント単体販売不可。公式 `Sans/LICENSE` に Reserved Font Name の列挙は無い。subset の nameID 1/4 は「Noto Sans JP」のまま（バイナリ未変更） | https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE |

---

## フォント名（OFL 条件 3）

Reserved Font Name は、著作権表示の直後に “Reserved Font Name” として指定された名称を指す。

公式 `notofonts/noto-cjk` の `Sans/LICENSE` には、その指定が無い。  
subset は Modified Version だが、条件 3 の RFN 制限は当該 LICENSE 上は発動しない。  
name table の「Noto Sans JP」は一次フォント名として残っている。商標（Google）は OFL とは別に存在する。フォントファイルは変更していない。

---

## 含めないもの

有料 `runtime-config.js`、v0.1.0 有料 DMG ポインタ、テスト、研究 JSON、制作 PDF。
