#!/usr/bin/env bash
# Checks deploy/staging/grants.sql on a migrated local database (D1 plan § 14, L4):
# liquor_app may read and append to "AuditLog" but is refused UPDATE, DELETE, TRUNCATE and
# disabling the trigger by privileges, before the trigger runs. It creates the made-up role
# liquor_app (NOLOGIN), and drops it at the end; every check runs in a rolled-back transaction.
# Needs DATABASE_URL on localhost as a role that can CREATE ROLE (the CI service user, or
# the local container's). Run: bash deploy/staging/test/grants.test.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
GRANTS="$HERE/../grants.sql"
PRISMA="${PRISMA:-pnpm exec prisma}"

case "${DATABASE_URL:-}" in
  postgresql://*@localhost:* | postgresql://*@127.0.0.1:*) ;;
  *)
    printf 'grants.test: DATABASE_URL must point at a local test database\n' >&2
    exit 2
    ;;
esac

failures=0
OUT=""

fail() {
  printf 'FAIL: %s\n' "$*"
  failures=$((failures + 1))
}

# Runs SQL from stdin; the output, errors included, lands in $OUT.
sql() {
  local rc=0
  OUT="$($PRISMA db execute --stdin 2>&1)" || rc=$?
  return "$rc"
}

# Runs one statement as liquor_app inside a transaction that is always rolled back.
as_app() {
  # A here-string, not a pipe, so sql runs in this shell and $OUT survives.
  sql <<<"$(printf 'BEGIN;\nSET LOCAL ROLE liquor_app;\n%s\nROLLBACK;\n' "$1")"
}

allowed() {
  local what="$1" stmt="$2"
  if as_app "$stmt"; then
    printf 'ok: liquor_app may %s\n' "$what"
  else
    fail "liquor_app should be allowed to $what: $OUT"
  fi
}

denied() {
  local what="$1" stmt="$2" expect="$3"
  if as_app "$stmt"; then
    fail "liquor_app should not be able to $what"
  elif [[ "$OUT" == *"$expect"* ]]; then
    printf 'ok: liquor_app may not %s\n' "$what"
  else
    fail "$what was refused, but not with \"$expect\": $OUT"
  fi
}

cleanup() {
  sql <<'SQL' || printf 'grants.test: could not drop the test role: %s\n' "$OUT" >&2
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'liquor_app') THEN
    DROP OWNED BY liquor_app;
    DROP ROLE liquor_app;
  END IF;
END
$$;
SQL
}

# Never adopt or drop a liquor_app role this test did not create.
if ! sql <<'SQL'; then
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'liquor_app') THEN
    RAISE EXCEPTION 'role liquor_app already exists on this server';
  END IF;
END
$$;
CREATE ROLE liquor_app NOLOGIN;
SQL
  printf 'grants.test: %s\n' "$OUT" >&2
  exit 2
fi
trap cleanup EXIT

# Applied twice: a re-run must succeed too.
for run in 1 2; do
  if ! $PRISMA db execute --file "$GRANTS" >/dev/null; then
    fail "grants.sql failed on run $run"
  fi
done

allowed 'insert into "AuditLog"' \
  "INSERT INTO \"AuditLog\" (id, action, \"entityType\", \"entityId\") VALUES ('grants-test', 'grants-test', 'grants-test', 'grants-test');"
allowed 'read "AuditLog"' 'SELECT count(*) FROM "AuditLog";'
allowed 'update other tables' 'UPDATE "user" SET name = name WHERE false;'
allowed 'delete from other tables' 'DELETE FROM "user" WHERE false;'

# The C1a Comptroller tables get full DML from grants.sql's ALL TABLES grant, with no edit there.
for table in MixedBeverageReceipt FranchiseTaxpayer; do
  for privilege in SELECT INSERT UPDATE DELETE; do
    # db execute prints no query results, so a missing privilege raises instead.
    if sql <<<"DO \$\$ BEGIN IF NOT has_table_privilege('liquor_app', '\"$table\"', '$privilege') THEN RAISE EXCEPTION 'missing'; END IF; END \$\$;"; then
      printf 'ok: liquor_app holds %s on "%s"\n' "$privilege" "$table"
    else
      fail "liquor_app should hold $privilege on \"$table\": $OUT"
    fi
  done
done
allowed 'update "MixedBeverageReceipt"' 'UPDATE "MixedBeverageReceipt" SET "permitNumber" = "permitNumber" WHERE false;'
allowed 'delete from "FranchiseTaxpayer"' 'DELETE FROM "FranchiseTaxpayer" WHERE false;'

denied 'update "AuditLog"' 'UPDATE "AuditLog" SET action = action WHERE false;' \
  'permission denied for table AuditLog'
denied 'delete from "AuditLog"' 'DELETE FROM "AuditLog" WHERE false;' \
  'permission denied for table AuditLog'
denied 'truncate "AuditLog"' 'TRUNCATE "AuditLog";' \
  'permission denied for table AuditLog'
denied 'disable the AuditLog trigger' 'ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;' \
  'must be owner of table AuditLog'
denied 'read the migration history' 'SELECT count(*) FROM "_prisma_migrations";' \
  'permission denied for table _prisma_migrations'

if [ "$failures" -gt 0 ]; then
  printf '%d grants check(s) failed\n' "$failures"
  exit 1
fi
printf 'all grants checks passed\n'
