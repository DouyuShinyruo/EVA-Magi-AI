# Source Han Serif

- Upstream: https://github.com/adobe-fonts/source-han-serif
- Official source: https://raw.githubusercontent.com/adobe-fonts/source-han-serif/release/OTF/SimplifiedChinese/SourceHanSerifSC-SemiBold.otf
- Downloaded: 2026-10-04
- Original SHA-256: `faf16caeaf207e1926e01af8d9f1a8e71b0e9d8f51bf3b5d9a78f9f30e7e3e31`
- License: SIL Open Font License 1.1, reproduced in `SourceHanSerif-OFL.txt`.

`SourceHanSerifSC-SemiBold.woff2` is the official Simplified Chinese SemiBold
(weight 600) font converted from OTF to WOFF2 with fontTools 4.60.2 and
Brotli 1.2.0. All glyphs and OpenType layout tables are retained; this is
format compression, with no glyph subsetting or design changes. The full
character set supports user-edited prompts rather than only built-in text.

`SourceHanSerifSC-Medium.woff2` is the official Simplified Chinese Medium
(weight 500) font converted with the same tools and without glyph subsetting.
- Official source: https://raw.githubusercontent.com/adobe-fonts/source-han-serif/release/OTF/SimplifiedChinese/SourceHanSerifSC-Medium.otf
- Downloaded: 2026-10-04
- Original SHA-256: `1d4dc4b757c07034e2412d6edf48f54f94ec7172d4deb3b90a3e4fc9dcb94f5d`

Medium (500) is used for Chinese role-prompt textareas in the shared node
configuration dialog. SemiBold (600) is used for the Chinese execute-decision
button and for the buttons of the node configuration and setting-book dialogs
(save, cancel, restore, connection test). Japanese and English retain their
existing fonts.

`MagiSerifUI-SemiBold.woff2` is a subset of the SemiBold face that keeps only
the characters of the built-in Chinese UI strings plus Basic Latin and the
common punctuation ranges (about 340 KB, built 2026-12-03 with fontTools
4.62.1). `AgentConfigDialog.css` lists it before the full faces for the labels
that never show user-written text (the execute button and the dialog actions),
so those labels do not download 16 MB. A character missing from the subset is
still rendered by the full face behind it.

As a modified work, the subset does not carry the Reserved Font Name; its
copyright and licence records are unchanged. Rebuild it whenever Chinese UI
strings change (requires fonttools and brotli):

    python frontend/scripts/subset_ui_font.py --report
