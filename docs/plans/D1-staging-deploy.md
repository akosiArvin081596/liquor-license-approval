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
Proposed: **`liquor-staging.alchemydev.io`** (approved 2026-12-22, "Yes to all 16"). Arvin can still change it (question 3).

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
