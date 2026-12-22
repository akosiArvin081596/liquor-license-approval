# D1 server setup: staging on liquor-staging.abedubas.dev

Tier: HIGH (production server, secrets and the shared VPS). Owner: the lead. Assigned by the command center on 2026-12-22.

**Nothing in this plan has run.** Every step that touches the VPS, the DNS or GitHub runs only after Arvin approves this plan, and then each step again on his yes plus Touch ID, one step at a time. Read-only checks are marked; even those log in to the server, so they wait for the same yes.

## Goal
Deshorn gets a working staging link, `https://liquor-staging.abedubas.dev`, running the merged `main` with a daily TABC import. Arvin is the first admin.

## Facts (checked 2026-12-22 unless marked)
- **Server:** Hostinger VPS `srv1292086`, 76.13.22.110, vm 1292086. Ubuntu 25.10, 4 vCPU, 16 GiB RAM, 200 GiB disk. The Hostinger API (read-only GET) reported it running.
  - **Free memory and disk:** about 8.9 GiB RAM and 74 GiB disk free (Hostinger metrics, 09:00 ET). `free -m` and `df` on the box are not checked.
  - **Shared:** the CRM, and the LendyPH, LogisX and `*.abedubas.dev` sites run there (`~/.ssh/config` comment; what actually runs there is not checked).
- **SSH from this Mac:** host entries `vps` (user `abedubas`) and `vps-root` (user `root`), both with keys in Secretive (`~/.ssh/config`). Whether Secretive asks for Touch ID on each use is its own setting, not checked. Whether `abedubas` has sudo is not checked.
- **DNS:**
  - `abedubas.dev` is served by Hostinger (`ns1`/`ns2.dns-parking.com`).
  - A wildcard `*.abedubas.dev` already points at 76.13.22.110 (a made-up name resolves there). There's no AAAA or CAA record, so Let's Encrypt can issue.
  - `.dev` is HSTS-preloaded: browsers only use HTTPS.
- **Images:** the first publish succeeded (run 51067563504). Both GHCR packages are public.
- **Repo deploy files** (`docs/DEPLOYMENT.md`, `deploy/staging/`), all merged:
  - pull-based deploy every 5 min as user `liquor`, with lock, digest compare, known-bad skip, migrate, `grants.sql`, health check and rollback (PR #4);
  - `create-roles.sh` / `.sql` (PR #12);
  - import `mem_limit: 1536m` and `NODE_OPTIONS=--max-old-space-size=1024` (PRs #12 and #14). Locally the import passed on 130K made-up rows, peaking at 1173 MB RSS and 887 MB heap.
- **No production guard in this repo yet.** `docs/TASKS.md` "Guard set for this repo": held until guard-core p24 is settled, and "needed before the first D1 server write".
- The first import runs without a Socrata app token (decision 2026-12-22, `docs/TASKS.md`).

## Who does what
- **Arvin's hands:**
  - approving this plan, then a yes plus Touch ID for each step;
  - setting his own password from the first-admin link, and enrolling TOTP on his phone;
  - adding the Socrata token to `.env` later, if he wants it (from 1Password);
  - sending the staging link to Deshorn.
- **An agent command Arvin approves:** everything else, run from the lead's session over `ssh vps-root` / `ssh vps`. Each server command passes the production guard (Touch ID); the guard comes first (question 1). The agent never sees a password, token or the first-admin link: values are generated on the server or piped to Arvin's clipboard.

## Steps

| # | Step | Who | What runs | Done when | Rollback |
|---|---|---|---|---|---|
| 0 | Production guard for this repo | Lead plus a guard helper, on Arvin's yes (guard files need his Touch ID) | The held guard set: production guard plus Touch ID helper, secrets and git guards | A made-up server command is refused without a touch, and allowed with one | Remove the guard files (Touch ID) |
| 1 | Pre-flight, **read-only** | Agent, yes plus Touch ID | Over `ssh vps-root`: `free -m`, `df -h /var /var/lib/docker`, `swapon --show`, `docker version`, `docker compose version`, `nginx -v`, `certbot --version`, `ss -ltnp` (is port 3110 free?), `ls /etc/nginx/sites-enabled`, and a check for an nginx catch-all for `*.abedubas.dev` | A report back: RAM above 2 GB free, disk above 10 GB free, Docker Compose v2 with `--wait`, nginx and certbot present, port 3110 free | None (nothing changes). If something is missing, stop and ask |
| 2 | DNS A record `liquor-staging` to 76.13.22.110 | Agent via the Hostinger DNS API (token from Keychain, on stdin), yes plus Touch ID. Alternative: rely on the wildcard and skip this step (question 2) | One record added; the zone is otherwise untouched | `dig +short liquor-staging.abedubas.dev` gives 76.13.22.110 from both nameservers | Delete the record; the wildcard still answers |
| 3 | User and directory | Agent (`vps-root`), yes plus Touch ID | `useradd --system --shell /usr/sbin/nologin --groups docker liquor`; `install -d -o liquor -g liquor -m 750 /var/www/liquor-license-staging` | `id liquor` works and the folder exists | `userdel liquor`; `rmdir` the folder |
| 4 | Copy the deploy files at a pinned `main` commit | Agent, yes plus Touch ID | For each file in DEPLOYMENT.md "Files": fetch from `raw.githubusercontent.com/…/<sha>/…`, check its SHA-256 against the repo, install with the listed owner and mode. Units go to `/etc/systemd/system/` but are **not enabled** | Each file's checksum matches | Remove the copied files |
| 5 | Write `.env` | Agent command that generates every value on the server and prints none (question 3) | As `liquor`, with `umask 077`: `openssl rand -hex 32` for each password and the secret; the URLs with `liquor-staging.abedubas.dev`; no Socrata token | `.env` is mode 600 and owned by `liquor`; a key-only check (`cut -d= -f1`) lists the expected names. Values are never shown | Delete `.env`, but only before step 6. After that, Postgres's volume holds the bootstrap password, so a new `.env` means wiping the empty volume as well (step 6 rollback) |
| 6 | Database roles | Agent, yes plus Touch ID | `sudo -u liquor bash /var/www/liquor-license-staging/create-roles.sh` (starts `db` only) | Prints `create-roles: done`; the roles exist with LOGIN (a check that lists names only) | Before any data exists: `docker compose down` plus removing **this app's** volume `liquor-staging_pgdata` (asked separately, since it is a delete) |
| 7 | nginx vhost, then the certificate (HSTS: before any browser check) | Agent, yes plus Touch ID | Copy the example to `sites-available/liquor-staging`, link it into `sites-enabled`, `nginx -t`, `systemctl reload nginx`, `certbot --nginx -d liquor-staging.abedubas.dev` | `curl -sI https://liquor-staging.abedubas.dev` shows a valid certificate (502 until step 8 is expected); `nginx -t` is clean; the other sites still answer | Remove the link, `nginx -t`, reload; `certbot delete --cert-name liquor-staging.abedubas.dev` |
| 8 | Deploy timer and first deploy | Agent, yes plus Touch ID | `systemctl daemon-reload`; `systemctl enable --now liquor-staging-deploy.timer`; watch `journalctl -u liquor-staging-deploy` | The journal shows a deploy and a health check passing; `https://liquor-staging.abedubas.dev/sign-in` returns 200; `state/current.env` is written | The script's own rollback covers a failed health check. Full stop: `systemctl disable --now liquor-staging-deploy.timer`, `docker compose down` (keeps the volume) |
| 9 | First import, by hand | Agent, yes plus Touch ID | `systemctl start liquor-staging-import.service`, then the journal summary (counts only) and `docker stats` while it runs | The summary says `succeeded` for both datasets, with plausible counts and peak memory below 1536 MB | The import writes only this app's database. A failed run changes no lead rows, but leaves its ImportRun at `running` (`docs/TASKS.md`). Re-run it, or stop here and report |
| 10 | Daily import timer | Agent, yes plus Touch ID | `systemctl enable --now liquor-staging-import.timer` (daily 12:00 UTC) | `systemctl list-timers` shows it | `systemctl disable --now liquor-staging-import.timer` |
| 11 | First admin | Agent command, with the output piped into Arvin's clipboard and never shown; then **Arvin's hands** | Over `ssh vps`, the DEPLOYMENT.md step 8 command, with `FIRST_ADMIN_EMAIL` and `FIRST_ADMIN_NAME` from Arvin (question 5), piped to `pbcopy` | Arvin opens the link, sets his password and enrols TOTP | `--new-link` if the link expires. A wrong user is removed through the admin page by Arvin |
| 12 | Check | Agent: a signed-out check only. Arvin: signed-in | A Playwright check of `https://liquor-staging.abedubas.dev` at two widths, signed out (sign-in page, HTTPS, no console errors). Arvin looks at the lead lists signed in | Pass, with screenshot paths | n/a |

After step 12, the link goes to Deshorn. That send is Arvin's.

## Rollback of the whole setup
DEPLOYMENT.md "Removing staging": disable both timers; `docker compose down` (keeps the volume); disable the vhost and reload. Then remove the user, folder, units, certificate and DNS record created above. Nothing outside this app's own names is touched.

## Risks
- **Shared VPS:**
  - An nginx reload affects every site, so `nginx -t` runs first, and reload is graceful.
  - Memory: the import is capped at 1536 MB, and the app has no limit (not checked against the CRM's use).
  - Port 3110 must be free (step 1).
- **Real data:** the import pulls public TABC data, including owner names, into staging. It stays on the VPS. Logs carry counts only.
- **Heap margin:** 887 of 1024 MB, measured on made-up rows (`docs/TASKS.md`). Step 9 watches it.
- **A stuck `running` ImportRun** after a killed run: effect not checked (`docs/TASKS.md`).

## Open questions for Arvin
1. **Install this repo's production guard (Touch ID per server command) before step 1?** Recommendation: **yes.** The house rules require it for server steps in auto mode, and `docs/TASKS.md` says it's needed before the first D1 server write. The guard work is its own small task, with your Touch ID on the guard files.
2. **DNS: an explicit A record, or rely on the wildcard?** Recommendation: **an explicit A record** (step 2), so a later wildcard change can't move staging. The alternative needs no DNS change now.
3. **`.env`: generated on the server by an agent command that prints nothing, or typed by you?** Recommendation: **the agent command.** Values never leave the box or pass through the agent, and you approve with Touch ID. The alternative is you running the same commands yourself.
4. **SSH user for the root steps (3, 4, 7, 8, 10): `vps-root`, or `vps` with sudo?** Recommendation: **`vps-root`** for those steps only, because sudo for `abedubas` is not checked. App steps run as `liquor` through `sudo -u`.
5. **First admin: you, with which email and name?** Recommendation: **you**. You then invite Deshorn from the Users page. Please give the email in your answer; it is used only on the server.
6. **Enable the daily import timer only after the first manual import passes (step 10 after step 9)?** Recommendation: **yes.**
7. **Run the steps in one sitting, one Touch ID each, with a pause after steps 1, 7 and 9 for the report?** Recommendation: **yes.**
