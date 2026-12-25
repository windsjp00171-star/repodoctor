-- 每個問題記下「是哪一條規則抓到的」（例如 database.rls_disabled、ai.auth），
-- 報告的「白話小教室」才能逐條講名詞、風險和成因。
-- 舊資料這一欄是空的，網站會退回照類別的說明。
-- 權限沿用 findings 的整表設定（本人只能讀自己的），不需要另外寫 policy。
-- 回復：alter table public.findings drop column if exists rule_id;
alter table public.findings add column if not exists rule_id text;
