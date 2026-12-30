"""所有可調的數字都在這裡。模組裡不准寫死模型、價格、匯率、上限。"""

VERSION = "0.1.0"

# ── AI 檢查用哪一家、哪個模型 ──
# 2026-11-27 使用者決定：登入與權限要判斷力，用 Anthropic Sonnet；重複與規範落差用 Groq 免費額度。
# 2026-12-30 使用者決定：Groq 留著先用；內容太大裝不下、或 Groq 失敗時，才改用便宜的 Haiku（名稱加 _large 的那兩項）。
# 某一家沒有設金鑰時，那一家負責的檢查標成「略過」，不會讓整次健檢失敗。
AI_PROVIDERS = {
    "anthropic": {"env": "ANTHROPIC_API_KEY", "label": "Anthropic Claude"},
    "groq":      {"env": "GROQ_API_KEY",      "label": "Groq",
                  "url": "https://api.groq.com/openai/v1/chat/completions"},
}
AI_CHECKS = {
    "auth":        {"provider": "anthropic", "model": "claude-sonnet-5-5",   "effort": "medium", "max_tokens": 16000,
                    "max_input_chars": 130_000},
    "auth_verify": {"provider": "anthropic", "model": "claude-sonnet-5-5",   "effort": "medium", "max_tokens": 8000,
                    "max_input_chars": 90_000},
    # Groq 免費方案每分鐘只有約 8,000 token（2026-11 查 console.groq.com/docs/rate-limits），
    # 所以單次送出壓在 12,000 字元（約 4,000 token），留空間給回答。
    "duplication": {"provider": "groq", "model": "openai/gpt-oss-120b", "effort": "low", "max_tokens": 3000,
                    "max_input_chars": 12_000},
    "drift":       {"provider": "groq", "model": "openai/gpt-oss-120b", "effort": "low", "max_tokens": 3000,
                    "max_input_chars": 12_000},
    # Haiku 單次超過 10 萬 token 會貴 5 倍；中文最多約一個字一個 token，所以壓在 90,000 字元
    "duplication_large": {"provider": "anthropic", "model": "claude-haiku-5-5", "effort": "medium", "max_tokens": 16000,
                          "max_input_chars": 90_000},
    "drift_large":       {"provider": "anthropic", "model": "claude-haiku-5-5", "effort": "medium", "max_tokens": 16000,
                          "max_input_chars": 90_000},
}
GROQ_MAX_INPUT_TOKENS = 4_500   # 每分鐘 8,000 token 要扣掉回答的 3,000 和格式說明；超過就直接被拒絕（HTTP 413）
# 免費額度的服務不計費（報告上的成本照實寫 0）；改付費方案時把它從這裡拿掉
FREE_TIER_PROVIDERS = {"groq"}
GROQ_MAX_RETRIES = 3       # 撞到每分鐘上限（HTTP 429）時最多重試幾次
GROQ_MAX_WAIT_SECONDS = 65 # 每次重試最多等多久（每分鐘的額度一分鐘內會恢復）

# Sonnet 5.5 支援伺服器端拒答備援；Haiku 5.5 沒有（官方文件，2026-11）
SERVER_FALLBACK_MODELS = {"claude-sonnet-5-5"}
SERVER_FALLBACK_BETA = "server-side-fallback-2026-07-01"

# ── 價格：每百萬 token，美金（Anthropic 官方價，2026-11 查詢；上線前要再確認）──
# cache_write = 5 分鐘快取寫入（輸入價 1.25 倍）；cache_read 依模型倍率不同
PRICES_USD_PER_MTOK = {
    "claude-sonnet-5-5": {"input": 2.00, "output": 10.00, "cache_write": 2.50,  "cache_read": 0.10},
    "claude-haiku-5-5":  {"input": 0.10, "output": 0.50,  "cache_write": 0.125, "cache_read": 0.01},
    "claude-opus-5-5":   {"input": 4.00, "output": 20.00, "cache_write": 5.00,  "cache_read": 0.20},
    "claude-sonnet-5":   {"input": 2.00, "output": 10.00, "cache_write": 2.50,  "cache_read": 0.20},
    # Groq 付費方案的價格（免費方案在 FREE_TIER_PROVIDERS 裡，不計費）；改付費前到 groq.com/pricing 確認
    "openai/gpt-oss-120b": {"input": 0.15, "output": 0.60, "cache_write": 0.15, "cache_read": 0.15},
}
# Haiku 5.5 超過 10 萬 token 的請求價格加倍；單次請求上限壓在它下面
HAIKU_LONG_PROMPT_TOKENS = 100_000

USD_TO_TWD = 32.0  # 2026-11-22 使用者決定

# ── 成本上限 ──
MAX_TOKENS_PER_SCAN = 500_000       # 單次健檢所有 AI 呼叫（輸入＋輸出）合計
MAX_COST_TWD_PER_SCAN = 20.0        # 單次健檢的 AI 花費上限（每次呼叫前用預估值檢查，所以是「約」）
EST_OUTPUT_TOKENS = 3_000           # 預估花費時，每次回答算多少 token
MAX_INPUT_CHARS_PER_CALL = 150_000  # 單次請求送出的字元數（約 4–5 萬 token）


def max_input_chars(check: str) -> int:
    """單次請求最多送多少字元：檢查項目有自己的上限（Groq 免費額度）就用它，否則用全域上限。"""
    return AI_CHECKS[check].get("max_input_chars", MAX_INPUT_CHARS_PER_CALL)
MAX_CALLS_PER_CHECK = 4             # 一個檢查項目最多拆成幾次呼叫
CHARS_PER_TOKEN_ESTIMATE = 3.0      # --dry-run 的粗估（程式碼約 3–4 字元一個 token）

# ── 登入與權限檢查要送多少程式碼 ──
AUTH_MAX_BLOCK_LINES = 160          # 一段路由最多幾行（超過會標明後面沒附上；整檔型的會切成好幾段）
AUTH_LEAD_COMMENT_LINES = 25        # 函式正上方的註解最多附幾行（刻意開放的理由常寫在這裡）
AUTH_CALLEE_LINES = 60              # 路由呼叫到的函式，每個最多幾行
AUTH_MAX_CALLEES = 4                # 每段路由最多附幾個被呼叫的函式
AUTH_SHARED_CALLEE_MIN = 4          # 被幾段路由共用就改放背景（只送一次，省 token）
AUTH_MAX_CONTEXT_CHARS = 25_000     # 背景（全域保護、資料庫權限規則、共用函式）每次請求都要帶，所以要有上限
AUTH_BRIEF_COMMENT_LINES = 6        # 摘要裡，函式上方的註解最多留幾行
AUTH_BRIEF_LINES = 8                # 摘要裡，跟權限有關的行最多留幾行
AUTH_DEEP_CHARS_STEPS = (350_000, 300_000, 250_000, 200_000, 150_000, 110_000, 75_000, 50_000, 25_000)  # 不能全部讀完整時，依序試「讀完整」的總量
AUTH_VERIFY_CODE_CHARS = 60_000     # 第二次查證最多附多少程式碼
AUTH_VERIFY_RESERVE_TWD = 4.5       # 花費上限裡留給「第二次查證」和後面兩項的部分
LATER_CHECKS_RESERVE_TWD = 1.5      # 其中留給「重複」「規範落差」的部分（第二次查證不能用掉）
DUP_MAX_FINDINGS = 8                # AI 判斷的重複最多列幾個（先列嚴重的；太多使用者不知道從哪裡開始）

# ── 檔案走訪 ──
SKIP_DIRS = {
    ".git", "node_modules", "venv", ".venv", "env", "__pycache__", ".next", "dist",
    "build", ".mypy_cache", ".pytest_cache", ".ruff_cache", "site-packages", ".tox",
    "coverage", ".turbo", ".vercel", ".idea", ".vscode", "staticfiles", "vendor",
}
MAX_READ_BYTES = 2_000_000          # 超過就不讀內容（仍會列入「巨大檔案」）

# ── 專案衛生門檻 ──
LONG_FILE_LINES = 1000              # 程式檔超過這個行數：AI 之後會很難改
HUGE_FILE_BYTES = 5_000_000         # 被 commit 的單一檔案超過這個大小
CODE_EXTS = {".py", ".js", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".mjs", ".cjs"}

# ── 雲端 worker（runner.py）──
POLL_SECONDS = 3                    # 沒事做時多久問一次資料庫
DAILY_SCANS_PER_USER = 10           # 測試期每人每天的健檢次數上限（擋濫用與 AI 成本），台灣時間 0 點重算
GLOBAL_SCANS_PER_DAY = 150          # 全站每天的健檢上限（保護 GitHub Actions 分鐘數；有人開很多帳號狂刷也擋得住）
AUTO_SCAN_EVERY_HOURS = 24          # 自動健檢：同一個 repo 最多多久一次（有新 commit 才會跑）

# ── AI 分析誰能用（還沒串金流，AI 的錢是站長出的）──
# 名單有兩份，任一份有就可以用：網站管理頁的 ai_testers 表，和環境變數 AI_ALLOWLIST（GitHub 帳號，逗號分隔）。不在名單上的人只有一次免費試用和自己買的次數；設成 * ＝所有人。
# 其他人想用 AI：用自己的金鑰在自己電腦跑開源的健檢引擎（python -m cli），金鑰不經過我們。
AI_SCANS_PER_USER_PER_30_DAYS = 20  # 受邀的人也有上限，避免一個人把額度用完
AI_FREE_TRIAL = True                # 每個帳號一次免費 AI 健檢（不含複檢）；費用是站長出的，由下面的每日上限擋住
FREE_AI_TWD_PER_DAY = 60.0          # 免費的 AI 健檢（試用＋受邀）全站每天最多花多少台幣，台灣時間 0 點重算；付費的不受限制
STUCK_SCAN_HOURS = 2                # 健檢主機中途被關掉的健檢，過這麼久就標成失敗（主機一次最多跑 30 分鐘）
AI_SCANS_GLOBAL_PER_30_DAYS = 100   # 全站 AI 健檢上限：Anthropic 帳戶就算還有錢，也不會一次被用光
RETENTION_DAYS = 90                 # 健檢細節（findings）保存天數，隱私權政策寫的就是這個數字
IGNORE_FILE = ".repodoctorignore"     # 使用者標記「這是範例、不要當成真的金鑰」的檔案清單（只影響金鑰檢查）
QUICK_RETENTION_DAYS = 7            # 免登入秒檢的結果保存天數（隱私權政策寫的就是這個數字）
QUICK_MAX_REPO_MB = 200             # 秒檢只接受這麼大以內的 repo（擋有人丟超大 repo 吃掉健檢主機時間）
QUICK_CLONE_TIMEOUT = 120           # 秒檢下載最多等幾秒
