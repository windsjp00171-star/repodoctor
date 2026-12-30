import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { STEPS, stepStates } = await import("../lib/steps.ts");
const { repoState, scoreHistory } = await import("../lib/history.ts");

test("檢查單的步驟跟 worker 真的回報的進度一致", () => {
  const src = readFileSync(new URL("../../worker/cli.py", import.meta.url), "utf8").replace(/#.*$/gm, "");
  const emitted = [...src.matchAll(/prog\.emit\((\d+)/g)].map((m) => Number(m[1])).filter((n) => n >= 5 && n < 100);
  assert.deepEqual([...new Set(emitted)].sort((a, b) => a - b), STEPS.map((s) => s.from).filter((n) => n > 0));
});

test("網站寫的每日次數跟 worker 的設定一致", () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const num = (k) => read("../../worker/config.py").match(new RegExp(`^${k} = (\\d+)`, "m"))[1];
  const said = `每個帳號每天 ${num("DAILY_SCANS_PER_USER")} 次`, site = `全站每天共 ${num("GLOBAL_SCANS_PER_DAY")} 次`;
  for (const [file, n] of [["../lib/copy.ts", 2], ["../lib/legal.ts", 1]]) {
    assert.equal(read(file).split(said).length - 1, n, file);
    assert.equal(read(file).split(site).length - 1, n, file);
  }
});

test("比較頁：台幣換算、來源與次數", async () => {
  const { rivals, twd, rivalCopy } = await import("../lib/rivals.ts");
  assert.deepEqual([9, 19, 29, 49].map(twd), [290, 610, 930, 1570]);
  for (const r of rivals) assert.ok(r.url.startsWith("https://") && r.prices.length, r.name);
  const daily = readFileSync(new URL("../../worker/config.py", import.meta.url), "utf8").match(/^DAILY_SCANS_PER_USER = (\d+)/m)[1];
  assert.ok(rivalCopy.us.free.includes(`每天 ${daily} 次`));
});

test("每一步的狀態", () => {
  const at = (...a) => stepStates(...a).map((s) => s.state[0]).join("");
  assert.equal(at(0, false, true), "wwwww");
  assert.equal(at(2, false), "nwwww");
  assert.equal(at(44, false), "ppnww");
  assert.equal(at(60, false), "ppppn");      // 沒跑 AI：60 以後還在收尾，不可以全部打勾
  assert.equal(at(80, true), "ppppppnw");
  assert.equal(at(100, true), "pppppppp");
});

const s = (score, cats = { secrets: 1 }, note = "") => ({ id: "x", repo_id: "r", score, category_scores: cats, coverage: { duplication: { status: "done", note } }, created_at: "" });
test("分數變化只比檢查範圍一樣的", () => {
  assert.deepEqual(scoreHistory([s(90), s(70), s(50)]), [50, 70, 90]);
  assert.deepEqual(scoreHistory([s(90), s(40, { secrets: 1, auth: 1 }), s(50)]), [50, 90]);
  assert.deepEqual(scoreHistory([s(90), s(50, { secrets: 1 }, "只跑了規則（找到 1 個）")]), [90]);
  assert.deepEqual(scoreHistory([s(5), s(4), s(3), s(2), s(1)]), [2, 3, 4, 5]);
  assert.deepEqual(scoreHistory([]), []);
});

test("專案狀態：沒檢查到登入與權限，不可以寫成正常", () => {
  const last = (sum, auth) => ({ status: "done", summary: { critical: 0, high: 0, medium: 0, low: 0, ...sum }, coverage: auth ? { auth: { status: auth, note: "" } } : null });
  for (const a of ["skipped", "failed", "partial", undefined]) assert.equal(repoState(last({}, a)), "partial");
  assert.equal(repoState(last({}, "done")), "normal");
  assert.equal(repoState(last({}, "not_applicable")), "normal");
  assert.equal(repoState(last({ high: 1 }, "done")), "abnormal");
  assert.equal(repoState(last({ low: 1 }, "done")), "watch");
  assert.equal(repoState({ status: "failed", summary: null }), "failed");
  assert.equal(repoState({ status: "queued", summary: null }), "running");
  assert.equal(repoState(null), "never");
});
