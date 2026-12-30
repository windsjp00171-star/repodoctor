# CLAUDE.md — RepoDoctor

給在這個 repo 工作的 Claude Code 看的持久規則。產品規格書（含定價）不在這個公開 repo，存在私人 repo `claude-storage/repodoctor/SPEC.md`，
全域規範（EmmArk）照常適用；本檔只寫這個專案自己的規則。

## 專案是什麼

Vibe coder 的程式健檢醫生：讀一個專案，用中文白話說出哪裡有問題，並產生可以直接貼給
Claude Code 的修復指令。**只讀不寫**——不改使用者的程式、不開 PR。

目前階段：**Phase 1（讓別人也能用）**。網站已部署：https://repodoctor.app （Vercel）；Supabase 專案 `aikcewsgyetqqjbwdxbo`（東京）；GitHub App `repodoctortw`。上線步驟見 [`docs/SETUP.md`](docs/SETUP.md)。

| 部分 | 在哪裡 | 做什麼 |
|---|---|---|
| 健檢引擎 | `worker/scanner/`、`worker/cli.py` | 給一個資料夾，吐一份報告 |
| 雲端 worker | `worker/runner.py`、`worker/github_app.py` | 從 Supabase 拿待辦 → 驗證 GitHub 安裝 → 唯讀淺層 clone → 健檢 → 寫回 → 刪掉程式碼。目前用 GitHub Actions 免費跑（`.github/workflows/worker.yml`，由 `supabase/migrations/002` 的 trigger 叫醒）；之後可改 Render 常駐，見 SETUP 5B |
| 網站 | `web/`（Next.js） | GitHub 登入、安裝 App、選 repo、Realtime 看進度、報告 |
| 付款後端 | `supabase/functions/ecpay/` | 綠界：建立訂單、驗證付款通知。Supabase Edge Function，不用任何套件 |
| 資料庫 | `supabase/migrations/` | SPEC 五張表，全部開 RLS |

### 信任邊界（改這幾個地方要特別小心）
- **授權判斷在 worker，不在網站。** 網站只能寫 `installations.github_installation_id`（一律 pending）與
  `scans.repo_id / use_ai`；「這個 GitHub 安裝是不是這個人的」由 worker 向 GitHub 確認後才標 active。
  網址參數和前端都可以被偽造，worker 是唯一可信的一方。
- 使用者的 GitHub 帳號一律從 `auth.identities` 讀，不讀 `user_metadata`（使用者自己改得到）。
- GitHub token 只放在 git 的 http header，不放進 clone 網址（不會寫進 `.git/config` 或錯誤訊息）。
- **只有綠界伺服器的通知（簽章、商店代號、金額都對）能開通訂單**；瀏覽器跳回來的結果一律不相信。綠界金鑰與售價只放 Supabase secrets。
- AI 健檢的次數由 worker 扣（`claim_ai_credit`）、失敗就退（`release_ai_credit`）；網站上的剩餘次數只是顯示。
- 免費的 AI 健檢（試用＋受邀）有全站每日花費上限，帳記在 `ai_spend`：開始前先記單次上限、做完改成實際花費，記不了或讀不到就不跑免費的。不可以改成加總 `scans`（刪帳號就會少算）。
- 欄位層級權限寫在 migration 裡；`supabase/tests/run.sh` 用一般 Postgres 驗 RLS，改 migration 要跑。
- 沒登入的人只能透過 security definer 函式碰資料：`badge_status`（只回分數）、`request_quick_scan`／`quick_scan_status`（免登入秒檢）。新增這類函式要寫 RLS 測試證明它不會多給。

```bash
cd web && npm install && npm run build     # 環境變數見 web/.env.example
cd web && npm test                         # 「能不能上線」與兩次健檢比對的規則
cd supabase && PGHOST=/tmp PGPORT=55432 PGUSER=postgres bash tests/run.sh   # RLS 測試（要一個本機 Postgres）
cd worker && python runner.py --once        # 處理完目前的待辦就結束；環境變數見 worker/.env.example
```

```bash
cd worker
pip install -e ".[dev]"
python -m cli <資料夾> -o report.json      # 規則掃描 + AI 分析
python -m cli <資料夾> --no-ai             # 只跑規則掃描，不花錢
python -m cli <資料夾> --dry-run           # 列出會送什麼給 AI（已遮罩）與預估 token，不呼叫 API
pytest
```

## 規則（SPEC「專案 CLAUDE.md 規則」）

適用範圍標在後面。標「Phase 1」的現在還沒有對應的程式碼，寫進來是為了之後不用再找。

- **worker：只在 `worker/db.py` 建立 Supabase client，其他地方一律 `from db import supabase`**（現在適用）
- **service role key 只能出現在 worker 與付款後端（`supabase/functions/ecpay`），絕不能出現在前端任何檔案**（現在適用：這兩處以外不准出現）
- 前端只在 `lib/supabase/client.ts` 與 `lib/supabase/server.ts` 建立 Supabase client（Phase 1）
- 登入保護只在 `middleware.ts` 統一處理，頁面裡不各自寫登入檢查（Phase 1）
- 顏色、圓角、間距只用設計 token，元件裡不出現寫死的色碼（Phase 1）
- 動畫參數集中在 `lib/motion.ts`（Phase 1）
- 所有介面文字使用繁體中文，集中放在文案檔（Phase 1；worker 的報告文字也是繁中）

★ 這份 CLAUDE.md 本身也是健檢「規範落差」的第一個測試對象。改規則時記得程式要跟上。

## Phase 0 自己的規則

### 金鑰
- **金鑰完整值不可以寫進報告、log、測試輸出，也不可以送給 AI API（Anthropic、Groq）。**
  報告只留「前 4 碼 + 檔案 + 行號」。
- 遮罩只有一份實作：`scanner/masking.py`。不要在別的地方自己寫一份。
- 報告和送 API 用**兩套標準**，刻意不同：
  - 報告只報「確定是金鑰」的（已知格式、或變數名像金鑰而且值像金鑰）—— 假警報少，報告才可信
  - 送 API 前多遮一層：再加上高熵長字串，一律換成 `[已遮罩#N]`，連前 4 碼都不留 —— 寧可多遮
- `.env` 這類檔案的內容**完全不送** API。
- 送出前 `ai/client.py` 會再掃一次：送出的文字裡還找得到原本的金鑰就**中止**，不是警告。

### 呼叫 AI API（Anthropic、Groq）
- 只有 `scanner/ai/client.py` 可以呼叫 API（兩家都是）。其他模組把片段交給它；每個檢查用哪一家寫在 `config.AI_CHECKS` 的 `provider`。
- 只送規則掃描挑出的片段，**不送整個 repo**。
- 模型、effort、價格、匯率、單次 token 上限都在 `config.py`，模組裡不准寫死。
- 每次呼叫都要把 `usage` 記進報告的 `token_usage`（依檢查項目、模型分開），並換算美金與台幣。
- 超過單次 token 上限就中止剩下的 AI 檢查，在報告裡寫明，**不可以默默跳過**。
- AI 檢查失敗（網路、拒答、格式錯）要在報告裡記成「這一項沒有檢查完」，
  **不可以當成「沒有發現問題」** —— 那兩件事對使用者的意思相反。

### 報告
- 欄位對齊 SPEC 的 `scans` / `findings` 表，Phase 1 可以直接寫進資料庫。
- 規則類問題的白話說明與修復指令用**固定中文模板**（`scanner/rules/` 裡），不花 AI 的錢。
- `fingerprint` 不可以包含行號（改一行無關的程式，同一個問題的 fingerprint 不能變）。
- 新增一條規則（新的 `rule_id`）時，要在 `web/lib/copy.ts` 的 `learn.rules` 補上它的名詞、風險、成因（報告的「白話小教室」）；`worker/tests/test_learn_copy.py` 在守。

### 調整規則：不要過擬合
拿真實專案對答案是為了找出**一類**錯誤，不是讓那幾個專案拿高分。
- 修誤報要修「一類寫法」（例如 Supabase 官方的 Next.js 寫法），不可以為某個 repo 的檔名、路徑、變數名開特例
- 使用者自己的專案（目前 16 個，同一個作者、多半是 Flask＋Supabase）只能當**開發集**；
  對外講準確率之前，要拿**別人寫的**公開專案（不同框架、不同作者）重跑一次，數字以那一份為準
- 白名單（`_PUBLIC_VALUES`、`_ALLOWED_CLIENT_FILES`）只收**官方文件寫明**是公開值或標準寫法的項目，註解寫出處；
  不可以因為「某個專案報了」就加進去
- 個別專案的例外交給使用者自己標（`.repodoctorignore`），不寫進規則
- 每修一條誤報，要同時確認真的問題還抓得到（例如直接 `createClient` 散在兩個檔案照樣要報）

### 測試
- 守衛測試要「把它守的東西改壞一次會紅」才算數。
- 掃原始碼的斷言先去掉註解與 docstring，不然會被自己的說明文字騙過。
- 測試用的假金鑰要組字串產生（`"sk-ant-" + "x" * 40`），不要整串寫在原始碼裡 —— 不然本工具掃自己會報警，GitHub 也會報警。

## 開發流程

- **這是公開 repo（AGPL-3.0）**：不要 commit 金鑰、使用者資料、商業計畫或真實的健檢報告；示範一律用假資料
- 每次 commit 前更新 `CHANGELOG.md`（Rule 16）
- 工作階段結束輸出 Session Snapshot（Rule 13）
- 測試通過就直接合併，不用再問（Rule 19）——「測試通過」以 PR 上的 `ci` 三個檢查全綠為準
