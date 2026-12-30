// 對應 supabase/migrations/001_init.sql 的資料表。

export type Severity = "critical" | "high" | "medium" | "low";

export interface Finding {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  plain_explanation: string;
  advanced_explanation: string;
  fix_prompt: string;
  file_path: string | null;
  line: number | null;
  masked_snippet: string | null;
  source: "rule" | "ai";
  fingerprint: string;
  rule_id?: string | null;   // 008 之前的舊資料沒有
}

export interface ScanRow {
  id: string;
  repo_id: string;
  use_ai: boolean;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  stage: string | null;
  current_file: string | null;
  found: number;
  score: number | null;
  category_scores: Record<string, number | null> | null;
  summary: Record<Severity, number> | null;
  coverage: Record<string, { status: string; note: string; ignored?: string[] }> | null;
  meta: { project: string; files_scanned: number; languages: string[]; reason?: string } | null;   // 失敗時只有 reason（worker 的 _fail）
  token_usage: {
    total: { input_tokens: number; output_tokens: number; cost_usd: number; cost_twd: number };
    calls?: { provider?: string; model?: string; input_tokens?: number; output_tokens?: number }[];
  } | null;
  error: string | null;
  created_at: string;
  started_at?: string | null;
  finished_at: string | null;
}

export interface Repo {
  id: string;
  github_repo_id: number;
  full_name: string;
  language: string | null;
  auto_scan?: boolean;   // 009 之前沒有
  last_scan: (Pick<ScanRow, "id" | "status" | "score" | "summary" | "created_at">
    & { triggered_by?: "manual" | "auto"; meta?: { new_serious?: number } | null }
    & Partial<Pick<ScanRow, "category_scores" | "coverage">>) | null;
}

/** 報告頁用的形狀：一筆 scans ＋ 它的 findings。 */
export interface Report {
  project: string;
  score: number | null;
  category_scores: Record<string, number | null>;
  summary: Record<Severity, number>;
  coverage: Record<string, { status: string; note: string; ignored?: string[] }>;
  findings: Finding[];
  files_scanned: number;
  languages: string[];
  cost: { input_tokens: number; output_tokens: number; cost_usd: number; cost_twd: number };
}

/** 自己的訂單（RLS：只查得到自己的，也只能看）。 */
export interface Order {
  trade_no: string;
  status: "pending" | "paid" | "refunded";
  used_at: string | null;
  used_repo: number | null;   // GitHub 的 repo 編號
  recheck_used_at: string | null;
}

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low"];

export function toReport(scan: ScanRow, findings: Finding[]): Report {
  return {
    project: scan.meta?.project ?? "",
    score: scan.score,
    category_scores: scan.category_scores ?? {},
    summary: scan.summary ?? { critical: 0, high: 0, medium: 0, low: 0 },
    coverage: scan.coverage ?? {},
    findings: [...findings].sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity)),
    files_scanned: scan.meta?.files_scanned ?? 0,
    languages: scan.meta?.languages ?? [],
    cost: scan.token_usage?.total ?? { input_tokens: 0, output_tokens: 0, cost_usd: 0, cost_twd: 0 },
  };
}
