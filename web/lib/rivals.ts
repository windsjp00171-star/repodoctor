// 和國外同類服務的比較（/compare 頁）。
// ★ 每一格都要是對方官網上看得到的內容；官網沒寫的就不要寫，不要用猜的。
//   更新任何一格時重新看過全部來源，再改 CHECKED。比較不實會有公平交易法的問題。
// 這個檔案不可以 import 執行時的東西，tests/ 才能直接用 node 跑。
export const CHECKED = "2026-12-30";
export const USD_TO_TWD = 32;

/** 換算成台幣，取到十位：匯率會變，寫到個位反而像是精確的數字。 */
export const twd = (usd: number) => Math.round((usd * USD_TO_TWD) / 10) * 10;

export type Rival = {
  name: string;
  url: string;
  /** 官網的美金價格；monthly＝每月 */
  prices: { usd: number; monthly?: boolean; what: string }[];
  free: string;
  target: string;
  fix: string;
  recheck: string;
};

export const rivals: Rival[] = [
  {
    name: "PreflightVibe", url: "https://preflightvibe.com/",
    prices: [{ usd: 29, what: "完整報告" }, { usd: 12, monthly: true, what: "每週複檢" }],
    free: "等級、主要風險、一個問題的完整說明",
    target: "網址；公開的 GitHub 專案或 ZIP",
    fix: "付費報告才有完整的",
    recheck: "7 天內免費一次",
  },
  {
    name: "VibeShield", url: "https://www.vibe-shield.com/",
    prices: [{ usd: 9, what: "深度掃描" }, { usd: 29, monthly: true, what: "持續監控，還在候補登記" }],
    free: "一次掃描，只列前 5 個問題",
    target: "網址；GitHub 專案要月費方案",
    fix: "付費才看得到",
    recheck: "月費方案會自動重掃",
  },
  {
    name: "bleek", url: "https://www.bleek.dev/pricing",
    prices: [{ usd: 19, what: "深度掃描" }],
    free: "基本掃描與分數",
    target: "網址",
    fix: "免費就有",
    recheck: "購買後 30 天內免費",
  },
  {
    name: "ScanVibe", url: "https://scanvibe.dev/en/pricing",
    prices: [{ usd: 9, monthly: true, what: "Pro" }, { usd: 29, monthly: true, what: "Business" }],
    free: "不限次數，完整結果",
    target: "網址",
    fix: "免費就有",
    recheck: "免費方案不限掃描次數，月費方案可以排程",
  },
  {
    name: "Vibe App Scanner", url: "https://vibeappscanner.com/pricing",
    prices: [{ usd: 29, monthly: true, what: "Go" }, { usd: 49, monthly: true, what: "Pro" }],
    free: "7 天試用，共 3 次，要先綁信用卡",
    target: "網址；GitHub 專案或 ZIP",
    fix: "方案內都有",
    recheck: "算在每月的掃描次數裡",
  },
];

export const rivalCopy = {
  title: "和國外同類服務比一比",
  lead: "檢查 AI 寫的網站和程式，國外已經有不少服務。這裡列出它們的公開價格和內容，讓你先知道行情，再決定要不要用我們。",
  link: "和國外同類服務比一比",
  cols: { name: "服務", price: "價格", free: "免費給什麼", target: "檢查什麼", fix: "給 AI 的修復指令", recheck: "修完再檢查" },
  about: (n: number) => `約 NT$${n.toLocaleString()}`,
  month: "／月",
  once: "／次",
  us: {
    free: "普通健檢每天 10 次，完整結果；AI 健檢試用一次",
    target: "你授權的 GitHub 專案，公開或私人都可以（還不能檢查網址）",
    fix: "免費就有",
    recheck: "普通健檢在每天的次數內可以重跑；買 AI 健檢 7 天內免費一次",
    ai: "AI 健檢",
    basic: "普通健檢免費",
    noPrice: "價格還沒公布",
    soon: "即將推出",
    later: (n: number) => `之後 NT$${n}`,
  },
  scroll: "表格可以左右滑動",
  human: "想請真人檢查，價格會高很多。例如 bleek 的真人檢查從 US$300（約 NT$9,600）起。",
  worthTitle: "買一次 AI 健檢，錢花在哪裡",
  fitTitle: "什麼情況適合用我們",
  fit: [
    "你想看中文白話的說明。我們查到的這幾家，官網都沒有提到中文版。",
    "你想檢查的是程式碼本身，包括還沒上線的專案。",
    "你想知道登入後能不能看到別人的資料、付款能不能造假：AI 健檢會讀後端程式來判斷。",
  ],
  notFitTitle: "什麼情況別家可能更適合",
  notFit: [
    "你只有網址，沒有把程式放在 GitHub：我們目前不能檢查網址。",
    "你想長期監控已經上線的網站：我們的自動健檢只看程式碼有沒有更新。",
    "你需要人工檢查或正式的滲透測試報告：我們的結果來自程式和 AI，不能取代專業人員。",
  ],
  note: `資料來自各服務的官方網站，查詢日期 ${CHECKED}。台幣以 1 美元約 ${USD_TO_TWD} 元換算，不含稅與刷卡費用。每一家檢查的項目和深度不同，不能只看價格比較好壞；最新內容以對方官網為準。`,
  fixNote: "我們和這些服務沒有合作關係，名稱屬於各自的公司。發現資料有錯或過期，請告訴我們：",
};
