// 綠界付款（單次 AI 健檢）。部署方式見 docs/SETUP.md 第 8 節。
//   POST /ecpay/quote     網站問：現在能不能買、多少錢（要登入）
//   POST /ecpay/checkout  建立訂單，回傳要送去綠界收款頁的欄位（要登入）
//   POST /ecpay/notify    綠界伺服器通知付款結果：★ 只有這裡能開通
//   POST /ecpay/return    付完款的瀏覽器跳回來：只負責帶回網站，不相信它說的結果
// 刻意不用任何套件：可以整份貼到 Supabase 後台部署，也能直接用 node 跑測試。

const PAY_URL = {
  stage: "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5",
  production: "https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5",
};
const MAX_ORDERS_PER_HOUR = 10;   // 一個人一小時最多開幾張單，擋狂按

type Fields = Record<string, string>;

/** 綠界的檢查碼（EncryptType=1）。編碼規則是 .NET 的：空白變 +，- _ . ! * ( ) 不編碼，~ 和 ' 要編碼。 */
export async function checkMacValue(fields: Fields, hashKey: string, hashIv: string): Promise<string> {
  const body = Object.keys(fields).filter((k) => k !== "CheckMacValue")
    .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))
    .map((k) => `${k}=${fields[k]}`).join("&");
  const encoded = encodeURIComponent(`HashKey=${hashKey}&${body}&HashIV=${hashIv}`)
    .replace(/%20/g, "+").replace(/~/g, "%7e").replace(/'/g, "%27").toLowerCase();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(encoded));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** 比對時間不隨「錯在第幾個字」改變，避免被一個字一個字試出來。 */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function settings() {
  const env = (k: string) => (Deno.env.get(k) ?? "").trim();
  const mode = env("ECPAY_ENV") || "stage";
  if (mode !== "stage" && mode !== "production") throw new Error("ECPAY_ENV must be stage or production");
  const s = {
    test: mode === "stage", payUrl: PAY_URL[mode],
    merchantId: env("ECPAY_MERCHANT_ID"), hashKey: env("ECPAY_HASH_KEY"), hashIv: env("ECPAY_HASH_IV"),
    price: Number(env("ECPAY_PRICE")), site: env("SITE_URL").replace(/\/+$/, ""), supabaseUrl: env("SUPABASE_URL"),
    // 新版專案的金鑰放在 SUPABASE_SECRET_KEYS（JSON），舊版是 SUPABASE_SERVICE_ROLE_KEY；都由 Supabase 自動提供
    dbKey: (JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default as string | undefined) ?? env("SUPABASE_SERVICE_ROLE_KEY"),
  };
  if (!s.merchantId || !s.hashKey || !s.hashIv || !s.site || !s.supabaseUrl || !s.dbKey || !Number.isInteger(s.price) || s.price <= 0) {
    throw new Error("missing ECPAY_* / SITE_URL settings");
  }
  return s;
}
type Settings = ReturnType<typeof settings>;

/** 資料庫只從這裡連。查詢失敗一律丟錯，不可以當成「沒有資料」。 */
async function db(s: Settings, path: string, body?: unknown, prefer = "return=representation") {
  const headers: Fields = { apikey: s.dbKey, "content-type": "application/json", prefer };
  if (!s.dbKey.startsWith("sb_")) headers.authorization = `Bearer ${s.dbKey}`;
  const res = await fetch(`${s.supabaseUrl}/rest/v1/${path}`,
    { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`database ${path.split("?")[0]} ${res.status}`);
  return await res.json();
}

/** 向 Supabase 確認登入憑證是真的，回傳使用者 id；不是就回 null。 */
async function userOf(req: Request, s: Settings): Promise<string | null> {
  const authorization = req.headers.get("authorization");
  if (!authorization) return null;
  const res = await fetch(`${s.supabaseUrl}/auth/v1/user`, { headers: { apikey: s.dbKey, authorization } });
  if (res.status >= 500) throw new Error(`auth ${res.status}`);
  return res.ok ? ((await res.json()).id ?? null) : null;
}

const taipeiTime = (d: Date) =>
  new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 19).replace("T", " ").replaceAll("-", "/");

async function checkout(userId: string, s: Settings): Promise<{ action: string; fields: Fields } | null> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await db(s, `orders?select=id&user_id=eq.${userId}&created_at=gte.${since}&limit=${MAX_ORDERS_PER_HOUR}`);
  if (recent.length >= MAX_ORDERS_PER_HOUR) return null;
  const [order] = await db(s, "orders", { user_id: userId, amount: s.price, is_test: s.test });
  const base = `${s.supabaseUrl}/functions/v1/ecpay`;
  const fields: Fields = {
    MerchantID: s.merchantId, MerchantTradeNo: order.trade_no, MerchantTradeDate: taipeiTime(new Date()),
    PaymentType: "aio", TotalAmount: String(s.price), TradeDesc: "RepoDoctor AI 健檢", ItemName: "RepoDoctor AI 健檢 1 次",
    ReturnURL: `${base}/notify`, OrderResultURL: `${base}/return`, ClientBackURL: `${s.site}/dashboard`,
    ChoosePayment: "Credit", EncryptType: "1",
  };
  fields.CheckMacValue = await checkMacValue(fields, s.hashKey, s.hashIv);
  return { action: s.payUrl, fields };
}

/** 回傳給綠界的文字。「1|OK」＝收到了；其他會讓綠界稍後再送一次。 */
async function notify(f: Fields, s: Settings): Promise<string> {
  const mac = await checkMacValue(f, s.hashKey, s.hashIv);
  if (f.MerchantID !== s.merchantId || !sameText(mac, (f.CheckMacValue ?? "").toUpperCase())) {
    console.error("ecpay notify: bad signature");
    return "0|CheckMacValue Error";
  }
  if (f.RtnCode !== "1") return "1|OK";                         // 沒付成功：收到了，但不開通
  if (f.SimulatePaid === "1" && !s.test) return "1|OK";         // 正式環境的「模擬付款」沒有真的收到錢
  const result = await db(s, "rpc/mark_order_paid",
    { p_trade_no: f.MerchantTradeNo, p_amount: Number(f.TradeAmt), p_ecpay_trade_no: f.TradeNo });
  if (result === "paid" || result === "already") return "1|OK";
  console.error(`ecpay notify: order ${f.MerchantTradeNo} not opened: ${result}`);
  return "0|Order Error";
}

export async function handler(req: Request): Promise<Response> {
  const route = new URL(req.url).pathname.split("/").pop();
  let s: Settings;
  try {
    s = settings();
  } catch (e) {
    console.error(String(e));
    return Response.json({ success: false, error: "付款功能還沒設定好" }, { status: 503 });
  }
  const cors = {
    "access-control-allow-origin": s.site, vary: "origin",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "不支援的方法" }, 405);

  try {
    if (route === "notify" || route === "return") {
      const f = Object.fromEntries(new URLSearchParams(await req.text()));
      if (route === "notify") return new Response(await notify(f, s), { headers: { "content-type": "text/plain" } });
      const no = /^[A-Z0-9]{1,20}$/.test(f.MerchantTradeNo ?? "") ? `?order=${f.MerchantTradeNo}` : "";
      return new Response(null, { status: 303, headers: { location: `${s.site}/dashboard${no}` } });
    }
    if (route !== "quote" && route !== "checkout") return json({ success: false, error: "找不到這個功能" }, 404);
    const userId = await userOf(req, s);
    if (!userId) return json({ success: false, error: "請先登入" }, 401);
    // ★ 測試環境用公開的測試卡就能「付款」，AI 的錢卻是真的：只有管理員能買
    if (s.test && !(await db(s, `app_admins?select=user_id&user_id=eq.${userId}`)).length) {
      return json({ success: false, error: "付款功能還在測試，尚未開放" }, 403);
    }
    if (route === "quote") return json({ success: true, price: s.price, test: s.test });
    // 有訂單就代表付款前同意過退款規則（消保法 7 天鑑賞期的例外要消費者事先同意）
    const { agreed } = (await req.json().catch(() => null)) ?? {};
    if (agreed !== true) return json({ success: false, error: "請先勾選同意退款規則" }, 400);
    const order = await checkout(userId, s);
    return order ? json({ success: true, ...order }) : json({ success: false, error: "開單次數太多了，請一小時後再試" }, 429);
  } catch (e) {
    console.error(`ecpay ${route}: ${e}`);
    return json({ success: false, error: "付款服務暫時出了問題，請稍後再試" }, 500);   // notify 收到 500，綠界會重送
  }
}

Deno.serve(handler);
