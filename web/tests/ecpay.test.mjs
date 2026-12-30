import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

// 綠界官方文件「檢查碼機制說明」公開的測試金鑰與範例（developers.ecpay.com.tw/2902）；分段組起來，免得金鑰掃描誤報
const KEY = "pwFHCqoQ" + "ZGmho4w6", IV = "EkRm7iFT" + "261dpevs";
const ENV = {
  ECPAY_MERCHANT_ID: "3002607", ECPAY_HASH_KEY: KEY, ECPAY_HASH_IV: IV, ECPAY_PRICE: "100",
  SITE_URL: "https://site.test/", SUPABASE_URL: "https://db.test", SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_" + "secret_x" }),
};
let env, admins, recent, calls, rpcResult, dbDown;
globalThis.Deno = { serve() {}, env: { get: (k) => env[k] } };
const { checkMacValue, handler } = await import("../../supabase/functions/ecpay/index.ts");

beforeEach(() => { env = { ...ENV }; admins = ["u1"]; recent = 0; calls = []; rpcResult = "paid"; dbDown = false; });
globalThis.fetch = async (url, init = {}) => {
  const path = String(url).replace("https://db.test", "");
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ path, body });
  if (path === "/auth/v1/user") {
    const id = { "Bearer good": "u1", "Bearer other": "u2" }[init.headers.authorization];
    return Response.json(id ? { id } : {}, { status: id ? 200 : 401 });
  }
  if (dbDown) return Response.json({}, { status: 500 });
  if (path.startsWith("/rest/v1/app_admins")) return Response.json(admins.filter((a) => path.endsWith(`eq.${a}`)));
  if (path === "/rest/v1/rpc/mark_order_paid") return Response.json(rpcResult);
  if (path === "/rest/v1/orders") return Response.json([{ trade_no: "RD123" }]);
  if (path.startsWith("/rest/v1/orders?")) return Response.json(Array(recent).fill({}));
  throw new Error(`unexpected ${path}`);
};

const post = (route, { token, form, agreed = true } = {}) => handler(new Request(`https://db.test/functions/v1/ecpay/${route}`, {
  method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: form ? new URLSearchParams(form) : route === "checkout" ? JSON.stringify({ agreed }) : undefined }));
const paidForm = async (over = {}, key = KEY) => {
  const f = { MerchantID: "3002607", MerchantTradeNo: "RD123", RtnCode: "1", RtnMsg: "交易成功", TradeNo: "E1", TradeAmt: "100", SimulatePaid: "0", StoreID: "", ...over };
  return { ...f, CheckMacValue: await checkMacValue(f, key, IV) };
};
const opened = () => calls.filter((c) => c.path.endsWith("mark_order_paid"));

test("檢查碼跟綠界官方範例一模一樣", async () => {
  assert.equal(await checkMacValue({
    TradeDesc: "促銷方案", PaymentType: "aio", MerchantTradeDate: "2023/03/12 15:30:23", MerchantTradeNo: "ecpay20230312153023",
    MerchantID: "3002607", ReturnURL: "https://www.ecpay.com.tw/receive.php", ItemName: "Apple iphone 15", TotalAmount: "30000",
    ChoosePayment: "ALL", EncryptType: "1",
  }, KEY, IV), "6C51C9E6888DE861FD62FB1DD17029FC742634498FD813DC43D4243B5685B840");
});

test("付款成功的通知會開通，金額用綠界說的去核對", async () => {
  assert.equal(await (await post("notify", { form: await paidForm() })).text(), "1|OK");
  assert.deepEqual(opened()[0].body, { p_trade_no: "RD123", p_amount: 100, p_ecpay_trade_no: "E1" });
});

test("假的通知不開通：簽章錯、簽完再改金額、別家商店、沒有簽章", async () => {
  const real = await paidForm();
  for (const form of [await paidForm({}, "x".repeat(16)), { ...real, TradeAmt: "1" }, { ...real, MerchantTradeNo: "RD999" },
    await paidForm({ MerchantID: "1" }), { MerchantTradeNo: "RD123", RtnCode: "1" }]) {
    assert.match(await (await post("notify", { form })).text(), /^0\|/);
  }
  assert.equal(opened().length, 0);
});

test("沒付成功，或正式環境的模擬付款：收到，但不開通", async () => {
  assert.equal(await (await post("notify", { form: await paidForm({ RtnCode: "10100248" }) })).text(), "1|OK");
  env.ECPAY_ENV = "production";
  assert.equal(await (await post("notify", { form: await paidForm({ SimulatePaid: "1" }) })).text(), "1|OK");
  assert.equal(opened().length, 0);
});

test("金額不符或資料庫壞掉，不可以回「收到了」，不然綠界不會再送", async () => {
  rpcResult = "amount_mismatch";
  assert.match(await (await post("notify", { form: await paidForm() })).text(), /^0\|/);
  dbDown = true;
  assert.equal((await post("notify", { form: await paidForm() })).status, 500);
});

test("測試環境只有管理員能買；正式環境登入就能買", async () => {
  for (const r of ["quote", "checkout"]) {
    assert.equal((await post(r)).status, 401);
    assert.equal((await post(r, { token: "fake" })).status, 401);
    assert.equal((await post(r, { token: "other" })).status, 403);
  }
  assert.ok(!calls.some((c) => c.path === "/rest/v1/orders"));
  env.ECPAY_ENV = "production";
  assert.equal((await post("checkout", { token: "other" })).status, 200);
});

test("建立訂單：金額由後端決定，送去綠界的欄位簽章正確", async () => {
  const { success, action, fields } = await (await post("checkout", { token: "good" })).json();
  assert.ok(success);
  assert.equal(action, "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5");
  assert.equal(fields.TotalAmount, "100");
  assert.equal(fields.ReturnURL, "https://db.test/functions/v1/ecpay/notify");
  assert.match(fields.MerchantTradeDate, /^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d$/);
  assert.equal(fields.CheckMacValue, await checkMacValue(fields, KEY, IV));
  assert.deepEqual(calls.find((c) => c.path === "/rest/v1/orders").body, { user_id: "u1", amount: 100, is_test: true });
  assert.ok(!JSON.stringify(fields).includes(KEY) && !JSON.stringify(fields).includes(IV));
});

test("一小時內開太多單會擋下；少了設定就不能買", async () => {
  recent = 10;
  assert.equal((await post("checkout", { token: "good" })).status, 429);
  for (const k of ["ECPAY_PRICE", "ECPAY_HASH_KEY", "SITE_URL"]) {
    env = { ...ENV, [k]: "" };
    assert.equal((await post("quote", { token: "good" })).status, 503, k);
  }
});

test("跳回來的頁面只帶回網站，不開通、也不能被拿來轉去別的網址", async () => {
  const r = await post("return", { form: { MerchantTradeNo: "RD123", RtnCode: "1" } });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "https://site.test/dashboard?order=RD123");
  const bad = await post("return", { form: { MerchantTradeNo: "//evil.test" } });
  assert.equal(bad.headers.get("location"), "https://site.test/dashboard");
  assert.equal(opened().length, 0);
});

test("剩下幾次：只算付款成功、還沒用掉的；複檢只有 7 天", async () => {
  const { creditsLeft } = await import("../lib/credits.ts");
  const now = Date.parse("2026-12-30T00:00:00Z"), ago = (d) => new Date(now - d * 86_400_000).toISOString();
  const o = (status, used_at = null, recheck_used_at = null) => ({ trade_no: `${status}-${used_at ? "used" : "new"}`, status, used_at, used_repo: used_at ? 7 : null, recheck_used_at });
  assert.deepEqual(creditsLeft([o("paid"), o("pending"), o("refunded"), o("paid", ago(6)), o("paid", ago(8)), o("paid", ago(1), ago(0))], now),
    { unused: ["paid-new"], rechecks: [{ repo: 7, until: "2026-12-31T00:00:00.000Z" }] });
});

test("沒有同意退款規則就不建立訂單", async () => {
  for (const agreed of [false, undefined, "true", 1]) {
    calls = [];
    const r = await handler(new Request("https://db.test/functions/v1/ecpay/checkout", {
      method: "POST", headers: { authorization: "Bearer good" }, body: agreed === undefined ? undefined : JSON.stringify({ agreed }) }));
    assert.equal(r.status, 400, String(agreed));
    assert.ok(!calls.some((c) => c.path === "/rest/v1/orders"));
  }
});
