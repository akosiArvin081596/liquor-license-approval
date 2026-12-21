# C0 · contract commit · plan file (HIGH)

- Status: **approved by Arvin on 2026-12-21 ("Approve C0", see `docs/decisions.md`).** Nothing on the server; D1 needs its own yes.
- Written: 2026-12-21 (Manila) by the lead. Updated the same day with Arvin's "yes all" on Q1, Q3, Q4 and Q5.
- Tier: **HIGH**, because it carries auth, roles and the schema for permit and personal data.
- Who: the lead, in a worktree on `feat/c0-contract`, with one draft PR. Model: Opus 5.5 · high.

## 1. Goal
Lay down every shared foundation the five task sessions build on, so that no two sessions ever edit the same file:
- the repo and CI;
- the house design system;
- the full v1 schema with a locked audit log;
- shared domain types;
- the audit helper;
- invite-only auth with required 2FA and three roles;
- route stubs and the nav;
- panel slots;
- per-task seed files.

The files and what each holds are in `docs/PLAN.md` § 5.1.

## 2. Facts (with sources)
**Decisions** (`docs/decisions.md`, all 2026-12-21, relayed by the main command center):
- Scope, "Internal approval tracker".
- Stack, "Approve the stack": Next.js 16 LTS, Better Auth with required 2FA, Prisma + Postgres 16, private encrypted S3-compatible storage, Docker on a VPS.
- Users and roles, "yes all": Deshorn is the principal; AlchemyDev and client staff are `staff`, outside counsel is `counsel` (read-only); accounts are invite-only.
- v1 limits, "yes all": no filing with or writing to the TTB, WA or OR portals; fees recorded server-side, no payments.
- Hosting and repo, "yes all": the CRM's VPS, a private `abedubas-alchemydev/liquor-license-approval` repo, and separate staging and production.
- Launch agencies, "yes all": TTB, WA LCB and OLCC.

**House code:**
- Frontend standard: `../FavFan/docs/FRONTEND_STACK.md:9-25`.
- Full-stack precedent: `../alchemydev-crm/CLAUDE.md:13` (Next 16, Better Auth, Prisma 7 + Postgres, Docker→VPS).

**Better Auth** (official docs, checked 2026-12-21):
- `emailAndPassword.disableSignUp` turns off public sign-up ([options](https://better-auth.com/docs/reference/options)).
- The admin plugin sets user roles, and custom roles need custom access control ([admin](https://better-auth.com/docs/plugins/admin)).
- TOTP comes from `twoFactor()` ([plugins](https://better-auth.com/docs/concepts/plugins)).
- The docs advise a `role` field with `input: false`.
- **Not checked:** a Prisma example combining all of these. It gets verified against the installed version by the tests in § 6.

**Hosting** (read-only, for the later deploy slice D1, not C0):
- The CRM runs on the shared Hostinger VPS `srv1292086` (`../alchemydev-crm/VPS-DISK-HANDOFF.md:11`), which reports the disk at 82%. When that note was written is not checked.
- The CRM builds images on GitHub runners, pushes them to GHCR, and deploys through a `[self-hosted, vps]` runner (`../alchemydev-crm/.github/workflows/deploy.yml:12-18, 61`). Nothing builds on the box, after the 2026-07-03 out-of-memory outage (`deploy.yml:12-15`).
- That runner and its GHCR path (`ghcr.io/akosiarvin081596/...`, `deploy.yml:20`) belong to the CRM repo under another account. A repo under `abedubas-alchemydev` needs its own runner registration, which is not checked.

**Next.js:** 16 is the LTS line, supported to late 2028 ([nextjs.org/blog](https://nextjs.org/blog)).

**Repo:** local `git init` with no commits and no remote. `CLAUDE.md`, `CLAUDE.local.md`, `.claude/` and `.worktreeinclude` are listed in `.git/info/exclude`.

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| C-A1 | The three roles map onto the Better Auth admin plugin with a custom access-control statement | Unit test against the installed version (§ 6) |
| C-A2 | The draft statuses below fit how the filings move | Deshorn reviews `src/lib/domain.ts` in the PR |
| C-A3 | GitHub Actions on the private repo stays within the free minutes ($0 cap; the account's plan is not checked) | Checked at repo creation. If minutes run out, the suite runs locally and the PR says so |

Draft statuses: `draft → filed → under_review ⇄ info_requested → approved | denied | withdrawn`, plus `approved → renewal_due → renewed`. Every change records a source (the regulator portal, email, call, counsel) and an "as of" date.

## 4. Options
| Topic | Options | Pick | Why |
|---|---|---|---|
| Roles | (a) Better Auth admin plugin plus custom access control; (b) the org plugin, as in the CRM; (c) a hand-rolled `role` column | **(a)** | One client organization in v1, so the org plugin's multi-tenancy is unused weight. (c) re-implements what the plugin gives. |
| 2FA enforcement | (a) required for everyone at first sign-in; (b) optional per user | **(a)** | Bank statements and IDs are in scope (PLAN F1, A6). |
| Audit immutability | (a) Postgres trigger rejecting UPDATE/DELETE; (b) app-level only; (c) a separate audit DB | **(a)** | Enforced even if a code path forgets. Simpler than (c). |
| Tailwind | (a) 3.4, as the house pins; (b) v4, as the CRM uses | **(a)** | The house standard and FavFan's config copy over unchanged. Tremor v3 targets Tailwind 3. |
| CI | (a) GitHub-hosted runners for lint, tests and e2e; (b) the self-hosted VPS runner | **(a)** | Nothing builds on the shared VPS (`deploy.yml:12-15`). |

## 5. Steps
1. **Repo:**
   - From the project folder, run `gh api user --jq .login`. It must be `abedubas-alchemydev`; otherwise prefix that one command with `GH_TOKEN="$(gh auth token --user abedubas-alchemydev)"`.
   - Create the private repo with a README, so GitHub makes the root commit on `main`.
   - Add the remote, fetch, then create a worktree under `.claude/worktrees/` on `feat/c0-contract`.
   - Set branch protection on `main`, and commit `docs/` there first.
2. **Scaffold:** Next.js 16 with TypeScript and pnpm. Copy FavFan's tokens, `cn()` and primitives (button, card, badge, input, select, dialog, table, tabs).
3. **Schema:** Prisma with every v1 model (`docs/PLAN.md` § 5.1) and the first migration. Add the trigger that rejects UPDATE and DELETE on `AuditLog`.
4. **Shared code:** `src/lib/domain.ts` (enums, zod schemas, the transition map) and `src/lib/audit.ts` (`writeAudit(tx, …)`, called inside each write's transaction).
5. **Auth:**
   - Better Auth email + password with `disableSignUp`.
   - `twoFactor()` TOTP, required before any app route.
   - The admin plugin with `admin`, `staff` and `counsel`, and `role` set to `input: false`.
   - `authz.ts` guards: `requireUser`, `requireRole`, `requireWriter`.
   - `proxy.ts` is a coarse cookie check only; real checks run server-side.
   - The first admin is created by a seed script run by hand in each environment, never by sign-up.
6. **Shell:** route stubs and the nav, the two panel slots, and the seed index with empty per-task seed files.
7. **CI:** `.github/workflows/ci.yml` runs lint, typecheck, Vitest, then Playwright against Postgres 16 as a service container. No deploy workflow in C0.
8. **Local dev:** `docker-compose.yml` (app, Postgres 16, MinIO), `.env.example` with placeholders only, and a multi-stage `Dockerfile` (builder and runner stages, the CRM's pattern) ready for D1.
9. **Open the draft PR.** Write the project's facts into the untracked CLAUDE.md, once Arvin approves the staged version.

## 6. Tests (written first; each must fail before its code exists)
- `authz.test.ts`:
  - an anonymous user is refused by every guard;
  - `counsel` is refused by `requireWriter`;
  - `staff` is refused by `requireRole('admin')`;
  - a session without 2FA verification is refused.
- `auth.signup.test.ts`: public sign-up is refused, and a client cannot set `role`.
- `audit.trigger.test.ts`: UPDATE and DELETE on `AuditLog` raise errors; INSERT works.
- `domain.transitions.test.ts`: every disallowed status transition is rejected, and every allowed one passes.
- `e2e/shell.spec.ts`: a signed-out visit redirects to sign-in; a seeded admin with TOTP reaches the shell; nav links resolve at 1280 px and 390 px.

All test data is made up.

## 7. Dependencies (beyond the approved core: PLAN Question 7)
- **Approved core:** `next@16`, `react`, `react-dom`, `better-auth`, `prisma`, `@prisma/client`, and the Postgres client (`pg` plus `@prisma/adapter-pg`).
- **Asking for C0** (approved 2026-12-21, "Approve C0"):
  - Styling: `tailwindcss@3.4`, `postcss`, `autoprefixer`, `tailwindcss-animate`.
  - Component helpers: `class-variance-authority`, `clsx`, `tailwind-merge`, `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `@radix-ui/react-select`, `@radix-ui/react-tabs`.
    - `@radix-ui/react-select` was approved but is **not installed**: the house `Select` is a styled native `<select>` (FavFan), so the package would sit unused.
  - App libraries: `lucide-react`, `@tanstack/react-query@5`, `zod`.
  - Dev and test: `typescript`, `eslint`, `eslint-config-next`, `vitest`, `@playwright/test`.
- **Dev-only type packages** (approved 2026-12-21, "Yes, go ahead"), pinned as devDependencies: `@types/react@19.3.4`, `@types/react-dom@19.3.0`, `@types/node@24.19.5` (the 24 line, to match `.nvmrc`), `@types/pg@8.23.1`.
- **Asked for later, with their tasks:** the S3 SDK + presigner (T3), a malware scanner (T3), a job queue (T4), and Tremor + Recharts (T5). Tremor v3 support for React 19 is **not checked**.

## 8. Review gate
- One fresh-context review of correctness and security together, with the gate stated first.
- A High or Medium finding blocks the merge. At most one fix round, then stop and rethink with Arvin.
- Lows go to the task list. No re-review after a Lows-only fix.
- The lead squash-merges into `main` on green CI plus review GO.

## 9. Risks and rollback
- **Auth misconfiguration** (sign-up left open, 2FA skippable, client-set role): covered by § 6 and the review. Rollback: no production exists yet, so revert the PR.
- **Schema wrong for Deshorn's needs:** cheap to change before the task sessions start. After that, changes go through a lead contract amendment PR.
- **The audit trigger blocks a needed migration:** only a reviewed migration, run as the owner role, may disable and re-enable it.
- **Wrong GitHub account:** the account check comes first in § 5.1. A repo made under the wrong account is deleted only with Arvin's yes.
- **Shared VPS load and disk (82% reported):** C0 touches no server. D1 (deploy) gets its own HIGH plan covering the runner, GHCR, disk headroom, the nginx vhost, TLS, staging and production.
- **Package drift:** versions are pinned in `pnpm-lock.yaml`.

## 10. Out of C0
- **D1 · deploy pipeline:** register a runner for this repo on the VPS, set up GHCR images, `docker-compose.prod.yml`, staging and production vhosts, TLS, and an encrypted off-box backup. D1 is HIGH, writes to production, and needs its own plan and Arvin's yes.
- Every feature slice, T1–T5 (`docs/PLAN.md` § 5.2).

## 11. Done means
- The draft PR is green on CI.
- Every § 6 test failed first and now passes.
- The review gives GO, and the lead squash-merges into `main`.
- Next: the T1/T2 plan files go to Arvin, and the wave 1 sessions start only after his yes.
