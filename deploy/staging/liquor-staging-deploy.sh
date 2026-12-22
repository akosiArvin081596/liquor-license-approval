#!/usr/bin/env bash
# Pull-based staging deploy for Liquor License (docs/plans/D1-staging-deploy.md § 4).
# Installed as /usr/local/bin/liquor-staging-deploy and run by systemd as `liquor`:
#   liquor-staging-deploy deploy   every 5 min: deploy :staging if its digest changed
#   liquor-staging-deploy import   daily: run the TABC import on the deployed tools image
# It reaches only GHCR (outbound) and this app's own compose project.
set -euo pipefail

APP_DIR="${LIQUOR_APP_DIR:-/var/www/liquor-license-staging}"
STATE_DIR="${LIQUOR_STATE_DIR:-$APP_DIR/state}"
APP_REPO="ghcr.io/akosiarvin081596/liquor-license-approval-app"
TOOLS_REPO="ghcr.io/akosiarvin081596/liquor-license-approval-tools"
HEALTH_URL="${LIQUOR_HEALTH_URL:-http://127.0.0.1:3110/sign-in}"
HEALTH_TIMEOUT="${LIQUOR_HEALTH_TIMEOUT:-60}"
HEALTH_INTERVAL="${LIQUOR_HEALTH_INTERVAL:-2}"
IMPORT_LOCK_WAIT="${LIQUOR_IMPORT_LOCK_WAIT:-900}"

CURRENT="$STATE_DIR/current.env"
PREVIOUS="$STATE_DIR/previous.env"
FAILED="$STATE_DIR/failed.env"

log() { printf 'liquor-staging-deploy: %s\n' "$*"; }

compose() {
  docker compose --project-directory "$APP_DIR" -f "$APP_DIR/docker-compose.yml" "$@"
}

# The repo@sha256 reference a pulled tag resolves to.
digest_ref() {
  local repo="$1" ref
  ref="$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$repo:staging" | grep -m1 "^$repo@sha256:" || true)"
  if [ -z "$ref" ]; then
    log "no digest for $repo:staging"
    return 1
  fi
  printf '%s\n' "$ref"
}

# Reads APP_IMAGE and TOOLS_IMAGE from a state file without sourcing it.
read_state() {
  local file="$1"
  STATE_APP="$(sed -n 's/^APP_IMAGE=//p' "$file")"
  STATE_TOOLS="$(sed -n 's/^TOOLS_IMAGE=//p' "$file")"
}

write_state() {
  local file="$1" app="$2" tools="$3" tmp
  tmp="$(mktemp "$STATE_DIR/.state.XXXXXX")"
  printf 'APP_IMAGE=%s\nTOOLS_IMAGE=%s\n' "$app" "$tools" >"$tmp"
  mv "$tmp" "$file"
}

healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT)) code
  while [ "$SECONDS" -lt "$deadline" ]; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL" || true)"
    if [ "$code" = "200" ]; then
      return 0
    fi
    sleep "$HEALTH_INTERVAL"
  done
  return 1
}

# Removes this app's images other than the ones to keep, by repository name only.
prune() {
  local keep="$1" repo line ref id
  for repo in "$APP_REPO" "$TOOLS_REPO"; do
    docker image ls --digests --format '{{.Repository}}@{{.Digest}} {{.ID}}' "$repo" | while read -r line; do
      ref="${line%% *}"
      id="${line##* }"
      case " $keep " in
        *" $ref "*) ;;
        *)
          if [ "${ref##*@}" != "<none>" ]; then
            docker image rm "$ref" >/dev/null 2>&1 || log "could not remove $ref ($id)"
          fi
          ;;
      esac
    done
  done
}

deploy() {
  local new_app new_tools old_app="" old_tools="" prev_app="" prev_tools=""

  docker pull --quiet "$APP_REPO:staging" >/dev/null
  docker pull --quiet "$TOOLS_REPO:staging" >/dev/null
  new_app="$(digest_ref "$APP_REPO")"
  new_tools="$(digest_ref "$TOOLS_REPO")"

  # :staging keeps pointing at a pair that failed its health check until a new publish or a
  # rollback dispatch moves it; without this, every timer run would replace the working app again.
  if [ -f "$FAILED" ]; then
    read_state "$FAILED"
    if [ "$new_app" = "$STATE_APP" ] && [ "$new_tools" = "$STATE_TOOLS" ]; then
      log "FAILED: skipping known-bad $new_app (state/failed.env); publish a fix or dispatch a rollback"
      return 1
    fi
  fi

  if [ -f "$CURRENT" ]; then
    read_state "$CURRENT"
    old_app="$STATE_APP"
    old_tools="$STATE_TOOLS"
  fi
  if [ "$new_app" = "$old_app" ] && [ "$new_tools" = "$old_tools" ]; then
    log "no change ($new_app)"
    return 0
  fi

  log "deploying $new_app and $new_tools"
  docker pull --quiet "$new_app" >/dev/null
  docker pull --quiet "$new_tools" >/dev/null
  export APP_IMAGE="$new_app" TOOLS_IMAGE="$new_tools"

  if ! compose run --rm migrate; then
    log "FAILED: migrate exited non-zero; the running app is unchanged"
    return 1
  fi
  # As the owner, after every migrate, so tables a migration adds reach liquor_app (L4).
  if ! compose run --rm migrate node_modules/.bin/prisma db execute --file deploy/staging/grants.sql; then
    log "FAILED: grants.sql exited non-zero; the running app is unchanged"
    return 1
  fi
  if compose up -d app && healthy; then
    if [ -n "$old_app" ]; then
      write_state "$PREVIOUS" "$old_app" "$old_tools"
    fi
    write_state "$CURRENT" "$new_app" "$new_tools"
    rm -f "$FAILED"
    if [ -f "$PREVIOUS" ]; then
      read_state "$PREVIOUS"
      prev_app="$STATE_APP"
      prev_tools="$STATE_TOOLS"
    fi
    prune "$new_app $new_tools $prev_app $prev_tools"
    log "deployed $new_app"
    return 0
  fi

  log "FAILED: the app did not start, or $HEALTH_URL did not return 200 within ${HEALTH_TIMEOUT}s"
  write_state "$FAILED" "$new_app" "$new_tools"
  if [ -z "$old_app" ]; then
    log "no previous deploy to go back to"
    return 1
  fi
  export APP_IMAGE="$old_app" TOOLS_IMAGE="$old_tools"
  if ! compose up -d app; then
    log "FAILED: rollback to $old_app did not start"
    return 1
  fi
  # The old app now runs on the new schema, so it can be broken too (DEPLOYMENT.md).
  if healthy; then
    log "rolled back to $old_app"
  else
    log "FAILED: rollback unhealthy: $old_app did not return 200 within ${HEALTH_TIMEOUT}s"
  fi
  return 1
}

run_import() {
  if [ ! -f "$CURRENT" ]; then
    log "FAILED: nothing deployed yet, so there is no tools image to import with"
    return 1
  fi
  read_state "$CURRENT"
  export APP_IMAGE="$STATE_APP" TOOLS_IMAGE="$STATE_TOOLS"
  log "importing with $TOOLS_IMAGE"
  compose run --rm import
}

main() {
  local mode="${1:-deploy}"
  mkdir -p "$STATE_DIR"
  exec 9>"$STATE_DIR/deploy.lock"
  case "$mode" in
    deploy)
      # A deploy or import already running: skip; the next timer run tries again.
      if ! flock -n 9; then
        log "another run holds the lock; skipping"
        return 0
      fi
      deploy
      ;;
    import)
      if ! flock -w "$IMPORT_LOCK_WAIT" 9; then
        log "FAILED: lock still held after ${IMPORT_LOCK_WAIT}s"
        return 1
      fi
      run_import
      ;;
    *)
      log "usage: liquor-staging-deploy [deploy|import]"
      return 2
      ;;
  esac
}

main "$@"
