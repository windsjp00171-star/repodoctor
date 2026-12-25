// 所有介面文字集中在這裡（SPEC：繁體中文、集中放在文案檔，方便之後改寫）。

export const copy = {
  brand: "RepoDoctor",
  tagline: "你的程式健檢醫生",
  intro: "選一個專案，按「開始健檢」。幾秒鐘後，你會知道哪裡有危險、先修哪個，以及可以直接貼給 Claude Code 的修復指令。",
  landing: {
    headline: "AI 寫得很快，也可能順手把你的金鑰公開了",
    sub: "貼上 GitHub 網址，30 秒用中文白話告訴你哪裡有危險：金鑰外洩、資料表沒上鎖、頁面沒登入也能進。每個問題附一段可以直接貼給 Claude Code 的修復指令。",
    quickLabel: "貼上公開 repo 的網址（不用登入）",
    private: "私人專案？用 GitHub 登入健檢",
    preview: { tag: "範例報告・虛構專案", full: "看完整報告 →", scoreLabel: "健康分數" },
    dashboard: "到我的專案",
    securityLink: "我們怎麼保護你的程式碼 →",
    demo: "先看範例報告（不用登入）",
    trust: ["唯讀權限", "程式碼用完即刪", "金鑰只留前 4 碼", "開源可查證"],
    coverageTitle: "檢查什麼、支援什麼",
    coverage: [
      {
        title: "規則掃描（免費，不送 AI）",
        items: [
          "金鑰外洩：OpenAI、Anthropic、Groq、Google、GitHub、AWS、Stripe、Slack、Supabase secret key、私鑰，以及變數名像金鑰的值",
          ".env 被 commit 進 git、.gitignore 沒擋 .env",
          "Supabase：資料表沒開 RLS、service role key 出現在前端",
          "資料庫連線散落在多個檔案、登入檢查寫了好幾份",
          "專案衛生：沒有 README、超長檔案、巨大檔案、備份檔",
        ],
      },
      {
        title: "AI 分析（你勾選才會跑）",
        items: [
          "登入與權限：哪些頁面或 API 沒登入也能進",
          "重複程式：同一件事寫了好幾份",
          "規範落差：CLAUDE.md / AGENTS.md 寫的規則，程式有沒有照做",
        ],
      },
      {
        title: "支援的技術",
        items: [
          "語言：Python、JavaScript、TypeScript（含 .jsx / .tsx / .vue / .svelte），SQL migration",
          "框架：Next.js（App Router、pages/api、middleware）、Flask、Django、Express、Vercel serverless",
          "資料庫：Supabase（其他資料庫目前只檢查金鑰和連線散落）",
          "只支援 GitHub 上的 repo，個人帳號；組織帳號之後支援",
        ],
      },
    ],
    privacyTitle: "你的程式碼怎麼處理",
    privacy: [
      "只要唯讀權限，而且只看你勾選的 repo。我們不能改你的程式，也不會開 PR。",
      "健檢時把程式下載到暫存資料夾，掃完立刻刪除，不保存你的程式碼。",
      "找到的金鑰只記前 4 碼和位置，完整的值不存、也不送給 AI。",
    ],
  },
  improve: {
    landingTitle: "不只是健檢：我們陪你把程式越改越好",
    landingSteps: [
      { title: "找出問題，排好先後", body: "最危險的排最前面。看不懂程式也沒關係，每個問題都用白話說明。" },
      { title: "一鍵複製，交給 AI 修", body: "每個問題附一段寫好的指令：要改哪裡、不能動什麼、怎麼驗證。貼給 Claude Code 就能修。" },
      { title: "重新健檢，看見進步", body: "修完再健檢一次，告訴你分數升了多少、哪幾個真的修好了。" },
      { title: "寫進規則，以後不再犯", body: "把對應的規則加進 CLAUDE.md，AI 下次寫程式就會照著做，同樣的問題不會再出現。" },
    ],
    progressTitle: "上次以來的進步",
    progressNone: "修完之後按右上角「重新健檢」，這裡會告訴你修好了哪幾個、分數升了多少。",
    progressQuick: "免登入秒檢不會保存上一次的結果。登入後健檢，每次重新健檢都會告訴你修好了哪幾個、分數升了多少。",
    nextQuick: "想確認修好了沒？登入後健檢，之後每次重新健檢都會跟上一次比較。",
    fixed: "修好了",
    added: "新出現",
    remaining: "還沒修",
    nextTitle: "接下來怎麼做",
    nextCritical: (n: number) => `先處理 ${n} 個緊急問題：按下面的「複製全部緊急問題的指令」，貼給 Claude Code，一個一個修。`,
    nextHigh: (n: number) => `沒有緊急問題了，接著處理 ${n} 個「高」等級的問題。`,
    nextRest: "剩下的都是中、低等級，可以慢慢改；先挑你最常改的檔案下手。",
    nextClean: "這次沒有發現問題。之後每次大改完都可以再健檢一次。",
    nextRescan: "修完一批就按「重新健檢」，確認真的修好、也沒有改出新問題。",
    directionTitle: "改善方向：你最該加強的地方",
    directionSub: "把下面的規則加進專案的 CLAUDE.md（沒有就新建一個），AI 以後寫程式會照著做，同樣的問題不會再出現。",
    copyRules: "複製這些規則",
    rulesHeader: "## RepoDoctor 建議的規則",
    directions: {
      secrets: {
        why: "金鑰一旦進了 git，就算刪掉，舊紀錄裡還找得到。",
        goal: "所有金鑰放在環境變數（.env），程式只用名字去讀；.env 永遠不進 git。",
        rule: "- 金鑰、token、密碼一律從環境變數讀取，不准寫死在程式、設定檔、測試或註解裡；新增金鑰時同步在 .env.example 加上變數名（不放值）。",
      },
      database: {
        why: "沒上鎖的資料表，只要知道網址和公開金鑰，任何人都能讀寫。",
        goal: "每張資料表都開 Row Level Security；最高權限的金鑰只放在伺服器端。",
        rule: "- 新增 Supabase 資料表時，同一個 migration 裡一定要 ENABLE ROW LEVEL SECURITY；service role／secret key 只能出現在伺服器端程式。",
      },
      auth: {
        why: "登入檢查散在各頁面，新頁面很容易忘記加。",
        goal: "登入和權限檢查集中在一個地方（middleware 或 decorator），每個新頁面都套同一個。",
        rule: "- 登入與權限檢查只用專案統一的 decorator／middleware，不准在頁面裡各自手寫；新增路由時先說明它需不需要登入。",
      },
      duplication: {
        why: "同一件事寫了好幾份，改了一份會忘了另外幾份。",
        goal: "同一件事只寫一份，其他地方 import；資料庫連線只在一個檔案建立。",
        rule: "- 資料庫 client 只在一個檔案建立，其他地方一律 import；新增功能前先搜尋專案裡有沒有現成的寫法，有就沿用。",
      },
      drift: {
        why: "規範寫的和程式實際做的不一樣，AI 會不知道該照哪個。",
        goal: "讓 CLAUDE.md 和程式保持一致；規則改了，程式要跟上。",
        rule: "- 修改程式前先讀 CLAUDE.md；發現規則和現況不一致時先停下來告訴我，不要自己挑一種。",
      },
      hygiene: {
        why: "檔案太長、說明不全，AI 每次都要讀一大堆，越改越容易出錯。",
        goal: "保持 README、.gitignore 完整；單一檔案不要太長。",
        rule: "- 單一檔案超過 800 行時，先提出拆分方案等我確認；新增環境變數時同步更新 README 與 .env.example。",
      },
    } as Record<string, { why: string; goal: string; rule: string }>,
  },
  login: {
    title: "登入 RepoDoctor",
    sub: "用 GitHub 帳號登入。登入只會讀你的帳號名稱、頭像和 email，碰不到任何 repo。",
    button: "用 GitHub 登入",
    error: "登入沒有成功，請再試一次。",
    agreeBefore: "登入即表示你同意",
    agreeAnd: "和",
  },
  dashboard: {
    title: "我的專案",
    logout: "登出",
    installTitle: "最後一步：選一個要健檢的專案",
    installSub: "按下按鈕會到 GitHub 的頁面。照著做，大約 30 秒：",
    installSteps: [
      { title: "選「Only select repositories」", body: "只讓我們看你選的專案，其他的我們完全看不到。" },
      { title: "在下拉選單選一個專案", body: "之後想加、想移除都可以再改。" },
      { title: "按綠色的「Install」", body: "畫面上寫的「Read access to code」就是唯讀：我們只能看、不能改。" },
    ],
    install: "前往 GitHub 選專案",
    installSecurity: "為什麼這樣是安全的？",
    manage: "新增或調整可以健檢的 repo",
    pending: "正在跟 GitHub 確認……這一頁會自己更新，通常一兩分鐘。",
    syncing: "正在從 GitHub 更新可以健檢的 repo……這一頁會自己更新，通常一兩分鐘（健檢主機需要一點時間啟動）。",
    rejected: "這個安裝沒有通過確認：",
    noRepos: "還沒有可以健檢的 repo。安裝 App 時記得勾選 repo。",
    queued: "排隊中",
    running: "健檢中",
    failed: "上次失敗",
    security: "隱私與安全",
    deleteTitle: "刪除我的所有資料",
    deleteBody: "會刪掉你在 RepoDoctor 的帳號（含 email）、所有健檢紀錄、找到的問題和專案清單，幾分鐘內完成，無法復原。",
    deleteConfirm: "確定刪除",
    deleteCancel: "取消",
    deleted: "已經收到刪除要求，你的帳號和所有資料會在幾分鐘內刪除，你也已經登出。最後一步：到 GitHub 移除 RepoDoctor App，我們就連讀都讀不到了。",
    uninstall: "到 GitHub 移除 App →",
  },
  security: {
    title: "隱私與安全",
    lede: "你把程式碼交給我們健檢，我們用下面這些方式保護它。每一條都是程式實際的做法，不是口號。",
    sections: [
      {
        title: "我們拿到的權限：只能讀，不能改",
        items: [
          "GitHub App 只申請兩個權限：讀程式碼（Contents: Read-only）和讀基本資料（Metadata: Read-only）。GitHub 會在安裝頁上列給你看。",
          "我們沒辦法修改你的程式、沒辦法開 PR、沒辦法刪除任何東西——不是「不會」，是 GitHub 不給這個權限。",
          "只看得到你安裝時勾選的專案，其他專案我們完全看不到。",
          "「用 GitHub 登入」只讀你的帳號名稱、頭像和 email，碰不到任何 repo。",
        ],
      },
      {
        title: "你的程式碼：用完就刪",
        items: [
          "健檢時，程式碼被下載到一台臨時的機器，只下載最新的版本。",
          "健檢一結束，程式碼立刻刪除；目前那台臨時機器本身也會在健檢後被銷毀。",
          "我們的資料庫裡沒有你的程式碼。",
          "下載用的 GitHub 通行證效期只有 1 小時，而且只在下載那一刻使用。",
        ],
      },
      {
        title: "我們存了什麼",
        items: [
          "健檢報告：分數、找到的問題、說明和修復指令。",
          "每個問題的檔案名稱、行號，以及那一行的程式碼片段。片段裡如果有金鑰，只留前 4 碼，其餘遮掉。",
          "你的 GitHub 帳號名稱和你勾選的專案名稱。",
          "每個人只看得到自己的資料，資料庫每張表都有上鎖（Row Level Security），連別的使用者用技術手段也讀不到。",
        ],
      },
      {
        title: "資料流向：哪些只在健檢主機上跑、哪些會送給 AI",
        items: [
          "規則掃描（金鑰、資料表權限、專案衛生、連線散落）全部在我們的臨時健檢主機上跑，程式碼不會送去任何第三方。沒勾 AI 分析，就只有這一段。",
          "勾了 AI 分析，才會把挑出來的片段送出去：路由與登入檢查的開頭幾行送 Anthropic Claude API（判斷登入與權限）；疑似重複的函式、CLAUDE.md 規範內容送 Groq（判斷重複與規範落差）。不送整個專案。",
          "送出前，所有疑似金鑰的字串都會被遮掉，連前 4 碼都不留；送出前還會再檢查一次，發現漏網的就整個中止。",
          "放金鑰的檔案（例如 .env）完全不送。",
          "想完全在自己電腦上跑也可以：健檢引擎是開源的，下載後執行 python -m cli 你的資料夾 --no-ai，什麼都不會送出去。",
          "想用 AI 分析但不在受邀名單：在自己電腦設定你自己的 ANTHROPIC_API_KEY／GROQ_API_KEY 再執行 python -m cli 你的資料夾，金鑰和程式碼都不經過我們。我們不收集任何人的 API 金鑰。",
        ],
      },
      {
        title: "可以只授權一個 repo",
        items: [
          "安裝 GitHub App 時選「Only select repositories」，只勾你想健檢的那一個；其他 repo 我們完全看不到。",
          "之後隨時可以在「我的專案」按「新增或調整可以健檢的 repo」加減。",
        ],
      },
      {
        title: "你隨時可以收回",
        items: [
          "到 GitHub 移除 RepoDoctor App，我們立刻失去讀取權限。",
          "在「我的專案」頁最下面按「刪除我的所有資料」，你的帳號（含 email）和所有健檢紀錄會在幾分鐘內全部刪除。",
        ],
      },
    ],
    verifyTitle: "不用相信我們，可以自己查證",
    verifyLede: "RepoDoctor 是開源的。下面每一條承諾，都連到負責做這件事的程式碼或測試；懂程式的人可以直接檢查，不懂的人也可以請懂的朋友看。",
    verify: [
      { promise: "健檢完立刻刪除程式碼（不管成功或失敗）", path: "worker/runner.py" },
      { promise: "下載時 GitHub 通行證放在請求標頭，不寫進網址或硬碟；秒檢完全不帶權限", path: "worker/github_app.py" },
      { promise: "報告裡的金鑰只留前 4 碼；送 AI 前全部遮掉", path: "worker/scanner/masking.py" },
      { promise: "送給 AI 前再檢查一次，漏網的金鑰會讓整次送出中止", path: "worker/scanner/ai/client.py" },
      { promise: "AI 寫出含危險指令的修復指令（可能被程式碼裡的文字誘導）整筆丟掉", path: "worker/scanner/ai/common.py" },
      { promise: "每個人只看得到自己的資料（資料庫權限與測試）", path: "supabase/tests/rls_test.sql" },
      { promise: "問題細節 90 天自動刪除；刪帳號會連 email 一起刪", path: "supabase/migrations/003_retention_and_account_deletion.sql" },
    ] as { promise: string; path: string }[],
    retentionTitle: "什麼資料、留多久",
    retention: [
      ["你的程式碼", "不保存：健檢一結束就刪除"],
      ["問題細節（檔名、程式片段、修復指令）", "90 天後自動刪除"],
      ["分數與健檢紀錄", "保存到你刪除帳號為止"],
      ["免登入秒檢的結果", "7 天後自動刪除，不記錄是誰申請的"],
      ["GitHub 帳號名稱、email", "保存到你刪除帳號為止"],
      ["送給 AI 的片段", "只在你勾選 AI 分析時送出，依 Anthropic、Groq 的 API 條款處理"],
    ] as [string, string][],
    incidentsTitle: "資安事件紀錄",
    incidents: "目前沒有發生過資安事件。如果發生，我們會依個資法通知受影響的使用者，並公告在這裡。",
    reviewTitle: "最近一次自我檢查",
    review: "2026 年 11 月 28 日：用攻擊者的角度檢查整個系統，修正 4 項（登入導向網址、網頁安全標頭、AI 修復指令被誘導、套件漏洞）。",
    reportTitle: "發現漏洞？",
    report: "請私下回報，不要公開貼出來，我們會盡快處理。",
    reportLink: "回報方式（SECURITY.md）",
    source: "看原始碼",
    limitsTitle: "我們做不到的事，也先說清楚",
    limits: [
      "健檢報告會提到你程式裡的問題（例如哪個檔案有金鑰），這些報告存在我們的資料庫，只有你看得到；問題細節保存 90 天後自動刪除，只留分數。",
      "我們使用的服務：Supabase（資料庫，東京）、Vercel（網站）、GitHub Actions（健檢主機）；開啟 AI 分析時另外使用 Anthropic Claude API 與 Groq。",
      "這是測試中的服務，如果你的專案有非常敏感的內容，建議先用一個不重要的專案試試看。",
    ],
    back: "← 回首頁",
  },
  // 每個問題底下的「白話小教室」：不只說錯在哪，也講這個詞是什麼、會出什麼事、為什麼會發生。
  // 目的是減少「認知債務」—— 程式是 AI 寫的、自己卻不知道它在做什麼。
  // shortcut: findings 表沒有存 rule_id，所以風險照「類別」寫、名詞照文字比對；要逐條規則講再加欄位。
  learn: {
    heading: "白話小教室",
    lead: "修之前先看懂它：知道為什麼危險，下次就不會再犯。",
    terms: "名詞解釋",
    risk: "放著不修，可能會發生什麼事",
    cause: "為什麼會發生",
    categories: {
      secrets: {
        risk: "別人拿你的金鑰，用你的名義呼叫 AI 或雲端服務，帳單算你的；也可能讀走、改掉或刪光你的資料。GitHub 上有機器人一直在掃公開的專案，金鑰推上去之後，幾分鐘內就可能被撿走。",
        cause: "為了先讓程式跑起來，把金鑰直接寫進程式；或一個 git add . 把 .env 一起收進去。AI 產生的範例程式也常把金鑰寫死在裡面。刪掉檔案不夠，git 的舊版本裡還找得到。",
      },
      database: {
        risk: "拿到你網站的人，可以不經過你的畫面，直接查你的資料庫：看到其他使用者的姓名、email、訂單，甚至改掉或刪光。畫面上一切正常，所以通常要等出事才發現。",
        cause: "前端用的那把 anon key 本來就是公開的，資料安不安全全靠 RLS 把關。用 SQL 建資料表時 RLS 預設是關的；開了卻沒寫規則，或把萬能的 service role key 放到前端，鎖就等於沒用。",
      },
      auth: {
        risk: "沒登入、或不是管理員的人，直接打網址或呼叫 API，就能進後台、看到或修改別人的資料。",
        cause: "只是在畫面上把按鈕藏起來，伺服器那邊卻沒有檢查；或新增頁面時忘了套上登入檢查。藏起按鈕不等於上鎖。",
      },
      duplication: {
        risk: "同一件事有好幾份寫法：修好了一份，另一份還是壞的。登入檢查有好幾份時，最鬆的那一份就是整個系統的破口。這就是技術債務，越晚處理越貴。",
        cause: "每次請 AI 加功能，它不一定知道專案裡已經有現成的寫法，就再寫一份新的。",
      },
      drift: {
        risk: "你在 CLAUDE.md 定的規則（例如「金鑰不可以放前端」），程式其實沒照做。你以為有保護，其實沒有。",
        cause: "規則是後來才加的，舊程式沒跟著改；或 AI 這一次沒讀到那條規則。",
      },
      hygiene: {
        risk: "不會馬上出事，但之後會越來越難改：過幾個月你自己或接手的人看不懂，AI 改錯檔案，或哪天不小心把金鑰推上去。",
        cause: "專案長得很快，整理的事總是排在後面。這也是技術債務：現在省下的時間，之後要連本帶利還。",
      },
    } as Record<string, { risk: string; cause: string }>,
    // match：說明文字裡出現其中一個（不分大小寫）就解釋這個詞
    glossary: [
      { key: "key", term: "金鑰（API key / secret）", match: ["金鑰", "api key", "secret", "token"],
        meaning: "服務用來認出「這是你」的一串密碼，就像信用卡號加密碼。誰拿到，誰就能用你的身分做事、花你的錢。" },
      { key: "env", term: ".env", match: [".env"],
        meaning: "專門放金鑰的設定檔。只能留在你的電腦或部署平台的設定裡，不能進 git。" },
      { key: "gitignore", term: ".gitignore", match: [".gitignore"],
        meaning: "告訴 git「這些檔案不要收進來」的清單。.env、暫存檔、套件資料夾都應該寫在裡面。" },
      { key: "history", term: "git 歷史（commit）", match: ["commit", "歷史", "git log"],
        meaning: "git 會記下專案的每一個版本。檔案現在刪掉了，舊版本裡還在，公開專案的話任何人都翻得到。" },
      { key: "rls", term: "RLS（Row Level Security，列層級安全）", match: ["rls", "row level security", "列層級"],
        meaning: "資料表的門鎖：規定每個人只能看、只能改屬於自己的那幾筆資料。沒開的話，等於門沒鎖。" },
      { key: "service_role", term: "service role key", match: ["service role", "service_role"],
        meaning: "Supabase 的萬能鑰匙，會直接跳過 RLS，什麼資料都看得到、改得到。只能放在伺服器上。" },
      { key: "next_public", term: "NEXT_PUBLIC_", match: ["next_public_"],
        meaning: "Next.js 的規則：名字開頭是 NEXT_PUBLIC_ 的變數會被打包進網頁，任何訪客都看得到。" },
      { key: "frontend", term: "前端", match: ["前端", "瀏覽器", "client bundle"],
        meaning: "跑在使用者手機或電腦上的程式碼。任何人都能打開瀏覽器的開發者工具看到全部內容，所以不能放秘密。" },
      { key: "migration", term: "migration（SQL 檔）", match: ["migration", "sql"],
        meaning: "建立、修改資料表的指令檔，記錄你的資料庫長什麼樣、權限怎麼設。" },
      { key: "db_client", term: "Supabase client", match: ["supabase client", "db client", "資料庫連線", "建立 client", "createclient"],
        meaning: "程式用來連線資料庫的那個物件。整個專案只該建立一次，其他地方都共用它。" },
      { key: "guard", term: "登入檢查（middleware / decorator）", match: ["登入", "middleware", "decorator", "權限"],
        meaning: "進門前先問「你是誰、能不能進」的那段程式。要放在伺服器上，而且整個專案只寫一份。" },
      { key: "claude_md", term: "CLAUDE.md / AGENTS.md", match: ["claude.md", "agents.md"],
        meaning: "寫給 AI 看的專案規則。AI 每次開工會先讀它，所以規則寫在這裡，比每次在對話裡交代更可靠。" },
      { key: "readme", term: "README", match: ["readme"],
        meaning: "專案的說明書：這個專案在做什麼、怎麼啟動。三個月後的你也需要它。" },
          { key: "anon_key", term: "anon key（公開金鑰）", match: ["anon key", "公開金鑰", "publishable"],
        meaning: "Supabase 給前端用的那把鑰匙，本來就會被看到。它只能做 RLS 允許的事，所以安不安全要看 RLS。" },
      { key: "large_file", term: "大型檔案", match: ["mb"],
        meaning: "影片、壓縮檔、資料庫備份這類動輒幾十 MB 的檔案。git 會把每一個版本都留著，放進去就很難再拿出來。" },
    ] as { key: string; term: string; match: string[]; meaning: string }[],
    // 每一條規則自己的說明（rule_id 由 worker 寫進 findings）。舊資料沒有 rule_id，就退回上面照類別的說明。
    // terms 寫 glossary 的 key，照這個順序列出來。
    rules: {
      "secrets.in_file": { terms: ["key", "env", "history"],
        risk: "看得到這份程式的人（公開專案就是全世界）可以拿這把金鑰，用你的身分呼叫服務。AI 服務的金鑰常被拿去大量呼叫，一個晚上就能刷出幾萬元的帳單。",
        cause: "為了先讓程式跑起來，把金鑰直接貼進程式碼；AI 產生的範例程式也常這樣寫。正確做法是放在 .env，程式從環境變數讀。" },
      "secrets.env_tracked": { terms: ["env", "gitignore", "history"],
        risk: ".env 裡通常放著所有金鑰，被收進 git 等於整包鑰匙跟著程式一起被上傳。推到 GitHub 之後，別人只要打開這個檔案就全部拿到了。",
        cause: ".gitignore 沒有擋 .env，或是先 commit 了才補上 .gitignore（已經被追蹤的檔案，.gitignore 不會自動排除）。一個 git add . 就收進去了。" },
      "secrets.in_history": { terms: ["history", "key", "env"],
        risk: "檔案現在雖然不在了，git 的舊版本裡還找得到。公開專案的話任何人都能翻出來，所以裡面的金鑰要當成已經外洩。",
        cause: "以前不小心 commit 過，後來才刪掉。刪檔案只會影響之後的版本，舊版本不會跟著消失；真正的解法是到各服務後台把舊金鑰作廢、換新的。" },
      "database.next_public_secret": { terms: ["next_public", "service_role", "frontend"],
        risk: "這把萬能鑰匙會被打包進網頁，任何訪客打開開發者工具就看得到。拿到的人可以跳過所有權限，讀、改、刪你資料庫裡的每一筆資料。",
        cause: "前端讀不到環境變數時，常見的「解法」就是在名字前面加 NEXT_PUBLIC_，畫面就動了。但這等於把它公開出去，萬能鑰匙只能在伺服器端使用。" },
      "database.service_role_frontend": { terms: ["service_role", "frontend", "rls"],
        risk: "萬能鑰匙出現在會送到瀏覽器的檔案裡，訪客就拿得到。它會跳過 RLS，等於你所有的門鎖都形同虛設：別人可以看到、改掉或刪光全部的資料。",
        cause: "用一般金鑰時被 RLS 擋住、讀不到資料，換成萬能鑰匙就「好了」。看起來修好了，其實是把鎖拆掉。" },
      "database.no_schema": { terms: ["migration", "rls"],
        risk: "健檢看不到你的資料表是怎麼建的，所以沒辦法確認有沒有上鎖。資料庫要是真的沒鎖，畫面上完全看不出來，要等資料被偷看或被改才會發現。",
        cause: "資料表是在 Supabase 後台用點的建出來，沒有留下 SQL 檔。換一個新資料庫、或請別人接手時，也沒辦法照著重建。" },
      "database.rls_disabled": { terms: ["rls", "anon_key", "migration"],
        risk: "前端用的公開金鑰誰都拿得到。資料表沒上鎖的話，有人拿這把公開金鑰，就能繞過你的畫面直接讀寫所有人的資料；而你的網站看起來一切正常。",
        cause: "用 SQL 建資料表時 RLS 預設是關的。也有可能你在 Supabase 後台開過了，只是程式碼沒記下來，所以修復指令第一步會先確認實際狀態。" },
      "database.rls_turned_off": { terms: ["rls", "anon_key", "migration"],
        risk: "鎖被明確關掉了，拿到公開金鑰的人就能讀寫這幾張表的所有資料。這跟「沒寫」不一樣：只要有人照這份 SQL 建資料庫，鎖就一定是關的。",
        cause: "開發時被權限擋住、資料讀不出來，最快的辦法就是把鎖關掉，事後忘了開回來。AI 給的除錯建議也常這樣寫。" },
      "duplication.db_client": { terms: ["db_client"],
        risk: "連線設定散在好幾個地方：換金鑰、換資料庫時要記得每一處都改，漏改一處就會出現「有的頁面正常、有的壞掉」。各自寫的連線也可能有的用了萬能鑰匙、有的沒有。",
        cause: "每次請 AI 加一個功能，它順手又建立一個新的連線，不知道專案裡已經有一份。" },
      "duplication.guard": { terms: ["guard"],
        risk: "登入檢查寫了好幾份，規則很容易越改越不一樣。最鬆的那一份就是整個系統的破口：其中一份忘了擋，那些頁面就變成沒登入也能進。",
        cause: "每個檔案各自寫一份「檢查有沒有登入」，而不是共用同一份。新增頁面時 AI 也常照抄旁邊那一份，而不是去用共用的。" },
      "hygiene.no_readme": { terms: ["readme"],
        risk: "幾個月後你自己、接手的人、或新開一個 AI 對話，都不知道這個專案在做什麼、要怎麼啟動，只能從程式碼裡猜。猜錯就會改錯。",
        cause: "專案一開始只有自己在用，覺得不需要說明書。" },
      "hygiene.no_gitignore": { terms: ["gitignore", "env"],
        risk: "git 會把資料夾裡所有東西都收進去：放金鑰的 .env、暫存檔、上百 MB 的套件資料夾。金鑰一推上 GitHub 就外洩了。",
        cause: "專案是手動建立的，沒有用會自動產生 .gitignore 的工具。" },
      "hygiene.env_not_ignored": { terms: ["env", "gitignore"],
        risk: "現在可能還沒出事，但哪天你建了 .env 放金鑰，一個 git add . 它就會被推上 GitHub，裡面的金鑰全部外洩。",
        cause: ".gitignore 是後來才加的、或從別的專案複製來的，剛好漏了 .env 這一行。" },
      "hygiene.huge_file": { terms: ["large_file", "history"],
        risk: "每次 clone 都要下載這個檔案，專案越來越慢；GitHub 單檔上限是 100 MB，超過就推不上去。而且就算之後刪掉，git 的舊版本裡還是會一直留著它。",
        cause: "把測試用的影片、資料檔或備份順手放進專案資料夾，又被 git add . 一起收進去。" },
      "hygiene.long_file": { terms: [],
        risk: "檔案太長，AI 每次修改都要讀很多不相干的東西，越改越容易改錯別的地方；人也很難找到要改的那一段。這就是技術債務，越晚拆越痛。",
        cause: "每次加功能都往同一個檔案裡塞，沒有拆成小檔案。" },
      "hygiene.dead_file": { terms: [],
        risk: "舊版或備份檔留在專案裡，你或 AI 以後可能改錯檔案：改了半天，網站跑的根本是另一份。",
        cause: "改之前先複製一份備份（xxx_old、xxx_backup），但 git 本來就會保留每個版本，這些備份用不到。" },
      "ai.auth": { terms: ["guard", "frontend"],
        risk: "沒登入、或不是管理員的人，直接打網址或呼叫 API，就能進後台、看到或修改別人的資料。",
        cause: "只在畫面上把按鈕藏起來，伺服器那邊卻沒有檢查；或新增頁面時忘了套上登入檢查。藏起按鈕不等於上鎖。" },
      "ai.duplication": { terms: [],
        risk: "同一件事有好幾份寫法：修好了一份，另一份還是壞的，而且你不知道還有另一份。這就是技術債務，越晚處理越貴。",
        cause: "每次請 AI 加功能，它不一定知道專案裡已經有現成的寫法，就再寫一份新的。" },
      "ai.drift": { terms: ["claude_md"],
        risk: "你在 CLAUDE.md 定的規則（例如「金鑰不可以放前端」），程式其實沒照做。你以為有保護，其實沒有。",
        cause: "規則是後來才加的，舊程式沒跟著改；或 AI 這一次沒讀到那條規則。" },
    } as Record<string, { terms: string[]; risk: string; cause: string }>,
  },
  // 每一類問題對應到《Vibe Coding 實戰課》裡教怎麼修的單元（課程免費）
  course: {
    base: process.env.NEXT_PUBLIC_COURSE_URL || "https://windsjp00171-star.github.io/vibe-coding-course/",
    lead: "想學會自己修？",
    name: "《Vibe Coding 實戰課》",
    free: "（免費）",
    units: {
      secrets: { path: "modules/06-secrets.html", title: "單元 06 鑰匙與機密別外流" },
      database: { path: "modules/10-supabase.html", title: "單元 10 存資料：放在哪、誰看得到" },
      auth: { path: "modules/11-members.html", title: "單元 11 會員系統：註冊、登入、權限" },
      duplication: { path: "modules/03-work-with-claude.html", title: "單元 03 怎麼跟 Claude Code 合作" },
      drift: { path: "modules/03-work-with-claude.html", title: "單元 03 怎麼跟 Claude Code 合作" },
      hygiene: { path: "modules/20-handover.html", title: "單元 20 三個月後還救得回來嗎" },
    } as Record<string, { path: string; title: string }>,
  },
  badge: {
    title: "健檢徽章",
    bodyPassed: "把徽章貼在 README 或作品網站上，讓別人知道你的專案通過健檢。徽章只顯示分數，不會顯示任何問題內容；之後每次重新健檢會自動更新。",
    bodyNotYet: "目前還有緊急問題，徽章會顯示「尚未通過」（不會顯示是什麼問題）。建議先修好再公開；之後每次重新健檢會自動更新。",
    create: "產生我的徽章",
    copy: "複製 Markdown",
    howto: "貼到 GitHub 的 README.md 就會顯示；點徽章會連到 RepoDoctor。",
    remove: "停用這個徽章（貼出去的圖會變成「還沒有健檢」）",
    failed: "產生失敗，請重新整理後再試一次。",
    passed: "健檢通過",
    notYet: "尚未通過",
    none: "還沒有健檢",
  },
  receipt: {
    title: "這次健檢的資料處理紀錄",
    demo: "（範例）",
    download: "下載程式碼",
    downloadApp: "用唯讀權限，只下載最新版本",
    downloadQuick: "不帶任何權限，只能讀公開 repo",
    atStart: "健檢開始時",
    deleted: "刪除程式碼",
    deletedNote: "健檢一結束就刪除，我們的資料庫裡沒有你的程式碼",
    atEnd: "健檢結束時",
    ai: "送給 AI",
    noAi: "沒有。這次只跑規則掃描，程式碼沒有離開健檢主機",
    aiLine: (who: string, n: number, tokens: string) => `${who} ${n} 次（${tokens} token）`,
    aiNote: "只送挑出來的片段，疑似金鑰全部遮掉、送出前再檢查一次",
    kept: "報告保存到",
    keptDays: (d: number) => `${d} 天後`,
    keptApp: "之後問題細節自動刪除、只留分數；只有你看得到，隨時可以刪除",
    keptQuick: "之後自動刪除；不記錄是誰申請的，知道這個網址的人看得到",
    footer: "這些是這一次健檢實際發生的事，不是籠統的承諾。",
    verify: "怎麼查證 →",
  },
  quick: {
    label: "或者，先秒檢一個公開的 repo（不用登入）",
    placeholder: "https://github.com/你的帳號/你的專案",
    button: "30 秒秒檢",
    sending: "送出中…",
    note: "只支援公開 repo、只跑規則掃描（金鑰、資料表權限、專案衛生）。私人 repo 和 AI 分析請登入後使用。",
    invalid: "看不懂這個網址，請貼 GitHub repo 的網址，例如 https://github.com/帳號/專案。",
    notPublic: "找不到這個公開 repo：網址可能打錯，或它是私人 repo。私人 repo 請登入後健檢。",
    privateCta: "登入，健檢私人 repo",
    dailyLimit: "今天的免登入秒檢名額已滿，明天再試，或登入後健檢。",
    failed: "送出失敗，請稍後再試一次。",
    queued: "排隊中……健檢主機啟動要一點時間，通常 1～2 分鐘，這一頁會自己更新。",
    running: "健檢中……這一頁會自己更新。",
    notFound: "找不到這次秒檢（秒檢結果只保留 7 天）",
    failedTitle: "這次秒檢沒有完成",
    tryAnother: "← 回首頁換一個 repo 試試",
    badge: "免登入秒檢",
    upsell: "只跑了規則掃描。登入後可以健檢私人 repo、加上 AI 分析（登入與權限、重複、規範落差）、追蹤每次的進步。",
    upsellCta: "登入，健檢我的專案",
  },
  demo: {
    badge: "範例報告",
    note: "這是用虛構專案做的示範，內容和登入後拿到的報告一模一樣。複製按鈕都可以按。",
    cta: "健檢我自己的專案",
  },
  projects: {
    lastScan: "上次健檢",
    never: "還沒健檢過",
    start: "開始健檢",
    view: "看報告",
  },
  ai: {
    label: "加上 AI 分析（登入與權限、重複、規範落差）",
    noKey: "AI 分析還沒開放，目前只跑規則掃描。",
    hint: "測試期間只開放給受邀的測試者，沒受邀的話這次只跑規則掃描；AI 分析需要多等一兩分鐘。",
  },
  scanning: {
    title: "掃描中",
    queued: "排隊中：健檢主機正在啟動，通常一兩分鐘內開始。這一頁會自己更新，不用重新整理。",
    found: "已發現問題",
    files: "最近掃過的檔案",
    failed: "健檢失敗",
  },
  report: {
    score: "健康分數",
    back: "回到專案列表",
    rescan: "重新健檢",
    expired: "這份報告超過 90 天，問題細節已依保存期限刪除，只保留分數。想看現在的狀況，重新健檢一次就好。",
    plain: "白話",
    advanced: "進階",
    fix: "貼給 Claude Code 的修復指令",
    copy: "複製指令",
    copied: "已複製",
    copyFallback: "已選取，請按複製",
    batchAll: (n: number) => `複製全部 ${n} 個的修復指令`,
    batchCritical: (n: number) => `只複製緊急的 ${n} 個`,
    batchNote: (n: number) => `共 ${n} 個問題。不用一個一個複製：一次複製全部，貼給 Claude Code，它會照嚴重程度一個一個修，每修完一個先停下來讓你確認。`,
    needsAi: "需要 AI",
    unchecked: (names: string) => `「${names}」這次沒有檢查，分數只算有檢查的項目——高分不代表這幾項沒有問題。`,
    aiQuick: "免登入秒檢只跑規則掃描。AI 分析要登入後才能用，測試期間只開放受邀帳號。",
    aiInvite: "AI 分析測試期間只開放受邀帳號。",
    aiAsk: "想試用請聯絡我們 →",
    notApplicable: "不適用",
    rulesOnly: "只有規則",
    ignoredExamples: (n: number) => `略過 ${n} 個範例檔`,
    cost: "這次健檢的 AI 成本",
    free: "這次只跑規則掃描，沒有花錢。",
    keyNote: "報告裡的金鑰只顯示前 4 碼。「資料庫權限」只看專案裡的 SQL 檔，看不到線上資料庫。",
    scoreNote: "分數公式是初稿：緊急扣 40、高扣 20、中扣 8、低扣 3；有緊急問題總分最高 59。",
  },
  categories: {
    secrets: "金鑰外洩",
    database: "資料庫權限",
    auth: "登入與權限",
    duplication: "重複與散落",
    drift: "規範落差",
    hygiene: "專案衛生",
  } as Record<string, string>,
  severities: { critical: "緊急", high: "高", medium: "中", low: "低" } as Record<string, string>,
  errors: {
    notFound: "找不到這次健檢",
    workerFailed: "健檢沒有完成",
    startFailed: "沒辦法開始健檢，請重新整理後再試一次。",
    deleteFailed: "刪除沒有成功，請重新整理後再試一次。",
  },
};

/** 貼給 AI 的修復指令前面加上這次健檢的分數，讓它知道整體狀況、先修哪一類（沒檢查的類別不列，不要讓它以為是 0 分）。 */
export function scoreContext(r: { project: string; score: number | null; category_scores: Record<string, number | null>;
  summary: Record<string, number> }): string {
  const cats = Object.entries(copy.categories)
    .filter(([k]) => r.category_scores[k] != null)
    .map(([k, label]) => `${label} ${r.category_scores[k]}`);
  const sev = ["critical", "high", "medium", "low"].map((k) => `${copy.severities[k]} ${r.summary[k] ?? 0}`).join("・");
  return [
    `【RepoDoctor 健檢背景】${r.project}`,
    `總分 ${r.score ?? "—"} / 100（${sev}）`,
    cats.length ? `各類別分數：${cats.join("、")}` : null,
    "分數越低的類別越需要優先處理；修完後我會重新健檢，看分數有沒有進步。",
  ].filter(Boolean).join("\n");
}

export const withScore = (context: string, prompt: string) => `${context}\n\n── 這次要修的問題 ──\n${prompt}`;

/** 一次複製多個問題的修復指令。items 已照嚴重程度排好（報告本來就是這個順序）。 */
export const batchFixPrompt = (
  context: string,
  items: { severity: string; title: string; fix_prompt: string }[],
) =>
  `${context}\n\n以下是這次健檢找到的 ${items.length} 個問題，已照嚴重程度排好（最危險的在前面）。\n` +
  "請先列出你打算的處理順序給我看；之後一個一個處理，每處理完一個先停下來讓我確認，再做下一個。\n" +
  "如果某一個你查了之後發現跟專案實際狀況不符（例如資料庫其實已經設定好了），直接告訴我，不要為了照指令硬改。\n\n" +
  items.map((f, i) => `── 第 ${i + 1} 個（${copy.severities[f.severity] ?? f.severity}）${f.title} ──\n${f.fix_prompt}`).join("\n\n");

/** 這個問題的白話小教室：有 rule_id 用那條規則自己的說明，沒有（舊資料）就照類別、名詞靠文字比對。 */
export function lessonFor(f: { rule_id?: string | null; category: string; title: string; plain_explanation: string; advanced_explanation: string }) {
  const rule = f.rule_id ? copy.learn.rules[f.rule_id] : undefined;
  if (rule) {
    const terms = rule.terms.map((k) => copy.learn.glossary.find((g) => g.key === k)).filter((g) => g !== undefined);
    return { risk: rule.risk, cause: rule.cause, terms };
  }
  const cat = copy.learn.categories[f.category];
  return { risk: cat?.risk, cause: cat?.cause, terms: termsFor(`${f.title} ${f.plain_explanation} ${f.advanced_explanation}`) };
}

/** 這個問題要解釋哪些名詞：說明文字裡提到的才列，最多 3 個，免得比問題本身還長。 */
export function termsFor(text: string) {
  const t = text.toLowerCase();
  return copy.learn.glossary.filter((g) => g.match.some((m) => t.includes(m))).slice(0, 3);
}
