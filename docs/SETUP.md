# RepoDoctor 上線設定

這份是「讓別人也能用」要做的設定。程式都寫好了，下面這些要用你的帳號操作，Claude 沒辦法代做。
照順序做，大約 40 分鐘。每一步做完會拿到一些值，記在手邊，最後一步填進部署平台。

> 有 ★ 的是會花錢的地方。

---

## 1. Supabase（資料庫＋登入）

1. 到 https://supabase.com 建一個新專案（Free 方案就夠測試期用）：
   - Project name：`repodoctor`
   - Database password：按 Generate，存進密碼管理器（網站和 worker 用不到，你自己進資料庫才用）
   - Region：**Northeast Asia (Tokyo)**（不要用 Auto）
   - GitHub (optional)：不用連
   - Enable Data API：**勾**
   - Grant API access to new tables automatically：**不要勾**（權限已經寫在 migration 裡，不靠自動開放）
2. 左邊 **SQL Editor** → 貼上 `supabase/migrations/001_init.sql` 的全部內容 → Run。
3. 左邊 **Project Settings → API Keys**，記下：
   - **Publishable key**（`sb_publishable_` 開頭）→ `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`（這把可以公開）
   - **Secret key**（`sb_secret_` 開頭，在同一頁下面的 Secret keys）→ `SUPABASE_SECRET_KEY`（**這把絕對不能外流，只給 worker**）
   - **Project URL**（專案首頁上的 `https://xxxx.supabase.co`）→ `NEXT_PUBLIC_SUPABASE_URL` 和 `SUPABASE_URL`

## 2. GitHub 登入用的 OAuth App

這是「用 GitHub 登入網站」用的，跟下一步的 GitHub App 是兩個東西（SPEC：登入與安裝分開）。

1. GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App
   - Application name：`RepoDoctor`
   - Homepage URL：你的網站網址（還沒有就先填 `https://example.com`，部署後再改）
   - Authorization callback URL：`https://<你的 Supabase 專案>.supabase.co/auth/v1/callback`
2. 建好後按 **Generate a new client secret**，記下 Client ID 和 Client secret。
3. 回到 Supabase → **Authentication → Sign In / Providers → GitHub** → 打開，貼上 Client ID 和 secret → Save。
4. Supabase → **Authentication → URL Configuration**
   - Site URL：你的網站網址
   - Redirect URLs：加一行 `https://你的網站網址/**`（後面的 `/**` 不能省：登入時網址會帶 `?next=…`，寫成固定網址會對不上，登入後就被送回 Site URL）

## 3. GitHub App（讀使用者的 repo）

1. GitHub → Settings → Developer settings → **GitHub Apps** → New GitHub App
   - GitHub App name：`RepoDoctor`（名字要全 GitHub 唯一，被用走就加字）
   - Homepage URL：你的網站網址
   - **Setup URL**：`https://你的網站網址/github/setup`，並勾 **Redirect on update**
   - **Webhook**：把 Active 取消勾選（我們不用 webhook）
   - **Repository permissions**：只開兩個
     - Contents：**Read-only**
     - Metadata：Read-only（預設就有）
   - 其他權限全部不開
   - Where can this GitHub App be installed：**Any account**
2. 建好後記下：
   - **App ID**（頁面上方）→ `GITHUB_APP_ID`
   - 網址最後那段（`github.com/apps/這一段`）→ `NEXT_PUBLIC_GITHUB_APP_SLUG`
3. 頁面最下面 **Generate a private key** → 會下載一個 `.pem` 檔 → 內容就是 `GITHUB_APP_PRIVATE_KEY`
   （**這個檔案不要放進任何 repo**）

## 4. 部署網站（Vercel）

1. https://vercel.com → Add New Project → 選 `repodoctor` 這個 repo
2. **Root Directory** 選 `web`
3. Environment Variables：

   | 名稱 | 值 |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | 步驟 1 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 步驟 1 的 publishable key |
   | `NEXT_PUBLIC_GITHUB_APP_SLUG` | 步驟 3 |
   | `NEXT_PUBLIC_AI_ENABLED` | 先填 `false`；worker 設好 Anthropic 金鑰後改 `true` |

   **不要**把 secret key、GitHub 私鑰填在這裡。
4. Deploy。拿到網址後，回去把步驟 2、3 裡的「你的網站網址」改成真的網址。

★ Vercel 免費方案只限非商業用途，開始收費時要升級（SPEC 有寫）。

## 5. 健檢主機（worker）

健檢主機負責：確認 GitHub 安裝是本人的、下載 repo、跑健檢、寫回結果。有兩種跑法，**程式一樣**：

| | 5A. GitHub Actions（**目前用這個**） | 5B. Render（之後要正式給別人用再開） |
|---|---|---|
| 費用 | 0（私人 repo 每月 2,000 分鐘免費額度內） | ★ 約 US$7／月（Background Worker 沒有免費方案） |
| 按下健檢到開始 | 約 1 分鐘（要開機） | 幾秒 |
| 適合 | 自己測、少量測試 | 給測試者用 |

### 5A. GitHub Actions（免費版，目前用這個）

1. **放 secrets**：GitHub → `repodoctor` repo → Settings → Secrets and variables → **Actions** → New repository secret，加這四個：

   | Name | 值 |
   |---|---|
   | `SUPABASE_URL` | `https://aikcewsgyetqqjbwdxbo.supabase.co` |
   | `SUPABASE_SECRET_KEY` | Supabase API Keys 頁的 secret key（`sb_secret_...`） |
   | `APP_ID` | `5881656` |
   | `APP_PRIVATE_KEY` | 用記事本打開下載的 `.pem`，整段貼上（含 BEGIN／END 那兩行） |

   （GitHub 不准 secret 名稱用 `GITHUB_` 開頭，所以叫 `APP_ID`／`APP_PRIVATE_KEY`）
2. **做一把「叫醒用」的 token**：GitHub → 頭像 → Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens** → Generate new token
   - Token name：`repodoctor-kick`
   - Expiration：1 年（到期前要換新的，不然健檢會變成要等 3 小時）
   - Repository access：**Only select repositories** → 只選 `repodoctor`
   - Permissions → Repository permissions → **Actions：Read and write**（其他全部不給）
   - Generate，複製 token（只顯示一次）
3. **把 token 放進 Supabase**：Supabase → SQL Editor，貼這一行（把 `<token>` 換成剛複製的），Run：
   ```sql
   select vault.create_secret('<token>', 'github_dispatch_token');
   ```
   （存在 Supabase 的保險箱 Vault 裡，不會出現在程式碼或網站上）
4. **加叫醒鈴**：Supabase → SQL Editor，貼上 `supabase/migrations/002_kick_worker.sql` 全部內容，Run。
   接著再貼 `supabase/migrations/003_retention_and_account_deletion.sql`，Run（報告 90 天到期刪細節、「刪除我的所有資料」連帳號一起刪，都靠這一份）。
   再貼 `supabase/migrations/004_repo_sync.sql`，Run（之後到 GitHub 加 repo，「我的專案」才會跟著更新）。
   再貼 `supabase/migrations/005_repo_sync_status.sql`，Run（「我的專案」才知道清單同步好了沒，會顯示進度並自動更新）。
   再貼 `supabase/migrations/006_badges.sql`，Run（健檢徽章：使用者自己選擇公開分數，貼在 README 上）。
   再貼 `supabase/migrations/007_quick_scans.sql`，Run（首頁的免登入秒檢：公開 repo、只跑規則掃描、全站每天 100 次、結果保存 7 天）。
   ※ 跑完某個 migration 後網站說找不到新功能（例如「產生失敗」），在 SQL Editor 跑 `notify pgrst, 'reload schema';` 讓資料庫 API 重新讀取。
5. **試跑一次**：GitHub → `repodoctor` → **Actions** → 左邊 `worker` → **Run workflow**。
   跑完是綠勾就代表連得上 Supabase 和 GitHub App。

之後有人按「開始健檢」或裝好 App，Supabase 會自動叫醒它；另外每 3 小時自動跑一次當保險。

### 5B. Render（之後要付費時照這個做）

1. https://render.com → 用 **Google** 登入（你的 Render 帳號是用 Google 註冊的）
2. New + → **Background Worker** → 選 `repodoctor` repo
3. 設定：
   - Name：`repodoctor-worker`
   - Region：**Singapore**（離 Supabase 東京機房最近）
   - Branch：`main`
   - Root Directory：`worker`
   - Runtime：Python 3
   - Build Command：`pip install -e ".[worker]"`
   - Start Command：`python runner.py`
   - Instance Type：Starter
4. Environment Variables：

   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | `https://aikcewsgyetqqjbwdxbo.supabase.co` |
   | `SUPABASE_SECRET_KEY` | Supabase 的 secret key（`sb_secret_...`） |
   | `GITHUB_APP_ID` | `5881656` |
   | `GITHUB_APP_PRIVATE_KEY_PATH` | `/etc/secrets/github-app.pem` |
   | `PYTHON_VERSION` | `3.12.7` |
   | `ANTHROPIC_API_KEY` | 要開 AI 分析才填 |

5. **Secret Files** → Add：Filename `github-app.pem`，內容貼上整個 `.pem`（含 BEGIN／END）
6. Deploy，到 Logs 確認沒有紅字
7. **關掉 5A**：GitHub → `repodoctor` → Actions → `worker` → 右上「⋯」→ **Disable workflow**
   （兩邊同時開也不會出錯，資料庫保證同一筆健檢只會被搶一次，只是浪費 Actions 分鐘數）

★ 不要改用 Render 的**免費 Web Service** 代替：免費方案一個帳號每月共 750 小時，
帳號上如果已經有一個 24 小時在線的服務就差不多用完，兩個一起跑可能連原本那個服務一起被停。

## 6. 試一次

1. 打開網站 → 用 GitHub 登入 → 按「安裝 GitHub App」→ 只勾一個 repo
2. 回到網站，等幾秒重新整理 → 會看到那個 repo
3. 按「開始健檢」→ 看掃描進度 → 看報告

卡住的話，看 GitHub → Actions → worker 最近一次的紀錄（用 Render 的話看 Render 的 Logs），把錯誤訊息貼給 Claude。

---

## 7. 開啟 AI 分析（登入與權限、重複、規範落差）

兩家分工（`worker/config.py` 的 `AI_CHECKS`）：

| 檢查 | 用哪一家 | 金鑰 |
|---|---|---|
| 登入與權限 | Anthropic Claude Sonnet（要判斷力） | `ANTHROPIC_API_KEY` |
| 重複程式、規範落差 | 先用 Groq 免費額度（openai/gpt-oss-120b）；裝不下或失敗時改用 Anthropic Claude Haiku（便宜） | `GROQ_API_KEY`、`ANTHROPIC_API_KEY` |

兩把可以只放一把：沒有金鑰的那一家負責的檢查會在報告上標「略過」並寫明缺哪一把，其他照常跑。
金鑰**只放在健檢主機那邊**（GitHub Actions secrets；改 Render 後放 Render），不會出現在網站上。

**Groq（免費，先做這個）**
1. https://console.groq.com → API Keys → Create API Key（名字 `repodoctor`），複製 `gsk_...`
2. `repodoctor` repo → Settings → Secrets and variables → Actions → New repository secret
   - Name：`GROQ_API_KEY`　Secret：剛複製的 `gsk_...`
3. 免費方案每分鐘額度很小（約 8,000 token），所以這兩項單次最多送約 12,000 字元（中文更少），超過就改用 Claude Haiku；撞到上限時程式會自己等一下再試，
   還是不行就在報告上寫「Groq 免費額度用完」，不會假裝沒問題

**Anthropic（登入與權限）**
1. https://console.anthropic.com → API Keys → Create Key（名字 `repodoctor`），複製 `sk-ant-...`
2. **先設花費上限**（防止意外燒錢）：Console → Settings → **Limits** → 設每月上限。免費的每天最多 NT$20，一個月約 US$19，再加上付費的用量；設太低的話，付費的 AI 健檢也會失敗（次數會退回）
3. 放進 GitHub secrets，Name：`ANTHROPIC_API_KEY`

**誰能用 AI（免費試用與受邀的人，AI 的錢是你出的）**
- 每個帳號免費試用一次（`worker/config.py` 的 `AI_FREE_TRIAL`）；AI 沒檢查完會自動退回
- 試用＋受邀的人，全站每天最多花 NT$20，大約一次（`FREE_AI_TWD_PER_DAY`，要調整時 `web/lib/spend.ts` 一起改；台灣時間 0 點重算），額滿改跑普通健檢；付費的不受限制
- 花費記在 `ai_spend`：先在 SQL Editor 執行 `supabase/migrations/012_ai_spend.sql`，沒有這張表時免費的 AI 一律不跑
- 看今天和這個月花多少：右上角「管理後台」（`/admin`），要先執行 `supabase/migrations/013_admin_reads_spend.sql`。真實餘額按裡面的連結到 Anthropic 看
- 想看每一天的明細：
  ```sql
  select (created_at at time zone 'Asia/Taipei')::date as day, free, count(*), sum(twd)
  from public.ai_spend group by 1, 2 order by 1 desc, 2;
  ```
- **平常用網站加人**：用管理員帳號登入 → 右上角「管理後台」（`/admin`），新增、移除都在那裡，下一次健檢就生效
- 第一次設定管理員：先跑 `supabase/migrations/010_ai_testers.sql`，再到 SQL Editor 執行（帳號換成你的，全部小寫）：
  ```sql
  insert into public.app_admins (user_id)
  select user_id from auth.identities
  where provider = 'github' and lower(identity_data ->> 'user_name') = '你的帳號'
  on conflict do nothing;
  ```
- 備用：secret `AI_ALLOWLIST` 仍然有效（兩份任一份有就能用），填可以用 AI 的 GitHub 帳號，用逗號分隔，例如 `你的帳號,朋友A`
- 不在名單上的人只有一次免費試用和自己買的次數；secret 填 `*` 才是開放給所有人
- 受邀的人也有上限：每人最近 30 天 20 次、全站 100 次（`worker/config.py`）
- 單次健檢的 AI 花費上限約 NT$20（`MAX_COST_TWD_PER_SCAN`）；大型專案會先完整讀風險高的功能，其他只看入口和權限相關的行
- 全站每天最多 150 次健檢（不分有沒有 AI），保護 GitHub Actions 分鐘數
- 想多跑幾次又不想付費：用自己的金鑰在自己電腦跑 `python -m cli`（README 有寫），我們不收集別人的金鑰

**測試與開啟**
1. **測試金鑰**：Actions → `worker` → Run workflow → 勾 **「只測試 AI 金鑰」** → Run。
   「測試 AI 金鑰」那一步會一家一行寫「金鑰可以用」或中文的失敗原因（不送任何程式碼）
2. **網站打開 AI 選項**：Vercel → `repodoctor` → Settings → Environment Variables →
   `NEXT_PUBLIC_AI_ENABLED` 改成 `true` → Deployments → Redeploy
   （想知道 AI 準不準：同一個地方改勾「只實測 AI 登入與權限檢查」，會用假專案真的跑 3 輪，約 NT$10）
3. **試一次**：「我的專案」勾「加上 AI 分析」→ 開始健檢。報告最下面會寫這次 AI 花了多少（Groq 免費額度記 0）

之後改用 Render：Render 的 Environment Variables 一樣加 `ANTHROPIC_API_KEY`、`GROQ_API_KEY`。

## 8. 單次 AI 健檢付款（綠界）

先用綠界的**測試環境**，不會真的扣款。測試環境只有管理員（第 7 節的 `app_admins`）買得到。

1. **資料表**：Supabase → 先確認左上角的專案名稱 → SQL Editor → 貼上 `supabase/migrations/011_orders.sql` 全部內容 → Run
2. **secrets**：Supabase → Edge Functions → Secrets，新增：

   | 名稱 | 值 |
   |---|---|
   | `ECPAY_ENV` | `stage`（正式收款才改成 `production`） |
   | `ECPAY_MERCHANT_ID`、`ECPAY_HASH_KEY`、`ECPAY_HASH_IV` | 測試用的在[綠界官方文件](https://developers.ecpay.com.tw/2856)「特店測試資料」（模擬銀行 3D 驗證那一組） |
   | `ECPAY_PRICE` | 售價（整數，新台幣） |
   | `SITE_URL` | 網站網址，例如 `https://repodoctor.app` |

3. **部署後端**：Supabase → Edge Functions → Deploy a new function → Via Editor → 名稱一定要是 `ecpay` →
   貼上 `supabase/functions/ecpay/index.ts` 全部內容 → Deploy →
   到這個函式的 Details，把 **Verify JWT** 關掉（綠界的通知不會帶登入憑證，函式自己會驗證簽章與登入）
4. **試買一次**：用管理員帳號開「我的專案」→ 買一次 → 用綠界文件上的測試卡號，簡訊驗證碼固定 `1234` →
   回到網站看到「付款成功」→ 勾「加上 AI 健檢」跑一次，次數會變成 0

付款沒有開通時：Supabase → Edge Functions → `ecpay` → Logs。`bad signature` 是金鑰填錯；`amount_mismatch` 是金額對不上。

**公開顯示的價格與客服信箱**（Vercel → Settings → Environment Variables，改完要重新部署）：

| 名稱 | 值 |
|---|---|
| `NEXT_PUBLIC_CONTACT_EMAIL` | 客服信箱，會公開顯示在頁尾；要跟綠界登記的一樣，用專門的信箱 |
| `NEXT_PUBLIC_AI_PRICE` | 顯示的售價；★ 要跟 `ECPAY_PRICE` 一樣，實際收費看 `ECPAY_PRICE` |
| `NEXT_PUBLIC_AI_LATER_PRICE` | 早鳥結束後的價格（選填） |
| `NEXT_PUBLIC_AI_ON_SALE` | 開賣才改成 `true`；其他情況標「即將推出」 |

**退款**（順序不要反，先讓次數不能用，再退錢）：SQL Editor 執行下面這段，訂單編號換成使用者給的；
有回傳一列才到綠界廠商後台退刷。沒有回傳就是已經用過了，先查清楚。

```sql
update public.orders set status = 'refunded'
where trade_no = 'RD換成訂單編號' and status = 'paid' and used_at is null
returning trade_no, amount, ecpay_trade_no, paid_at;
```

**正式收款前還要做**：綠界開通信用卡收款、重新部署 `ecpay`（貼上最新的 `index.ts`）、換成正式的商店代號與金鑰、
`ECPAY_ENV` 改 `production`、`NEXT_PUBLIC_AI_ON_SALE` 改 `true`、確認網站的部署方案允許商業用途、條款請懂消保法的人看過。

## 9. 換網址時要改的地方

1. Vercel → Settings → Domains 加上新網域，照它給的紀錄設定 DNS（用 Cloudflare 的話，Proxy 要關掉）
2. Supabase → Authentication → URL Configuration：Site URL 與 Redirect URLs（第 2 節）
3. GitHub App 的 Homepage URL、Setup URL（第 3 節），OAuth App 的 Homepage URL
4. Supabase → Edge Functions → Secrets 的 `SITE_URL`：付款後端只接受這一個網址，沒改的話購買按鈕會消失
5. 綠界登記的販售網址、README 與外部文章裡的連結

改完用新網址登入一次、試買一次，並確認網址列是新的。

## 這一版的限制（之後再做）

- 只支援安裝在**個人帳號**上的 GitHub App；裝在組織上的會被拒絕（要另外確認你是那個組織的成員）
- 歷史 commit 只抓最新一個（淺層 clone），所以「.env 曾經被 commit 過」這項在線上版抓不到，只有本機版抓得到
- 每人每天最多 10 次、全站每天最多 150 次健檢（`worker/config.py` 的 `DAILY_SCANS_PER_USER`、`GLOBAL_SCANS_PER_DAY`；改了要一起改 `web/lib/copy.ts` 與 `web/lib/legal.ts`，測試會核對）
- 健檢細節保存 90 天（`worker/config.py` 的 `RETENTION_DAYS`，要改的話 `web/lib/legal.ts` 和隱私權政策也要一起改）
- 隱私權政策與使用條款是草稿，不是法律意見；正式收費或擴大使用前建議請律師看過。聯絡方式用 Vercel 環境變數 `NEXT_PUBLIC_CONTACT_EMAIL` 或 `NEXT_PUBLIC_CONTACT_URL` 設定（都沒設就連到 GitHub 個人頁）
- 出事時怎麼辦：見 `docs/INCIDENT.md`
- 還沒有白話地圖、前後比較、分享卡（SPEC Phase 2）
