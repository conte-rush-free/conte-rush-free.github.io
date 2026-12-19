Noto Sans JP subset for Timesheet v0 PDF text.

Source: Noto Sans CJK JP Regular (SubsetOTF)
https://github.com/notofonts/noto-cjk
License: SIL Open Font License 1.1
Full text: OFL.txt (official Noto Sans CJK LICENSE)
Copyright (font name table): © 2014-2021 Adobe (http://www.adobe.com/).
Trademark (nameID 7): Noto is a trademark of Google Inc.
https://scripts.sil.org/OFL

This file keeps hiragana, katakana, ASCII, and a small production-kanji set
so paper header labels and typical Cut/title metadata render. Unlisted kanji
may fall back to missing glyphs.

Empty-cell paper marks need `×` (U+00D7) and `〜` (U+301C). The original
subset already had U+301C; U+00D7 was added with `python3 -m fontTools.subset`
from Noto Sans JP Regular (SubsetOTF), keeping the previous cmap unicodes.
