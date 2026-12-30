// 用 node 直接跑（不用裝測試套件）。lib 裡的 import 沒寫副檔名，這裡補上 .ts。
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({ resolve: (s, c, next) => next(s.startsWith("./") && !s.endsWith(".ts") && c.parentURL?.includes("/lib/") ? `${s}.ts` : s, c) });
const { verdict } = await import("../lib/verdict.ts");
const { compare } = await import("../lib/improve.ts");

const cats = { secrets: 100, database: 100, auth: 100, duplication: 100, drift: 100, hygiene: 100 };
const f = (severity, category, extra = {}) => ({ severity, category, title: "t", source: "ai", fingerprint: `${severity}-${category}`, file_path: "a.py", ...extra });
const report = (findings = [], auth = "done", rest = {}) => ({
  score: 90, findings, category_scores: { ...cats, auth: ["done", "partial"].includes(auth) ? 100 : null }, coverage: { auth: { status: auth, note: "" } }, ...rest,
});
const level = (...a) => verdict(report(...a)).level;

test("沒檢查到登入與權限，絕對不可以說可以上線", () => {
  for (const s of ["skipped", "failed"]) assert.equal(level([], s), "unknown");
  assert.equal(verdict({ ...report(), coverage: {}, category_scores: { ...cats, auth: null } }).level, "unknown");
  assert.equal(level([], "partial"), "partial");
  assert.equal(level([], "done"), "ready");
  assert.equal(level([], "not_applicable"), "ready");   // 沒有後端功能，不是沒檢查到
});

test("會外洩或被盜用的擋下，影響好不好改的不擋", () => {
  assert.equal(level([f("critical", "hygiene")]), "stop");
  assert.equal(level([f("high", "auth")]), "stop");
  assert.equal(level([f("high", "secrets")]), "stop");
  assert.equal(level([f("high", "database")]), "fix");   // 「程式裡看不到上鎖」要先確認，不一定真的沒鎖
  assert.equal(level([f("medium", "auth")]), "fix");
  assert.equal(level([f("medium", "duplication"), f("low", "hygiene")]), "ready");
  assert.equal(level([f("critical", "auth")], "partial"), "stop");   // 有問題時，沒看完不會蓋過結論
});

test("最該先修的排最前面", () => {
  const { blockers } = verdict(report([f("medium", "auth"), f("high", "duplication"), f("high", "auth"), f("critical", "secrets"), f("low", "auth")]));
  assert.deepEqual(blockers.map((x) => `${x.severity} ${x.category}`), ["critical secrets", "high auth", "high duplication", "medium auth"]);
});

const run = (before, after) => {
  const p = compare({ ...report(before), created_at: "" }, report(after));
  return [p.fixed.length, p.added.length, p.remaining.length];
};

test("AI 換了說法的同一個問題，不可以當成修好了", () => {
  assert.deepEqual(run([f("high", "auth", { fingerprint: "x" })], [f("high", "auth", { fingerprint: "y" })]), [0, 0, 1]);
  assert.deepEqual(run([f("high", "auth", { fingerprint: "x" }), f("high", "auth", { fingerprint: "z" })], [f("high", "auth", { fingerprint: "y" })]), [1, 0, 1]);
  assert.deepEqual(run([f("high", "auth", { fingerprint: "x" })], [f("high", "auth", { fingerprint: "y", file_path: "b.py" })]), [1, 1, 0]);
});

test("規則找到的問題照 fingerprint 比，不用猜", () => {
  const r = { source: "rule" };
  assert.deepEqual(run([f("high", "secrets", { ...r, fingerprint: "x" })], [f("high", "secrets", { ...r, fingerprint: "y" })]), [1, 1, 0]);
  assert.deepEqual(run([f("high", "secrets", r)], [f("high", "secrets", r)]), [0, 0, 1]);
});
