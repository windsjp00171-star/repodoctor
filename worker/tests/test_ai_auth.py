"""登入與權限的 AI 檢查：送出去的內容夠不夠判斷、證據有沒有核對、第二次查證有沒有真的作用。"""
import pytest

import config
from cli import scan
from scanner.ai import auth
from scanner.ai.client import AICheckError, AIClient, BudgetExceeded
from scanner.files import load_project
from scanner.masking import Masker
from tests.conftest import write

SHOP = {
    "requirements.txt": "flask\nsupabase\n",
    "db.py": """
        import os
        from supabase import create_client
        supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    """,
    "routes/decorators.py": """
        def login_required(f):
            def wrapper(*a, **k):
                if not session.get("user_id"):
                    abort(401)
                return f(*a, **k)
            return wrapper
    """,
    "services/orders.py": """
        def load_order(order_id):
            return supabase.table("orders").select("*").eq("id", order_id).single().execute().data
    """,
    "routes/orders.py": """
        @bp.route("/orders/<order_id>")
        @login_required
        def show_order(order_id):
            a1 = 1
            a2 = 1
            a3 = 1
            a4 = 1
            a5 = 1
            a6 = 1
            a7 = 1
            a8 = 1
            a9 = 1
            a10 = 1
            a11 = 1
            a12 = 1
            sql = '''
        select 1
        '''
            order = load_order(order_id)
            return render_template("order.html", order=order)

        @bp.route("/about")
        def about():
            return "about"
    """,
    "migrations/001.sql": """
        create table orders (id uuid, user_id uuid, note text default 'secret-ish');
        alter table orders enable row level security;
        -- create policy "commented" on orders for all using (true);
        create policy "own orders" on orders for select using (user_id = auth.uid());
    """,
}


@pytest.fixture
def shop(tmp_path):
    write(tmp_path, SHOP)
    return tmp_path


def _finding(**kw):
    return {"title": "換編號就能看到別人的訂單", "subject": "show_order", "severity": "critical", "confidence": "high",
            "file_path": "routes/orders.py", "line": 999, "plain_explanation": "沒有確認訂單是不是本人的。",
            "advanced_explanation": "load_order 只用 id 查。", "fix_prompt": "請改 routes/orders.py",
            "attack": "他把網址上的編號改成別的數字，就看到別人的訂單。",
            "evidence": [{"file_path": "routes/orders.py", "line": 3, "code": "order = load_order(order_id)"}], **kw}


def _run(shop, monkeypatch, findings, verdicts=None):
    """verdicts：第二次查證的回答；給例外就代表查證失敗。回傳 (報告, 每次送出的 prompt)。"""
    sent = []

    def ask(self, check, system, user, schema, reserve_twd=0.0):
        self.masker.assert_clean(system + user)
        sent.append((check, user))
        if check == "auth":
            return {"findings": findings, "notes": ""}
        if isinstance(verdicts, Exception):
            raise verdicts
        return {"verdicts": verdicts or []}
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-" + "x" * 10)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setattr(AIClient, "ask", ask)
    return scan(str(shop), use_ai=True), sent


def _auth(report):
    return [f for f in report["findings"] if f["rule_id"] == "ai.auth"]


def test_sends_whole_function_callee_and_database_rules(shop):
    """只送函式開頭的話，看不到「查詢沒有確認是不是本人的」。"""
    context, units, skipped = auth.collect(load_project(shop))
    order = next(u for u in units if "show_order" in u.full)
    assert "render_template" in order.full            # 函式最後一行；字串裡沒縮排的 SQL 不會讓它被提早切斷
    assert '.eq("id", order_id)' in order.full         # 另一個檔案裡、被它呼叫的函式
    assert "services/orders.py" in order.paths
    ctx = "\n".join(context)
    assert "def login_required" in ctx and "SERVICE_ROLE" in ctx
    assert "own orders" in ctx and "enable row level security" in ctx
    assert "commented" not in ctx and "create table" not in ctx   # 註解與其他 SQL 不送
    assert skipped == 0
    assert units[0] is order                          # 風險高的排前面


def test_comment_above_route_is_sent(tmp_path):
    """回歸：「刻意開放給會計」寫在函式上方，沒送過去就被當成漏洞報出來。中間隔著程式的註解不算。"""
    (tmp_path / "app.py").write_text(
        "# 不相干的說明\nimport flask\n\n# 負責人決定：會計要能標記\n#\n# 每一場的款項\n"
        '@app.route("/admin/pay", methods=["POST"])\n@admin_required\ndef pay():\n    return "ok"\n')
    _, units, _ = auth.collect(load_project(tmp_path))
    unit = next(u for u in units if "def pay" in u.full)
    for text in (unit.full, unit.brief):      # 大專案後面的功能只送摘要，一樣要看得到理由
        assert "負責人決定" in text and "每一場的款項" in text and "不相干" not in text


def test_sql_rule_line_numbers_are_real(shop):
    ctx = "\n".join(auth._sql_rules(load_project(shop)))
    no = next(i for i, ln in enumerate((shop / "migrations/001.sql").read_text().splitlines(), 1) if ln.startswith("create policy"))
    assert f"{no:>5} | create policy" in ctx


def test_confirmed_finding_reaches_report_with_attack_story(shop, monkeypatch):
    r, sent = _run(shop, monkeypatch, [_finding()], [{"id": 1, "verdict": "confirmed", "reason": "走得通"}])
    f, = _auth(r)
    real = next(i for i, ln in enumerate((shop / "routes/orders.py").read_text().splitlines(), 1) if "load_order(" in ln)
    assert f["severity"] == "critical" and f["line"] == real    # 行號由程式找，不信模型填的
    assert "壞人會怎麼做" in f["plain_explanation"]
    assert "第二次查證：確認" in f["advanced_explanation"]
    assert r["score"] <= 59
    check, prompt = sent[1]
    assert check == "auth_verify" and "render_template" in prompt and "own orders" in prompt


def test_made_up_evidence_is_dropped(shop, monkeypatch):
    fake = [{"file_path": "routes/orders.py", "line": 3, "code": "return all_secrets_of(everyone)"}]
    trivial = [{"file_path": "routes/orders.py", "line": 3, "code": "}"}]
    wrong_file = [{"file_path": "db.py", "line": 1, "code": "order = load_order(order_id)"}]
    r, sent = _run(shop, monkeypatch, [_finding(evidence=e) for e in (fake, trivial, wrong_file, [])])
    assert _auth(r) == [] and len(sent) == 1
    assert "丟掉 4 個證據對不上" in r["coverage"]["auth"]["note"]


@pytest.mark.parametrize("verdicts,expected", [
    ([{"id": 1, "verdict": "refuted", "reason": "decorators.py 第 3 行擋住了"}], None),
    ([{"id": 1, "verdict": "uncertain", "reason": "看不到"}], "high"),
    ([], "high"),                                               # 漏答不可以當成同意
])
def test_second_opinion_changes_the_result(shop, monkeypatch, verdicts, expected):
    r, _ = _run(shop, monkeypatch, [_finding()], verdicts)
    assert [f["severity"] for f in _auth(r)] == ([expected] if expected else [])


def test_failed_second_opinion_keeps_finding_but_says_so(shop, monkeypatch):
    r, _ = _run(shop, monkeypatch, [_finding()], AICheckError("連不上 Claude API"))
    f, = _auth(r)
    assert f["severity"] == "high" and "還沒有經過第二次查證" in f["advanced_explanation"]
    assert r["coverage"]["auth"]["status"] == "partial" and "連不上" in r["coverage"]["auth"]["note"]


@pytest.mark.parametrize("verdicts,kept", [
    ([{"id": 1, "verdict": "confirmed", "reason": "走得通"}], True),
    ([{"id": 1, "verdict": "uncertain", "reason": ""}], False),
    ([], False),
    (AICheckError("連不上 Claude API"), False),
])
def test_unsure_serious_finding_needs_confirmation(shop, monkeypatch, verdicts, kept):
    """回歸：AI 有發現「金額相信瀏覽器」但自己填低信心，還沒查證就被丟掉。"""
    r, sent = _run(shop, monkeypatch, [_finding(confidence="low")], verdicts)
    assert [c for c, _ in sent] == ["auth", "auth_verify"]
    assert [f["confidence"] for f in _auth(r)] == (["medium"] if kept else [])


def test_medium_findings_do_not_pay_for_second_opinion(shop, monkeypatch):
    r, sent = _run(shop, monkeypatch, [_finding(severity="medium")])
    assert len(_auth(r)) == 1 and [c for c, _ in sent] == ["auth"]


def _big(tmp_path, n=400):
    body = "\n".join(f"    value_{k} = compute_something_long(order_id, {k})" for k in range(60))
    routes = "\n".join(f'@bp.route("/orders/<order_id>/v{i}")\ndef route_{i}(order_id):\n{body}\n    return "ok"\n' for i in range(n))
    write(tmp_path, {"requirements.txt": "flask\n"})
    (tmp_path / "routes.py").write_text(routes)
    return tmp_path


def test_big_project_covers_every_route_within_cost_limit(tmp_path):
    r = scan(str(_big(tmp_path)), dry_run=True)
    sent = "\n".join(p["user"] for p in r["dry_run_payloads"] if p["check"] == "auth")
    assert all(f"def route_{i}(" in sent for i in range(400))       # 每個功能至少看得到入口
    assert r["token_usage"]["total"]["cost_twd"] <= config.MAX_COST_TWD_PER_SCAN - config.AUTH_VERIFY_RESERVE_TWD
    cov = r["coverage"]["auth"]
    assert cov["status"] == "partial" and "只看了入口" in cov["note"]   # 沒有完整讀過要講出來


def test_cost_limit_stops_paid_calls_but_not_free_ones(monkeypatch):
    monkeypatch.setattr(config, "MAX_COST_TWD_PER_SCAN", 0.01)
    ai = AIClient(Masker(), dry_run=True)
    with pytest.raises(BudgetExceeded, match="花費上限"):
        ai.ask("auth", "sys", "hello", {})
    ai.ask("drift", "sys", "hello", {})


def test_login_guard_is_kept_when_context_is_full(tmp_path, monkeypatch):
    """回歸：背景放不下時曾經把 login_required 的定義丟掉，AI 會以為整站都沒有保護。"""
    junk = "\n".join(f"def _check_{i}_required(x):\n    return {i}\n" for i in range(50))
    write(tmp_path, {"a_forms.py": junk, "routes/decorators.py": SHOP["routes/decorators.py"], "routes/orders.py": SHOP["routes/orders.py"]})
    monkeypatch.setattr(config, "AUTH_MAX_CONTEXT_CHARS", 900)
    context, _, skipped = auth.collect(load_project(tmp_path))
    assert skipped > 0 and "def login_required" in "\n".join(context)


@pytest.mark.parametrize("path,code,want", [
    ("app/api/orders/[id]/route.ts", "export async function GET(req, { params }) {\n  return db(params.id)\n}\n", "db(params.id)"),
    ("app/actions.ts", "\"use server\"\nexport async function removeOrder(id) {\n  await del(id)\n}\n", "await del(id)"),
    ("supabase/functions/pay/index.ts", "Deno.serve(async (req) => {\n  await markPaid(req)\n})\n", "markPaid(req)"),
    ("server.js", "app.post('/orders/:id', async (req, res) => {\n  const s = \"}\"\n  await change(req.params.id)\n})\nconst later = 1\n", "change(req.params.id)"),
])
def test_javascript_entry_points(tmp_path, path, code, want):
    write(tmp_path, {"package.json": "{}"})
    p = tmp_path / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(code)
    _, units, _ = auth.collect(load_project(tmp_path))
    assert len(units) == 1 and want in units[0].full
    assert "later" not in units[0].full


def test_evidence_starting_at_a_comment_points_to_the_code():
    """回歸：AI 從路由上面的註解開始引用時，報告的行號指到註解，使用者點過去看不到有問題的程式。"""
    from scanner.ai.auth import _locate
    sent = {"a.py": {30: "", 31: "#這裡已經檢查過權限", 32: "#第二行說明", 33: "@bp.route('/export')", 34: "defexport():"}}
    ev = {"file_path": "a.py", "line": 31, "code": "# 這裡已經檢查過權限\n# 第二行說明\n@bp.route('/export')"}
    assert _locate(ev, sent) == ("a.py", 33)
    assert _locate({**ev, "line": 34, "code": "def export():"}, sent) == ("a.py", 34)
    only = {"a.py": {31: "#這裡已經檢查過權限"}}          # 下面沒有程式碼可指：留在原本找到的位置
    assert _locate({**ev, "code": "# 這裡已經檢查過權限"}, only) == ("a.py", 31)
