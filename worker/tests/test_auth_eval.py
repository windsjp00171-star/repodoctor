"""實測題目本身要正確：標記找得到、計分不會把漏掉的算成抓到。"""
import pytest

from evals.auth_eval import CASES, build, grade, span
from scanner.ai import auth
from scanner.files import load_project
from scanner.findings import Finding


def _f(path, line):
    return Finding("auth", "high", "t", "p", "a", "f", "ai.auth", file_path=path, line=line)


@pytest.mark.parametrize("name", CASES)
def test_every_spot_is_sent_and_graded(tmp_path, name):
    files, spots = CASES[name]
    build(tmp_path, files)
    _, units, skipped = auth.collect(load_project(tmp_path))
    sent = "\n".join(u.full for u in units)
    assert skipped == 0 and all(s.marker in sent for s in spots)
    at = [_f(s.file, span(tmp_path, s.file, s.marker)[1]) for s in spots]
    none = grade(tmp_path, spots, [])
    assert len(none["missed"]) == sum(s.bad for s in spots) and not none["caught"] and not none["false_alarm"]
    every = grade(tmp_path, spots, at + [_f("db.py", 1)])
    assert not every["missed"] and len(every["false_alarm"]) == sum(not s.bad for s in spots) and len(every["extra"]) == 1


def test_eval_code_does_not_tell_the_answer():
    """題目裡不可以有註解提示哪裡有漏洞，不然測到的是閱讀註解的能力。"""
    for files, _ in CASES.values():
        assert not any("#" in t or "漏洞" in t for p, t in files.items() if p.endswith(".py"))
