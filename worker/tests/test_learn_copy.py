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


def _rule_ids_in_worker():
    root = Path(__file__).resolve().parents[1] / "scanner"
    ids = set()
    for py in root.rglob("*.py"):
        src = py.read_text(encoding="utf-8")
        ids |= set(re.findall(r'rule_id="([a-z_]+\.[a-z_]+)"', src))          # 規則掃描
        ids |= set(re.findall(r'to_findings\([^)]*"(ai\.[a-z_]+)"', src))     # AI 檢查
    return ids


def test_every_rule_has_its_own_lesson():
    ids = _rule_ids_in_worker()
    assert len(ids) >= 19, ids   # 抓不到規則的話這條測試等於沒在守
    src = COPY.read_text(encoding="utf-8")
    block = src[src.index("    rules: {"):]
    missing = [i for i in sorted(ids) if f'"{i}": {{ terms:' not in block]
    assert not missing, f"copy.learn.rules 少了 {missing}：這幾條規則的報告會退回照類別的說明"


def test_rule_terms_exist_in_glossary():
    src = COPY.read_text(encoding="utf-8")
    keys = set(re.findall(r'\{ key: "([a-z_]+)"', src))
    for terms in re.findall(r'terms: \[([^\]]*)\]', src[src.index("    rules: {"):]):
        for k in re.findall(r'"([a-z_]+)"', terms):
            assert k in keys, f"rules 用到不存在的名詞 {k}：畫面上會少一個解釋"


def test_rule_id_is_saved_with_findings():
    # 沒寫進資料庫的話，網站拿不到 rule_id，全部退回照類別的說明，而畫面看起來正常
    src = (Path(__file__).resolve().parents[1] / "runner.py").read_text(encoding="utf-8")
    assert src.count('"confidence", "rule_id")') == 2
