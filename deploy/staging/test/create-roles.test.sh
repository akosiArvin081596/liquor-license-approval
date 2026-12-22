#!/usr/bin/env bash
# Checks the staging role setup and the import memory limit (docs/plans/D1-vps-must-fix.md):
#   1. create-roles.sh stops before any docker call when either password is missing (L-A);
#   2. create-roles.sql turns statement logging off before any password, runs twice without
#      error, and leaves both roles able to log in and liquor_migrate owning the database (L-B);
#   3. the import service carries a 1536 MB memory limit (L-C) and a 1024 MB Node heap.
# Part 1 stubs docker. Part 2 needs DATABASE_URL on localhost as a role that can CREATE ROLE and
# CREATE DATABASE (the CI service user, or the local container's); it creates the made-up roles
# liquor_app and liquor_migrate and the scratch database ci_roles, and drops all three at the end.
# Made-up passwords only. Run: bash deploy/staging/test/create-roles.test.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
STAGING="$HERE/.."
failures=0
WORK="$(mktemp -d)"

fail() {
  printf 'FAIL: %s\n' "$*"
  failures=$((failures + 1))
}

# ---- 1. The password guard (stubbed docker; no Docker, database or network) ----
mkdir -p "$WORK/app" "$WORK/bin"
cp "$STAGING/create-roles.sh" "$STAGING/create-roles.sql" "$WORK/app/"
cat >"$WORK/bin/docker" <<'STUB'
#!/usr/bin/env bash
printf 'docker %s\n' "$*" >>"$STUB_LOG"
STUB
chmod +x "$WORK/bin/docker"

# Runs create-roles.sh with a made-up .env; sets RC and CALLS.
run_guard() {
  printf '%s\n' "$@" >"$WORK/app/.env"
  : >"$WORK/calls.log"
  RC=0
  STUB_LOG="$WORK/calls.log" PATH="$WORK/bin:$PATH" bash "$WORK/app/create-roles.sh" >/dev/null 2>&1 || RC=$?
  CALLS="$(cat "$WORK/calls.log")"
}

run_guard 'DATABASE_URL=postgresql://liquor_app:@db:5432/x' \
  'MIGRATE_DATABASE_URL=postgresql://liquor_migrate:made-up-migrate@db:5432/x'
[ "$RC" -ne 0 ] || fail "guard: an empty app password must stop the script"
[ -z "$CALLS" ] || fail "guard: docker was called with an empty app password: $CALLS"

run_guard 'DATABASE_URL=postgresql://liquor_app:made-up-app@db:5432/x' \
  'MIGRATE_DATABASE_URL=postgresql://liquor_migrate:@db:5432/x'
[ "$RC" -ne 0 ] || fail "guard: an empty migrate password must stop the script"
[ -z "$CALLS" ] || fail "guard: docker was called with an empty migrate password: $CALLS"

run_guard 'DATABASE_URL=postgresql://liquor_app:made-up-app@db:5432/x'
[ "$RC" -ne 0 ] || fail "guard: a missing MIGRATE_DATABASE_URL must stop the script"
[ -z "$CALLS" ] || fail "guard: docker was called without MIGRATE_DATABASE_URL: $CALLS"

run_guard 'DATABASE_URL="postgresql://liquor_app:made-up-app@db:5432/x"' \
  'MIGRATE_DATABASE_URL="postgresql://liquor_migrate:made-up-migrate@db:5432/x"'
[ "$RC" -eq 0 ] || fail "guard: both passwords set, the script must run (exit $RC)"
case "$CALLS" in
  *"exec -T -e APP_PW -e MIGRATE_PW db"*) ;;
  *) fail "guard: both passwords set, expected the psql exec, got: $CALLS" ;;
esac

# ---- 2. The SQL, through psql, on a scratch database ----
case "${DATABASE_URL:-}" in
  postgresql://*@localhost:* | postgresql://*@127.0.0.1:*) ;;
  *)
    printf 'create-roles.test: DATABASE_URL must point at a local test database\n' >&2
    exit 2
    ;;
esac
command -v psql >/dev/null || { printf 'create-roles.test: psql is required\n' >&2; exit 2; }

SQL="$STAGING/create-roles.sql"
first_line() { grep -n -m1 "$1" "$SQL" | cut -d: -f1 || true; }
log_line="$(first_line '^SET log_min_error_statement = panic;')"
stmt_line="$(first_line '^SET log_statement = .none.;')"
pw_line="$(first_line 'PASSWORD')"
if [ -z "$log_line" ] || [ -z "$stmt_line" ] || [ -z "$pw_line" ] ||
  [ "$log_line" -ge "$pw_line" ] || [ "$stmt_line" -ge "$pw_line" ]; then
  fail "sql: log_min_error_statement = panic and log_statement = 'none' must come before any PASSWORD"
fi

ADMIN_URL="$DATABASE_URL"
ROLES_URL="${DATABASE_URL%/*}/ci_roles"
HOSTPORT="${DATABASE_URL#*@}"
HOSTPORT="${HOSTPORT%%/*}"
admin_sql() { psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -qtAX -c "$1"; }

existing="$(admin_sql "SELECT count(*) FROM pg_roles WHERE rolname IN ('liquor_app', 'liquor_migrate')")"
if [ "$existing" != "0" ]; then
  printf 'create-roles.test: liquor_app or liquor_migrate already exists here; this test creates and drops them\n' >&2
  exit 2
fi

cleanup() {
  admin_sql "DROP DATABASE IF EXISTS ci_roles" >/dev/null 2>&1 || true
  admin_sql "DROP ROLE IF EXISTS liquor_app" >/dev/null 2>&1 || true
  admin_sql "DROP ROLE IF EXISTS liquor_migrate" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
admin_sql "CREATE DATABASE ci_roles" >/dev/null

APP_PW="made-up-app-$RANDOM"
MIGRATE_PW="made-up-migrate-$RANDOM"
export APP_PW MIGRATE_PW POSTGRES_DB=ci_roles
for run in 1 2; do
  if ! out="$(psql "$ROLES_URL" -v ON_ERROR_STOP=1 -qX <"$SQL" 2>&1)"; then
    fail "sql: run $run failed: $out"
  fi
done

logins="$(admin_sql "SELECT string_agg(rolname || '=' || rolcanlogin, ',' ORDER BY rolname) FROM pg_roles WHERE rolname IN ('liquor_app', 'liquor_migrate')")"
[ "$logins" = "liquor_app=true,liquor_migrate=true" ] || fail "sql: expected both roles with LOGIN, got: $logins"
owner="$(admin_sql "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = 'ci_roles'")"
[ "$owner" = "liquor_migrate" ] || fail "sql: ci_roles should be owned by liquor_migrate, got: $owner"
for pair in "liquor_app:$APP_PW" "liquor_migrate:$MIGRATE_PW"; do
  if ! psql "postgresql://$pair@$HOSTPORT/ci_roles" -qtAX -c 'SELECT 1' >/dev/null 2>&1; then
    fail "sql: ${pair%%:*} cannot log in with the password the script set"
  fi
done

# ---- 3. The import memory limit and its Node heap ----
if command -v docker >/dev/null; then
  import_json="$(env -i PATH="$PATH" HOME="${HOME:-/tmp}" POSTGRES_USER=u POSTGRES_PASSWORD=p POSTGRES_DB=d \
    DATABASE_URL=x MIGRATE_DATABASE_URL=y BETTER_AUTH_SECRET=s BETTER_AUTH_URL=z APP_IMAGE=a TOOLS_IMAGE=t \
    docker compose -f "$STAGING/docker-compose.yml" --env-file /dev/null config --format json |
    jq -c '.services.import')"
  limit="$(jq -r '.mem_limit' <<<"$import_json")"
  [ "$limit" = "1610612736" ] || fail "compose: import mem_limit should be 1536m (1610612736 bytes), got: $limit"
  node_options="$(jq -r '.environment.NODE_OPTIONS' <<<"$import_json")"
  [ "$node_options" = "--max-old-space-size=1024" ] ||
    fail "compose: import NODE_OPTIONS should pin the heap at 1024 MB, got: $node_options"
else
  fail "compose: docker is required to read the import memory limit"
fi

if [ "$failures" -ne 0 ]; then
  printf '%d check(s) failed\n' "$failures"
  exit 1
fi
printf 'create-roles.test: all checks passed\n'
