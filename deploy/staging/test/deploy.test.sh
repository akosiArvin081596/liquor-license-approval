#!/usr/bin/env bash
# Decision-logic test for liquor-staging-deploy, with stubbed docker, curl and flock.
# Nothing here touches Docker, the network or a server. Run: bash deploy/staging/test/deploy.test.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPT="$HERE/../liquor-staging-deploy.sh"
APP_REPO="ghcr.io/akosiarvin081596/liquor-license-approval-app"
TOOLS_REPO="ghcr.io/akosiarvin081596/liquor-license-approval-tools"
# Made-up digests.
D1="sha256:1111111111111111111111111111111111111111111111111111111111111111"
D2="sha256:2222222222222222222222222222222222222222222222222222222222222222"

failures=0
WORK=""

fail() {
  printf 'FAIL: %s\n' "$*"
  failures=$((failures + 1))
}

setup() {
  WORK="$(mktemp -d)"
  mkdir -p "$WORK/bin" "$WORK/app/state"
  : >"$WORK/calls.log"

  cat >"$WORK/bin/docker" <<'STUB'
#!/usr/bin/env bash
printf 'docker %s | APP_IMAGE=%s\n' "$*" "${APP_IMAGE:-}" >>"$STUB_WORK/calls.log"
case "$1 ${2:-}" in
  "image inspect")
    ref="${*: -1}"
    case "$ref" in
      *-app:staging) printf '%s@%s\n' "${ref%:staging}" "$STUB_APP_DIGEST" ;;
      *-tools:staging) printf '%s@%s\n' "${ref%:staging}" "$STUB_TOOLS_DIGEST" ;;
    esac
    ;;
  "compose "*)
    case "$*" in
      *"run --rm migrate "*"db execute --file deploy/staging/grants.sql"*) [ "${STUB_GRANTS:-ok}" = ok ] || exit 1 ;;
      *"run --rm migrate"*) [ "${STUB_MIGRATE:-ok}" = ok ] || exit 1 ;;
    esac
    ;;
esac
exit 0
STUB

  cat >"$WORK/bin/curl" <<'STUB'
#!/usr/bin/env bash
printf 'curl %s\n' "$*" >>"$STUB_WORK/calls.log"
if [ "${STUB_HEALTH:-ok}" = ok ]; then printf '200'; else printf '502'; fi
STUB

  cat >"$WORK/bin/flock" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
  chmod +x "$WORK/bin/docker" "$WORK/bin/curl" "$WORK/bin/flock"
}

teardown() {
  rm -rf "$WORK"
}

run_script() {
  PATH="$WORK/bin:$PATH" \
    STUB_WORK="$WORK" \
    LIQUOR_APP_DIR="$WORK/app" \
    LIQUOR_HEALTH_TIMEOUT=2 \
    LIQUOR_HEALTH_INTERVAL=1 \
    bash "$SCRIPT" "$@" >"$WORK/out.log" 2>&1
}

seed_current() {
  printf 'APP_IMAGE=%s@%s\nTOOLS_IMAGE=%s@%s\n' "$APP_REPO" "$1" "$TOOLS_REPO" "$1" >"$WORK/app/state/current.env"
}

test_unchanged_digest_is_a_no_op() {
  setup
  seed_current "$D1"
  if ! STUB_APP_DIGEST="$D1" STUB_TOOLS_DIGEST="$D1" run_script deploy; then
    fail "unchanged: exit non-zero"
  fi
  if grep -q 'compose' "$WORK/calls.log"; then
    fail "unchanged: compose was called"
  fi
  grep -q 'no change' "$WORK/out.log" || fail "unchanged: no 'no change' log line"
  teardown
}

test_new_digest_deploys_and_records_it() {
  setup
  seed_current "$D1"
  if ! STUB_APP_DIGEST="$D2" STUB_TOOLS_DIGEST="$D2" run_script deploy; then
    fail "new digest: exit non-zero"
  fi
  grep -q "compose .*run --rm migrate | APP_IMAGE=$APP_REPO@$D2" "$WORK/calls.log" || fail "new digest: migrate not run on the new images"
  grep -q "compose .*up -d app | APP_IMAGE=$APP_REPO@$D2" "$WORK/calls.log" || fail "new digest: app not started on the new image"
  local order
  order="$(grep -E 'compose .*(run --rm migrate|up -d app)' "$WORK/calls.log" | sed -E 's/.*(db execute --file deploy\/staging\/grants\.sql|run --rm migrate|up -d app).*/\1/' | tr '\n' ',')"
  [ "$order" = "run --rm migrate,db execute --file deploy/staging/grants.sql,up -d app," ] ||
    fail "new digest: expected migrate, then grants.sql, then the app; got: $order"
  grep -q "^APP_IMAGE=$APP_REPO@$D2$" "$WORK/app/state/current.env" || fail "new digest: current.env not updated"
  grep -q "^APP_IMAGE=$APP_REPO@$D1$" "$WORK/app/state/previous.env" || fail "new digest: previous.env does not hold the old digest"
  teardown
}

test_failed_health_check_goes_back_to_previous_digest() {
  setup
  seed_current "$D1"
  if STUB_APP_DIGEST="$D2" STUB_TOOLS_DIGEST="$D2" STUB_HEALTH=fail run_script deploy; then
    fail "unhealthy: exit zero"
  fi
  local last_up
  last_up="$(grep 'compose .*up -d app' "$WORK/calls.log" | tail -1)"
  case "$last_up" in
    *"APP_IMAGE=$APP_REPO@$D1") ;;
    *) fail "unhealthy: last 'up -d app' was not on the previous digest: $last_up" ;;
  esac
  grep -q "^APP_IMAGE=$APP_REPO@$D1$" "$WORK/app/state/current.env" || fail "unhealthy: current.env moved off the previous digest"
  grep -q 'rolled back' "$WORK/out.log" || fail "unhealthy: no 'rolled back' log line"
  teardown
}

test_failed_migrate_leaves_the_app_alone() {
  setup
  seed_current "$D1"
  if STUB_APP_DIGEST="$D2" STUB_TOOLS_DIGEST="$D2" STUB_MIGRATE=fail run_script deploy; then
    fail "migrate failure: exit zero"
  fi
  if grep -q 'up -d app' "$WORK/calls.log"; then
    fail "migrate failure: the app was restarted"
  fi
  grep -q "^APP_IMAGE=$APP_REPO@$D1$" "$WORK/app/state/current.env" || fail "migrate failure: current.env changed"
  teardown
}

test_failed_grants_leaves_the_app_alone() {
  setup
  seed_current "$D1"
  if STUB_APP_DIGEST="$D2" STUB_TOOLS_DIGEST="$D2" STUB_GRANTS=fail run_script deploy; then
    fail "grants failure: exit zero"
  fi
  if grep -q 'up -d app' "$WORK/calls.log"; then
    fail "grants failure: the app was restarted"
  fi
  grep -q "^APP_IMAGE=$APP_REPO@$D1$" "$WORK/app/state/current.env" || fail "grants failure: current.env changed"
  teardown
}

test_import_uses_the_deployed_tools_image() {
  setup
  seed_current "$D1"
  if ! run_script import; then
    fail "import: exit non-zero"
  fi
  grep -q "compose .*run --rm import | APP_IMAGE=$APP_REPO@$D1" "$WORK/calls.log" || fail "import: not run with the deployed images"
  teardown
}

test_import_before_any_deploy_fails() {
  setup
  if run_script import; then
    fail "import with nothing deployed: exit zero"
  fi
  teardown
}

test_unchanged_digest_is_a_no_op
test_new_digest_deploys_and_records_it
test_failed_health_check_goes_back_to_previous_digest
test_failed_migrate_leaves_the_app_alone
test_failed_grants_leaves_the_app_alone
test_import_uses_the_deployed_tools_image
test_import_before_any_deploy_fails

if [ "$failures" -gt 0 ]; then
  printf '%s failure(s)\n' "$failures"
  exit 1
fi
printf 'deploy script: all tests passed\n'
