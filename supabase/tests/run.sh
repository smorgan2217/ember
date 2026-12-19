#!/usr/bin/env bash
# Runs the migrations and database rule tests against a throwaway local Postgres.
# Needs Postgres 15+ installed (initdb, pg_ctl, psql). Usage: bash supabase/tests/run.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
bin="$(dirname "$(command -v pg_ctl 2>/dev/null || ls /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")"
data="$(mktemp -d)"
port=54329

"$bin/initdb" -D "$data" -U postgres --auth=trust >/dev/null
"$bin/pg_ctl" -D "$data" -o "-p $port -k $data" -l "$data/log" start >/dev/null
trap '"$bin/pg_ctl" -D "$data" stop -m immediate >/dev/null 2>&1; rm -rf "$data"' EXIT

psql_() { psql -h "$data" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

psql_ -f "$here/supabase-stub.sql"
for f in "$root"/supabase/migrations/*.sql; do psql_ -f "$f"; done
psql_ -f "$here/rls.test.sql"
