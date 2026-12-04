"""規則掃描：Supabase 資料庫權限。

只看得到 migration 檔，看不到線上資料庫。報告裡要把這個限制講出來——
有人是在 Supabase 後台直接開 RLS 的，那就不是問題。
"""
from __future__ import annotations

import re

from scanner.files import Project
from scanner.findings import Finding

_COMMENT_RE = re.compile(r"--[^\n]*|/\*.*?\*/", re.S)
_IDENT = r'(?:"?[A-Za-z_][\w]*"?\.)?"?([A-Za-z_][\w]*)"?'
_CREATE_RE = re.compile(r"(?i)\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?" + _IDENT)
_CREATE_SCHEMA_RE = re.compile(r'(?i)\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?"?([A-Za-z_]\w*)"?\.')
_ENABLE_RE = re.compile(r"(?i)\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?" + _IDENT + r"\s+enable\s+row\s+level\s+security")
_DISABLE_RE = re.compile(r"(?i)\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?" + _IDENT + r"\s+disable\s+row\s+level\s+security")
_DROP_RE = re.compile(r"(?i)\bdrop\s+table\s+(?:if\s+exists\s+)?" + _IDENT)
# 用迴圈一次幫所有表開 RLS（EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', ...)）
_DYNAMIC_ENABLE_RE = re.compile(r"(?is)execute\s+format\s*\(\s*'[^']*enable\s+row\s+level\s+security")

_FRONTEND_DIRS = ("static/", "public/", "templates/", "components/", "src/components/", "src/app/", "app/", "pages/")
_FRONTEND_EXTS = {".js", ".jsx", ".ts", ".tsx", ".html", ".vue", ".svelte", ".mjs"}
_SERVICE_REF_RE = re.compile(r"(?i)service[_-]?role|SUPABASE_SERVICE|SUPABASE_SECRET")
_NEXT_PUBLIC_SECRET_RE = re.compile(r"\bNEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE_ROLE|SECRET)[A-Z0-9_]*\b")


def _is_frontend(path: str, text: str) -> bool:
    ext = path[path.rfind("."):].lower() if "." in path else ""
    if ext not in _FRONTEND_EXTS:
        return False
    if "/api/" in path or path.endswith(("route.ts", "route.js", "middleware.ts", "middleware.js")):
        return False
    if path.startswith(("app/", "src/app/", "pages/")) and ext in {".ts", ".tsx", ".js", ".jsx"}:
        return "use client" in text[:300]   # Next.js 只有 client component 會送到瀏覽器
    return path.startswith(_FRONTEND_DIRS) or "/static/" in path or "/templates/" in path or "use client" in text[:300]


def scan(proj: Project) -> list[Finding]:
    if not proj.uses_supabase():
        return []
    out: list[Finding] = []

    # ── service role key 出現在前端 ──
    for f in proj.files:
        if not f.text:
            continue
        js_or_env = f.ext in _FRONTEND_EXTS | {".cjs"} or f.name.lower().startswith(".env")
        for i, line in enumerate(f.lines if js_or_env else [], 1):
            m = _NEXT_PUBLIC_SECRET_RE.search(line)
            if m:
                out.append(Finding(
                    category="database", severity="critical",
                    title=f"{m.group(0)} 會被送到瀏覽器",
                    plain_explanation=(f"`{m.group(0)}` 開頭是 NEXT_PUBLIC_，Next.js 會把它打包進網頁。"
                                       f"任何人打開網站、按 F12 就看得到這把最高權限的鑰匙。"),
                    advanced_explanation=f"`{f.path}:{i}`：NEXT_PUBLIC_ 變數會內嵌到 client bundle。service role / secret key 只能在伺服器端使用。",
                    fix_prompt=(f"請把 `{m.group(0)}` 改成不帶 `NEXT_PUBLIC_` 的名字，並確認它只在伺服器端程式使用：\n"
                                f"1. 要改：`{f.path}` 與所有用到這個變數的地方；部署平台上的環境變數名一起改。\n"
                                f"2. 瀏覽器端改用 anon / publishable key。\n"
                                f"3. 不可以動到：資料表與 RLS 設定。\n"
                                f"4. 驗證：`npm run build` 後在 `.next/static` 裡搜尋不到這把金鑰的值。"),
                    rule_id="database.next_public_secret", file_path=f.path, line=i,
                    fingerprint_key=m.group(0),
                ))
        if _is_frontend(f.path, f.text):
            for i, line in enumerate(f.lines, 1):
                if _SERVICE_REF_RE.search(line) and not _NEXT_PUBLIC_SECRET_RE.search(line):
                    out.append(Finding(
                        category="database", severity="critical",
                        title=f"前端檔案 {f.name} 用到 service role key",
                        plain_explanation=(f"`{f.path}` 是會跑在使用者瀏覽器裡的檔案，卻提到了 service role key。"
                                           f"這把鑰匙可以略過所有資料表的鎖，放在前端等於把總鑰匙交出去。"),
                        advanced_explanation=f"`{f.path}:{i}` 在前端檔案中參照 service role。這把 key 只能存在伺服器端。",
                        fix_prompt=(f"`{f.path}` 第 {i} 行在前端用到 service role key，請改成：\n"
                                    f"1. 要改：需要高權限的操作搬到伺服器端（API route / 後端 route），前端只呼叫那支 API。\n"
                                    f"2. 前端只能用 anon / publishable key。\n"
                                    f"3. 不可以動到：資料表結構、RLS。\n"
                                    f"4. 驗證：在所有前端檔案搜尋 `service_role` 沒有結果。"),
                        rule_id="database.service_role_frontend", file_path=f.path, line=i,
                        fingerprint_key=line.strip()[:80],
                    ))
                    break

    # ── 資料表沒開 RLS ──
    sql_files = [f for f in proj.files if f.ext == ".sql" and f.text]
    if not sql_files:
        out.append(Finding(
            category="database", severity="medium",
            title="找不到資料表定義，無法確認有沒有上鎖",
            plain_explanation=("這個專案有用 Supabase，但專案裡找不到建立資料表的 SQL 檔。"
                               "所以這次沒辦法幫你確認資料表有沒有開「Row Level Security（列層級鎖）」，"
                               "請到 Supabase 後台看一下每張表旁邊有沒有顯示 RLS enabled。"),
            advanced_explanation="沒有 *.sql（migration / schema）。RLS 狀態只能從線上資料庫確認。",
            fix_prompt=("請幫我把 Supabase 的資料表結構匯出成 `migrations/` 底下的 SQL 檔，讓之後的健檢看得到：\n"
                        "1. 要改：新增 `migrations/000_schema.sql`，內容是目前所有資料表的 CREATE TABLE 與 RLS 設定（可以用 Supabase CLI 的 `supabase db dump --schema public`）。\n"
                        "2. 不可以動到：線上資料庫本身，這一步只讀不寫。\n"
                        "3. 驗證：檔案裡每張表都有對應的 `ENABLE ROW LEVEL SECURITY`；沒有的話列給我看。"),
            rule_id="database.no_schema",
        ))
        return out

    created: dict[str, str] = {}     # table -> 第一個建立它的檔案
    enabled: set[str] = set()
    disabled: dict[str, str] = {}    # table -> 最後一次明確 DISABLE 它的檔案（之後又 ENABLE 就移除）
    dynamic_files: list[str] = []
    for f in sorted(sql_files, key=lambda x: x.path):
        sql = _COMMENT_RE.sub(" ", f.text)
        for m in _CREATE_RE.finditer(sql):
            schema_m = _CREATE_SCHEMA_RE.match(sql, m.start())
            if schema_m and schema_m.group(1).lower() != "public":
                continue   # auth.*、storage.* 等不是我們的表
            created.setdefault(m.group(1).lower(), f.path)
        for m in _ENABLE_RE.finditer(sql):
            enabled.add(m.group(1).lower())
            disabled.pop(m.group(1).lower(), None)
        for m in _DISABLE_RE.finditer(sql):
            enabled.discard(m.group(1).lower())
            disabled[m.group(1).lower()] = f.path
        for m in _DROP_RE.finditer(sql):
            created.pop(m.group(1).lower(), None)
            disabled.pop(m.group(1).lower(), None)
        if _DYNAMIC_ENABLE_RE.search(sql):
            dynamic_files.append(f.path)

    # ── 程式裡明確把鎖關掉：這是寫出來的事實，不是「看不到」，維持緊急 ──
    turned_off = sorted(t for t in disabled if t in created)
    if turned_off:
        shown = "、".join(f"`{t}`" for t in turned_off[:8]) + (f" 等 {len(turned_off)} 張表" if len(turned_off) > 8 else "")
        out.append(Finding(
            category="database", severity="critical",
            title=f"{len(turned_off)} 張資料表在程式裡被關掉鎖",
            plain_explanation=(f"{shown} 在 SQL 檔裡被明確寫了 `DISABLE ROW LEVEL SECURITY`（把列層級鎖關掉）。"
                               f"只要有人拿到你的 Supabase 網址和公開金鑰（anon key，前端本來就看得到），"
                               f"就能直接讀、甚至改這些表的資料。"),
            advanced_explanation=("`" + "`、`".join(sorted({disabled[t] for t in turned_off})) + "` 裡有 "
                                  "`ALTER TABLE … DISABLE ROW LEVEL SECURITY`，之後的 SQL 檔沒有再打開。"),
            fix_prompt=("以下資料表在 migration 裡被明確關掉了 RLS：\n"
                        + "\n".join(f"- {t}" for t in turned_off) + "\n"
                        "1. 先說明：當初為什麼要關？是不是有前端直接用 anon key 讀寫這張表？列給我看，等我決定。\n"
                        "2. 決定要開的話：新增一個 migration（不要改舊的），`ALTER TABLE public.<表名> ENABLE ROW LEVEL SECURITY;`；"
                        "前端真的需要讀寫的表，另外寫 policy，不要直接鎖死。\n"
                        "3. 改資料庫之前先把完整 SQL 給我看，我確認了再執行。\n"
                        "4. 驗證：用 anon key 查詢這些表拿不到不該拿的資料；網站功能照常。"),
            rule_id="database.rls_turned_off", file_path=disabled[turned_off[0]],
            fingerprint_key="rls_off",
            extra={"tables": turned_off},
        ))

    # ── 程式裡看不到上鎖：可能真的沒鎖，也可能是在 Supabase 後台手動開的 ──
    # 健檢看不到線上資料庫。實測（2026-11-28，三個專案）：程式裡看不到鎖的 36 張表，後台實際只有 6 張沒鎖。
    # 所以是「高」不是「緊急」（不把總分壓到 59 以下），而且修復指令第一步是**先去資料庫確認**；
    # 確認有鎖的話，要做的是把現況記進程式碼，不是再鎖一次。
    missing = sorted(t for t in created if t not in enabled and t not in disabled)
    if missing and not dynamic_files:
        first_file = created[missing[0]]
        shown = "、".join(f"`{t}`" for t in missing[:8]) + (f" 等 {len(missing)} 張表" if len(missing) > 8 else "")
        names_sql = ", ".join(f"'{t}'" for t in missing)
        out.append(Finding(
            category="database", severity="high",
            title=f"{len(missing)} 張資料表在程式裡看不到上鎖",
            plain_explanation=(f"{shown} 在專案的 SQL 檔裡找不到「Row Level Security（列層級鎖）」。"
                               f"健檢只看得到程式碼、看不到你的資料庫，所以有兩種可能："
                               f"一是你在 Supabase 後台手動開過了（那資料是安全的，只是程式碼沒記下來，換一個新的資料庫時會忘記開）；"
                               f"二是真的沒開——那只要有人拿到你的 Supabase 網址和公開金鑰，就能直接讀、甚至改裡面的資料。"
                               f"修復指令的第一步會先幫你確認是哪一種。"),
            advanced_explanation=(f"在 {len(sql_files)} 個 SQL 檔中找到 {len(created)} 張 public 表，"
                                  f"其中 {len(missing)} 張沒有 `ALTER TABLE … ENABLE ROW LEVEL SECURITY`。"
                                  f"只看 SQL 檔；後台手動開的鎖看不到，請以資料庫實際狀態為準。"),
            fix_prompt=("健檢說以下資料表「在程式裡看不到上鎖」，請先確認實際狀態，再決定要做什麼：\n"
                        + "\n".join(f"- {t}" for t in missing) + "\n"
                        "1. 先確認：請我到 Supabase 的 SQL Editor（先確認右上角是正確的專案）執行下面這段，把結果貼給你：\n"
                        "   select c.relname as 資料表, c.relrowsecurity as 已上鎖\n"
                        "   from pg_class c join pg_namespace n on n.oid = c.relnamespace\n"
                        f"   where n.nspname = 'public' and c.relname in ({names_sql}) order by 1;\n"
                        "2. 已上鎖（true）的表：資料是安全的。新增一個 migration 把現況記下來"
                        "（`ALTER TABLE IF EXISTS public.<表名> ENABLE ROW LEVEL SECURITY;`，可以重跑、不會改變任何東西），"
                        "之後換新資料庫才不會忘記，健檢也不會再報。\n"
                        "3. 沒上鎖（false）的表：先確認伺服器端是用 service role key 存取（那會略過 RLS，功能不受影響）；"
                        "如果有前端直接用 anon key 讀寫某張表，先列給我看，那張表要另外寫 policy，不要直接鎖死。"
                        "改資料庫之前先把完整 SQL 給我看，我確認了再執行。\n"
                        "4. 不可以動到：既有的 migration 檔、資料本身。\n"
                        "5. 驗證：再跑一次第 1 步的查詢，每張表都是 true；網站功能照常。"),
            rule_id="database.rls_disabled", file_path=first_file,
            fingerprint_key="rls",
            extra={"tables": missing},
        ))
    return out
