# D1 must-fix before the VPS server setup (L-A, L-B, L-C)

Tier: HIGH, because L-B is about a database password reaching a log. Owner: the lead, inline in its
own worktree. Assigned by the command center on 2026-12-22. Arvin approves this plan before any
code is written.

## Goal
Make the one-time role setup and the import container safe to run on the VPS. The command center
brings the server setup to Arvin only after this PR merges.

## Facts
- The role snippet is in `docs/DEPLOYMENT.md`, "Creating the database roles (setup step 5)":
  - The guard is `[ -n "$APP_PW" ] && [ -n "$MIGRATE_PW" ]`, inside `( set -eu … )`. Under
    `set -e`, only the last command of an `&&` list can stop the shell. So an empty `APP_PW`
    does not stop it, and the snippet goes on to `CREATE ROLE` with an empty password (L-A).
  - psql substitutes `:'app_pw'` on the client, so the server receives the password as a literal
    in `CREATE ROLE … PASSWORD '…'`. With `log_min_error_statement` left at its default (`error`),
    any failed statement is logged in full, password included. A re-run fails exactly this way,
    with "role already exists" (L-B). (PostgreSQL 16 docs: runtime-config-logging,
    `log_min_error_statement`.)
- The `import` service in `deploy/staging/docker-compose.yml` (lines 40–55) has no memory limit.
  T2 measured a peak of 1.28 GB RSS on 130K made-up rows, and setup step 6 asks for about 1.5 GB
  free (L-C).
- CI runs `deploy.test.sh` (stubbed docker) and `grants.test.sh` (`prisma db execute`). It has a
  `postgres:16` service at `localhost:5432` as superuser `ci` (`.github/workflows/ci.yml`).
  `prisma db execute` cannot run psql meta-commands such as `\getenv` or `\gexec`.

## Options
1. **Recommended: move the snippet into two repo files and test them.**
   - `deploy/staging/create-roles.sh` holds the guard and the `docker compose exec`.
   - `deploy/staging/create-roles.sql` holds the psql part.
   - `DEPLOYMENT.md` step 5 then runs `bash deploy/staging/create-roles.sh`.
   - Tests can exercise the very file Arvin runs, so there is no copy to drift.
2. Fix the snippet in place in `DEPLOYMENT.md` and test a copy of it. Rejected: the test and the
   doc can drift apart.
3. Leave the role setup as a manual psql session. Rejected: it is the step most likely to leak a
   password.

## Steps (option 1)
1. **L-A:** in `create-roles.sh`, use explicit checks, `if [ -z "$APP_PW" ] || [ -z "$MIGRATE_PW" ]; then echo … >&2; exit 1; fi`,
   placed before any `docker` call.
2. **L-B, in `create-roles.sql`:**
   - start with `SET log_min_error_statement = panic;` and `SET log_statement = 'none';`. Both
     are session settings that a superuser may set, so no failed or logged statement carries
     the password;
   - create each role only if it is missing, with no password:
     `SELECT 'CREATE ROLE liquor_app' WHERE NOT EXISTS (…) \gexec`;
   - then always `ALTER ROLE … WITH LOGIN PASSWORD :'pw'`;
   - `ALTER DATABASE … OWNER` is already idempotent;
   - a re-run therefore succeeds and simply resets the same passwords.
3. **L-C:** `mem_limit: 1536m` on `import`, 20% above the measured peak, which matches the 1.5 GB in
   setup step 6. A comment names the source.
4. `docs/DEPLOYMENT.md` step 5 runs the script, and step 6 mentions the limit. Tick L-A, L-B and L-C
   in `docs/TASKS.md`.

## Verification (each check fails on the old code)
- `deploy/staging/test/create-roles.test.sh` (new):
  - **Guard:** with stubbed `docker` and a made-up `.env` that has an empty app password and then
    an empty migrate password, the script exits non-zero and never calls `docker`. The old
    snippet calls `docker` when only the second password is set.
  - **SQL:** runs `create-roles.sql` twice through psql, in a `postgres:16` container on the host
    network, against a scratch database `ci_roles` (created and dropped by the test, never the
    app database). Made-up passwords. It checks that:
    - both roles exist with LOGIN, and the second run succeeds (idempotent);
    - `ci_roles` is owned by `liquor_migrate`;
    - the file sets `log_min_error_statement = panic` before any statement that carries a password.
  - The old SQL fails the second run with "role already exists".
  - **Clean-up:** the test drops both roles and `ci_roles` afterwards. Locally it runs only
    against a `localhost` `DATABASE_URL`, the same guard as `grants.test.sh`.
  - **Order:** it runs after `grants.test.sh`, which also uses `liquor_app` and drops it.
- `.github/workflows/ci.yml`: one new step that runs this test, the only CI change.
- **L-C:** `docker compose config` in the test, with made-up env values, shows the memory limit on
  `import`.
- CI green, then one fresh-context review (correctness and security) before the merge.

## Risks and rollback
- These are repo files only. Nothing runs on the VPS, and no real password exists anywhere.
- `mem_limit` too low: the import is killed (OOM) and the run fails. The timer retries daily; raise
  the limit in a follow-up. What a killed run leaves behind is not checked: the import's write
  pattern is T2's code, and this plan doesn't read it.
- Rollback: revert the PR. No server state depends on it until the setup runs.

## Open questions for Arvin
1. Is the import memory limit 1536 MB, matching setup step 6's 1.5 GB? Recommendation: yes. The
   VPS's free memory is not checked yet. If it has less, the server setup stops at step 6 anyway.
