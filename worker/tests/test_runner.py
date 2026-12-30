"""雲端 worker：授權判斷與程式碼處理。"""
import subprocess

import pytest

import github_app
import runner


class FakeTable:
    def __init__(self, db, name):
        self.db, self.name, self.op, self.payload, self.filters = db, name, None, None, []

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def upsert(self, payload, **kw):
        self.op, self.payload = "upsert", payload
        return self

    def eq(self, k, v):
        self.filters.append((k, v))
        return self

    def execute(self):
        self.db.calls.append((self.name, self.op, self.payload, self.filters))
        return type("R", (), {"data": []})()


class FakeDB:
    def __init__(self):
        self.calls = []

    def table(self, name):
        return FakeTable(self, name)


@pytest.fixture
def fake_db(monkeypatch):
    db = FakeDB()
    monkeypatch.setattr(runner, "supabase", db)
    return db


ROW = {"id": "inst-1", "user_id": "user-1", "github_installation_id": 42}


def test_installation_of_someone_else_is_rejected(fake_db, monkeypatch):
    monkeypatch.setattr(github_app, "get_installation", lambda i: {"account_login": "stranger", "account_type": "User"})
    monkeypatch.setattr(runner, "github_login_of", lambda uid: "me")
    monkeypatch.setattr(github_app, "list_repos", lambda i: pytest.fail("不該去拉別人的 repo 清單"))
    runner.verify_installation(ROW)
    assert fake_db.calls[0][1] == "update" and fake_db.calls[0][2]["status"] == "rejected"
    assert not any(c[0] == "repos" for c in fake_db.calls)


def test_own_installation_is_activated_and_repos_synced(fake_db, monkeypatch):
    monkeypatch.setattr(github_app, "get_installation", lambda i: {"account_login": "Me", "account_type": "User"})
    monkeypatch.setattr(runner, "github_login_of", lambda uid: "me")
    monkeypatch.setattr(github_app, "list_repos", lambda i: [{"github_repo_id": 1, "full_name": "me/app",
                                                              "default_branch": "main", "language": "Python"}])
    runner.verify_installation(ROW)
    assert ("installations", "update") == fake_db.calls[0][:2] and fake_db.calls[0][2]["status"] == "active"
    repos = next(c for c in fake_db.calls if c[0] == "repos")[2]
    assert repos[0]["user_id"] == "user-1" and repos[0]["installation_id"] == "inst-1"


def test_user_without_github_identity_is_rejected(fake_db, monkeypatch):
    monkeypatch.setattr(github_app, "get_installation", lambda i: {"account_login": "me", "account_type": "User"})
    monkeypatch.setattr(runner, "github_login_of", lambda uid: None)
    runner.verify_installation(ROW)
    assert fake_db.calls[0][2]["status"] == "rejected"


def test_clone_keeps_token_out_of_url_and_disk(monkeypatch, tmp_path):
    token = "ghs_" + "Tk9" * 12
    monkeypatch.setattr(github_app, "installation_token", lambda i: token)
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"] = cmd
        return subprocess.CompletedProcess(cmd, 0, "", "")
    monkeypatch.setattr(github_app.subprocess, "run", fake_run)
    github_app.shallow_clone(42, "me/app", str(tmp_path / "r"))
    url = next(a for a in seen["cmd"] if a.startswith("https://"))
    assert token not in url and "@" not in url        # 不進網址 → 不會寫進 .git/config
    assert "--depth" in seen["cmd"]
    assert not any(token in a for a in seen["cmd"])   # header 裡是 base64，原值也不出現在指令列


class FakeQuery:
    def __init__(self, data):
        self.data = data

    def select(self, *a, **k):
        return self

    @property
    def not_(self):  # 真的 postgrest client 上 not_ 是 property，不是方法
        return self

    def __getattr__(self, name):
        return lambda *a, **k: self

    def execute(self):
        return type("R", (), {"data": self.data})()


def test_deletion_requests_delete_auth_users(monkeypatch):
    deleted = []

    class DB:
        auth = type("A", (), {"admin": type("Adm", (), {"delete_user": staticmethod(lambda uid: deleted.append(uid))})()})()

        def table(self, name):
            if name == "ai_testers":
                return Removed([])
            if name == "orders":
                return Unlinked([])
            assert name == "profiles"
            return FakeQuery([{"id": "u1"}, {"id": "u2"}])

    class Removed(FakeQuery):
        def eq(self, k, v):
            invites_removed.append((k, v))
            return self

    class Unlinked(FakeQuery):
        def update(self, row):
            assert row == {"used_repo": None}
            return self

        def eq(self, k, v):
            assert k == "user_id" and v not in deleted          # 帳號刪掉後就對不回訂單了，要先清
            unlinked.append(v)
            return self
    invites_removed, unlinked = [], []
    monkeypatch.setattr(runner, "github_login_of", lambda uid: {"u1": "Alice"}.get(uid))
    monkeypatch.setattr(runner, "supabase", DB())
    runner.process_deletion_requests()
    assert deleted == ["u1", "u2"]
    assert invites_removed == [("github_login", "alice")]      # 受邀名單上的帳號也要一起刪
    assert unlinked == ["u1", "u2"]                            # 留下的付款紀錄不再看得出是哪個專案


def test_one_failed_deletion_does_not_stop_the_others(monkeypatch):
    deleted = []

    def delete_user(uid):
        if uid == "u1":
            raise RuntimeError("boom")
        deleted.append(uid)

    class DB:
        auth = type("A", (), {"admin": type("Adm", (), {"delete_user": staticmethod(delete_user)})()})()

        def table(self, name):
            return FakeQuery([{"id": "u1"}, {"id": "u2"}])
    monkeypatch.setattr(runner, "github_login_of", lambda uid: None)
    monkeypatch.setattr(runner, "supabase", DB())
    runner.process_deletion_requests()
    assert deleted == ["u2"]


def test_purge_uses_configured_retention(monkeypatch):
    import config
    calls = []

    class DB:
        def rpc(self, fn, params):
            calls.append((fn, params))
            return FakeQuery(0)
    monkeypatch.setattr(runner, "supabase", DB())
    runner.purge_expired()
    assert calls == [("purge_expired_findings", {"retention_days": config.RETENTION_DAYS})]


def test_privacy_jobs_failing_does_not_stop_scans(monkeypatch):
    def boom():
        raise RuntimeError("column delete_requested_at does not exist")
    monkeypatch.setattr(runner, "process_deletion_requests", boom)
    monkeypatch.setattr(runner, "purge_expired", boom)
    monkeypatch.setattr(runner, "sync_active_installations", boom)
    monkeypatch.setattr(runner, "process_installations", lambda: None)
    scanned = []
    monkeypatch.setattr(runner, "process_scan", scanned.append)

    class DB:
        def rpc(self, fn, *a):
            return FakeQuery([{"id": "s1"}])
    monkeypatch.setattr(runner, "supabase", DB())
    assert runner.tick() is True and scanned == [{"id": "s1"}]


def test_repos_added_later_are_synced(monkeypatch):
    """第一次安裝後再到 GitHub 加 repo：已經 active 的安裝也要重拉清單。"""
    upserts = []

    class Q(FakeQuery):
        def upsert(self, payload, **kw):
            upserts.append(payload)
            return self

    class DB:
        def table(self, name):
            return Q([ROW | {"status": "active"}])
    monkeypatch.setattr(runner, "supabase", DB())
    monkeypatch.setattr(github_app, "list_repos", lambda i: [
        {"github_repo_id": 1, "full_name": "me/old", "default_branch": "main", "language": None},
        {"github_repo_id": 2, "full_name": "me/new", "default_branch": "main", "language": None}])
    runner.sync_active_installations()
    assert [r["full_name"] for r in upserts[0]] == ["me/old", "me/new"]
    assert all(r["installation_id"] == "inst-1" and r["user_id"] == "user-1" for r in upserts[0])


def test_one_broken_installation_does_not_stop_sync(monkeypatch):
    upserts = []

    class Q(FakeQuery):
        def upsert(self, payload, **kw):
            upserts.append(payload)
            return self

    class DB:
        def table(self, name):
            return Q([ROW | {"id": "bad", "github_installation_id": 1}, ROW | {"id": "ok", "github_installation_id": 2}])

    def list_repos(i):
        if i == 1:
            raise github_app.GitHubError("uninstalled")
        return [{"github_repo_id": 3, "full_name": "me/x", "default_branch": "main", "language": None}]
    monkeypatch.setattr(runner, "supabase", DB())
    monkeypatch.setattr(github_app, "list_repos", list_repos)
    runner.sync_active_installations()
    assert len(upserts) == 1 and upserts[0][0]["installation_id"] == "ok"


def test_sync_records_time_and_survives_missing_column(monkeypatch):
    """同步完要記 repos_synced_at；那一欄還不存在（migration 005 沒跑）時，同步本身照樣成功。"""
    calls = []

    class Q(FakeQuery):
        def __init__(self, name):
            super().__init__([])
            self.name = name

        def upsert(self, payload, **kw):
            calls.append(("upsert", self.name))
            return self

        def update(self, payload):
            if "repos_synced_at" in payload:
                raise RuntimeError("column repos_synced_at does not exist")
            return self

    class DB:
        def table(self, name):
            return Q(name)
    monkeypatch.setattr(runner, "supabase", DB())
    monkeypatch.setattr(github_app, "list_repos", lambda i: [
        {"github_repo_id": 1, "full_name": "me/a", "default_branch": "main", "language": None}])
    runner.sync_repos(ROW)
    assert calls == [("upsert", "repos")]


# ── AI 誰能用（還沒串金流，AI 的錢是站長出的）──

class CountQuery(FakeQuery):
    """記下篩選條件；count 依「是不是只算 AI」「是不是只算這個人」回傳設定好的數字。"""
    def __init__(self, counts):
        super().__init__([])
        self.counts, self.ai, self.user = counts, False, False

    def eq(self, k, v):
        if k == "use_ai":
            self.ai = True
        if k == "user_id":
            self.user = True
        return self

    def execute(self):
        key = ("ai" if self.ai else "all") + ("_user" if self.user else "")
        return type("R", (), {"data": [], "count": self.counts.get(key, 0)})()


def _ai_env(monkeypatch, allow, counts=None, invited=(), spent=(), trial_used="2026-12-01"):
    monkeypatch.setenv("GROQ_API_KEY", "test-" + "y" * 10)
    if allow is None:
        monkeypatch.delenv("AI_ALLOWLIST", raising=False)
    else:
        monkeypatch.setenv("AI_ALLOWLIST", allow)
    monkeypatch.setattr(runner, "github_login_of", lambda uid: "Me")

    class DB:
        def table(self, name):
            if name == "ai_testers":
                if invited is None:
                    raise RuntimeError("relation ai_testers does not exist")
                return InvitedRows(invited)
            if name == "ai_spend":
                if spent is None:
                    raise RuntimeError("relation ai_spend does not exist")
                return FakeQuery([{"twd": x} for x in spent])
            if name == "profiles":
                return FakeQuery([{"ai_trial_used_at": trial_used}])
            return CountQuery(counts or {})
    monkeypatch.setattr(runner, "supabase", DB())


class InvitedRows(FakeQuery):
    def __init__(self, logins):
        super().__init__([])
        self.logins, self.want = logins, None

    def eq(self, k, v):
        assert k == "github_login"
        self.want = v
        return self

    def execute(self):
        return type("R", (), {"data": [{"github_login": x} for x in self.logins if x == self.want]})()


SCAN = {"id": "s1", "user_id": "user-1", "use_ai": True}


def test_ai_is_closed_when_no_allowlist(monkeypatch):
    monkeypatch.setattr("config.AI_FREE_TRIAL", False)
    _ai_env(monkeypatch, None)
    ok, note = runner.ai_decision(SCAN)
    assert not ok and "受邀" in note


def test_ai_for_invited_login_case_insensitive(monkeypatch):
    _ai_env(monkeypatch, "someone, me")
    assert runner.ai_decision(SCAN) == (True, None)


def test_uninvited_user_gets_rules_only_with_reason(monkeypatch):
    monkeypatch.setattr("config.AI_FREE_TRIAL", False)
    _ai_env(monkeypatch, "someone-else")
    ok, note = runner.ai_decision(SCAN)
    assert not ok and "自己的金鑰" in note


def test_login_on_website_list_can_use_ai(monkeypatch):
    _ai_env(monkeypatch, None, invited=("me",))
    assert runner.ai_decision(SCAN) == (True, None)
    _ai_env(monkeypatch, None, invited=("someone",))
    assert runner.ai_decision(SCAN)[0] is False


def test_unreadable_website_list_blocks_ai_but_not_secret_list(monkeypatch):
    _ai_env(monkeypatch, None, invited=None)
    assert runner.ai_decision(SCAN)[0] is False
    _ai_env(monkeypatch, "me", invited=None)
    assert runner.ai_decision(SCAN)[0] is True


def test_star_opens_ai_to_everyone(monkeypatch):
    _ai_env(monkeypatch, "*")
    monkeypatch.setattr(runner, "github_login_of", lambda uid: pytest.fail("開放給所有人時不用查帳號"))
    assert runner.ai_decision(SCAN)[0] is True


def test_per_user_ai_cap(monkeypatch):
    import config
    _ai_env(monkeypatch, "me", {"ai_user": config.AI_SCANS_PER_USER_PER_30_DAYS})
    ok, note = runner.ai_decision(SCAN)
    assert not ok and "30 天" in note


def test_global_ai_cap(monkeypatch):
    import config
    _ai_env(monkeypatch, "me", {"ai_user": 0, "ai": config.AI_SCANS_GLOBAL_PER_30_DAYS})
    ok, note = runner.ai_decision(SCAN)
    assert not ok and "全站" in note


def test_no_ai_requested_means_no_ai_and_no_note(monkeypatch):
    _ai_env(monkeypatch, "*")
    assert runner.ai_decision({**SCAN, "use_ai": False}) == (False, None)


def test_global_daily_cap_stops_scans(monkeypatch):
    """有人開很多帳號狂刷：全站每天的上限到了就不跑（保護 GitHub Actions 分鐘數）。"""
    import config
    failed = []
    repo = {"id": "r1", "user_id": "user-1", "full_name": "me/app",
            "installations": {"user_id": "user-1", "status": "active", "github_installation_id": 42}}

    class Scans(CountQuery):
        def update(self, payload):
            if payload.get("status") == "failed":
                failed.append(payload["error"])
            return self

    class DB:
        def table(self, name):
            if name == "repos":
                return FakeQuery(repo)
            return Scans({"all_user": 0, "all": config.GLOBAL_SCANS_PER_DAY})
    monkeypatch.setattr(runner, "supabase", DB())
    monkeypatch.setattr(github_app, "shallow_clone", lambda *a: pytest.fail("名額滿了不該下載程式碼"))
    runner.process_scan({"id": "s1", "user_id": "user-1", "repo_id": "r1", "use_ai": False})
    assert failed and "全站" in failed[0]


# ── 免登入秒檢 ──

class QuickDB:
    def __init__(self):
        self.updates = []

    def table(self, name):
        db = self

        class T(FakeQuery):
            def update(self, payload):
                db.updates.append((name, payload))
                return self
        return T([])


def test_quick_scan_writes_rule_only_report(monkeypatch, leaky_flask):
    import shutil as sh
    db = QuickDB()
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(github_app, "public_shallow_clone",
                        lambda name, dest, timeout=0: sh.copytree(leaky_flask, dest))
    runner.process_quick_scan({"id": "q1", "full_name": "someone/app"})
    table, payload = db.updates[-1]
    assert table == "quick_scans" and payload["status"] == "done"
    assert payload["findings"] and all("fix_prompt" in f for f in payload["findings"])
    assert payload["coverage"]["auth"]["status"] == "skipped"          # 秒檢不跑 AI
    assert "秒檢" in payload["coverage"]["auth"]["note"]
    assert payload["meta"]["project"] == "someone/app"


def test_quick_scan_private_or_missing_repo_fails_with_reason(monkeypatch):
    db = QuickDB()
    monkeypatch.setattr(runner, "supabase", db)

    def boom(name, dest, timeout=0):
        raise github_app.GitHubError("找不到這個公開 repo")
    monkeypatch.setattr(github_app, "public_shallow_clone", boom)
    runner.process_quick_scan({"id": "q1", "full_name": "someone/private"})
    assert db.updates[-1][1]["status"] == "failed" and "公開" in db.updates[-1][1]["error"]


def test_quick_scan_rejects_huge_repo(monkeypatch, tmp_path):
    import config
    db = QuickDB()
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(config, "QUICK_MAX_REPO_MB", 0)
    monkeypatch.setattr(github_app, "public_shallow_clone",
                        lambda name, dest, timeout=0: (__import__("os").makedirs(dest), open(dest + "/a.py", "w").write("x" * 10)))
    monkeypatch.setattr(runner, "run_scan", lambda *a, **k: pytest.fail("太大的 repo 不該健檢"))
    runner.process_quick_scan({"id": "q1", "full_name": "someone/huge"})
    assert db.updates[-1][1]["status"] == "failed" and "MB" in db.updates[-1][1]["error"]


def test_public_clone_never_sends_credentials(monkeypatch, tmp_path):
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"], seen["env"] = cmd, kw.get("env", {})
        return subprocess.CompletedProcess(cmd, 0, "", "")
    monkeypatch.setattr(github_app.subprocess, "run", fake_run)
    monkeypatch.setattr(github_app, "installation_token", lambda i: pytest.fail("秒檢不可以拿 App 的權限"))
    github_app.public_shallow_clone("someone/app", str(tmp_path / "r"))
    joined = " ".join(seen["cmd"])
    assert "Authorization" not in joined and "credential.helper=" in joined
    assert seen["env"]["GIT_TERMINAL_PROMPT"] == "0"


def test_process_scan_turns_save_error_into_failed_status(monkeypatch):
    """結果寫不進資料庫時（例如欄位還沒建），健檢要變成「失敗」，不可以永遠停在「掃描中」。"""
    calls = []

    class Q:
        def __init__(self, name): self.name, self.op, self.payload = name, None, None
        def select(self, *a): self.op = "select"; return self
        def single(self): return self
        def insert(self, p): self.op, self.payload = "insert", p; return self
        def update(self, p): self.op, self.payload = "update", p; return self
        def delete(self): self.op = "delete"; return self
        def eq(self, *a): return self
        def execute(self):
            calls.append((self.name, self.op, self.payload))
            if self.name == "repos" and self.op == "select":
                return type("R", (), {"data": {"id": "repo-1", "user_id": "u", "full_name": "me/app",
                                               "installations": {"user_id": "u", "status": "active", "github_installation_id": 1}}})()
            return type("R", (), {"data": []})()

    monkeypatch.setattr(runner, "supabase", type("DB", (), {"table": lambda self, n: Q(n)})())
    monkeypatch.setattr(runner, "_over_quota", lambda *a: False)
    monkeypatch.setattr(runner, "_count_scans", lambda *a, **k: 0)
    monkeypatch.setattr(runner, "ai_decision", lambda s: (False, None))
    monkeypatch.setattr(github_app, "shallow_clone", lambda *a: None)
    monkeypatch.setattr(runner, "run_scan", lambda *a, **k: {"findings": []})
    monkeypatch.setattr(runner, "_save_results", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("PGRST204")))

    runner.process_scan({"id": "scan-1", "repo_id": "repo-1", "user_id": "u"})   # 不可以丟出例外

    assert ("findings", "delete", None) in calls
    failed = [c for c in calls if c[0] == "scans" and c[1] == "update" and (c[2] or {}).get("status") == "failed"]
    assert failed and "存不進資料庫" in failed[0][2]["error"]


# ── 自動健檢 ──

class _Q:
    """可串接的假查詢：記下每一次 execute，回傳 db.answer(表, 動作) 給的資料。"""
    def __init__(self, db, name):
        self.db, self.name, self.op, self.payload, self.args = db, name, "select", None, []

    def __getattr__(self, attr):          # select / eq / in_ / or_ / gte / neq …全部照單全收
        def chain(*a, **k):
            self.args.append((attr, a))
            return self
        return chain

    def insert(self, p):
        self.op, self.payload = "insert", p
        return self

    def update(self, p):
        self.op, self.payload = "update", p
        return self

    def execute(self):
        self.db.calls.append((self.name, self.op, self.payload, self.args))
        data, count = self.db.answer(self.name, self.op, self.args)
        return type("R", (), {"data": data, "count": count})()


class _DB:
    def __init__(self, answer):
        self.calls, self.answer = [], answer

    def table(self, name):
        return _Q(self, name)


def _repo(**kw):
    return {"id": "repo-1", "user_id": "u", "full_name": "me/app", "default_branch": "main",
            "installations": {"github_installation_id": 7, "status": "active"},
            "last_scan": {"commit_sha": "old"}, **kw}


def _auto(monkeypatch, repos, busy=0, sha="new"):
    db = _DB(lambda t, op, a: (repos, None) if t == "repos" else ([], busy))
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(github_app, "latest_commit", lambda *a: sha)
    runner.queue_auto_scans()
    return [c[2] for c in db.calls if c[0] == "scans" and c[1] == "insert"]


def test_auto_scan_queued_when_there_is_a_new_commit(monkeypatch):
    ins = _auto(monkeypatch, [_repo()])
    assert ins == [{"repo_id": "repo-1", "user_id": "u", "use_ai": False, "triggered_by": "auto"}]


def test_auto_scan_skipped_without_new_commit(monkeypatch):
    assert _auto(monkeypatch, [_repo()], sha="old") == []


def test_auto_scan_skipped_when_recently_scanned_or_already_queued(monkeypatch):
    assert _auto(monkeypatch, [_repo()], busy=1) == []


def test_auto_scan_skipped_for_unverified_installation(monkeypatch):
    assert _auto(monkeypatch, [_repo(installations={"github_installation_id": 7, "status": "pending"})]) == []


def test_one_broken_repo_does_not_stop_auto_scans_of_others(monkeypatch):
    def latest(inst, full_name, branch):
        if full_name == "me/broken":
            raise github_app.GitHubError("404")
        return "new"
    db = _DB(lambda t, op, a: ([_repo(id="r-bad", full_name="me/broken"), _repo(id="r-ok")], None) if t == "repos" else ([], 0))
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(github_app, "latest_commit", latest)
    runner.queue_auto_scans()
    assert [c[2]["repo_id"] for c in db.calls if c[1] == "insert"] == ["r-ok"]


def test_new_serious_counts_only_problems_the_previous_scan_did_not_have(monkeypatch):
    db = _DB(lambda t, op, a: ([{"fingerprint": "a"}], None))
    monkeypatch.setattr(runner, "supabase", db)
    report = {"findings": [{"fingerprint": "a", "severity": "critical"}, {"fingerprint": "b", "severity": "high"},
                           {"fingerprint": "c", "severity": "low"}]}
    assert runner._new_serious(report, "prev") == 1      # a 上次就有、c 只是低
    assert runner._new_serious(report, None) == 2        # 第一次健檢：緊急／高全部算新的


def test_auto_scans_do_not_use_up_the_users_daily_manual_quota(monkeypatch):
    repo = {"id": "repo-1", "user_id": "u", "full_name": "me/app", "last_scan_id": None,
            "installations": {"user_id": "u", "status": "active", "github_installation_id": 1}}
    db = _DB(lambda t, op, a: (repo, None) if t == "repos" else ([], 0))
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(runner, "_over_quota", lambda *a: True)          # 手動次數已用完
    monkeypatch.setattr(runner, "_count_scans", lambda *a, **k: 0)
    monkeypatch.setattr(runner, "ai_decision", lambda s: (False, None))
    monkeypatch.setattr(github_app, "shallow_clone", lambda *a: None)
    ran = []
    monkeypatch.setattr(runner, "run_scan", lambda *a, **k: ran.append(k["ai_off_note"]) or {"findings": []})
    monkeypatch.setattr(runner, "_save_results", lambda *a, **k: None)

    runner.process_scan({"id": "s-auto", "repo_id": "repo-1", "user_id": "u", "triggered_by": "auto"})
    assert ran == ["自動健檢只跑普通健檢"]                                # 自動的照跑
    runner.process_scan({"id": "s-manual", "repo_id": "repo-1", "user_id": "u", "triggered_by": "manual"})
    assert len(ran) == 1                                                 # 手動的被額度擋下


def test_any_crash_during_a_scan_marks_it_failed_instead_of_stuck_running(monkeypatch):
    # 實際發生過：欄位還沒加，_over_quota 丟 42703，那筆健檢永遠停在「掃描中」
    failed = []
    db = _DB(lambda t, op, a: ([], 0))
    db.rpc = lambda name, *a: type("Q", (), {"execute": lambda self: type("R", (), {
        "data": [{"id": "s1", "repo_id": "r", "user_id": "u"}] if name == "claim_next_scan" else []})()})()
    monkeypatch.setattr(runner, "supabase", db)
    for job in ("process_deletion_requests", "purge_expired", "purge_quick_scans", "sync_active_installations",
                "queue_auto_scans", "process_installations", "process_quick_scans"):
        if hasattr(runner, job):
            monkeypatch.setattr(runner, job, lambda *a, **k: False)
    monkeypatch.setattr(runner, "process_scan", lambda s: (_ for _ in ()).throw(RuntimeError("42703")))
    monkeypatch.setattr(runner, "_fail", lambda sid, msg: failed.append((sid, msg)))
    runner.tick()
    assert failed and failed[0][0] == "s1"


# ── 付費與免費的 AI 健檢次數 ──

class _RpcError(Exception):
    code = "PGRST202"


def _credit_run(monkeypatch, credit, *, auth="done", tokens=5, over_quota=False, invited=False, crash=None, use_ai=True, spend_ok=True, spends=None):
    """跑一次健檢，回傳 (呼叫過的額度函式, 有沒有跑 AI, 失敗訊息, 存進去的報告)。"""
    repo = {"id": "repo-1", "user_id": "u", "full_name": "me/app", "last_scan_id": None,
            "installations": {"user_id": "u", "status": "active", "github_installation_id": 1}}
    def answer(t, op, a):
        if t == "ai_spend" and op in ("insert", "update"):
            if not spend_ok:
                raise RuntimeError("ai_spend is down")
            if spends is not None:
                spends.append(db.calls[-1][2])
            return [{"id": "sp1"}], None
        return (repo, None) if t == "repos" else ([], 0)
    db = _DB(answer)
    rpcs, ran, saved = [], [], []

    def rpc(name, params):
        rpcs.append((name, params))

        def execute():
            if isinstance(credit, Exception):
                raise credit
            # 跟資料庫一樣：不准用試用時，不會回傳 trial
            trial_ok = params.get("p_allow_trial")
            got = {"trial": "trial" if trial_ok else None, "trial+paid": "trial" if trial_ok else "paid"}.get(credit, credit)
            return type("R", (), {"data": got if name == "claim_ai_credit" else None})()
        return type("Q", (), {"execute": staticmethod(execute)})()
    db.rpc = rpc

    def scan(*a, **k):
        ran.append(k["use_ai"])
        if crash:
            raise crash
        return {"findings": [], "coverage": {"auth": {"status": auth, "note": "原因"}},
                "token_usage": {"total": {"output_tokens": tokens, "cost_twd": 3.5}}}
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-" + "y" * 10)
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(runner, "_is_tester", lambda s: invited)
    monkeypatch.setattr(runner, "_over_quota", lambda *a: over_quota)
    monkeypatch.setattr(runner, "_count_scans", lambda *a, **k: 0)
    monkeypatch.setattr(github_app, "shallow_clone", lambda *a: None)
    monkeypatch.setattr(runner, "run_scan", scan)
    monkeypatch.setattr(runner, "_save_results", lambda *a, **k: saved.append(a[3]))
    failed = []
    real_fail = runner._fail
    monkeypatch.setattr(runner, "_fail", lambda sid, msg, **k: (failed.append(msg), real_fail(sid, msg, **k)))
    runner.process_scan({"id": "s1", "repo_id": "repo-1", "user_id": "u", "use_ai": use_ai, "triggered_by": "manual"})
    return [n for n, _ in rpcs], ran, failed, saved


@pytest.mark.parametrize("credit", ["paid", "recheck"])
def test_paid_credit_runs_ai_without_invitation_and_ignores_free_quota(monkeypatch, credit):
    rpcs, ran, failed, _ = _credit_run(monkeypatch, credit, over_quota=True)
    assert ran == [True] and not failed
    assert rpcs == ["claim_ai_credit"]                    # 有做到就不退


def test_free_trial_still_obeys_daily_quota_and_is_not_used_up(monkeypatch):
    # _credit_run 的假資料庫會照 p_allow_trial 決定給不給試用：這裡沒給，才會走到「次數用完」
    _, ran, failed, _ = _credit_run(monkeypatch, "trial", over_quota=True)
    assert not ran and "明天免費再來" in failed[0]
    updates = [c[2] for c in runner.supabase.calls if c[0] == "scans" and c[1] == "update"]
    assert updates[-1]["meta"] == {"reason": "daily_limit"}              # 網站靠這個顯示「或買一次」


def test_paying_after_quota_runs_out_works_even_with_unused_trial(monkeypatch):
    # 先扣到試用的話，會被每日次數擋下：剛付的錢等於沒有用
    _, ran, failed, _ = _credit_run(monkeypatch, "trial+paid", over_quota=True)
    assert ran == [True] and not failed


def test_free_trial_runs_ai(monkeypatch):
    _, ran, failed, _ = _credit_run(monkeypatch, "trial")
    assert ran == [True] and not failed


# ── 免費 AI 的每日花費上限 ──

@pytest.mark.parametrize("credit,free", [("trial", True), ("paid", False), ("recheck", False)])
def test_ai_spend_is_reserved_before_and_settled_after(monkeypatch, credit, free):
    import config
    spends = []
    _credit_run(monkeypatch, credit, spends=spends)
    assert spends == [{"free": free, "twd": config.MAX_COST_TWD_PER_SCAN}, {"twd": 3.5}]


def test_rules_only_scan_records_no_spend(monkeypatch):
    spends = []
    _credit_run(monkeypatch, None, use_ai=False, spends=spends)
    assert spends == []


def test_crashed_ai_scan_keeps_the_reserved_amount(monkeypatch):
    spends = []
    _credit_run(monkeypatch, "trial", crash=RuntimeError("boom"), spends=spends)
    assert len(spends) == 1                              # 不知道花了多少：只多算，不少算
    spends.clear()
    _credit_run(monkeypatch, "trial", crash=github_app.GitHubError("下載失敗"), spends=spends)
    assert spends[-1] == {"twd": 0}                      # 沒下載到就沒有花錢


def test_when_spend_cannot_be_recorded_only_paid_ai_runs(monkeypatch):
    rpcs, ran, _, _ = _credit_run(monkeypatch, "trial", spend_ok=False)
    assert ran == [False] and rpcs[-1] == "release_ai_credit"
    assert _credit_run(monkeypatch, "paid", spend_ok=False)[1] == [True]


def test_daily_free_ai_budget(monkeypatch):
    import config
    room = config.FREE_AI_TWD_PER_DAY - config.MAX_COST_TWD_PER_SCAN
    _ai_env(monkeypatch, None, spent=[room], trial_used=None)
    assert runner._trial_allowed(SCAN) is True           # 剛好還夠做一次
    _ai_env(monkeypatch, None, spent=["0.01", room], trial_used=None)    # 資料庫的 numeric 可能是字串
    assert runner._trial_allowed(SCAN) is False
    ok, note = runner.ai_decision(SCAN)
    assert not ok and "明天" in note and "還留著" in note
    _ai_env(monkeypatch, "me", spent=[room + 1])         # 受邀的人花的也是站長的錢
    assert runner.ai_decision(SCAN)[0] is False
    _ai_env(monkeypatch, None, spent=None, trial_used=None)              # 讀不到帳就不跑免費的
    assert runner._trial_allowed(SCAN) is False


def test_used_trial_is_explained_even_when_budget_is_full(monkeypatch):
    for spent in ((), (999,)):
        _ai_env(monkeypatch, None, spent=spent)
        assert "已經用過" in runner.ai_decision(SCAN)[1]


def test_daily_limits_restart_at_taiwan_midnight():
    from datetime import datetime, timedelta, timezone
    t = datetime.fromisoformat(runner._today())
    assert t.utcoffset() == timedelta(hours=8) and (t.hour, t.minute, t.second) == (0, 0, 0)
    assert timedelta(0) <= datetime.now(timezone.utc) - t < timedelta(days=1)


def test_no_credit_falls_back_to_rules_only(monkeypatch):
    assert _credit_run(monkeypatch, None)[1] == [False]
    assert _credit_run(monkeypatch, None, invited=True)[1] == [True]     # 受邀的人照舊


def test_scan_without_ai_never_uses_a_credit(monkeypatch):
    rpcs, ran, _, _ = _credit_run(monkeypatch, "paid", use_ai=False)
    assert rpcs == [] and ran == [False]


@pytest.mark.parametrize("auth,tokens", [("failed", 5), ("skipped", 5), ("not_applicable", 0)])
def test_credit_is_returned_when_ai_did_not_deliver(monkeypatch, auth, tokens):
    rpcs, _, _, saved = _credit_run(monkeypatch, "paid", auth=auth, tokens=tokens)
    assert rpcs[-1] == "release_ai_credit"
    assert "已經還給你" in saved[0]["coverage"]["auth"]["note"]


@pytest.mark.parametrize("crash", [RuntimeError("boom"), github_app.GitHubError("下載失敗")])
def test_credit_is_returned_when_scan_fails(monkeypatch, crash):
    rpcs, _, failed, _ = _credit_run(monkeypatch, "paid", crash=crash)
    assert failed and rpcs[-1] == "release_ai_credit"


def test_before_migration_011_ai_works_as_before(monkeypatch):
    assert _credit_run(monkeypatch, _RpcError(), invited=True)[1] == [True]


def test_unreadable_credit_is_an_error_not_a_silent_downgrade(monkeypatch):
    with pytest.raises(RuntimeError):                    # tick 會接住、標成失敗並退回次數
        _credit_run(monkeypatch, RuntimeError("timeout"))


def test_free_trial_switch_and_30_day_cap(monkeypatch):
    import config
    _ai_env(monkeypatch, None)
    monkeypatch.setattr(config, "AI_FREE_TRIAL", False)
    monkeypatch.setattr(runner, "_is_tester", lambda s: False)
    monkeypatch.setattr(runner, "_count_scans", lambda *a, **k: 0)
    assert runner._trial_allowed(SCAN) is False
    monkeypatch.setattr(config, "AI_FREE_TRIAL", True)
    assert runner._trial_allowed(SCAN) is True
    monkeypatch.setattr(runner, "_count_scans", lambda *a, **k: config.AI_SCANS_GLOBAL_PER_30_DAYS)
    assert runner._trial_allowed(SCAN) is False


def test_stuck_scans_are_failed_so_credits_come_back(monkeypatch):
    failed = []
    db = _DB(lambda t, op, a: ([{"id": "old"}], None))
    monkeypatch.setattr(runner, "supabase", db)
    monkeypatch.setattr(runner, "_fail", lambda sid, msg: failed.append(sid))
    runner.fail_stuck_scans()
    assert failed == ["old"]
