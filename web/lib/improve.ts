// 「幫你改善」的計算：和上一次健檢比較、挑出最該加強的類別。純函式，方便測試。
import { copy } from "./copy";
import type { Finding, Report, Severity } from "./types";

export interface Previous {
  score: number | null;
  created_at: string;
  category_scores: Report["category_scores"];
  coverage: Report["coverage"];
  findings: Pick<Finding, "fingerprint" | "title" | "severity" | "category" | "source" | "file_path">[];
}

export interface Item { title: string; severity: Severity; ai: boolean }

export interface Progress {
  scoreDelta: number | null;
  scopeChanged: boolean;   // 兩次檢查的項目不一樣（例如這次多了 AI 健檢）：分數不能直接相減
  fixed: Item[];
  added: Item[];
  remaining: Item[];
}

type Checked = Pick<Report, "category_scores" | "coverage">;

/** 「重複與散落」沒跑 AI 時也有分數（只跑了規則），要另外認。文字由 worker/cli.py 寫入。 */
export const rulesOnly = (r: Checked) => !!r.coverage.duplication?.note.startsWith("只跑了規則");

function checked(r: Checked, category: string, source: Finding["source"]): boolean {
  if (r.category_scores[category] == null) return false;
  return !(category === "duplication" && source === "ai" && rulesOnly(r));
}

type Comparable = Previous["findings"][number];

/** 找出這次和上次是同一個的問題，回傳 [上次的, 這次的]。
 *  AI 每次取的名稱可能不同，fingerprint 會跟著變：同類別、同檔案的就當成同一個。寧可說「還沒修」，也不要誤報「修好了」。 */
function samePairs(prev: Comparable[], now: Comparable[]): [Comparable, Comparable][] {
  const pairs: [Comparable, Comparable][] = [];
  const left = new Set(prev), right = new Set(now);
  const match = (same: (a: Comparable, b: Comparable) => boolean) => {
    for (const b of right) {
      const a = [...left].find((x) => same(x, b));
      if (a) { pairs.push([a, b]); left.delete(a); right.delete(b); }
    }
  };
  match((a, b) => a.fingerprint === b.fingerprint);
  match((a, b) => a.source === "ai" && b.source === "ai" && a.category === b.category && !!a.file_path && a.file_path === b.file_path);
  return pairs;
}

/** 比對兩次健檢。只比兩次都有檢查的項目：沒檢查到不等於修好了，第一次檢查到也不等於新出現。 */
export function compare(prev: Previous, report: Report): Progress {
  const pairs = samePairs(prev.findings, report.findings);
  const kept = new Set(pairs.flat());
  const item = ({ title, severity, source }: Comparable): Item => ({ title, severity, ai: source === "ai" });
  const both = (f: Pick<Finding, "category" | "source">) => checked(prev, f.category, f.source) && checked(report, f.category, f.source);
  const scopeChanged = Object.keys(copy.categories).some((k) => checked(prev, k, "ai") !== checked(report, k, "ai"));
  return {
    scopeChanged,
    scoreDelta: !scopeChanged && prev.score != null && report.score != null ? report.score - prev.score : null,
    fixed: prev.findings.filter((f) => both(f) && !kept.has(f)).map(item),
    added: report.findings.filter((f) => both(f) && !kept.has(f)).map(item),
    remaining: pairs.map(([, f]) => item(f)),
  };
}

/** 分數最低、而且有問題的類別，最多兩個。沒檢查的類別（null）不算。 */
export function weakest(report: Report, max = 2): string[] {
  return Object.entries(report.category_scores)
    .filter(([k, v]) => v != null && v < 100 && copy.improve.directions[k])
    .sort((a, b) => (a[1] as number) - (b[1] as number))
    .slice(0, max)
    .map(([k]) => k);
}

export function claudeMdRules(categories: string[]): string {
  return [copy.improve.rulesHeader, ...categories.map((c) => copy.improve.directions[c].rule)].join("\n");
}
