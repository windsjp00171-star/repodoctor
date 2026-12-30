import assert from "node:assert/strict";
import { test } from "node:test";

const { judge } = await import("../lib/sheet.ts");
const f = (severity, category = "auth") => ({ severity, category });
const report = (findings, status, score = 100) => ({ findings, category_scores: { auth: score }, coverage: status ? { auth: { status, note: "" } } : {} });
const of = (...a) => judge(report(...a), "auth").judgement;

test("沒檢查到、只查一部分、細節已刪除，都不可以寫成正常", () => {
  assert.equal(of([], "failed", null), "unchecked");
  assert.equal(of([], "skipped", null), "unchecked");
  assert.equal(of([], "partial"), "partial");
  assert.equal(judge(report([], "done"), "auth", true).judgement, "expired");
  assert.equal(of([], "not_applicable", null), "na");
  assert.equal(of([], "done"), "normal");
  assert.equal(of([]), "normal");
});

test("判定看最嚴重的那一項，別類的問題不算進來", () => {
  assert.equal(of([f("low"), f("high")], "done"), "abnormal");
  assert.equal(of([f("medium"), f("low")], "partial"), "watch");
  assert.equal(of([f("critical", "secrets")], "done"), "normal");
  assert.deepEqual(judge(report([f("low"), f("critical")], "done"), "auth").found.map((x) => x.severity), ["critical", "low"]);
});
