#!/usr/bin/env python3
# Copyright (C) 2026 DouyuShinyruo
# SPDX-License-Identifier: AGPL-3.0-or-later
# License: https://www.gnu.org/licenses/agpl-3.0.html
"""Build MagiSerifUI-SemiBold.woff2, the small Chinese label font.

Source Han Serif SC keeps its complete character set so that user-written
prompts can be rendered, at about 16 MB per weight. The labels set in the
typeface (the execute button and the dialog actions) only ever show built-in
translations, so they load this subset instead. The stylesheet keeps the full
faces as the next family in the stack, so a character that is missing here is
still rendered by them instead of by a system font.

The character set is collected from the Chinese translation resources, so
re-run this script whenever Chinese UI strings are added or changed:

    python frontend/scripts/subset_ui_font.py --report

Requires fonttools and brotli:  pip install fonttools brotli
"""
from __future__ import annotations

import argparse
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FRONTEND = Path(__file__).resolve().parent.parent
FONTS = FRONTEND / "public" / "fonts"
SOURCE = FONTS / "SourceHanSerifSC-SemiBold.woff2"
OUTPUT = FONTS / "MagiSerifUI-SemiBold.woff2"
STRINGS = FRONTEND / "src" / "i18n.ts"

#: Resource keys of the translation table in i18n.ts.
LOCALES = ("zh-CN", "zh-TW", "en-US", "ja-JP")
#: Only Chinese labels are set in the serif typeface; see the `:lang(zh)`
#: rules in AgentConfigDialog.css and decision-home.css.
LABEL_LOCALES = ("zh-CN", "zh-TW")

#: Kept regardless of the current strings: the Latin text and the punctuation
#: that can share a line with the Chinese labels.
ALWAYS = (
    range(0x0020, 0x0080),  # Basic Latin
    range(0x2000, 0x2070),  # General Punctuation
    range(0x3000, 0x3040),  # CJK Symbols and Punctuation
    range(0xFF00, 0xFFF0),  # Halfwidth and Fullwidth Forms
    (0x00D7,),  # multiplication sign, the close glyph of the dialogs
    (0x00A5,),  # yen sign
)

#: A subset is a modified work, so it must not carry the Reserved Font Name.
#: The copyright and licence records are kept untouched.
NAMES = {
    1: "MAGI Serif UI SemiBold",
    2: "Regular",
    3: "MAGI Serif UI SemiBold; UI subset",
    4: "MAGI Serif UI SemiBold",
    6: "MagiSerifUI-SemiBold",
    16: "MAGI Serif UI",
    17: "SemiBold",
}


def locale_block(source: str, locale: str) -> str:
    """Return the resource block of one locale from the i18n source."""
    starts = []
    for name in LOCALES:
        marker = f"'{name}': {{"
        if marker not in source:
            raise SystemExit(f"{STRINGS}: resource block {name} not found")
        starts.append((source.index(marker), name))
    starts.sort()
    for position, (start, name) in enumerate(starts):
        if name == locale:
            end = starts[position + 1][0] if position + 1 < len(starts) else len(source)
            return source[start:end]
    raise SystemExit(f"{STRINGS}: resource block {locale} not found")


def collect_codepoints() -> tuple[set[int], set[int]]:
    """Return the codepoints to keep and those that come from the strings."""
    source = STRINGS.read_text(encoding="utf-8")
    kept = {point for span in ALWAYS for point in span}
    strings: set[int] = set()
    for locale in LABEL_LOCALES:
        strings.update(ord(char) for char in locale_block(source, locale) if not char.isspace())
    return kept | strings, strings


def build(codepoints: set[int], from_strings: set[int]) -> list[int]:
    # Keep the timestamp of the source so that an unchanged character set
    # rebuilds a byte-identical file.
    font = TTFont(SOURCE, recalcTimestamp=False)
    available = font.getBestCmap()
    missing = sorted(point for point in from_strings if point not in available)

    options = subset.Options()
    options.name_IDs = ["0", "1", "2", "3", "4", "5", "6", "13", "14", "16", "17"]
    options.name_languages = ["*"]
    options.name_legacy = True
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)

    names = font["name"]
    names.names = [record for record in names.names if record.nameID not in NAMES]
    for name_id, value in NAMES.items():
        names.setName(value, name_id, 3, 1, 0x409)  # Windows, Unicode, English
    for name_id in (1, 2, 3, 4, 6):
        names.setName(NAMES[name_id], name_id, 1, 0, 0)  # Macintosh, Roman, English

    font.flavor = "woff2"
    font.save(OUTPUT)
    return missing


def report(missing: list[int]) -> None:
    source = TTFont(SOURCE)
    font = TTFont(OUTPUT)
    print(f"{SOURCE.name}: {SOURCE.stat().st_size / 1048576:.1f} MB, {len(source.getBestCmap())} characters")
    print(f"{OUTPUT.name}: {OUTPUT.stat().st_size / 1024:.0f} KB, {len(font.getGlyphOrder())} glyphs, {len(font.getBestCmap())} characters")
    if missing:
        print("UI strings not covered by the source font: " + " ".join(f"U+{point:04X}" for point in missing))


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build the small Chinese label font from Source Han Serif SC SemiBold.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="Requires fonttools and brotli:  pip install fonttools brotli",
    )
    parser.add_argument(
        "--report",
        action="store_true",
        help="print the size and the character count of the built font",
    )
    args = parser.parse_args()

    missing = build(*collect_codepoints())
    print(f"built {OUTPUT.relative_to(FRONTEND)}")
    if args.report:
        report(missing)


if __name__ == "__main__":
    main()
