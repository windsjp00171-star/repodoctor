"""規則掃描：該抓的要抓到（緊急零漏抓），不該抓的不要抓（假警報）。"""
import json
import subprocess

from cli import scan
from scanner.files import load_project
from scanner.rules import candidates, hygiene, secrets, supabase_rls
from scanner.secret_patterns import detect
from tests.conftest import FAKE, git_init, write


def _rules(findings):
    return [(f.rule_id, f.file_path, f.severity) for f in findings]


# ── 金鑰外洩 ──

def test_catches_known_format_and_named_secrets(leaky_flask):
    fs = secrets.scan(load_project(leaky_flask))
    hits = {(f.file_path, f.line) for f in fs if f.rule_id == "secrets.in_file"}
    assert ("config.py", 1) in hits          # Anthropic
    assert ("config.py", 2) in hits          # service role JWT
    assert ("config.py", 4) in hits          # DROPBOX_APP_SECRET（沒有已知格式，靠變數名）
    assert all(f.severity == "critical" for f in fs if f.file_path == "config.py")


def test_does_not_flag_anon_key_urls_or_code_expressions(leaky_flask):
    fs = secrets.scan(load_project(leaky_flask))
    lines = {(f.file_path, f.line) for f in fs}
    assert ("config.py", 3) not in lines      # anon key 本來就是公開的
    assert ("config.py", 5) not in lines      # TOKEN_URL 是網址
    assert not any(f.file_path == "routes/admin.py" for f in fs)   # password = request.form[...]


def test_gitignored_env_is_not_a_leak_but_committed_env_is(tmp_path):
    write(tmp_path, {".env": f"GROQ_API_KEY={FAKE['groq']}\n", ".gitignore": ".env\n", "a.py": "x=1\n"})
    git_init(tmp_path)
    assert secrets.scan(load_project(tmp_path)) == []

    subprocess.run(["git", "-C", str(tmp_path), "add", "-f", ".env"], check=True)
    subprocess.run(["git", "-C", str(tmp_path), "commit", "-qm", "oops"], check=True)
    fs = secrets.scan(load_project(tmp_path))
    assert [(f.file_path, f.severity) for f in fs] == [(".env", "critical")]


def test_uncommitted_secret_is_high_not_critical(tmp_path):
    write(tmp_path, {"a.py": "x=1\n"})
    git_init(tmp_path)
    write(tmp_path, {"new.py": f'KEY = "{FAKE["anthropic"]}"\n'})
    fs = secrets.scan(load_project(tmp_path))
    assert [(f.file_path, f.severity) for f in fs] == [("new.py", "high")]


def test_env_file_deleted_but_still_in_history(tmp_path):
    write(tmp_path, {".env": "A=1\n", "a.py": "x=1\n"})
    git_init(tmp_path)
    subprocess.run(["git", "-C", str(tmp_path), "rm", "-q", ".env"], check=True)
    subprocess.run(["git", "-C", str(tmp_path), "commit", "-qm", "rm"], check=True)
    fs = secrets.scan(load_project(tmp_path))
    assert [(f.rule_id, f.severity) for f in fs] == [("secrets.in_history", "critical")]


def test_env_example_blank_values_do_not_swallow_next_line():
    # 曾經的 bug：`LINE_SECRET=` 後面是換行，正規表示式把下一行的網址當成值
    text = "LINE_CHANNEL_SECRET=\nLINE_REDIRECT_URI=https://my-app.onrender.com/auth/callback2\n"
    assert detect(text, allow_unquoted=True) == []


def test_teaching_fakes_are_not_flagged():
    assert detect('apiKey: "sk-proj-7890abcdef1234567890"') == []
    assert detect("const s = '0123456789abcdef0123456789abcdef';") == []


# ── 資料庫權限 ──

def test_rls_missing_tables(leaky_flask):
    fs = supabase_rls.scan(load_project(leaky_flask))
    rls = [f for f in fs if f.rule_id == "database.rls_disabled"]
    # 程式裡看不到上鎖 ≠ 確定沒鎖（可能是後台手動開的），所以是「高」不是「緊急」
    assert len(rls) == 1 and rls[0].severity == "high"
    assert rls[0].extra["tables"] == ["members"]   # orders 有開；註解裡的、auth.* 不算


def test_dynamic_enable_all_counts_as_enabled(tmp_path):
    write(tmp_path, {"requirements.txt": "supabase\n", "m.sql": """
        create table a (id int);
        do $$ declare r record; begin for r in select tablename from pg_tables loop
          execute format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.tablename);
        end loop; end $$;
    """})
    assert supabase_rls.scan(load_project(tmp_path)) == []


def test_service_role_in_frontend(leaky_flask):
    fs = supabase_rls.scan(load_project(leaky_flask))
    assert ("database.service_role_frontend", "static/app.js", "critical") in _rules(fs)


def test_not_supabase_project_skips_database_checks(tmp_path):
    write(tmp_path, {"README.md": "我們以後可能會用 supabase\n", "m.sql": "create table a (id int);\n"})
    assert supabase_rls.scan(load_project(tmp_path)) == []


# ── 重複與散落 ──

def test_db_client_outside_db_py_and_duplicate_guards(leaky_flask):
    fs, _ = candidates.scan(load_project(leaky_flask))
    by_rule = {f.rule_id: f for f in fs}
    assert by_rule["duplication.db_client"].extra["sites"] == [{"file": "routes/admin.py", "line": 4}]
    assert "login_required" in by_rule["duplication.guard"].title


def test_single_client_file_is_the_central_place(tmp_path):
    write(tmp_path, {"package.json": '{"dependencies":{"@supabase/supabase-js":"2"}}',
                     "lib/supabase.js": "import { createClient } from '@supabase/supabase-js'\nexport const s = createClient(a, b)\n"})
    fs, _ = candidates.scan(load_project(tmp_path))
    assert fs == []


def test_create_client_in_strings_is_not_a_call(tmp_path):
    write(tmp_path, {"requirements.txt": "supabase\n", "db.py": "x=1\n",
                     "help.py": 'MSG = "請搜尋 create_client( 只剩一處"\n# create_client(\n'})
    fs, _ = candidates.scan(load_project(tmp_path))
    assert fs == []


# ── 專案衛生 ──

def test_backup_feature_modules_are_not_dead_files(tmp_path):
    write(tmp_path, {"drive_backup.py": "x=1\n", "dropbox_backup.py": "x=1\n", "README.md": "r\n", ".gitignore": "\n"})
    assert not [f for f in hygiene.scan(load_project(tmp_path)) if f.rule_id == "hygiene.dead_file"]


def test_hygiene(tmp_path):
    write(tmp_path, {"app.py": "import os\nos.environ.get('X')\n" + "x = 1\n" * 1200, "app_copy.py": "x=1\n"})
    ids = {f.rule_id for f in hygiene.scan(load_project(tmp_path))}
    assert {"hygiene.no_readme", "hygiene.no_gitignore", "hygiene.long_file", "hygiene.dead_file"} <= ids


# ── 報告 ──

def test_report_never_contains_full_secret(leaky_flask):
    text = json.dumps(scan(str(leaky_flask), use_ai=False), ensure_ascii=False)
    for name, v in FAKE.items():
        assert v not in text, name
        if name != "anon_jwt":
            assert v[:4] + "…" in text, name   # 只留前 4 碼（.env 在這個假專案裡有被 commit）


def test_long_file_fingerprint_survives_line_count_change(tmp_path):
    """回歸：標題裡有行數，檔案多寫幾行就被當成「修好了一個、又新出現一個」。"""
    def fp(n):
        (tmp_path / "big.py").write_text("x = 1\n" * n)
        return [f["fingerprint"] for f in scan(str(tmp_path), use_ai=False)["findings"] if f["rule_id"] == "hygiene.long_file"]
    assert len(fp(1200)) == 1 and fp(1200) == fp(1300)


def test_fingerprint_ignores_line_numbers(leaky_flask):
    before = {f["fingerprint"] for f in scan(str(leaky_flask), use_ai=False)["findings"]}
    p = leaky_flask / "config.py"
    p.write_text("# 加一行\n" + p.read_text())
    after = {f["fingerprint"] for f in scan(str(leaky_flask), use_ai=False)["findings"]}
    assert before == after


def test_no_ai_marks_ai_categories_as_not_scored(leaky_flask):
    r = scan(str(leaky_flask), use_ai=False)
    assert r["category_scores"]["auth"] is None and r["category_scores"]["drift"] is None
    assert r["score"] <= 59   # 有緊急問題
    assert r["token_usage"]["total"]["cost_usd"] == 0


# ── 2026-11-28：拿 16 個真實專案健檢後修掉的誤報 ──

def test_calling_the_projects_own_wrapper_is_not_scattering(tmp_path):
    """Next.js 標準寫法：lib/supabase/client.ts 包一層，其他檔案呼叫那一層。呼叫的不算各自建立。"""
    write(tmp_path, {"package.json": '{"dependencies":{"@supabase/ssr":"0"}}',
                     "lib/supabase/client.ts": "import { createBrowserClient } from '@supabase/ssr'\n"
                                               "export function createClient() { return createBrowserClient(a, b) }\n",
                     "app/page.tsx": "import { createClient } from '@/lib/supabase/client'\nconst s = createClient()\n",
                     "components/A.tsx": "import { createClient } from \"@/lib/supabase/client\"\ncreateClient().from('x')\n"})
    fs, _ = candidates.scan(load_project(tmp_path))
    assert fs == []


def test_direct_supabase_clients_in_two_files_still_count(tmp_path):
    write(tmp_path, {"package.json": '{"dependencies":{"@supabase/supabase-js":"2"}}',
                     "a.ts": "import { createClient } from '@supabase/supabase-js'\nconst s = createClient(u, k)\n",
                     "b.js": "const { createClient: mk } = require('@supabase/supabase-js')\nconst s = mk(u, k)\n"})
    fs, _ = candidates.scan(load_project(tmp_path))
    assert [x["file"] for x in fs[0].extra["sites"]] == ["a.ts", "b.js"]


def test_committed_env_with_only_flags_is_not_reported(tmp_path):
    write(tmp_path, {".env.demo": "VITE_DEMO=1\nVITE_TITLE=示範\n", ".env.staging": "OPENAI_API_KEY=\n",
                     ".env.db": "DATABASE_URL=\n", "a.py": "x=1\n"})
    git_init(tmp_path)
    fs = secrets.scan(load_project(tmp_path))
    assert sorted(f.file_path for f in fs if f.rule_id == "secrets.env_tracked") == [".env.db", ".env.staging"]


def test_known_public_value_is_not_reported_but_still_masked():
    from scanner.secret_patterns import _PUBLIC_VALUES
    pub = next(iter(_PUBLIC_VALUES))
    assert [s.confident for s in detect(f"KEY = '{pub}'")] == [False]
    other = "AIza" + "Xy7" * 11 + "Q4"
    assert [s.confident for s in detect(f"KEY = '{other}'")] == [True]


def test_rls_title_says_not_visible_and_points_to_dashboard(leaky_flask):
    rls = next(f for f in supabase_rls.scan(load_project(leaky_flask)) if f.rule_id == "database.rls_disabled")
    assert "看不到上鎖" in rls.title
    # 兩種可能都要講出來：後台手動開過（安全，只是沒記進程式碼）／真的沒開
    assert "後台手動開過" in rls.plain_explanation and "真的沒開" in rls.plain_explanation


def test_repodoctorignore_skips_examples_but_never_env_files(tmp_path):
    write(tmp_path, {".repodoctorignore": "# 課程裡的錯誤示範\nlessons/\n*.example.js\n",
                     "lessons/m6.js": f'API_KEY = "{FAKE["anthropic"]}"\n',
                     "demo.example.js": f'API_KEY = "{FAKE["groq"]}"\n',
                     "lessons/.env": f"GROQ_API_KEY={FAKE['groq']}\n",
                     "app.py": f'KEY = "{FAKE["anthropic"]}"\n'})
    git_init(tmp_path)
    fs = secrets.scan(load_project(tmp_path))
    assert sorted(f.file_path for f in fs if f.rule_id == "secrets.in_file") == ["app.py", "lessons/.env"]


def test_repodoctorignore_is_visible_in_the_report(tmp_path):
    write(tmp_path, {".repodoctorignore": "lessons/\n", "lessons/m6.js": f'API_KEY = "{FAKE["anthropic"]}"\n'})
    git_init(tmp_path)
    cov = scan(str(tmp_path), use_ai=False)["coverage"]["secrets"]
    assert cov["ignored"] == ["lessons/m6.js"] and "略過 1 個範例檔" in cov["note"]


def test_middleware_client_is_the_official_nextjs_pattern(tmp_path):
    write(tmp_path, {"package.json": '{"dependencies":{"@supabase/ssr":"0"}}',
                     "utils/supabase/server.ts": "import { createServerClient } from '@supabase/ssr'\nexport const c = () => createServerClient(a, b, {})\n",
                     "middleware.ts": "import { createServerClient } from '@supabase/ssr'\nconst s = createServerClient(a, b, {})\n",
                     "app/x.ts": "import { createClient } from '@supabase/supabase-js'\nconst s = createClient(u, k)\n",
                     "app/y.ts": "import { createClient } from '@supabase/supabase-js'\nconst s = createClient(u, k)\n"})
    fs, _ = candidates.scan(load_project(tmp_path))
    # 真的散落的兩個要報；middleware 不在名單裡（只剩 middleware 一個時本來就不報，測不出差別）
    assert [x["file"] for x in fs[0].extra["sites"]] == ["app/x.ts", "app/y.ts"]


# ── RLS：看不到 vs 明確關掉（2026-12-04：使用者回報「資料庫有鎖，健檢說沒寫」）──

def test_unseen_rls_fix_prompt_checks_the_database_first(tmp_path):
    write(tmp_path, {"requirements.txt": "supabase\n", "m.sql": "create table todos (id int);\n"})
    f = next(x for x in supabase_rls.scan(load_project(tmp_path)) if x.rule_id == "database.rls_disabled")
    assert f.severity == "high"
    first_step = f.fix_prompt.split("2.")[0]
    assert "relrowsecurity" in first_step and "'todos'" in first_step   # 第一步是查資料庫，不是直接改
    assert "已上鎖（true）" in f.fix_prompt                                 # 有鎖的話只要記進程式碼


def test_explicitly_disabled_rls_stays_critical(tmp_path):
    write(tmp_path, {"requirements.txt": "supabase\n", "m.sql":
                     "create table a (id int);\nalter table a enable row level security;\n"
                     "create table b (id int);\nalter table public.b disable row level security;\n"})
    by_rule = {x.rule_id: x for x in supabase_rls.scan(load_project(tmp_path))}
    assert by_rule["database.rls_turned_off"].severity == "critical"
    assert by_rule["database.rls_turned_off"].extra["tables"] == ["b"]
    assert "database.rls_disabled" not in by_rule        # b 不會同時被算成「看不到」


def test_disable_then_enable_later_is_fine(tmp_path):
    write(tmp_path, {"requirements.txt": "supabase\n",
                     "001.sql": "create table a (id int);\nalter table a disable row level security;\n",
                     "002.sql": "alter table a enable row level security;\n"})
    assert supabase_rls.scan(load_project(tmp_path)) == []


def test_copies_in_a_separate_package_are_not_duplicates(tmp_path):
    """抽出去給別的專案用的套件，和本體各有一份是刻意的；同一個專案裡的兩份照樣要送去判斷。"""
    body = "def now_taipei():\n    tz = 8\n    x = tz\n    return x\n"
    write(tmp_path, {"requirements.txt": "flask\n", "routes/a.py": body,
                     "packages/kit/requirements.txt": "flask\n", "packages/kit/kit/a.py": body})
    assert candidates.scan(load_project(tmp_path))[1] == []
    write(tmp_path, {"routes/b.py": body})
    groups = candidates.scan(load_project(tmp_path))[1]
    assert [[p for p, _, _ in g.sites] for g in groups] == [["routes/a.py", "routes/b.py"]]


def test_drift_does_not_repeat_the_db_client_finding(leaky_flask):
    from cli import _already_reported
    from scanner.findings import Finding
    rule = candidates.scan(load_project(leaky_flask))[0]      # routes/admin.py 第 4 行

    def drift(path, line):
        return Finding(category="drift", severity="medium", title="t", plain_explanation="p", advanced_explanation="a",
                       fix_prompt="f", rule_id="ai.drift", file_path=path, line=line)
    assert _already_reported(drift("routes/admin.py", 4), rule)
    assert not _already_reported(drift("routes/admin.py", 90), rule)
    assert not _already_reported(drift("routes/other.py", 4), rule)
