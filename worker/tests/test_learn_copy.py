"""報告的「白話小教室」：每一類問題都要有風險與成因說明（文案在 web/lib/copy.ts）。"""
import re
from pathlib import Path

from scanner.findings import CATEGORIES

COPY = Path(__file__).resolve().parents[2] / "web" / "lib" / "copy.ts"


def test_every_category_has_a_lesson():
    src = COPY.read_text(encoding="utf-8")
    block = src[src.index("  learn: {"):src.index("glossary:")]
    for cat in CATEGORIES:
        m = re.search(rf"\n\s+{cat}: \{{\s*risk: \"[^\"]+\",\s*cause: \"[^\"]+\"", block)
        assert m, f"copy.learn.categories 少了 {cat}：報告上那一類問題會沒有風險說明"
