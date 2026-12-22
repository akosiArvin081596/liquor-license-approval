# D1 · staging deploy · plan file (HIGH) · revised for a public repo

- Status: **revision approved 2026-12-22** (Arvin, "Yes to all": § 12 Q1–Q4; `docs/decisions.md`). H1, H2, H6 and H7 of § 13 are applied; H9 waits for the first publish. The repo part waits for C0 to merge and for wave 1. The first version, approved 2026-12-22 ("Yes to all 16", item 4), used a self-hosted runner on the VPS. That is withdrawn: the repo goes public (Arvin, "Public, fix deploy"), and GitHub says self-hosted runners "should almost never be used for public repositories". Nothing on the server changes before his yes, and each server write also needs his Touch ID through the production guard.
- Written: 2026-12-22 by the Liquor License lead. Revised the same day.
- Tier: **HIGH** (server writes on a shared VPS; auth settings; real personal data on staging).
- Scope: **staging only.** Production (D2) gets its own plan after Deshorn has looked at staging.
- Who (proposed; the command center assigns):
  - The repo part (§ 6, step 2) is one task session with its own worktree and draft PR.
  - The server part (§ 6, steps 4–9) is run by the session the command center names, one step at a time, each on Arvin's yes.

## 1. Goal
Run the Liquor License app on staging on the CRM's shared VPS, built off-box, with a daily TABC import, so Arvin can send Deshorn a working HTTPS link (Phase A, `docs/PLAN.md` § 5). **GitHub holds no login to the VPS, and no GitHub runner runs on it.**

## 2. Facts (with sources)
- **The repo goes public** (`docs/decisions.md`, 2026-12-22: Arvin, "set as public no need to privite now", then "Public, fix deploy"). Repo: `akosiArvin081596/liquor-license-approval`, after the transfer.
- **GitHub on public repos and self-hosted runners** ([Secure use reference](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions), read 2026-12-22, no date shown):
  - "self-hosted runners should almost never be used for public repositories", because "any user can open pull requests against the repository and compromise the environment";
  - self-hosted runners "can be persistently compromised by untrusted code in a workflow".
  - [Repo Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) also warn that on a self-hosted runner, "potentially malicious user-controlled workflow code will execute automatically" if a fork PR is approved.
- **Secrets and environments** (same page):
  - "A workflow job cannot access environment secrets until approval is granted by a reviewer".
  - OIDC lets you "stop storing these credentials as long-lived secrets". OIDC is for cloud providers and Vault; a plain VPS has no OIDC trust, so an SSH key would be a long-lived secret.
  - [Environments](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment) (no date shown): "Users with GitHub Free plans can only configure environments for public repositories". Required reviewers: up to 6.
- **GHCR** ([Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry), no date shown):
  - "You can also access public container images anonymously";
  - a private image needs a classic PAT with `read:packages`;
  - "When you first publish a package, the default visibility is private."
- **Approved hosting** (`docs/decisions.md`, "Hosting and repo", Arvin "yes all", 2026-12-21): the CRM's VPS `srv1292086` (76.13.22.110); separate staging and production; images built on GitHub runners and pushed to GHCR; nothing built on the VPS. The "deployed by a self-hosted runner" part is superseded for this repo (§ 4).
- **CRM precedent** (`../alchemydev-crm`, read 2026-12-22):
  - `deploy.yml:12-18`: build off-box because a build on the box "OOM-wedged the whole VPS (2026-07-03 outage)". Two images: `-app` (runner stage) and `-migrate` (builder stage with the Prisma CLI).
  - `deploy.yml:23-57`: build job on `ubuntu-latest`, `docker/build-push-action@v6`, tags `${sha}` and `latest`, GHA cache.
  - `deploy.yml:59-71`: queued, not cancelled, deploys ("killing an in-flight deploy can land between `migrate` and `up -d`").
  - `deploy.yml:89-113`: `.env` kept owner-only (`umask 077`, `chmod 600`).
  - `docker-compose.prod.yml:5-53`: Postgres on an internal network only, a one-shot `migrate` service, the app bound to `127.0.0.1:<port>`.
  - `DEPLOYMENT.md:79-104`: nginx vhost proxying to `127.0.0.1:<port>`, `X-Real-IP $remote_addr`, then `certbot --nginx`.
- **Shared VPS:** many stacks share it (CRM, logistics-app, obsidian-quant-onboarding, zoey, wikibotanica prod and staging, two extractor stacks). Disk was 82% (79G of 96G) on 2026-08-11, and tagged deploy images accumulate (`../alchemydev-crm/VPS-DISK-HANDOFF.md:11-18`). **Today's figures: not checked.**
- **This repo** (`feat/c0-contract`):
  - `Dockerfile:5-33`: stages `base`, `deps`, `builder` and `runner`.
    - `builder` holds the full source and `node_modules`; it runs `prisma generate` and `next build` with build-only placeholder env.
    - `runner` is the standalone server, as the non-root `nextjs` user on port 3000.
    - The `builder` stage can run `prisma migrate deploy`, `node scripts/import-tabc.ts` (T2) and `node prisma/seed/first-admin.ts`.
    - **No secret is baked into either image** (placeholders only), so public images expose only code that is already public.
  - `.github/workflows/ci.yml`: GitHub-hosted only. It already has top-level `permissions: contents: read`, `pull_request` (not `pull_request_target`), and made-up CI-only values.
  - `docs/TASKS.md`, "Trusted client IP for the sign-in rate limit (D1)": D1 sets `advanced.ipAddress.trustedProxies`, and the proxy overwrites `X-Forwarded-For`.
- **Socrata app token:** optional; Arvin stores it (not yet done). One import a day works without it.

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| D-A1 | The VPS has room for one more small stack (Postgres 16 plus a Next.js server; about 1 GB of images) | Step 1, read-only; stop and ask if disk > 85% or free RAM < 1 GB |
| D-A2 | A free local port exists for the app (proposed `127.0.0.1:3110`) | Step 1 (`ss -ltn`) |
| D-A3 | DNS for the chosen hostname can be pointed at 76.13.22.110 | Step 1 finds where the domain's DNS is hosted; not checked |
| D-A4 | The VPS can reach `ghcr.io` over HTTPS and pull a public image anonymously | Step 1: `docker pull` of a public test image, `hello-world` from Docker Hub only; GHCR is confirmed at the first deploy |
| D-A5 | The VPS runs systemd (Ubuntu) | Step 1 (`systemctl --version`) |

## 4. Options

### The deploy mechanism (the change in this revision)
| | (a) **Pull-based**: the VPS pulls and restarts on its own | (b) **Push over SSH** from a GitHub-hosted runner |
|---|---|---|
| How | CI on GitHub-hosted runners builds and pushes `-app` and `-tools` to GHCR (tags `${sha}` and `staging`). On the VPS, a systemd timer (every 5 min) runs a reviewed script that checks the `staging` tag's digest. On a change it pulls, migrates, restarts and health-checks, and on failure it goes back to the last good digest | A deploy job on `ubuntu-latest` in an environment `staging` with a required reviewer (Arvin) SSHes in as a restricted `liquor-deploy` user. Its key is pinned in `authorized_keys` with a forced command (`command="/usr/local/bin/liquor-staging-deploy",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding`) |
| Credentials | **None in GitHub for the VPS.** With public packages the VPS holds no GitHub credential either | A long-lived SSH private key as an environment secret (a keys-and-logins step for Arvin). GitHub recommends OIDC over long-lived secrets, and a VPS has none |
| What a GitHub compromise reaches | The `staging` tag, so an attacker could ship a bad image. That needs write to `main` or the package; fork PRs get a read-only token. The box itself stays out of reach | A shell path into the shared VPS (forced command, but still sshd exposure), which hosts other clients' stacks |
| Network | Outbound HTTPS from the VPS only | Inbound SSH must be open to GitHub-hosted runner IPs (a wide, changing range) |
| Feedback | The deploy result is on the VPS (journald, plus an `ops` row; § 6). GitHub shows only that the image was pushed. Deploys start up to 5 min after the push | The result shows in the GitHub run at once |
| Rollback | Re-point `staging` to an older `${sha}` (a `workflow_dispatch` input); the timer picks it up | Dispatch with an older tag |
| Matches the house rules | "Code never defaults to a production target"; no Actions spend; no keys for Arvin to make | Needs a new key and an Actions secret (Arvin's step) |

**Recommendation: (a), pull-based.** It keeps every VPS login off GitHub, so nothing in a public repo's workflows can reach the shared box. It needs no new key and no inbound port. Its costs are a deploy delay of up to 5 min and the result living on the VPS; both are fine for staging. (b) stays the fallback if Arvin wants deploy results in GitHub.

### Other choices (unchanged unless noted)
| Topic | Options | Pick | Why |
|---|---|---|---|
| Daily import scheduler | (a) a systemd timer on the VPS running `docker compose run --rm import`; (b) a scheduled GitHub workflow (needs a runner on the box, or SSH); (c) a cron inside the app | **(a)** (changed from the GitHub workflow) | No runner and no SSH on the box. The timer and service files are in the repo and reviewed, and installed by the server step. (c) ties imports to the web process |
| Image visibility | (a) public GHCR packages, pulled anonymously; (b) private packages, with a classic PAT (`read:packages`) stored on the VPS | **(a)** | The code is public and no secret is baked into the images. (b) adds a long-lived credential on a shared box. Changing a package's visibility is a settings step (Arvin's yes) |
| Staging database | Its own Postgres 16 container on an internal network | Same | CRM precedent; no cross-project blast radius |
| Images | `-app` (runner) and `-tools` (builder: migrate, import, first admin) | Same | The runtime image stays small and has no CLI |
| Old images | The deploy script removes this app's own images older than the previous good digest, by repository name | Same | Touches nothing of other projects |
| Secrets on the server | Generated on the server into an owner-only `.env` (`openssl rand`), never printed; the Socrata token is added there later | Same (no GitHub secrets at all now) | Fewer copies of each secret |
| Reverse proxy | nginx vhost plus certbot, as the CRM | Same | Already on the box |

## 5. Hostname
Proposed: **`liquor-staging.alchemydev.io`** (approved 2026-12-22, "Yes to all 16"). **Changed 2026-12-22 to `liquor-staging.abedubas.dev`** (Arvin: "deploy this staging to my subdomain, you choose the subdomain then use my abedubas.dev domain"; the command center chose the name). `docs/DEPLOYMENT.md` is the current source.

## 6. Steps
1. **Read-only VPS check** (no writes):
   - disk (`df -h /`), RAM (`free -m`) and listening ports (`ss -ltn`);
   - nginx vhosts (`ls /etc/nginx/sites-enabled`), the Docker version and `systemctl --version`;
   - outbound HTTPS to `ghcr.io` (`curl -sI https://ghcr.io/v2/`);
   - where the hostname's DNS is served (`dig NS alchemydev.io`).

   Results go to the lead in a work file. Stop if D-A1, D-A2 or D-A4 fails.
2. **Repo part** (task session, own worktree, draft PR; HIGH):
   - `.github/workflows/publish-staging.yml`:
     - on `push` to `main` and `workflow_dispatch`, on `ubuntu-latest`;
     - `permissions: contents: read, packages: write` at job level (top level `contents: read`);
     - builds `-app` and `-tools`, pushes `ghcr.io/akosiarvin081596/liquor-license-approval-{app,tools}:${sha}`, then moves `:staging` to that digest;
     - `workflow_dispatch` input `image_tag` re-points `:staging` to an existing `${sha}` (rollback), with no build;
     - `concurrency` queued, not cancelled.
     - No VPS host, user or key anywhere in the repo's workflows.
   - `deploy/staging/docker-compose.yml`:
     - `db`: Postgres 16, internal network, named volume;
     - `migrate` and `import`: the `-tools` image at the pinned digest, `restart: "no"`;
     - `app`: the `-app` image at the pinned digest, `127.0.0.1:3110:3000`, `env_file: .env`, `restart: unless-stopped`.
   - `deploy/staging/liquor-staging-deploy.sh`:
     - checks the `:staging` digest against the last deployed one (a state file);
     - on a change: pull both images by digest, `run --rm migrate`, `up -d app`;
     - health check (`curl -fsS http://127.0.0.1:3110/sign-in` returns 200 within 60 s);
     - on success, record the digest and remove this app's older images (keeping the previous one);
     - on failure, `up -d` with the previous digest and log the failure;
     - takes a lock (`flock`), so two runs never overlap.
   - `deploy/staging/systemd/`:
     - `liquor-staging-deploy.service` and `.timer` (every 5 min, `Persistent=true`);
     - `liquor-staging-import.service` and `.timer` (daily at 12:00 UTC; TABC's exact refresh time is not checked);
     - all run as the system user `liquor`. The import runs `docker compose run --rm import`.
   - `deploy/staging/nginx.conf.example`: the vhost, with `proxy_set_header X-Forwarded-For $remote_addr` (overwrite, not append) and `X-Real-IP $remote_addr`.
   - `src/lib/auth.ts`, only the `advanced.ipAddress` block: trust the one reverse proxy. A failing-first test goes in `src/lib/auth.ratelimit.test.ts`.
   - `docs/DEPLOYMENT.md`: how staging is set up, deployed, imported, watched (`journalctl -u liquor-staging-*`) and rolled back.
   - A shell test of the deploy script's decision logic (unchanged digest, so no-op; failed health check, so back to the previous digest), run in CI with stubbed `docker` and `curl`.
   - No new packages. No change to `Dockerfile` or files owned by T1–T3.
3. **Merge** the repo part on green CI plus review GO (HIGH). The first publish pushes private packages (GHCR default).
4. **Guards first:** the standard production guard for this repo (held until guard-core p24 is settled, decision 2026-12-22). From here on, each server write is one command, on Arvin's yes, approved by his Touch ID.
5. **Settings and server setup** (each on Arvin's yes):
   1. Make the two GHCR packages public (a GitHub settings change, as akosiArvin081596).
   2. A system user `liquor` (no login shell, in the `docker` group) and the app dir `/var/www/liquor-license-staging`, owned by it. The compose file and deploy script are copied there from the merged `main` (fetched by URL at a pinned commit and checked against its SHA-256).
   3. `.env` in the app dir (mode 600): `POSTGRES_*`, `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand` on the server), `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`. No value is printed.
   4. Install the four systemd units; `systemctl enable --now` the two timers.
   5. The DNS A record for the hostname to 76.13.22.110 (where depends on step 1).
   6. The nginx vhost from the example, `nginx -t`, reload; then `certbot --nginx -d <host>`.
6. **First deploy:** the timer picks up `:staging`; check `journalctl -u liquor-staging-deploy` and the health check.
7. **First import:** `systemctl start liquor-staging-import.service`. Check, read-only, that the `ImportRun` row says `succeeded` and that the count of rows with `original_issue_date` in the last 30 days equals a SODA `count(*)` with the same filter. Only counts go in reports.
8. **First admin** (Arvin) by the T1 single-use link, then TOTP enrollment at first sign-in.
9. **Deshorn's account:** Arvin, as admin, makes his invite link; Arvin sends him the staging link and the invite himself.

## 7. Verification
- HTTPS works with a valid certificate; `http://` redirects to `https://`.
- A merge to `main` is live on staging within 10 minutes, and the health check passes.
- A deliberately failing health check (in the script's shell test, not on the server) returns to the previous digest.
- Postgres is not reachable from outside (no published port); the app port is bound to `127.0.0.1` only.
- No GitHub secret, deploy key or runner exists for this repo (`gh api .../actions/secrets`, `.../keys`, `.../actions/runners` all return 0).
- Sign-in without TOTP enrollment can't reach any app page (the C0 tests, rechecked once on staging with a made-up test account that is then removed).
- The import count matches SODA (step 7), and a second run writes no changes.
- The rate-limit test fails on the old code and passes after.

## 8. Risks
- **A bad image reaches staging** via `main` or a stolen package token. Mitigations:
  - only `main` publishes;
  - fork PRs get a read-only token and need approval (§ 13);
  - the health check and automatic return to the previous digest.
  - Later hardening: verify build provenance on the VPS (GitHub artifact attestations). Not in D1.
- **Shared box:** nothing builds on it; the images are small and old ones removed; step 1 checks headroom; no published database port.
- **Silent failures** (no GitHub run shows the deploy result). Mitigations: journald logs; the deploy script writes the last result to a status file that the app's admin page can show (T-task later; not in D1); Arvin or the lead checks after each merge.
- **Personal data:** owner names on staging; production-grade handling; logs never print rows.
- **TABC throttling without a token:** one run a day; the import retries with back-off and fails loud; the portal keeps the last good data.

## 9. Rollback
- **Bad deploy:** the script returns to the previous digest by itself on a failed health check. By hand: dispatch `publish-staging.yml` with an older `image_tag`; the timer deploys it within 5 min. Migrations are append-only, so going back past a migration needs a forward fix (a new PR).
- **Stop deploys at once:** `systemctl stop liquor-staging-deploy.timer` (a server write, on Arvin's yes).
- **Bad import:** re-run it; it rewrites only this app's tables from the source.
- **Back to the pull model's alternative:** option (b) can replace it later with no app change.
- **Remove staging entirely:**
  - disable the two timers;
  - `docker compose down` in the app dir (this keeps the volume);
  - disable the nginx vhost and reload;
  - make the packages private again.

  Each is a server or settings write on Arvin's yes. Nothing outside this app's dir, vhost, units and user is touched.

## 10. Files the repo part touches
- **Add:**
  - `.github/workflows/publish-staging.yml`;
  - `deploy/staging/docker-compose.yml`, `deploy/staging/liquor-staging-deploy.sh` and `deploy/staging/systemd/*` (4 units);
  - `deploy/staging/nginx.conf.example`;
  - `docs/DEPLOYMENT.md`;
  - `src/lib/auth.ratelimit.test.ts` and the deploy-script shell test.
- **Modify:**
  - `src/lib/auth.ts` (the `advanced.ipAddress` block only);
  - `.github/workflows/ci.yml` (add the shell-test step only);
  - `docs/TASKS.md` (close the trusted-IP item).
- No other session edits these files in Phase A (`docs/PLAN.md` § 5).

## 11. Done means
- Staging serves the app over HTTPS at the chosen hostname, deployed from `main` by the VPS's own timer, with a passing health check.
- GitHub holds no VPS credential, and no runner is registered for this repo.
- The daily import ran at least once by timer and once by hand, with matching counts.
- Arvin can sign in with 2FA; Deshorn's invite is ready for Arvin to send.

## 12. Questions for Arvin
1. **Approve the revised D1 with the pull-based deploy (option a)**, a systemd timer on the VPS for deploys and the daily import, and no GitHub runner, key or secret for the VPS? Recommend **yes**.
2. **Make the two GHCR images public** after the first publish, so the VPS pulls without a GitHub credential? Recommend **yes**: no secret is in the images, and the code is public.
3. **Hostname:** keep `liquor-staging.alchemydev.io`? Recommend **yes**.
4. **The public-repo settings in § 13** (each a GitHub settings change as akosiArvin081596)? Recommend **yes, all**, right after the repo goes public.

## 13. Public-repo hardening checklist
| # | Item | Kind | State and source |
|---|---|---|---|
| H1 | Fork PR workflows need approval for **all external contributors** ("Require approval for all external contributors"; the default covers first-time contributors only) | **Settings** (Arvin's yes) | [Repo Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository), read 2026-12-22 |
| H2 | Default `GITHUB_TOKEN` permission set to **read-only** for the repo, and Actions may not approve PRs | **Settings** (Arvin's yes) | Same page; Secure use reference: "the minimum required permissions" |
| H3 | `permissions:` least privilege in every workflow: top-level `contents: read`, and job-level raises only where needed (`packages: write` in `publish-staging.yml`) | **Workflow file** | `ci.yml` already complies (checked 2026-12-22). `publish-staging.yml` comes in the D1 repo part |
| H4 | No `pull_request_target` anywhere | **Workflow file** | `ci.yml` uses `pull_request` (checked). The settings page warns these "will always run, regardless of approval settings" |
| H5 | Secret scanning | Automatic | "Public repositories: Secret scanning runs automatically for free" ([About secret scanning](https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning)) |
| H6 | Push protection for the repo | **Settings** (Arvin's yes) | [About push protection](https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection): the repo-level version "Is disabled by default" and "Requires GitHub Secret Protection to be enabled". Whether it is free on a personal public repo is **not stated**: try it in settings and report. User-level push protection "Is enabled by default" for pushes to public repos |
| H7 | Protect `main` (a ruleset or branch protection: require a PR and the `CI / checks` status, block force pushes and deletion) | **Settings** (Arvin's yes) | [About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches): availability for public repos on a personal account is **not stated** on that page; try it and report. Closes the TASKS.md item if it works |
| H8 | Pin third-party actions to a full commit SHA | **Workflow file**, optional | Not quoted from the docs today; it can go in the D1 repo part. Not in C0 |
| H9 | Make the GHCR packages public (§ 12 Q2) | **Settings** (Arvin's yes) | Container registry docs |

**Before going public** (the command center's gate): the push is done, this revised D1 is committed and pushed, and `git grep` over all pushed refs shows no real tokens or keys.

## 14. Review additions (PR #1 review Lows L4, L7/H8, L8)
- Status: proposed 2026-12-22 by the D1 writer. **Approved by Arvin 2026-12-22**: "Yes to all 21" (in the command center, answering its list, which carried questions 1–4 below with these recommendations; relayed to the D1 writer by the command center). The yes on question 1 includes giving the `app` service an explicit `environment:` list instead of `env_file`, so `MIGRATE_DATABASE_URL` never reaches the app container.
- Source of the three items: `docs/TASKS.md:19,22,23` (review: GO, 2026-12-22).

### L4 · Two database roles, so the app can't switch off the AuditLog trigger
- **Fact:** the trigger (`prisma/migrations/20261221060000_audit_log_append_only/migration.sql:11-17`) blocks UPDATE, DELETE and TRUNCATE, but the table's owner can `ALTER TABLE … DISABLE TRIGGER`, and today the app connects as that owner (`docs/TASKS.md:19`). All ids are cuid strings (`prisma/schema.prisma:21-236`), so there are no sequences to grant.
- **Roles** (created on the server in § 6 step 5, with passwords from `openssl rand`, never in the repo):
  - `liquor_migrate` owns the staging database and its `public` schema. It runs `prisma migrate deploy` and `grants.sql` only. It is not a superuser.
  - `liquor_app` owns nothing. The app and the daily import connect as it.
  - The Postgres bootstrap superuser (`POSTGRES_USER`) is used only by the server step that creates the two roles.
- **`deploy/staging/grants.sql`** (new; idempotent: only `GRANT`/`REVOKE`, safe to re-run):
  - `GRANT USAGE ON SCHEMA public TO liquor_app`;
  - `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO liquor_app`;
  - `REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON "AuditLog" FROM liquor_app` (leaves `SELECT, INSERT`);
  - `REVOKE ALL ON "_prisma_migrations" FROM liquor_app`.
- **How it runs:** the deploy script runs `migrate`, then `grants.sql`, both in the `-tools` container as `liquor_migrate`. `grants.sql` goes through `prisma db execute --file` (Prisma 7.10.1 `prisma db execute --help`: it reads the datasource from the Prisma config, and takes `--file` or `--stdin`), so the tools image needs no `psql`. Then `up -d app`.
- **Server `.env`:** `DATABASE_URL` (as `liquor_app`, for `app` and `import`) and `MIGRATE_DATABASE_URL` (as `liquor_migrate`, for `migrate`). In `docker-compose.yml`, the `migrate` service maps `DATABASE_URL: ${MIGRATE_DATABASE_URL}`, so the app never sees the owner's URL.
- **Test** (fails on the old code: today there is no `grants.sql`, and the owner can do all three): `deploy/staging/test/grants.test.sh` creates a throwaway role on a migrated database, applies `grants.sql`, then checks that the role can `INSERT` into `"AuditLog"` and that `UPDATE`, `DELETE` and `TRUNCATE` fail with `permission denied` (privilege check, before the trigger), then drops the role. It runs locally against the writer's own database in `llapp-c0-pg`, and in CI against the CI Postgres service (question 2).
- **Rollback:** point `DATABASE_URL` back at the owner role (a server `.env` change on Arvin's yes). `grants.sql` changes no data.

### L7 / H8 · Pin every action to a full commit SHA
- **Source:** [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use), section "Using third-party actions" (read 2026-12-22, no date shown): "Pin references to actions to a commit SHA in your workflow files", and a tag "can be moved or deleted if a bad actor gains access". The same page says a SHA must be checked to come "from the action's repository and not a repository fork". It also names newer "workflow dependency lockfiles" as stronger than SHA pins; whether they are available to this repo is **not checked**, so this plan pins by SHA.
- **Pins** (each SHA read with `gh api repos/<owner>/<action>/commits/<tag>` from the action's own repository, 2026-12-22), written as `uses: owner/action@<sha> # vX.Y.Z`:

  | Action | Today | Pin to | SHA | Runtime |
  |---|---|---|---|---|
  | `actions/checkout` | `@v5` (ci.yml) | v5.1.0 | `fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09` | node24 |
  | `pnpm/action-setup` | `@v4` (ci.yml) | v4.4.0 | `fc06bc1257f339d1d5d8b3a19a8cae5388b55320` | node24 |
  | `actions/setup-node` | `@v5` (ci.yml) | v5.0.0 | `a0853c24544627f65ddf259abe73b1d18a591444` | node24 |
  | `actions/upload-artifact` | `@v4` (ci.yml) | v4.6.2 | `ea165f8d65b6e75b540449e92b4886f43607fa02` | node20 |
  | `docker/login-action` | new (publish) | v4.8.0 | `8aa5831fb8d48d8f76594c7ddde61ae58019f550` | node24 |
  | `docker/setup-buildx-action` | new (publish) | v4.4.1 | `f87e5991a6d7451dcb8d9637bfbc97413f497069` | node24 |
  | `docker/build-push-action` | new (publish) | v7.4.0 | `c3c9e263c25d99ce0380d002d59b67737d91b0dc` | node24 |

- **Scope:** `ci.yml` keeps its current majors (a pin only, no behaviour change). The new `publish-staging.yml` starts on the current docker majors, which run on node24 (the v3/v6 lines run on node20). Newer majors exist for the ci.yml actions (checkout v7, setup-node v7, pnpm/action-setup v6, upload-artifact v7); upgrading them is a separate follow-up (question 3).
- **Keeping pins current:** the same page says Dependabot version updates work with SHA-pinned actions, but "will not create alerts for actions pinned to SHA values". A `.github/dependabot.yml` for `github-actions` is not in D1's file list; it would be a follow-up (question 3).

### L8 · Migration drift check in CI
- **Sources:**
  - Prisma 7.10.1, `prisma migrate diff --help` (the installed CLI, read 2026-12-22): one `--from-…` and one `--to-…` from `--from-empty/--to-empty`, `--from-schema/--to-schema`, `--from-migrations/--to-migrations`, `--from-config-datasource/--to-config-datasource`; `--exit-code` gives "Empty: 0, Error: 1, Not empty: 2"; `--config` takes a "Custom path to your Prisma config file".
  - [Upgrade to Prisma ORM 7](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7), "Migrate diff changes" (read 2026-12-22, no date shown): `--from-url`, `--to-url`, `--from-schema-datasource`, `--to-schema-datasource` and `--shadow-database-url` are removed; the shadow database is configured in `prisma.config.ts`.
  - [Prisma Config reference](https://www.prisma.io/docs/orm/reference/prisma-config-reference) (read 2026-12-22, no date shown): `datasource.shadowDatabaseUrl`, "Connection URL to the shadow database used by Prisma Migrate".
  - [Shadow database](https://www.prisma.io/docs/orm/prisma-migrate/workflows/shadow-database) (read 2026-12-22, no date shown): `migrate diff` needs a shadow database with `--from-migrations` or `--to-migrations`, and `url` and `shadowDatabaseUrl` must differ.
  - No Prisma page read shows a CI drift-check example (not stated).
- **Local proof** (2026-12-22, own databases `llapp_d1` and `llapp_d1_shadow` in `llapp-c0-pg`):
  - without a shadow URL, 7.10.1 refuses: "You must set `datasource.shadowDatabaseUrl` in your `prisma.config.ts` if you want to diff a migrations directory";
  - with a separate config that sets it: `--from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` printed "No difference detected." and exited 0 on `main`; with a made-up extra model in a scratch copy of the schema it exited 2.
- **It fits cleanly.** The step:
  - a new CI-only config, `prisma/drift-check.config.ts`, the same schema and migrations paths plus `shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"]`. The shared `prisma.config.ts` is not touched, so the app and the server never carry a shadow URL;
  - in `ci.yml`, after "Apply migrations": create a second database `ci_shadow` on the CI Postgres service, then `pnpm exec prisma migrate diff --config prisma/drift-check.config.ts --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` with a made-up `SHADOW_DATABASE_URL`. Exit 2 (drift) or 1 (error) fails the job.
  - How the second database is created (`psql` on the runner, or `docker exec` into the service container) is settled in the PR; `psql` on `ubuntu-latest` is **not checked**.
- **Test:** the step itself, shown failing once in the PR's history with a made-up schema change on a throwaway commit that is then reverted, or by the local proof above if Arvin prefers no throwaway commit (question 4).

### File-list changes this adds
- **Add:** `deploy/staging/grants.sql`; `deploy/staging/test/grants.test.sh`; `prisma/drift-check.config.ts`.
- **Modify (as the brief already lists):** `.github/workflows/ci.yml` (SHA pins, the deploy-script shell test, the grants test, the drift check); `docs/TASKS.md` (close L4, L7, L8 and the trusted-IP item).
- `prisma/drift-check.config.ts` is a new file under `prisma/` but outside `prisma/schema.prisma` and `prisma/migrations/**`, so it doesn't touch what D1 must not edit.

### As built (PR #4, after the yes)
- **SQL without `psql`:** the grants test and the drift step's `CREATE DATABASE ci_shadow` both go through `prisma db execute --stdin`, so neither needs `psql` on the runner or in the tools image (checked locally on `llapp_d1`).
- **Explicit environment lists** for `app`, `import` and `migrate` (`migrate` gets only `DATABASE_URL: ${MIGRATE_DATABASE_URL}`). `db` still uses `env_file`; an explicit list there is a follow-up in `docs/TASKS.md`, outside the approved scope.
- **First admin** now runs in the `import` service, as `liquor_app`, not in `migrate`, so it no longer uses the owner role. `import` lists `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` for it.
- **Manual compose commands** take `--env-file .env --env-file state/current.env`, because interpolation now reads `.env` (`docs/DEPLOYMENT.md`).
- **`grants.sql`** also grants `USAGE, SELECT` on all sequences: a no-op today (cuid ids), so a future sequence doesn't fail at runtime.
- **Tests:** `grants.test.sh` has 9 checks. It fails without `grants.sql` and, with the `"AuditLog"` REVOKE removed, on UPDATE and DELETE (Postgres lets `UPDATE … WHERE false` through: the row trigger never fires). `deploy.test.sh` has 7 tests and fails if the grants step is skipped or runs out of order.

- **PR #4 review fix round** (review NO-GO 2026-12-22, one Medium): a pair that fails its health check is recorded in `state/failed.env` and skipped until `:staging` moves; the rollback is health-checked; `db` gets only `POSTGRES_*`; `:staging` moves tools first; only `main` publishes; the units have start timeouts. `NEXT_PUBLIC_APP_URL` is dropped from the server `.env` (§ 6 step 5): nothing reads it at runtime and compose doesn't pass it. Deferred Lows are in `docs/TASKS.md`.

### Questions for Arvin (§ 14)
1. **L4:** two roles as above (`liquor_migrate` owns and migrates; `liquor_app` with SELECT and INSERT only on `"AuditLog"`), and `grants.sql` run by `prisma db execute` after every migrate? Recommend **yes**.
2. **L4 test in CI:** run `grants.test.sh` in CI too (it creates and drops a made-up role on the CI Postgres service), not only locally? Recommend **yes**: it guards the grants on every PR at no extra cost.
3. **L7:** pin `ci.yml` at its current majors now and start `publish-staging.yml` on the current docker majors (node24); leave the ci.yml major upgrades and a Dependabot config for `github-actions` as a follow-up task? Recommend **yes**.
4. **L8:** add the drift check with a CI-only `prisma/drift-check.config.ts`, proven by the local run above rather than a throwaway failing commit? Recommend **yes**.
