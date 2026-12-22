# Deployment · staging

Plan and approvals: `docs/plans/D1-staging-deploy.md`. Production (D2) gets its own plan.

Every command below that runs on the VPS is a **server write**: it runs only on Arvin's yes, one
step at a time, through the production guard. Nothing in this repo logs in to the VPS.

## How it works
- **Build (GitHub):** `.github/workflows/publish-staging.yml` runs on every push to `main`, on
  GitHub-hosted runners. It builds two images from the `Dockerfile` and pushes them to GHCR:
  - `ghcr.io/akosiarvin081596/liquor-license-approval-app:<sha>`: the `runner` stage, the
    standalone Next.js server;
  - `ghcr.io/akosiarvin081596/liquor-license-approval-tools:<sha>`: the `builder` stage, with the
    Prisma CLI and `deploy/staging/grants.sql`, used for `migrate` and `import`.

  It then moves the `:staging` tag of both to the digests it just pushed. No secret is baked into
  either image.
- **Deploy (VPS):** the `liquor-staging-deploy.timer` runs `liquor-staging-deploy deploy` every
  5 minutes as the system user `liquor`. The script:
  1. takes a lock, so a deploy and an import never overlap;
  2. pulls both `:staging` tags. If they match `state/failed.env`, a pair that already failed
     its health check, it stops with `skipping known-bad` and a non-zero exit, without touching
     the running app. If they match `state/current.env`, it stops (`no change`);
  3. pulls both images by digest and runs `migrate` (`prisma migrate deploy`), then
     `grants.sql` (`prisma db execute`), both as the owner role (see "Database roles");
  4. starts `app` on the new image and waits up to 60 s for
     `http://127.0.0.1:3110/sign-in` to return 200;
  5. on success, records the digests (`state/current.env`, the old ones in
     `state/previous.env`), clears `state/failed.env`, and removes this app's older images,
     keeping the previous one;
  6. on failure, records the pair in `state/failed.env`, starts `app` again on the previous
     digest and health-checks it: `rolled back` if it answers, `rollback unhealthy` if not. A
     failed `migrate` or `grants.sql` leaves the running app alone.
- **Migrations stay backward-compatible with the previous app** (expand, then contract): a
  rollback runs the old app on the new schema.
- **Import (VPS):** the `liquor-staging-import.timer` runs `liquor-staging-deploy import` daily at
  12:00 UTC. It runs `docker compose run --rm import` on the deployed tools image.
- **Network:** Postgres is on an internal network with no published port. The app listens on
  `127.0.0.1:3110` only, behind nginx and certbot. nginx overwrites `X-Forwarded-For` with the
  client address; the app's sign-in rate limit keys on it (`src/lib/auth.ts`, `advanced.ipAddress`).

## Database roles (D1 plan § 14, L4)
- `liquor_migrate` owns the staging database and its `public` schema. Only `migrate` connects as
  it (`MIGRATE_DATABASE_URL`), to run `prisma migrate deploy` and `grants.sql`. Not a superuser.
- `liquor_app` owns nothing. `app` and `import` connect as it (`DATABASE_URL`). `grants.sql`
  gives it read and write on every table, but only `SELECT` and `INSERT` on `"AuditLog"`, and
  nothing on `_prisma_migrations`. Not being the owner, it can't disable the AuditLog trigger.
- The Postgres bootstrap superuser (`POSTGRES_USER`) is used only to create the two roles.
- Every service lists its variables in `docker-compose.yml` instead of reading the whole `.env`
  (`db` gets only the three `POSTGRES_*` values), so the owner's URL reaches only `migrate`. A
  new variable the app needs is added there as well as in `.env`.
- Checked by `deploy/staging/test/grants.test.sh` in CI, which makes a throwaway `liquor_app`
  role on the CI database and drops it.

## Files
| Repo file | On the VPS |
|---|---|
| `deploy/staging/docker-compose.yml` | `/var/www/liquor-license-staging/docker-compose.yml` |
| `deploy/staging/liquor-staging-deploy.sh` | `/usr/local/bin/liquor-staging-deploy` (root-owned, mode 755) |
| `deploy/staging/systemd/*.service`, `*.timer` | `/etc/systemd/system/` |
| `deploy/staging/nginx.conf.example` | `/etc/nginx/sites-available/liquor-staging` |
| `deploy/staging/grants.sql` | not copied: it ships in the tools image |
| `deploy/staging/create-roles.sh`, `create-roles.sql` | `/var/www/liquor-license-staging/` (setup step 5 only) |
| (made on the server) | `/var/www/liquor-license-staging/.env`, mode 600, owned by `liquor` |
| (written by the script) | `/var/www/liquor-license-staging/state/` |

Files are copied from merged `main` at a pinned commit, fetched by URL and checked against their
SHA-256, never edited by hand on the server.

## Setup (once; D1 plan § 6 step 5)
1. Make the two GHCR packages public (GitHub settings, as akosiArvin081596), after the first publish.
2. Create the system user `liquor` (no login shell, in the `docker` group) and
   `/var/www/liquor-license-staging`, owned by it.
3. Copy the files in the table above.
4. Write `.env` with `umask 077`, values generated on the server with `openssl rand` and never
   printed:
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (the bootstrap superuser);
   - `DATABASE_URL=postgresql://liquor_app:<password>@db:5432/<POSTGRES_DB>` and
     `MIGRATE_DATABASE_URL=postgresql://liquor_migrate:<password>@db:5432/<POSTGRES_DB>`, each
     password its own `openssl rand -hex 32` (hex, so the URL needs no escaping and step 5 can
     read it);
   - `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (`https://liquor-staging.abedubas.dev`);
   - `SOCRATA_APP_TOKEN`, once Arvin has stored it (optional).
5. Create the two roles, with passwords read from `.env` and never displayed (see "Creating the
   database roles" below). On Postgres 16 the `public` schema belongs to the database owner, so
   making `liquor_migrate` the owner of the database makes it the schema's owner too.
6. Check that the VPS has about 1.5 GB of memory free (`free -m`) for the import container: the
   TABC import peaked at 1.28 GB RSS on 130K made-up rows (T2), and the compose file caps the
   `import` service at `mem_limit: 1536m`. The Hostinger API showed about 8.9 GiB RAM and 74 GiB
   disk free on 2026-12-22 at 09:00 ET (read-only metrics); `free -m` on the box is not checked
   yet. Then `systemctl daemon-reload` and
   `systemctl enable --now liquor-staging-deploy.timer liquor-staging-import.timer`.
7. DNS for `liquor-staging.abedubas.dev`, the nginx vhost from the example, `nginx -t`, reload,
   then `certbot --nginx -d liquor-staging.abedubas.dev`.
   - DNS: `abedubas.dev` is served by Hostinger (`ns1`/`ns2.dns-parking.com`). On 2026-12-22 a
     wildcard `*.abedubas.dev` already pointed at 76.13.22.110, with no CAA record. An explicit
     A record for the hostname keeps staging in place if the wildcard ever changes.
   - **HTTPS only:** `.dev` is on the browsers' HSTS preload list, so browsers never load it over
     plain HTTP. The certificate must be in place before the first browser check; until then
     the site can only be checked with `curl` on port 80.
8. First admin (Arvin's step), in the app directory after the first deploy. It uses T1's
   rewritten `prisma/seed/first-admin.ts` (PR #6, merged 2026-12-22 as `55e1c9d`):
   `docker compose --env-file .env --env-file state/current.env run --rm -T -e FIRST_ADMIN_EMAIL -e FIRST_ADMIN_NAME import node prisma/seed/first-admin.ts`,
   its output piped to `pbcopy` on Arvin's Mac (T1's plan § 4.4, PR #6, has the full form).
   - `-e NAME` with no value passes it from the shell environment, so no value is on the command
     line.
   - `-T` is required: the script refuses to run with a TTY on stdout.
   - The script also takes an optional `--new-link` argument, after the script path (T1's plan).
   - It runs in the `import` service, as `liquor_app`, which also gets `DATABASE_URL`,
     `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (`https://liquor-staging.abedubas.dev`) to build
     the one-time link. T1 tested it with these grants.
   - Then TOTP enrollment at first sign-in.

Any manual `docker compose` command in the app directory takes
`--env-file .env --env-file state/current.env`: `.env` supplies the values the compose file
interpolates, and `state/current.env` the pinned `APP_IMAGE` and `TOOLS_IMAGE`. A single
`--env-file state/current.env` replaces `.env`, and compose then refuses to start. (Two
`--env-file` flags, the later one winning, checked locally with Docker Compose 5.2.0; the
server's Compose version is not checked.)

### Creating the database roles (setup step 5)
Run once in the app directory, before the first deploy:
```bash
bash create-roles.sh
```
`create-roles.sh` reads the two passwords from `.env`. If either is missing or empty, it stops
before touching Docker. It passes them to the `db` container's environment, and `create-roles.sql`
reads them in psql through `\getenv` on stdin. So they never appear on a command line, in the
output or in shell history; psql 15+ has `\getenv`.

The SQL first sets `log_min_error_statement = panic` and `log_statement = 'none'` for its own
session, so no statement, failed or not, writes a password to the database log. It creates each
role only if it is missing, then sets its LOGIN and password. A re-run therefore succeeds, and it
resets both passwords to the values in `.env`.

`deploy/staging/test/create-roles.test.sh` checks the guard, the logging settings, a second run,
both logins and the database owner on a scratch database with made-up passwords, in CI. It does
not run on the server.

## Watching
```bash
journalctl -u liquor-staging-deploy -u liquor-staging-import --since today
systemctl list-timers 'liquor-staging-*'
cat /var/www/liquor-license-staging/state/current.env
```
Logs carry image digests and results only, never rows or secrets.

## Deploying and rolling back
- **Deploy:** merge to `main`. The publish workflow moves `:staging` (tools first, then app); the
  VPS picks it up within 5 minutes. Only `main` publishes: a dispatch from another branch does
  nothing.
- **After a failed deploy:** the timer skips that pair (`skipping known-bad`, a failed unit in
  `journalctl`) until `:staging` moves. Merge a fix, or roll back as below. To retry the same
  pair once, delete `state/failed.env` (a server write).
- **Roll back:** run `Publish staging` by hand (`workflow_dispatch`) with `image_tag` set to an
  earlier full commit SHA. It re-points `:staging` to those images without a build, and the timer
  deploys them. Migrations only go forward, so going back past a migration needs a forward fix in a
  new PR.
- **Stop deploys:** `systemctl stop liquor-staging-deploy.timer`.

## Import by hand
```bash
systemctl start liquor-staging-import.service
```

## Removing staging
Disable both timers; `docker compose down` in the app directory (keeps the volume); disable the
nginx vhost and reload; make the packages private again. Nothing outside this app's directory,
vhost, units and user is touched.
