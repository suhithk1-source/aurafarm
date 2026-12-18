#!/usr/bin/env bash
# Builds the two paste-into-Supabase SQL files from the migrations and the seed:
#   supabase/setup.sql   a fresh project: every migration + scoring rules, schedule, question bank
#   supabase/update.sql  an existing project: the migrations since 2026-12-16 + a fresh seed
# Usage: scripts/build-setup-sql.sh [lastDay=800]
set -euo pipefail
cd "$(dirname "$0")/.."
LAST=${1:-800}
SEED=$(npx vite-node scripts/stats-seed.ts 1 "$LAST")
{
  echo "-- AuraFarm (fresh project): paste this whole file into Supabase › SQL Editor › Run."
  for f in supabase/migrations/*.sql; do cat "$f"; echo; done
  echo "$SEED"
} > supabase/setup.sql
{
  echo "-- AuraFarm update (project already set up with an earlier setup.sql):"
  echo "-- paste this whole file into Supabase › SQL Editor › Run. Safe to run more than once."
  echo "-- Adds the question bank and answer database, switches ranks to percentiles among each day's"
  echo "-- finishers (scoring version 3: results no longer carry a rank; a day's counts freeze when it"
  echo "-- closes), moves every harvest to midnight New York time and loads the daily questions."
  echo "-- Deploy the matching build at the same time: the server then accepts scoring version 3 only."
  cat supabase/migrations/20261216000000_answer_validation.sql
  echo
  cat supabase/migrations/20261218000000_percentile_ranks.sql
  echo
  echo "$SEED"
} > supabase/update.sql
wc -c supabase/setup.sql supabase/update.sql
