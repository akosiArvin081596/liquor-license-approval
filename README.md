# liquor-license-approval

A lead portal of new Texas liquor license and permit approvals, for Java Lava sales: every license
TABC first issued in the last 30 days (Harris and Montgomery counties first, plus statewide), by
type with distributors first, searchable by county, ZIP and city. Data comes from TABC's public
datasets on data.texas.gov through a daily import. Plan: `docs/PLAN.md`. Decisions:
`docs/decisions.md`.

Stack: Next.js 16 (App Router), Better Auth (invite-only, TOTP required, roles `admin` / `staff`),
Prisma 7 + PostgreSQL 16 with an append-only audit log, Tailwind 3.4 house tokens.

## Local setup

Requires Node 24 (`.nvmrc`), pnpm 11 and Docker.

```bash
cp .env.example .env            # placeholders only; set a random BETTER_AUTH_SECRET
docker compose up -d postgres   # Postgres 16 on 127.0.0.1:55433
pnpm install
pnpm db:generate
pnpm db:deploy                  # migrations, including the AuditLog trigger
pnpm dev
```

First admin in an environment (once, by hand; never by sign-up). It takes no password: it prints a
single-use set-password link (24 h) on stdout, and refuses to run unless stdout is a pipe. The
admin sets a password from the link, then enrolls TOTP at first sign-in. `--new-link` replaces the
link if it expired unused. Needs `DATABASE_URL` and `BETTER_AUTH_URL`:

```bash
FIRST_ADMIN_EMAIL=... FIRST_ADMIN_NAME=... pnpm -s db:first-admin | pbcopy
```

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm lint` / `pnpm typecheck` | ESLint / `tsc --noEmit` (run `pnpm exec next typegen` first on a fresh clone) |
| `pnpm test` | Vitest; needs `DATABASE_URL` pointing at a migrated database |
| `pnpm build` then `pnpm test:e2e` | Playwright against the standalone build on port 3210 |
| `pnpm db:migrate` / `pnpm db:deploy` | Create a migration (dev) / apply migrations |
| `pnpm db:seed` | Made-up local data from `prisma/seed/` |
| `pnpm import:tabc [--dataset=licenses\|pending] [--allow-mass-removal]` | Daily TABC import from data.texas.gov (both datasets by default). It stops and changes nothing if a run would newly remove more than 10% of active licences or 50% of pending ones, unless a person re-runs it with `--allow-mass-removal` |

Locally, `E2E_CHROMIUM_PATH` can point Playwright at an already-installed Chromium.

## Rules that hold everywhere

- Every page, Server Action and Route Handler checks access server-side with `src/lib/authz.ts`
  (or `src/lib/page-guards.ts` in pages). `src/proxy.ts` is only a cookie check.
- Every write calls `writeAudit(tx, …)` inside its own transaction. `AuditLog` rejects UPDATE,
  DELETE and TRUNCATE at the database.
- The app never contacts anyone. TABC data is read-only: the import reads it, and nothing writes
  back to TABC or data.texas.gov.
- Seeds, tests and CI use made-up data only. Real TABC rows never go into the repo, fixtures, PRs
  or logs.
