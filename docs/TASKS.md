# Liquor License Approval · task list

The lead keeps this list. Follow-ups and review Lows go here as neutral pointers.

## Open
- [ ] **QR code for TOTP enrollment.** Enrollment shows the setup key and an `otpauth://` link only. A QR code needs a package ask (with T1).
- [ ] **Docker image build** is not checked locally; D1 builds it on GitHub runners and checks it first.
- [ ] **Project CLAUDE.md "Commands" section** still says the commands live on `feat/c0-contract`. C0 merged 2026-12-22 (`9e26716`); update it through the command center.
- [ ] **Socrata app token** (Arvin's step: store it in 1Password). The first import runs without it (decision 2026-12-22); add it to the staging import once stored.
- [ ] **Phase C build** (`docs/plans/C-contacts.md`, approved 2026-12-22): C1a started 2026-12-22 after T3 merged; it plans first and waits for Arvin's yes. It needs a schema amendment from the lead and a section in T3's detail view. C1b also waits for the Comptroller key. C2 waits for the client's Hunter account and the Data Axle quote. C3 waits for the client's written DNC and consent confirmation.
- [ ] **Comptroller developer account** (Arvin's step, when C1b starts): create the free profile at `data-secure.comptroller.texas.gov` and store the API key.
- [ ] **Ask Deshorn:** count NY grocery and drug stores as leads, or not (1,130 or 1,510 a month; `docs/plans/C-contacts.md` § 2).
- [ ] **CI action upgrades and Dependabot** (D1 follow-up, Arvin "Yes to all 21", item 20): upgrade the SHA-pinned actions in `ci.yml` and `publish-staging.yml` to their current major versions, and add a Dependabot `github-actions` config. Dependabot PRs need Arvin's go to merge.
- [x] **Merge the licence-type label lists** (item 13): done in PR #13 (`3e4a93e`). TABC's names now sit in `src/lib/categories.ts` next to the category codes, with a test that every category code has a name.
- [ ] **Shared e2e sign-in helper** (lead): `e2e/shell.spec.ts`, T3's `e2e/leads.spec.ts` and T1's specs each carry a copy. Move it to one helper after wave 1.
- [ ] **Project CLAUDE.md commands** (lead): stage `pnpm import:tabc [--dataset=licenses|pending] [--allow-mass-removal]` for the project CLAUDE.md through the command center. The README has it.
- [ ] **Shell spec TOTP retry** (lead): `e2e/shell.spec.ts` can hit the 10-second TOTP rate-limit window (429) when tests enrol back to back. Retry once after the window, or fold it into the shared sign-in helper.
- [ ] **Import memory** (T2 and D1): the import peaked at 1.28 GB RSS on 130K made-up rows. Check the VPS headroom before the first import (setup step 6), and consider streaming the pages into the upsert to lower the peak.

### Must be fixed before the VPS server setup (command center, 2026-12-22)
The command center brings the server setup to Arvin only after these are merged.
- [x] **D1 L-A, before the VPS role setup runs** (`docs/DEPLOYMENT.md` "Creating the database roles"): the `[ -n "$APP_PW" ] && [ -n "$MIGRATE_PW" ]` guard does not stop the snippet under `set -e`, so an empty password can go on to `CREATE ROLE`. Use an explicit `if … then exit 1`.
- [x] **D1 L-B, before the VPS role setup runs** (same snippet): a failed `CREATE ROLE … PASSWORD` is logged with its statement, so the password can reach the db log. Set `log_min_error_statement = panic` for that session, and make role creation idempotent so a re-run does not fail.
- [x] **D1 L-C, before the first import runs on the VPS** (`deploy/staging/docker-compose.yml`): the `import` service has no `mem_limit`, so a runaway import can starve the app and database. Add a limit above the 1.28 GB peak.
Fixed in PR #12 (`docs/plans/D1-vps-must-fix.md`, approved by Arvin 2026-12-22): `deploy/staging/create-roles.sh` and `create-roles.sql`, `mem_limit: 1536m`, and `deploy/staging/test/create-roles.test.sh` in CI.

### PR #12 review Lows (review: GO, 2026-12-22; `chat-summaries/liquor-license-approval/2026-12-22-0925-ET-liquor-license-approval-pr12-d1-must-fix-review.md`)
- [x] **L1, heap under the 1536 MB limit:** fixed in PR #14. `import` now sets `NODE_OPTIONS=--max-old-space-size=1024`, and `create-roles.test.sh` checks it.
  - Local proof, 2026-12-22: 130K made-up licence rows from a fake SODA client, `node:24-alpine` under `--memory=1536m --memory-swap=1536m`.
    - With the setting: the first import succeeded in 75 s (130,000 inserted), and a re-run found 130,000 unchanged in 3 s. Peak RSS was 1173 MB, peak heap used 887 MB.
    - Without it: Node's default heap was about 768 MB, and the run died with "JavaScript heap out of memory" after about 52 s. It wrote no licence rows and left its `ImportRun` at `running`.
- [ ] **Import heap margin** (follow-up to L1): the 887 MB heap peak is 87% of the 1024 MB setting, measured on made-up rows with short values. Real rows may be larger. Watch the first VPS import's result. If memory is tight, stream the pages into the upsert (the import-memory item above), or raise both limits on Arvin's yes; the VPS had about 8.9 GiB free.
- [ ] **Stuck `ImportRun`:** a killed import leaves its `ImportRun` at `running`. Whether the next run or the portal's "as of" date handles that is not checked.
- [ ] **C1a for older licences, if Deshorn wants it:** match by TABC's `legacy_clp` too. That's about 9,600 more Comptroller matches on older licences (C1a plan § 2, `b82137a`). It needs a nullable `License.legacyClp` filled by T2's import: a schema contract commit, plus a one-time rewrite of about 130K rows that must not make old licences show as "new". Decided 2026-12-22 not to do it now.
- [ ] **Swap:** `memswap_limit` is not set, so if the VPS has swap (not checked), a runaway import can use swap before the limit stops it. Consider `memswap_limit: 1536m`.
- [ ] **L2** `deploy/staging/test/create-roles.test.sh`: the temp-dir trap is set late, so early exits leave it behind. The database-drop part of the trap can drop a `ci_roles` this run didn't create. Trap the temp dir right away, and refuse if `ci_roles` already exists.
- [ ] **L3** `docs/DEPLOYMENT.md` "Creating the database roles" claims more than the SQL sets. Add `SET log_min_duration_statement = -1;` (and to the ordering check), or narrow the sentence.
- [ ] **L4** `create-roles.test.sh` header: the local URL must be a superuser (the `SET log_*` lines need it).
- [ ] **L5** `deploy/staging/create-roles.sh`: two `DATABASE_URL` lines in `.env` give a joined password instead of a stop. Refuse a value that contains a newline.
- [ ] **L6** The test uses the host's psql (15+ for `\getenv`) rather than a container, as the plan said. CI's runner has it (run 51080375627); note it if the runner image changes.

### Wave-1 review Lows (2026-12-22; the reviews are in `chat-summaries/liquor-license-approval/`, files 0800, 0802, 0806, 0811, 0823 and 0902 ET)
T2 import (PR #5):
- [ ] **T2 L1** no tests for the pending >50% guard or for an active-only denominator.
- [ ] **T2 L2** `--allow-mass-removal` should require `--dataset`, so one override can't cover both datasets.
- [ ] **T2 L3** the Socrata token is sent on redirects; fetch with `redirect: "error"`.
- [ ] **T2 L4** a body that drops mid-stream is reported as "not JSON" and not retried.
- [ ] **T2 L5** a locally seeded database trips the mass-removal guard on the first real import.
- [ ] **T2 L6** `run.test.ts` clears the tables of whatever `DATABASE_URL` points at; refuse unless it is a test database.
- [ ] **T2 L7** the plan text says the error is re-thrown; the code returns it.

T3 portal (PRs #3 and #8):
- [ ] **T3 L1** a one-county search uses `equals` with `mode: "insensitive"` (ILIKE), so `%` and `_` act as wildcards; check the county against the list.
- [ ] **T3 L2** a page number past the end shows an impossible "showing" range.
- [ ] **T3 L3** an invalid page number blocks the results with no field highlighted.
- [ ] **T3 L4** e2e cleanup is too wide in one place and too narrow in another, and leaves its admin user behind.
- [ ] **T3 L5** the page guard is tested only signed out.
- [ ] **T3 L6** the county `groupBy` runs on every Search load and is case-sensitive.
- [ ] **T3 L7** (#8) `src/server/leads/detail.ts`: an id containing a NUL byte (`/search/license/%00`) probably gives a 500, not a 404. Check the id against `/^[a-z0-9-]{1,64}$/i` and add the case to `detail.test.ts`.

T1 accounts (PR #6):
- [ ] **T1 L6** an admin-plugin API write and its audit row are not in one transaction.
- [ ] **T1 L7** the UI's row locks don't cover API writes: `/admin/set-role` and `/admin/ban-user` don't lock or re-check, so a UI and an API demotion at the same moment can leave no admin. Refuse in the before hook when the target is the last active admin.
- [ ] **T1 L8** the impersonate-user array-id test does not assert that no session was created.

### PR #1 review Lows (review: GO, 2026-12-22; `chat-summaries/liquor-license-approval/2026-12-22-0209-ET-liquor-license-approval-pr1-high-review.md`)
- [ ] **L5** `prisma/schema.prisma:234`: the comment names the first migration; the trigger is in the second.
- [x] **Guard set for this repo:** installed 2026-12-22 (decisions "Yes to 1–5"), untracked, in the project root's `.claude/`.
  - What it covers:
    - production guard: Touch ID per call to `76.13.22.110`, `srv1292086.hstgr.cloud`, `vps` and `vps-root`; refused for subagents;
    - secrets guard;
    - git guard;
    - guard-edit check.
  - It uses the shared Touch ID helper and the full-command window. No helper was built for this repo alone (Arvin's answer).
  - Proved with 19 made-up payloads against the staged copy. The installed checksums match the staged files.
- [ ] **Guard follow-ups:**
  - Keychain allow-list for `hostinger-api-key`: ask Arvin before server step 2.
  - Local runs of repo scripts that contain the text "vps" may ask once the guard is live (not checked).
  - `liquor-staging.abedubas.dev` is not in the guard's host list; curl to it asks anyway.
- [ ] **Update Deshorn on WhatsApp** (Arvin's commitment, Dec 21 meeting; Deshorn asked again 2026-12-21 22:10 ET). The command center drafted the text; the send is Arvin's. Later updates: when the staging link is ready, and when the Phase C options and costs are ready.
- [ ] **GitHub Actions majors and Dependabot** (D1 § 14 question 3, approved as a follow-up 2026-12-22): move `ci.yml` to the current majors (checkout, setup-node, pnpm/action-setup, upload-artifact; the pinned v4/v5 lines include node20 runtimes) and add a `.github/dependabot.yml` for `github-actions`. Dependabot PRs merge only on Arvin's go-ahead.

### PR #4 review Lows deferred (review: NO-GO then fix round, 2026-12-22; `chat-summaries/liquor-license-approval/2026-12-22-0800-ET-liquor-license-approval-pr4-high-review.md`)
- [ ] **#3** `deploy/staging/liquor-staging-deploy.sh` health URL `/sign-in`: it likely runs no database query, so a wrong `liquor_app` password or a missing grant passes the health check. Probe a route that runs `SELECT 1` as `DATABASE_URL`.
- [ ] **#5** `deploy/staging/grants.sql`: idempotent but not convergent. Start with `REVOKE ALL` on tables and sequences, then grant, inside `BEGIN; … COMMIT;`. Add `has_table_privilege` asserts for the exact `"AuditLog"` set (REFERENCES, TRIGGER) and a table created after the first run to `grants.test.sh`.
- [ ] **#10** `deploy/staging/test/deploy.test.sh`: add the remaining failure paths: prune, the flock skip, a pull or digest failure. (A failed health check with no previous deploy, and the repeat loop, are covered in the fix round.)
- [ ] **#11** The import timer needs T2's `scripts/import-tabc.ts` on `main`: done with PR #5 (`619adad`). Close this once the server setup enables `liquor-staging-import.timer` after D1 L-C.

## Closed
- [x] **Make the GHCR packages public** (D1 § 13 H9): no change needed. After the first publish (run 51067563504, 2026-12-22) both `liquor-license-approval-app` and `liquor-license-approval-tools` already showed Public (they took the repo's visibility), and an anonymous pull of `:staging` returns 200 (checked by the command center).
- [x] **README import command** (after T2 merged): `pnpm import:tabc` is in the README command table.
- [x] **Lead detail view** shipped in PR #8 (`34bb9eb`): Phase A sections; Phase C sections come later.
- [x] **PR #1 L1, L2, L3, L6 and the T1 notes** (audit rows for admin writes, refusing `trustDevice`, the first-admin transaction, staff-role e2e, 2FA reset and impersonation): done in T1's PR #6 (`55e1c9d`).
- [x] Staging `db` service env: `db` now gets only the three `POSTGRES_*` values (PR #4 review #4).
- [x] **L4** AuditLog trigger owner (D1, § 14): migrations and `deploy/staging/grants.sql` run as `liquor_migrate`; the app and import run as `liquor_app` (SELECT and INSERT only on `"AuditLog"`). Tested in `deploy/staging/test/grants.test.sh`, in CI.
- [x] **L7** Actions pinned to full commit SHAs in `ci.yml` and `publish-staging.yml` (D1, § 14).
- [x] **L8** Migration drift check in CI with `prisma/drift-check.config.ts` and a `ci_shadow` database (D1, § 14).
- [x] Trusted client IP for the sign-in rate limit (D1): `advanced.ipAddress.trustedProxies` in `src/lib/auth.ts`, the staging nginx overwrites `X-Forwarded-For`, tested in `src/lib/auth.ratelimit.test.ts`.
- [x] Branch protection on `main`: ruleset `protect-main` applied 2026-12-22 after the repo went public (D1 § 13 H7).
- [x] Repo move to `akosiArvin081596`: transfer accepted, `origin` repointed, C0 pushed, repo public (2026-12-22).
- [x] ~~Pin the MinIO image~~: moot. The C0 trim dropped MinIO and file storage (2026-12-22).
