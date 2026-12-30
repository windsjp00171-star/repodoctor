#!/usr/bin/env bash
# 在一般 Postgres 上跑 migration ＋ RLS 測試。用法：PGHOST=/tmp PGPORT=55432 PGUSER=postgres bash supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=rd_rls_test
psql -qX -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -qX -v ON_ERROR_STOP=1 -d $DB -f tests/supabase_stub.sql
# 照檔名順序跑全部 migration（不要手寫清單：新增的 migration 忘了加進來，測試就等於沒驗到它）
for f in migrations/*.sql; do psql -qX -v ON_ERROR_STOP=1 -d $DB -f "$f"; done
psql -qX -v ON_ERROR_STOP=1 -d $DB -tA -f tests/rls_test.sql
psql -qX -v ON_ERROR_STOP=1 -d $DB -tA -f tests/ai_testers_test.sql
psql -qX -v ON_ERROR_STOP=1 -d $DB -tA -f tests/orders_test.sql
