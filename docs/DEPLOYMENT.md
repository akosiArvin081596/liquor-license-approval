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
  2. pulls both `:staging` tags and compares their digests with `state/current.env`; if they
     match, it stops (`no change`);
  3. pulls both images by digest and runs `migrate` (`prisma migrate deploy`), then
     `grants.sql` (`prisma db execute`), both as the owner role (see "Database roles");
  4. starts `app` on the new image and waits up to 60 s for
     `http://127.0.0.1:3110/sign-in` to return 200;
  5. on success, records the digests (`state/current.env`, the old ones in
     `state/previous.env`) and removes this app's older images, keeping the previous one;
  6. on failure, starts `app` again on the previous digest and logs `rolled back`. A failed
     `migrate` or `grants.sql` leaves the running app alone.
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
- `app`, `import` and `migrate` list their variables in `docker-compose.yml` instead of reading
  the whole `.env`, so the owner's URL reaches only `migrate`. A new variable the app needs is
  added there as well as in `.env`.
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
   - `DATABASE_URL` as `liquor_app` and `MIGRATE_DATABASE_URL` as `liquor_migrate` (both host
     `db`, port 5432, database `POSTGRES_DB`), each with its own password;
   - `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`
     (`https://liquor-staging.alchemydev.io`);
   - `SOCRATA_APP_TOKEN`, once Arvin has stored it (optional).
5. Create the two roles. Start only `db` (`APP_IMAGE` and `TOOLS_IMAGE` are required by the
   compose file but unused here): `APP_IMAGE=none TOOLS_IMAGE=none docker compose up -d db`.
   Then, in `APP_IMAGE=none TOOLS_IMAGE=none docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`
   (the variables expand inside the container):
   `CREATE ROLE liquor_migrate LOGIN;`, `CREATE ROLE liquor_app LOGIN;`,
   `ALTER DATABASE <POSTGRES_DB> OWNER TO liquor_migrate;` (on Postgres 16 the `public` schema
   belongs to the database owner), then `\password liquor_migrate` and `\password liquor_app`,
   typing the passwords from `.env` at the prompt so they never sit on a command line.
6. Check that the VPS has about 1.5 GB of memory free (`free -m`) for the import container: the
   TABC import peaked at 1.28 GB RSS on 130K made-up rows (T2). The VPS headroom is not checked
   yet. Then `systemctl daemon-reload` and
   `systemctl enable --now liquor-staging-deploy.timer liquor-staging-import.timer`.
7. DNS A record for the hostname to the VPS; the nginx vhost from the example; `nginx -t`;
   reload; `certbot --nginx -d liquor-staging.alchemydev.io`.
8. First admin (Arvin's step), in the app directory after the first deploy:
   `docker compose --env-file .env --env-file state/current.env run --rm -T -e FIRST_ADMIN_EMAIL -e FIRST_ADMIN_NAME import node prisma/seed/first-admin.ts`,
   its output piped to `pbcopy` on Arvin's Mac (T1's plan § 4.4, PR #6, has the full form).
   - `-e NAME` with no value passes it from the shell environment, so no value is on the command
     line.
   - `-T` is required: the script refuses to run with a TTY on stdout.
   - The script also takes an optional `--new-link` argument, after the script path (T1's plan).
   - It runs in the `import` service, as `liquor_app`, which also gets `DATABASE_URL`,
     `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (`https://liquor-staging.alchemydev.io`) to build
     the one-time link. T1 tested it with these grants.
   - Then TOTP enrollment at first sign-in.

Any manual `docker compose` command in the app directory takes
`--env-file .env --env-file state/current.env`: `.env` supplies the values the compose file
interpolates, and `state/current.env` the pinned `APP_IMAGE` and `TOOLS_IMAGE`. A single
`--env-file state/current.env` replaces `.env`, and compose then refuses to start. (Two
`--env-file` flags, the later one winning, checked locally with Docker Compose 5.2.0; the
server's Compose version is not checked.)

## Watching
```bash
journalctl -u liquor-staging-deploy -u liquor-staging-import --since today
systemctl list-timers 'liquor-staging-*'
cat /var/www/liquor-license-staging/state/current.env
```
Logs carry image digests and results only, never rows or secrets.

## Deploying and rolling back
- **Deploy:** merge to `main`. The publish workflow moves `:staging`; the VPS picks it up within
  5 minutes.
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
