# D1 · staging deploy · plan file (HIGH)

- Status: **draft 2026-12-22, waiting on Arvin's approval** (questions in § 12). Nothing on the server changes before his yes, and each server write also needs his Touch ID through the production guard.
- Written: 2026-12-22 by the Liquor License lead.
- Tier: **HIGH** (server writes on a shared VPS; auth settings; real personal data on staging).
- Scope: **staging only.** Production (D2) gets its own plan after Deshorn has looked at staging.
- Who (proposed; the command center assigns): the repo part (§ 6, steps 2–3) is one task session with its own worktree and draft PR. The server part (§ 6, steps 4–9) is run by the session the command center names, one step at a time, each on Arvin's yes.

## 1. Goal
Run the Liquor License app on staging on the CRM's shared VPS, built off-box, with a daily TABC import, so Arvin can send Deshorn a working HTTPS link (Phase A, `docs/PLAN.md` § 5).

## 2. Facts (with sources)
- **Approved hosting** (`docs/decisions.md`, "Hosting and repo", Arvin "yes all", 2026-12-21): the CRM's VPS `srv1292086` (76.13.22.110); separate staging and production; images built on GitHub runners, pushed to GHCR, deployed by a self-hosted `[self-hosted, vps]` runner; nothing built on the VPS.
- **CRM precedent** (`../alchemydev-crm`, read 2026-12-22):
  - `deploy.yml:12-18`: build off-box because a build on the box "OOM-wedged the whole VPS (2026-07-03 outage)". Two images: `-app` (runner stage) and `-migrate` (builder stage with the Prisma CLI).
  - `deploy.yml:23-57`: build job on `ubuntu-latest`, `docker/build-push-action@v6`, tags `${sha}` and `latest`, GHA cache.
  - `deploy.yml:59-71`: deploy job on `[self-hosted, vps]`, `concurrency` queued, not cancelled ("killing an in-flight deploy can land between `migrate` and `up -d`").
  - `deploy.yml:89-113`: secrets passed through `env`, never interpolated into the script; `.env` kept owner-only (`umask 077`, `chmod 600`).
  - `deploy.yml:200-206`: `docker login ghcr.io` with `GITHUB_TOKEN`, then `pull`, `run --rm migrate`, `up -d`, `docker image prune -f`.
  - `docker-compose.prod.yml:5-53`: Postgres on an internal network only (not published), a one-shot `migrate` service, the app bound to `127.0.0.1:<port>`.
  - `DEPLOYMENT.md:79-104`: nginx vhost proxying to `127.0.0.1:<port>`, `X-Real-IP $remote_addr`, then `certbot --nginx`.
  - `automations.yml:6,16`: a daily `schedule` cron job runs on `[self-hosted, vps]`.
  - `DEPLOYMENT.md:310-326`: a manual recreate needs `IMAGE_TAG`, and the VPS can't pull from GHCR outside the workflow.
- **Shared VPS:** many stacks share it (CRM, logistics-app, obsidian-quant-onboarding, zoey, wikibotanica prod and staging, two extractor stacks). Disk was 82% (79G of 96G) on 2026-08-11, and tagged deploy images accumulate because `docker image prune -f` does not remove them (`../alchemydev-crm/VPS-DISK-HANDOFF.md:11-18`). **Today's figures: not checked.**
- **This repo** (`feat/c0-contract` at 2334298):
  - `Dockerfile:5-33`: `base`, `deps`, `builder` (full source and `node_modules`, runs `prisma generate` and `next build` with build-only placeholder env) and `runner` (standalone server, non-root `nextjs`, port 3000). The `builder` stage can run `prisma migrate deploy`, `node scripts/import-tabc.ts` (T2) and `node prisma/seed/first-admin.ts` with no Dockerfile change.
  - `.github/workflows/ci.yml`: CI on GitHub-hosted runners only.
  - `docker-compose.yml`: local development only.
  - `docs/TASKS.md`: "Trusted client IP for the sign-in rate limit (D1)": Better Auth keys its limit on `X-Forwarded-For`; D1 sets `advanced.ipAddress.trustedProxies` and has the proxy overwrite the header.
  - No `.claude/settings.local.json`, so no guards (checked 2026-12-22).
- **Repo owner (2026-12-22):** the repo moves to Arvin's personal account, `akosiArvin081596/liquor-license-approval` (`docs/decisions.md`). Images go to `ghcr.io/akosiarvin081596/liquor-license-approval-{app,tools}` (GHCR names are lowercase; the CRM uses the same owner, `deploy.yml:20`).
- **Runner ownership:** on a personal account a self-hosted runner is added per repository: "You can add self-hosted runners to a single repository. To add a self-hosted runner to a user repository, you must be the repository owner." Sharing one runner across several repos is described only for organizations ([Adding self-hosted runners](https://docs.github.com/en/actions/hosting-your-own-runners/managing-self-hosted-runners/adding-self-hosted-runners), no date shown). So the CRM's `[self-hosted, vps]` runner (registered to `akosiArvin081596/alchemydev-crm`) can't serve this repo, even under the same owner; this repo gets **its own runner registration** (§ 6 step 5.2). Self-hosted runner minutes are free ([About billing for GitHub Actions](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions)).
- **Socrata app token:** optional; Arvin stores it (not yet done). One import a day works without it at some throttling risk (`docs/PLAN.md` § 2).

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| D-A1 | The VPS has room for one more small stack (Postgres 16 plus a Next.js server; about 1 GB of images) | Step 1, read-only check; stop and ask if disk > 85% or free RAM < 1 GB |
| D-A2 | A free local port exists for the app (proposed `127.0.0.1:3110`) | Step 1 (`ss -ltn`) |
| D-A3 | DNS for the chosen hostname can be pointed at 76.13.22.110 | Step 1 finds where the domain's DNS is hosted; not checked |
| D-A4 | GHCR images for a private repo can be pulled by the deploy job with its `GITHUB_TOKEN` (`packages: read`) | The CRM does this (`deploy.yml:62-64,200`); confirmed at the first deploy |

## 4. Options
| Topic | Options | Pick | Why |
|---|---|---|---|
| Daily import scheduler | (a) a scheduled GitHub workflow on the self-hosted VPS runner, running `docker compose run --rm import`; (b) a systemd timer on the VPS; (c) a cron inside the app | **(a)** | The CRM's precedent (`automations.yml:6,16`); the job lives in the repo and is reviewed; logs show in GitHub; secrets come from GitHub like the deploy's. (b) is server config outside review. (c) ties imports to the web process. Not checked: GitHub's billing page for self-hosted runner minutes (believed free). |
| Staging database | (a) its own Postgres 16 container on an internal network; (b) a database on another project's Postgres | **(a)** | CRM precedent; no cross-project blast radius; matches CI's Postgres 16. |
| Images | (a) two images, `-app` (runner) and `-tools` (builder: migrate, import, first admin); (b) one image | **(a)** | The CRM's split; the runtime image stays small and has no CLI. |
| Deploy trigger | (a) every merge to `main` deploys staging, then a health check; (b) manual dispatch only | **(a)**, plus manual dispatch with an image-tag input for rollback | HIGH merges are one at a time with a health check after each deploy. Production (D2) will be manual. |
| Old images | (a) the deploy removes this app's own images older than the previous tag, by repository name; (b) `docker image prune -f` | **(a)** | The prune does not clear tagged images (`VPS-DISK-HANDOFF.md`); deleting by our own repository name touches nothing else. |
| Secrets on the server | (a) generated on the server into an owner-only `.env` (`openssl rand`), never printed; GitHub secrets only for values that come from outside (the Socrata token later); (b) all in GitHub secrets | **(a)** | Fewer copies of each secret; nothing passes through a chat or a log. |
| Reverse proxy | nginx vhost plus certbot, as the CRM | nginx | Already on the box (CRM precedent). |

## 5. Hostname
Proposed: **`liquor-staging.alchemydev.io`** (the CRM uses `ups.alchemydev.io`). Neutral, not client-branded, and clearly staging. Arvin picks (question 1).

## 6. Steps
1. **Read-only VPS check** (no writes): disk (`df -h /`), RAM (`free -m`), listening ports (`ss -ltn`), nginx vhosts (`ls /etc/nginx/sites-enabled`), Docker version, existing runner services (`systemctl list-units 'actions.runner*'`), and where the hostname's DNS is served (`dig NS alchemydev.io`). Results to the lead in a work file. Stop if D-A1 or D-A2 fails.
2. **Repo part** (task session, own worktree, draft PR; HIGH):
   - `.github/workflows/deploy-staging.yml`: build `-app` and `-tools` on `ubuntu-latest`, push to `ghcr.io/akosiarvin081596/liquor-license-approval-{app,tools}:${sha}`; deploy job on `[self-hosted, liquor-staging]` with queued concurrency; `migrate`, `up -d`, health check (`curl -fsS https://<host>/sign-in` returns 200 within 60 s, else fail); remove this app's images older than the previous tag; `workflow_dispatch` input `image_tag` for rollback.
   - `.github/workflows/import-staging.yml`: `schedule` once a day at 12:00 UTC (after TABC's daily refresh; exact refresh time not checked) plus `workflow_dispatch`; runs `docker compose run --rm import`; the Socrata token from a GitHub secret if set, passed through `env`.
   - `deploy/staging/docker-compose.yml`: `db` (Postgres 16, internal network, named volume), `migrate` and `import` (the `-tools` image, `restart: "no"`), `app` (the `-app` image, `127.0.0.1:3110:3000`, `env_file: .env`).
   - `deploy/staging/nginx.conf.example`: the vhost, with `proxy_set_header X-Forwarded-For $remote_addr` (overwrite, not append) and `X-Real-IP $remote_addr`.
   - `src/lib/auth.ts`, only the `advanced.ipAddress` block: trust the one reverse proxy, so the sign-in rate limit keys on the real client IP. A failing-first test in `src/lib/auth.ratelimit.test.ts` (a forged leading `X-Forwarded-For` entry from a client does not change the bucket).
   - `docs/DEPLOYMENT.md`: how staging is set up, deployed, imported and rolled back.
   - No new packages. No change to `Dockerfile`, `ci.yml` or files owned by T1–T3.
3. **Merge** the repo part on green CI plus review GO (HIGH). The deploy runs only once the runner exists (step 5).
4. **Guards first:** the standard production guard is installed for this repo (`docs/PLAN.md` question 5). From here on, each server write is one command, on Arvin's yes, approved by his Touch ID.
5. **Server setup** (writes, each on Arvin's yes):
   1. A system user `liquor` (no login shell, in the `docker` group) and the app dir `/var/www/liquor-license-staging`, owned by it.
   2. The self-hosted runner for this repo, as user `liquor`, labels `self-hosted, liquor-staging`, installed as a service. Its registration token comes from `gh api` piped straight into the config command, never printed.
   3. `.env` in the app dir (mode 600): `POSTGRES_*`, `DATABASE_URL`, `BETTER_AUTH_SECRET` (generated with `openssl rand` on the server), `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` set to the hostname. No value is printed.
   4. The DNS A record for the hostname to 76.13.22.110 (where depends on step 1).
   5. The nginx vhost from the example, `nginx -t`, reload; then `certbot --nginx -d <host>`.
6. **First deploy** (`workflow_dispatch`): migrate, start, health check.
7. **First import** (`workflow_dispatch` of the import workflow). Check, read-only: the `ImportRun` row says `succeeded`, and the count of rows with `original_issue_date` in the last 30 days equals a SODA `count(*)` with the same filter. Only counts go in reports, never rows.
8. **First admin** (Arvin) by the T1 single-use link (`docs/PLAN.md` question 6), then TOTP enrollment at first sign-in.
9. **Deshorn's account:** Arvin, as admin, makes his invite link; Arvin sends him the staging link and the invite himself.

## 7. Verification
- HTTPS works with a valid certificate; `http://` redirects to `https://`.
- The health check in the deploy job passes after every deploy.
- Postgres is not reachable from outside: no published port (`docker compose ps`), and the app port is bound to `127.0.0.1` only.
- Sign-in without TOTP enrollment can't reach any app page; `/admin/*` refuses a user without TOTP (the C0 tests, rechecked by hand once on staging with a made-up test account that is removed afterwards).
- The import count matches SODA (step 7), and a second manual import run writes no changes.
- The rate-limit test (step 2) fails on the old code and passes after.

## 8. Risks
- **Shared box:** a heavy stack can hurt other projects. Mitigations: nothing builds on the box; images are small and old ones removed; step 1 checks headroom; the stack has `restart: unless-stopped` and no published database port.
- **Runner security:** the runner runs jobs from this repo's workflows on the shared box. It runs as its own user, only for this private repo, and only workflows merged to `main` (or dispatched by repo admins) reach it.
- **Personal data:** owner names on staging; production-grade handling (invite-only, 2FA, audit log); logs never print rows.
- **TABC throttling without a token:** one run a day; the import retries with back-off and fails loud; the portal keeps the last good data.
- **DNS or certificate delay:** the link waits; nothing else is affected.

## 9. Rollback
- **Bad deploy:** dispatch `deploy-staging.yml` with the previous `image_tag`; the old images are kept for one tag back. Migrations are append-only, so a rollback past a migration needs a forward fix (a new PR).
- **Bad import:** re-run the import; it rewrites only this app's tables from the source.
- **Remove staging entirely:** `docker compose down` in the app dir (keeps the volume), disable the nginx vhost and reload, stop and remove the runner service. Each is a server write on Arvin's yes. Nothing outside this app's dir, vhost, user and runner is touched.

## 10. Files the repo part touches
- **Add:** `.github/workflows/deploy-staging.yml`, `.github/workflows/import-staging.yml`, `deploy/staging/docker-compose.yml`, `deploy/staging/nginx.conf.example`, `docs/DEPLOYMENT.md`, `src/lib/auth.ratelimit.test.ts`.
- **Modify:** `src/lib/auth.ts` (the `advanced.ipAddress` block only), `docs/TASKS.md` (close the trusted-IP item).
- No other session edits these files in Phase A (`docs/PLAN.md` § 5).

## 11. Done means
- Staging serves the app over HTTPS at the chosen hostname, deployed from `main` by the runner, with a passing health check.
- The daily import ran at least once by schedule and once by hand, with matching counts.
- Arvin can sign in with 2FA; Deshorn's invite is ready for Arvin to send.

## 12. Questions for Arvin
1. **Hostname:** `liquor-staging.alchemydev.io`? Recommend **yes** (neutral, clearly staging).
2. **Approve this plan,** including its own runner and system user on the VPS, the scheduled import workflow on that runner, and server-generated secrets? Recommend **yes**.
3. **Socrata token:** start without it and add it when stored? Recommend **yes**: one run a day is light.
