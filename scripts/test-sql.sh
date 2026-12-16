#!/usr/bin/env bash
# Runs the Supabase migration and its tests against a throwaway local Postgres database.
#   PGUSER=postgres scripts/test-sql.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=aurafarm_stats_test
dropdb --if-exists "$DB" && createdb "$DB"
npx vite-node scripts/stats-seed.ts 1 40 > /tmp/aurafarm-seed.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/auth_stub.sql $(printf -- "-f %s " supabase/migrations/*.sql) -f /tmp/aurafarm-seed.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/harvest_stats.test.sql -f supabase/tests/answer_validation.test.sql -t 2>&1 | grep -E 'ok  |FAIL|ERROR|PASSED' | sed 's/^psql:[^ ]* NOTICE:  //'
dropdb "$DB"
