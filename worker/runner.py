"""雲端 worker：輪詢 Supabase，處理兩種待辦。

1. 新的 GitHub 安裝（status = pending）
   → 向 GitHub 確認「這個安裝的帳號 = 這個使用者的 GitHub 帳號」，才標成 active 並同步 repo 清單。
   網站只能寫 installation id；真正的授權判斷在這裡，因為 worker 是唯一可信的一方。
2. 待做的健檢（status = queued）
   → 再驗一次權限 → 淺層 clone 到暫存資料夾 → 跑健檢 → 結果寫回 → **刪掉程式碼**。

    python runner.py            # 一直跑
    python runner.py --once     # 處理完目前的待辦就結束（測試用）
"""
from __future__ import annotations

import argparse
import logging
import os
import shutil
import tempfile
import time
from datetime import datetime, timedelta, timezone

import config
import github_app
from cli import scan as run_scan
from db import supabase

log = logging.getLogger("runner")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def github_login_of(user_id: str) -> str | None:
    """從 identities 讀（使用者自己改不到），不是從 user_metadata。"""
    user = supabase.auth.admin.get_user_by_id(user_id).user
    for ident in user.identities or []:
        if ident.provider == "github":
            return (ident.identity_data or {}).get("user_name")
    return None


# ── 1. 驗證新的安裝 ────────────────────────────────────────

def verify_installation(row: dict):
    try:
        info = github_app.get_installation(row["github_installation_id"])
        login = github_login_of(row["user_id"])
        if not login or not info["account_login"] or info["account_login"].lower() != login.lower():
            supabase.table("installations").update({
                "status": "rejected", "account_login": info.get("account_login"),
                "note": "這個 GitHub App 安裝不屬於你的 GitHub 帳號（目前只支援個人帳號，組織帳號之後再支援）",
            }).eq("id", row["id"]).execute()
            return
        supabase.table("installations").update({"status": "active", "account_login": info["account_login"], "note": None}) \
            .eq("id", row["id"]).execute()
        sync_repos(row)
    except github_app.GitHubError as e:
        supabase.table("installations").update({"status": "rejected", "note": str(e)}).eq("id", row["id"]).execute()


def sync_repos(row: dict):
    """把 GitHub 上「這個安裝可以讀的 repo」寫進 repos。只新增／更新，不刪：
    GitHub 偶爾回錯或回空的時候，不可以把使用者的健檢紀錄一起刪掉。"""
    repos = github_app.list_repos(row["github_installation_id"])
    if repos:
        supabase.table("repos").upsert(
            [{**r, "user_id": row["user_id"], "installation_id": row["id"]} for r in repos],
            on_conflict="installation_id,github_repo_id",
        ).execute()
    try:  # 給網站判斷「同步好了沒」；migration 005 還沒跑時不可以讓安裝驗證失敗
        supabase.table("installations").update({"repos_synced_at": _now()}).eq("id", row["id"]).execute()
    except Exception:
        log.warning("could not record repos_synced_at (migration 005 not applied?)")


def process_installations():
    rows = supabase.table("installations").select("*").eq("status", "pending").limit(20).execute().data
    for row in rows:
        verify_installation(row)


def sync_active_installations():
    """使用者之後到 GitHub 加了 repo，安裝已經存在，不會再走 verify_installation。
    所以每次執行都重拉一次（一個安裝一次 API 呼叫）。"""
    rows = supabase.table("installations").select("*").eq("status", "active").execute().data
    for row in rows:
        try:
            sync_repos(row)
        except github_app.GitHubError:
            log.exception("sync repos for installation %s failed", row["id"])


# ── 2. 跑健檢 ──────────────────────────────────────────────

def _claim_credit(scan_id: str, allow_trial: bool) -> str | None:
    """用掉一次 AI 健檢的額度，回傳用的是哪一種（recheck / trial / paid），沒有就 None。
    讀不到時丟出例外，讓這次健檢失敗並退回額度：付了錢的人不可以被默默降成普通健檢。"""
    try:
        return supabase.rpc("claim_ai_credit", {"p_scan_id": scan_id, "p_allow_trial": allow_trial}).execute().data
    except Exception as e:
        if getattr(e, "code", None) == "PGRST202":   # 函式還不存在（migration 011 還沒跑）＝還沒開始收費
            return None
        raise


def _release_credit(scan_id: str) -> bool:
    """把這次健檢用掉的額度還回去；沒有用掉的話什麼都不會發生。"""
    try:
        supabase.rpc("release_ai_credit", {"p_scan_id": scan_id}).execute()
        return True
    except Exception as e:
        if getattr(e, "code", None) != "PGRST202":
            log.exception("release credit of scan %s failed", scan_id)
        return False


def _ai_delivered(report: dict) -> bool:
    """AI 健檢有沒有真的做到：AI 有被用到，而且最重要的「登入與權限」不是整項失敗。"""
    auth = report["coverage"].get("auth", {}).get("status", "skipped")
    return auth not in ("skipped", "failed") and report["token_usage"]["total"]["output_tokens"] > 0


def _fail(scan_id: str, msg: str, reason: str | None = None):
    """reason：給網站判斷要不要多顯示提示的代號（daily_limit＝免費次數用完，可以改用買的）。"""
    _release_credit(scan_id)
    row = {"status": "failed", "error": msg, "finished_at": _now(), **({"meta": {"reason": reason}} if reason else {})}
    supabase.table("scans").update(row).eq("id", scan_id).execute()


def _today() -> str:
    """台灣時間今天 0 點。每日上限都從這裡算起，「明天再來」才會是真的。"""
    return datetime.now(timezone(timedelta(hours=8))).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()


def _days_ago(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _over_quota(user_id: str, scan_id: str) -> bool:
    n = supabase.table("scans").select("id", count="exact").eq("user_id", user_id) \
        .in_("status", ["running", "done"]).gte("created_at", _today()).neq("id", scan_id) \
        .eq("triggered_by", "manual").execute().count or 0   # 自動健檢另有上限（每個 repo 一天一次），不吃掉手動的次數
    return n >= config.DAILY_SCANS_PER_USER


def _count_scans(since: str, scan_id: str, user_id: str | None = None, ai_only: bool = False) -> int:
    q = supabase.table("scans").select("id", count="exact").in_("status", ["running", "done"]) \
        .gte("created_at", since).neq("id", scan_id)
    if user_id:
        q = q.eq("user_id", user_id)
    if ai_only:
        q = q.eq("use_ai", True)
    return q.execute().count or 0


def _ai_allowlist() -> set[str] | None:
    """None＝所有人都可以；空集合＝沒有人可以。"""
    raw = os.environ.get("AI_ALLOWLIST", "").strip()
    if raw == "*":
        return None
    return {x.strip().lower() for x in raw.split(",") if x.strip()}


def _is_invited(login: str) -> bool:
    """網站管理頁的受邀名單。讀不到時當作沒受邀（AI 要花錢，寧可擋下），但留紀錄。"""
    if not login:
        return False
    try:
        return bool(supabase.table("ai_testers").select("github_login").eq("github_login", login).execute().data)
    except Exception:
        log.exception("read ai_testers failed")
        return False


def _has_ai_key() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("GROQ_API_KEY"))


def _is_tester(scan: dict) -> bool:
    allow = _ai_allowlist()
    if allow is None:
        return True
    login = (github_login_of(scan["user_id"]) or "").lower()
    return login in allow or _is_invited(login)


def _free_ai_full(scan: dict) -> str | None:
    """免費的 AI 健檢（試用＋受邀）現在還有沒有名額。有就回 None，沒有就回原因。"""
    if _count_scans(_days_ago(30), scan["id"], ai_only=True) >= config.AI_SCANS_GLOBAL_PER_30_DAYS:
        return "最近 30 天全站的免費 AI 健檢名額已滿，過幾天再試"
    try:
        rows = supabase.table("ai_spend").select("twd").eq("free", True).gte("created_at", _today()).execute().data
    except Exception:
        # 讀不到就不知道花了多少：寧可擋下免費的，也不要沒有上限
        log.exception("read ai_spend failed")
        return "免費的 AI 健檢暫時不能用，請稍後再試"
    if sum(float(r["twd"]) for r in rows or []) + config.MAX_COST_TWD_PER_SCAN > config.FREE_AI_TWD_PER_DAY:
        return "今天全站的免費 AI 健檢名額已滿，明天再試"
    return None


def _reserve_spend(free: bool) -> str | None:
    """AI 開始前先記一筆單次上限的花費，回傳這筆的 id；記不進去回 None。
    先記再跑：主機中途被關掉時這筆會留著，不會漏算。"""
    try:
        return supabase.table("ai_spend").insert({"free": free, "twd": config.MAX_COST_TWD_PER_SCAN}).execute().data[0]["id"]
    except Exception:
        log.exception("reserve ai_spend failed")
        return None


def _settle_spend(spend_id: str | None, twd: float):
    """改成實際花費。失敗就留著單次上限的金額（只會多算，不會少算）。"""
    if not spend_id:
        return
    try:
        supabase.table("ai_spend").update({"twd": twd}).eq("id", spend_id).execute()
    except Exception:
        log.exception("settle ai_spend %s failed", spend_id)


def _trial_allowed(scan: dict) -> bool:
    """這次可不可以用「首次免費」：開放了、不是受邀的人（他們本來就不用），而且全站名額還沒滿。"""
    return config.AI_FREE_TRIAL and not _is_tester(scan) and _free_ai_full(scan) is None


def _trial_unused(user_id: str) -> bool:
    rows = supabase.table("profiles").select("ai_trial_used_at").eq("id", user_id).execute().data
    return bool(rows) and rows[0]["ai_trial_used_at"] is None


def ai_decision(scan: dict) -> tuple[bool, str | None]:
    """這次健檢能不能跑 AI。回傳 (可以嗎, 不行的話寫在報告上的原因)。
    判斷在 worker：網站上勾了 AI 只是「申請」，網站和網址都可以被偽造。"""
    if not scan.get("use_ai"):
        return False, None
    if not _has_ai_key():
        return False, "AI 健檢還沒開放，這次只跑普通健檢"
    if not _is_tester(scan):
        if config.AI_FREE_TRIAL:
            full = _free_ai_full(scan)
            if full and _trial_unused(scan["user_id"]):
                return False, f"{full}。這次只跑普通健檢，你的免費 AI 健檢還留著"
            return False, "你的免費 AI 健檢已經用過了，這次只跑普通健檢"
        return False, "AI 健檢目前只開放給受邀的測試者，這次只跑普通健檢。想用 AI，可以用自己的金鑰在自己電腦跑開源的健檢引擎"
    if _count_scans(_days_ago(30), scan["id"], scan["user_id"], ai_only=True) >= config.AI_SCANS_PER_USER_PER_30_DAYS:
        return False, f"你最近 30 天的 AI 健檢次數已用完（{config.AI_SCANS_PER_USER_PER_30_DAYS} 次），這次只跑普通健檢"
    full = _free_ai_full(scan)
    if full:
        return False, f"{full}。這次只跑普通健檢"
    return True, None


def process_scan(scan: dict):
    scan_id = scan["id"]
    repo = supabase.table("repos").select("*, installations(*)").eq("id", scan["repo_id"]).single().execute().data
    inst = repo["installations"]
    # 再驗一次：repo、安裝、健檢三者是同一個人，而且安裝已驗證
    if not (repo["user_id"] == scan["user_id"] == inst["user_id"] and inst["status"] == "active"):
        return _fail(scan_id, "這個 repo 不屬於你，或 GitHub App 安裝還沒驗證")
    auto = scan.get("triggered_by") == "auto"
    limit = None   # 今天的免費次數用完了沒
    if not auto and _over_quota(scan["user_id"], scan_id):
        limit = f"今天的免費健檢次數用完了（每天 {config.DAILY_SCANS_PER_USER} 次），明天免費再來"
    elif _count_scans(_today(), scan_id) >= config.GLOBAL_SCANS_PER_DAY:
        limit = "今天全站的免費健檢名額已滿，明天免費再來"
    # 次數用完時不可以動用試用：不然剛付錢的人會先扣到試用，然後照樣被擋下
    credit = _claim_credit(scan_id, limit is None and _trial_allowed(scan)) if scan.get("use_ai") and _has_ai_key() else None
    paid = credit in ("paid", "recheck")   # 付費的健檢不受免費次數的限制
    if limit and not paid:
        return _fail(scan_id, limit, reason="daily_limit")
    use_ai, ai_off_note = (True, None) if credit else ai_decision(scan)
    spend_id = _reserve_spend(free=not paid) if use_ai else None
    if use_ai and not paid and not spend_id:   # 記不了帳就不跑免費的 AI；付費的照跑
        _release_credit(scan_id)
        credit, use_ai, ai_off_note = None, False, "免費的 AI 健檢暫時不能用，這次只跑普通健檢，免費的次數沒有用掉"
    if scan.get("use_ai") and not use_ai:
        # 沒跑 AI 的就不要算進 AI 名額
        supabase.table("scans").update({"use_ai": False}).eq("id", scan_id).execute()

    last = [0.0]

    def on_progress(ev: dict):
        # 進度寫太密會灌爆 Realtime；每秒最多一次，完成那一下一定寫
        if ev["progress"] < 100 and time.monotonic() - last[0] < 1.0:
            return
        last[0] = time.monotonic()
        supabase.table("scans").update({"progress": ev["progress"], "stage": ev["stage"],
                                        "current_file": ev["current_file"], "found": ev["found"]}).eq("id", scan_id).execute()

    workdir = tempfile.mkdtemp(prefix="rd-")
    try:
        on_progress({"progress": 2, "stage": "從 GitHub 下載程式（唯讀）", "current_file": None, "found": 0})
        github_app.shallow_clone(inst["github_installation_id"], repo["full_name"], workdir + "/repo")
        report = run_scan(workdir + "/repo", use_ai=use_ai, on_progress=on_progress,
                          project_name=repo["full_name"],
                          ai_off_note=ai_off_note or ("自動健檢只跑普通健檢" if auto else "這次沒有勾選 AI 健檢"))
        _settle_spend(spend_id, report["token_usage"]["total"]["cost_twd"] if spend_id else 0)
    except github_app.GitHubError as e:
        _settle_spend(spend_id, 0)   # 還沒下載到程式，AI 沒有跑
        return _fail(scan_id, str(e))
    except Exception:
        log.exception("scan %s crashed", scan_id)   # 不知道 AI 花了多少，帳上留單次上限
        return _fail(scan_id, "健檢引擎發生錯誤，我們會查原因")
    finally:
        shutil.rmtree(workdir, ignore_errors=True)   # 掃完立刻刪除程式碼（SPEC 隱私原則）

    if credit and not _ai_delivered(report) and _release_credit(scan_id):
        note = report["coverage"].setdefault("auth", {"status": "failed", "note": ""})
        note["note"] = f"{note.get('note') or ''}（AI 沒有檢查完，這次的 AI 健檢次數已經還給你）"

    try:
        _save_results(scan_id, scan["user_id"], repo["id"], report, prev_scan_id=repo.get("last_scan_id") if auto else None)
    except Exception:
        # 沒接住的話：這一筆永遠停在「掃描中」，而且整個 worker 結束、後面排隊的健檢也不跑（實際發生過：欄位還沒建）
        log.exception("scan %s save failed", scan_id)
        try:
            supabase.table("findings").delete().eq("scan_id", scan_id).execute()   # 寫到一半的不要留著
        except Exception:
            log.exception("scan %s cleanup failed", scan_id)
        _fail(scan_id, "健檢做完了，但結果存不進資料庫。我們會查原因，修好後請重新健檢")


def _new_serious(report: dict, prev_scan_id: str | None) -> int:
    """這次有幾個緊急／高風險問題是上一次沒有的（自動健檢的站內提醒用）。"""
    serious = {f["fingerprint"] for f in report["findings"] if f["severity"] in ("critical", "high")}
    if not serious or not prev_scan_id:
        return len(serious)
    rows = supabase.table("findings").select("fingerprint").eq("scan_id", prev_scan_id).execute().data or []
    return len(serious - {r["fingerprint"] for r in rows})


def _save_results(scan_id: str, user_id: str, repo_id: str, report: dict, prev_scan_id: str | None = None):
    rows = [{
        "scan_id": scan_id, "user_id": user_id, **{k: f[k] for k in (
            "category", "severity", "title", "plain_explanation", "advanced_explanation", "file_path", "line",
            "masked_snippet", "fix_prompt", "fingerprint", "source", "confidence", "rule_id")},
    } for f in report["findings"]]
    for i in range(0, len(rows), 200):
        supabase.table("findings").insert(rows[i:i + 200]).execute()
    supabase.table("scans").update({
        "status": "done", "progress": 100, "stage": "完成", "current_file": None, "found": len(rows),
        "score": report["score"], "category_scores": report["category_scores"], "summary": report["summary"],
        "coverage": report["coverage"], "token_usage": report["token_usage"], "commit_sha": report["commit_sha"],
        "meta": {"project": report["project"], "files_scanned": report["files_scanned"], "languages": report["languages"],
                 **({"new_serious": _new_serious(report, prev_scan_id)} if prev_scan_id is not None else {})},
        "finished_at": _now(),
    }).eq("id", scan_id).execute()
    supabase.table("repos").update({"last_scan_id": scan_id}).eq("id", repo_id).execute()


# ── 3. 保存期限與帳號刪除（隱私權政策的承諾，用程式保證） ──

def purge_expired():
    n = supabase.rpc("purge_expired_findings", {"retention_days": config.RETENTION_DAYS}).execute().data
    if n:
        log.info("purged %s expired findings", n)


def process_deletion_requests():
    """使用者按了「刪除我的所有資料」：刪 auth 帳號，profiles 以下全部連帶刪除。"""
    rows = supabase.table("profiles").select("id").not_.is_("delete_requested_at", "null").limit(50).execute().data
    for row in rows:
        try:
            login = (github_login_of(row["id"]) or "").lower()
            if login:   # 受邀名單用帳號記，不會跟著 auth 帳號連帶刪除，要自己刪
                supabase.table("ai_testers").delete().eq("github_login", login).execute()
            # 付款紀錄會留著對帳，但不可以再看得出是誰的專案
            supabase.table("orders").update({"used_repo": None}).eq("user_id", row["id"]).execute()
            supabase.auth.admin.delete_user(row["id"])
            log.info("deleted account %s", row["id"])
        except Exception:
            log.exception("delete account %s failed; will retry next run", row["id"])


# ── 4. 免登入秒檢（公開 repo、只跑規則掃描） ──

def _dir_mb(path: str) -> float:
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                pass
    return total / 1_000_000


def process_quick_scan(q: dict):
    qid = q["id"]
    workdir = tempfile.mkdtemp(prefix="rdq-")
    try:
        github_app.public_shallow_clone(q["full_name"], workdir + "/repo", timeout=config.QUICK_CLONE_TIMEOUT)
        if _dir_mb(workdir + "/repo") > config.QUICK_MAX_REPO_MB:
            raise github_app.GitHubError(f"這個 repo 超過 {config.QUICK_MAX_REPO_MB} MB，秒檢不支援；請登入後用 GitHub App 健檢")
        report = run_scan(workdir + "/repo", use_ai=False, project_name=q["full_name"],
                          ai_off_note="免登入秒檢只跑普通健檢；登入後可以健檢私人 repo、加上 AI 健檢")
    except github_app.GitHubError as e:
        supabase.table("quick_scans").update({"status": "failed", "error": str(e), "finished_at": _now()}).eq("id", qid).execute()
        return
    except Exception:
        log.exception("quick scan %s crashed", qid)
        supabase.table("quick_scans").update({"status": "failed", "error": "健檢引擎發生錯誤，我們會查原因",
                                              "finished_at": _now()}).eq("id", qid).execute()
        return
    finally:
        shutil.rmtree(workdir, ignore_errors=True)   # 掃完立刻刪除程式碼

    keep = ("category", "severity", "title", "plain_explanation", "advanced_explanation", "file_path", "line",
            "masked_snippet", "fix_prompt", "fingerprint", "source", "confidence", "rule_id")
    supabase.table("quick_scans").update({
        "status": "done", "score": report["score"], "category_scores": report["category_scores"],
        "summary": report["summary"], "coverage": report["coverage"],
        "meta": {"project": report["project"], "files_scanned": report["files_scanned"], "languages": report["languages"]},
        "findings": [{k: f[k] for k in keep} for f in report["findings"]],
        "finished_at": _now(),
    }).eq("id", qid).execute()


def purge_quick_scans():
    supabase.rpc("purge_quick_scans", {"retention_days": config.QUICK_RETENTION_DAYS}).execute()


def process_quick_scans() -> bool:
    did = False
    while True:
        claimed = supabase.rpc("claim_next_quick_scan").execute().data
        if not claimed:
            return did
        for q in claimed:
            process_quick_scan(q)
        did = True


def queue_auto_scans():
    """自動健檢：開了 auto_scan 的 repo，主分支有新 commit、而且 24 小時內沒自動健檢過，就排一次（只跑規則掃描）。
    不接 GitHub 的 webhook：搭 worker 本來的排程（每 3 小時），不用多一個公開端點和一把金鑰。"""
    repos = supabase.table("repos").select(
        "id, user_id, full_name, default_branch, installations(github_installation_id, status), "
        "last_scan:scans!repos_last_scan_fk(commit_sha)").eq("auto_scan", True).execute().data or []
    since = (datetime.now(timezone.utc) - timedelta(hours=config.AUTO_SCAN_EVERY_HOURS)).strftime("%Y-%m-%dT%H:%M:%SZ")  # 放進 or_ 篩選，不要有 +
    for r in repos:
        inst = r.get("installations") or {}
        if inst.get("status") != "active":
            continue
        try:   # 一個 repo 出錯（例如 GitHub 抖一下、repo 被刪）不可以連累其他 repo
            busy = supabase.table("scans").select("id", count="exact").eq("repo_id", r["id"]) \
                .or_(f"status.in.(queued,running),and(triggered_by.eq.auto,created_at.gte.{since})").execute().count or 0
            if busy:
                continue
            sha = github_app.latest_commit(inst["github_installation_id"], r["full_name"], r.get("default_branch"))
            if sha == (r.get("last_scan") or {}).get("commit_sha"):
                continue   # 沒有新的 push
            supabase.table("scans").insert({"repo_id": r["id"], "user_id": r["user_id"], "use_ai": False,
                                            "triggered_by": "auto"}).execute()
        except Exception:
            log.exception("auto scan check for repo %s failed", r["id"])


def fail_stuck_scans():
    """健檢主機中途被關掉時，那一筆會永遠停在「掃描中」，付費的次數也卡著：標成失敗，次數會退回。"""
    since = (datetime.now(timezone.utc) - timedelta(hours=config.STUCK_SCAN_HOURS)).isoformat()
    for r in supabase.table("scans").select("id").eq("status", "running").lt("started_at", since).execute().data or []:
        _fail(r["id"], "健檢主機中途停了，請重新健檢")


def tick() -> bool:
    """處理一輪。回傳這一輪有沒有做事。"""
    # 這幾件附帶的事失敗（例如 migration 還沒跑、GitHub 抖一下）不可以連累健檢本身
    for job in (fail_stuck_scans, process_deletion_requests, purge_expired, purge_quick_scans, sync_active_installations, queue_auto_scans):
        try:
            job()
        except Exception:
            log.exception("%s failed", job.__name__)
    process_installations()
    claimed = supabase.rpc("claim_next_scan").execute().data
    for scan in claimed or []:
        try:
            process_scan(scan)
        except Exception:
            # ★ claim 之後這筆已經是 running：任何沒接住的錯都要標成失敗，不然畫面會永遠卡在「掃描中」
            log.exception("scan %s crashed", scan["id"])
            try:
                _fail(scan["id"], "健檢途中出了問題，我們會查原因，請稍後重新健檢")
            except Exception:
                log.exception("scan %s could not be marked failed", scan["id"])
    try:  # migration 007 還沒跑時不可以讓一般健檢停擺
        quick = process_quick_scans()
    except Exception:
        log.exception("quick scans failed")
        quick = False
    return bool(claimed) or quick


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if supabase is None:
        raise SystemExit("沒有設定 SUPABASE_URL / SUPABASE_SECRET_KEY")
    while True:
        busy = tick()
        if args.once and not busy:
            return
        if not busy:
            time.sleep(config.POLL_SECONDS)


if __name__ == "__main__":
    main()
