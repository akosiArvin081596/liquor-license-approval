#!/usr/bin/env bash
# One-time database role setup for staging (docs/DEPLOYMENT.md setup step 5). Lives in the app
# directory next to .env, create-roles.sql and docker-compose.yml. Run: bash create-roles.sh
# The passwords go from .env into this script's environment and on to psql's stdin session via
# \getenv, so they never appear on a command line, in the output or in shell history.
set -euo pipefail
cd "$(dirname "$0")"

APP_PW="$(sed -n 's#^DATABASE_URL="\{0,1\}postgresql://liquor_app:\([^@]*\)@.*#\1#p' .env)"
MIGRATE_PW="$(sed -n 's#^MIGRATE_DATABASE_URL="\{0,1\}postgresql://liquor_migrate:\([^@]*\)@.*#\1#p' .env)"
# Explicit checks: under set -e, a failed test that isn't last in an && list doesn't stop the script.
if [ -z "$APP_PW" ] || [ -z "$MIGRATE_PW" ]; then
  echo "create-roles: DATABASE_URL (liquor_app) and MIGRATE_DATABASE_URL (liquor_migrate) in .env must each carry a password" >&2
  exit 1
fi

# The compose file requires both image variables; this step uses neither.
export APP_PW MIGRATE_PW APP_IMAGE=none TOOLS_IMAGE=none
docker compose up -d --wait db
docker compose exec -T -e APP_PW -e MIGRATE_PW db \
  sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <create-roles.sql
echo "create-roles: done"
