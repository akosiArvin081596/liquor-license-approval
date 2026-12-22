# C0 · contract commit · plan file (HIGH) · revised: the Texas lead-tool trim

- Status: **revised 2026-12-21 for the Texas TABC lead-tool scope; approved by Arvin on 2026-12-21 ("Yes, as recommended", see `docs/decisions.md`). The hold was lifted 2026-12-22 (Arvin, "Yes to all 16", item 1: go on the build now). Built 2026-12-22.**
  - Built as planned, with two small additions: `src/lib/schema.leads.test.ts` also checks that a new `ImportRun` starts as `running` with zero counts, and the e2e 404 check covers `/applications`, `/applications/<id>` and `/deadlines`.
  - Failing-first: the new cases were run on the pre-trim code (identical to 71c8005 in `src/`, `prisma/` and `e2e/`) against a database migrated with the old migrations; all 12 failed there, for the expected reasons.
  - The first version (tracker scope) was approved on 2026-12-21 ("Approve C0") and built. It stays in git history: `docs/plans/C0-contract.md` at 71c8005.
  - What it built and keeps: the repo, CI, the house design system, Better Auth with required TOTP, the append-only `AuditLog`, the app shell and Docker.
- Written: 2026-12-21 by the Liquor License lead.
- Tier: **HIGH**. It changes auth roles and the schema that holds owner names, which can be people.
- Who: the lead, inline, in its own worktree on `feat/c0-contract`. This is one more commit on draft PR #1, then push, CI, the one HIGH review and squash-merge. Model: Opus 5.5 · high.

## 1. Goal
Trim C0 from the tracker to the Texas lead tool in one commit, so the wave 1 sessions (T1 Accounts, T2 TABC import) start on the right foundations. The commit:
- removes the tracker parts;
- adds the `License`, `PendingApplication` and `ImportRun` schema with the shared lead vocabulary;
- reduces the roles to `admin` and `staff`;
- re-stubs the routes and nav for `/`, `/search` and `/pending`.

No behaviour of sign-in, 2FA, guards or the audit log changes.

## 2. Facts (with sources)
**Arvin's answers** (2026-12-21, "Yes, as recommended", relayed by the AlchemyDev command center; logged in `docs/decisions.md`):
- The re-plan is approved: Option A, slices C0 trim (HIGH), T1 (HIGH), T2–T4 (NORMAL), D1 (HIGH). The revised C0 plan comes back before any code.
- v1 has no phone numbers.
- Accounts stay invite-only with required 2FA. Roles are `admin` and `staff`; `counsel` is dropped.
- "New" means `original_issue_date` in the last 30 days (adjustable). Renewals are excluded, and pending applications get their own page.
- Keep `feat/c0-contract` and draft PR #1, and trim them in one commit.

**The branch today** (`feat/c0-contract` at 71c8005; read with `git show`):
- Tracker schema:
  - models `Entity`, `Facility`, `Application`, `StatusEvent`, `RegulatorRequest`, `Deadline`, `Document`, at `prisma/schema.prisma:155-270`;
  - enums `Agency`, `ApplicationStatus`, `StatusSource`, `DeadlineKind`, `ScanStatus`, at `:115-153`;
  - `User` back-relations to the tracker, at `:40-42`.
- Tracker vocabulary: `AGENCIES`, `APPLICATION_STATUSES`, `STATUS_SOURCES`, `TRANSITIONS`, `canTransition`, `assertTransition` and `statusChangeSchema`, in `src/lib/domain.ts:6-88`.
- Roles:
  - `ROLES = ["admin","staff","counsel"]` and `WRITER_ROLES` (`src/lib/domain.ts:30-33`);
  - `permissions.ts:6-17` (an `application` statement and a `counsel` role);
  - `requireWriter` (`src/lib/authz.ts:63-66`);
  - `defaultRole: "counsel"` (`src/lib/auth.ts:41`);
  - the counsel badge (`src/components/shell/app-nav.tsx:60`).
- Routes and slots:
  - stubs `/applications`, `/applications/[id]`, `/deadlines`;
  - the `DocumentsPanel` and `DeadlinesPanel` slots;
  - `NAV_ITEMS` (`app-nav.tsx:15-20`).
- Seeds: `prisma/seed/applications.ts`, `deadlines.ts` and `documents.ts`, called from `prisma/seed/index.ts:3-12`.
- Storage: the MinIO service in `docker-compose.yml:23-35,51` and the S3 variables in `.env.example:6-10`.
- Tests that name tracker parts:
  - `src/lib/domain.transitions.test.ts` (whole file);
  - `authz.test.ts:6,13,34,36,44,56-73`;
  - `auth.signup.test.ts:37,85-92`;
  - `e2e/shell.spec.ts:14-19,48-49,65,82-94,129-131`;
  - `safe-next.test.ts:7-8,22` (sample paths only).
- Migrations:
  - `20261221052812_init` is the whole tracker schema.
  - `20261221060000_audit_log_append_only` holds the AuditLog trigger and does not change.
  - Neither has run anywhere except the local container `llapp-c0-pg` and never in CI (CI has never run, per the handover). **There is no production or staging database.**

**TABC source fields** (checked 2026-12-21 against the dataset metadata, https://data.texas.gov/api/views/7hf9-qc9f.json and https://data.texas.gov/api/views/mxm5-tdpj.json; rows updated 2026-12-20):
- `7hf9-qc9f` has 53 fields. The ones C0 stores:
  - identity and type: `license_id` (number), `license_type`, `tier`, `subordinates`, the `fb` flag;
  - status: `primary_status`, `secondary_status`, `license_status`;
  - dates: `original_issue_date`, `current_issued_date`, `expiration_date`, `status_change_date`;
  - names: `trade_name`, `owner`;
  - premises address: `address`, `address_2`, `city`, `state`, `zip`, `county`;
  - mailing address: `mail_address`, `mail_address_2`, `mail_city`, `mail_state`, `mail_zip`;
  - application: `application_id`, `application_submission_date`.
- `mxm5-tdpj` has 26 fields: `application_id`, `license_type`, `applicationstatus`, `submission_date`, `primary_license_id`, `subordinate_license_id`, `trade_name`, `owner`, `address`, `address_2`, `city`, `state`, `zip`, `county`.
- **The keys are unique** (SODA aggregates, 2026-12-21):
  - `7hf9`: `count(*)` = `count(distinct license_id)` = 129,508.
  - `mxm5`: `count(*)` = `count(distinct application_id)` = 806.
- `phone` is empty in all rows (`docs/PLAN.md` § 2), so it is not stored.

**Better Auth** (installed 1.7.31, `package.json:31`): the admin plugin rejects a role that is not in `roles`. The existing test "an unknown role cannot be assigned" (`auth.signup.test.ts:94-100`) proves this, so dropping `counsel` from `roles` makes `counsel` unassignable.

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| T-A1 | Rewriting the init migration is safe, because no shared database has applied it | § 2 facts. CI runs migrations from empty on a fresh Postgres. The local container gets a **new** database for the trim (§ 5 step 8), so the old local DB and its audit rows are left untouched |
| T-A2 | `license_id` and `application_id` stay unique in the source | Unique constraints in the schema. If the source ever breaks this, T2's import fails loudly and writes nothing (T2 plan) |
| T-A3 | A stored `category` (set at import from the T2 mapping) is enough for filtering, instead of computing it per query | T2's mapping tests. A mapping fix is followed by a re-import, which rewrites `category` idempotently |
| T-A4 | Case-insensitive city search over at most about 130K rows needs no extra index in v1 | T3 checks query time on a seeded 130K-row local table. If it is slow, T3 asks for a contract amendment adding a normalized column |

## 4. Options
| Topic | Options | Pick | Why |
|---|---|---|---|
| Migrations | (a) regenerate `20261221052812_init` from the trimmed schema; (b) keep it and add a migration that drops the tracker tables | **(a)** | Nothing outside local and test databases has applied it (§ 2), and `main` should not carry tables it never used. (b) would leave dead `CREATE`/`DROP` pairs in history for no benefit. The audit-trigger migration is unchanged. |
| Roles after dropping `counsel` | (a) `admin` + `staff`, both reading and exporting leads, with `admin` also managing users; (b) keep a read-only role for later | **(a)** | Arvin: "roles admin and staff; counsel dropped". Users never write to lead data; only the import does. |
| Default role (`defaultRole`) | (a) `staff`; (b) none (force an explicit role) | **(a)** | Better Auth needs a role from `roles`, and `staff` is the least-privileged one left. T1's invite form always sets the role explicitly. |
| `requireWriter` | (a) remove it with `WRITER_ROLES`; (b) keep it as an alias | **(a)** | No user-facing write exists in the lead tool, and a dead guard invites misuse. `requireUser` and `requireRole("admin")` cover every route. |
| New-vs-renewal | (a) compute at query time from `originalIssueDate` and the window; (b) store an `isNew` flag | **(a)** | The window is adjustable (Arvin's answer), and a stored flag would go stale each day. |
| Category | (a) a Prisma enum `LeadCategory`, set at import; (b) a free string | **(a)** | Filters and the "distributors first" order need a closed set. Unknown codes map to `other` and never drop (`docs/PLAN.md` § 7). |
| Rows that leave the source | (a) keep them, with `removedFromSourceAt` set; (b) delete them | **(a)** | It keeps "what was new on a past day" (Option A's reason) and avoids deletes. Pages filter on `removedFromSourceAt IS NULL`. |

## 5. Steps (one commit, then the PR steps)
1. **Worktree:** `.claude/worktrees/c0-trim` on `feat/c0-contract` (made with `git worktree add` after the old lead's worktree was removed, then registered to the lead's session with the app's EnterWorktree tool, as Arvin approved). Never switch branches in the main checkout.
2. **Schema** (`prisma/schema.prisma`):
   - Delete the tracker models and enums (§ 2) and the three `User` back-relations.
   - Add:
     - `enum LeadCategory { distributor bar restaurant package_store other }`
     - `enum ImportDataset { tabc_licenses tabc_pending }`
     - `enum ImportStatus { running succeeded failed }`
   - `model License`:
     - Keys: `id` (cuid) and `licenseId String @unique` (TABC `license_id` as text).
     - Type and status: `licenseType`, `category LeadCategory`, `tier?`, `subordinates?`, `foodAndBeverage Boolean @default(false)`, `primaryStatus?`, `secondaryStatus?`, `licenseStatus?`.
     - Dates (`@db.Date`): `originalIssueDate?`, `currentIssuedDate?`, `expirationDate?`, `statusChangeDate?`.
     - Names: `tradeName?`, `owner?`.
     - Premises address: `address?`, `address2?`, `city?`, `state?`, `zip?` (as given), `zip5?` (first 5 digits), `county?`.
     - Mailing address: `mailAddress?`, `mailAddress2?`, `mailCity?`, `mailState?`, `mailZip?`.
     - Application: `applicationId?`, `applicationSubmissionDate? @db.Date`.
     - Bookkeeping: `firstSeenAt`, `lastSeenAt`, `removedFromSourceAt?`, `lastImportRunId?` (relation to `ImportRun`), `createdAt`, `updatedAt`.
     - Indexes: `[originalIssueDate]`, `[county, originalIssueDate]`, `[category, originalIssueDate]`, `[zip5]`, `[city]`.
   - `model PendingApplication`:
     - Keys: `id` and `applicationId String @unique`.
     - Type and status: `licenseType`, `category LeadCategory`, `applicationStatus`, `submissionDate? @db.Date`, `primaryLicenseId?`, `subordinateLicenseId?`.
     - Names: `tradeName?`, `owner?`.
     - Address: `address?`, `address2?`, `city?`, `state?`, `zip?`, `zip5?`, `county?`.
     - Bookkeeping: the same fields as `License`.
     - Indexes: `[county, submissionDate]`, `[zip5]`, `[city]`.
   - `model ImportRun`:
     - Fields: `id`, `dataset ImportDataset`, `status ImportStatus @default(running)`, `startedAt`, `finishedAt?`, `sourceRowsUpdatedAt?` (the dataset's `rowsUpdatedAt`, shown as "as of"), `rowsFetched Int @default(0)`, `rowsInserted`, `rowsUpdated`, `rowsUnchanged`, `rowsRemoved`, `error String?`.
     - Index: `[dataset, startedAt]`.
     - Relations to `License` and `PendingApplication`.
   - `AuditLog` is unchanged.
3. **Migration:** regenerate `prisma/migrations/20261221052812_init/migration.sql` with `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`. Keep `20261221060000_audit_log_append_only` byte-for-byte.
4. **Domain** (`src/lib/domain.ts`):
   - Remove the tracker vocabulary.
   - Add:
     - `LEAD_CATEGORIES`, in display order with distributor first, and `LEAD_CATEGORY_LABELS` ("Distributor / wholesaler", "Bar", "Restaurant", "Liquor / package store", "Other");
     - `IMPORT_DATASETS` and `IMPORT_STATUSES`;
     - `FOCUS_COUNTIES = ["Harris", "Montgomery"]`;
     - `NEW_WINDOW_DAYS_DEFAULT = 30`, plus `NEW_WINDOW_DAYS_MAX = 365` (the cap on the adjustable window);
     - zod schemas `leadCategorySchema` and `leadSearchSchema` (county scope `focus|statewide|<name>`, window days 1–365, categories, `zip5` as 5 digits, city, and name text up to 100 characters).
   - Roles become `ROLES = ["admin", "staff"]`. `WRITER_ROLES` is removed.
   - The code-to-category mapping is **not** in C0: T2 owns `src/lib/categories.ts`.
5. **Auth and roles:**
   - `permissions.ts`: the statement `lead: ["read", "export"]`. `admin` gets `adminAc` plus `lead`, and `staff` gets `lead`.
   - `auth.ts:41`: `defaultRole: "staff"`.
   - `authz.ts`: remove `requireWriter`.
   - `app-nav.tsx:60`: one badge variant.
   - No change to the 2FA hook, `safeNext`, `proxy.ts` or `page-guards.ts`.
6. **Routes and nav:**
   - Delete `src/app/(app)/applications/**`, `src/app/(app)/deadlines/page.tsx`, `src/components/deadlines/`, `src/components/documents/`.
   - Re-stub `src/app/(app)/page.tsx` as "New approvals" (owned by T3).
   - Add stubs `src/app/(app)/search/page.tsx` ("Search", T3) and `src/app/(app)/pending/page.tsx` ("Pending applications", T3).
   - `NAV_ITEMS`: New approvals `/`, Search `/search`, Pending `/pending`, Users `/admin/users` (admin only).
   - `src/app/layout.tsx:10`: the description becomes "New Texas liquor license approvals, searchable by county, ZIP and city."
   - `APP_NAME` is unchanged.
   - T3 builds the detail view inside its own `search/**` folder.
7. **Seeds:**
   - Delete `prisma/seed/applications.ts`, `deadlines.ts` and `documents.ts`.
   - Add `prisma/seed/licenses.ts`, an empty stub owned by T2 for made-up `License` and `PendingApplication` rows.
   - `index.ts` calls `seedUsers` and `seedLicenses`.
8. **Local config:**
   - `docker-compose.yml`: drop the `minio` service and the `miniodata` volume.
   - `.env.example`: drop the `S3_*` lines. Add `SOCRATA_APP_TOKEN=""` with a comment saying it is optional, a server secret, and Arvin's step before D1.
   - Local checks run against a new database, `llapp_c0trim`, created in `llapp-c0-pg` (`CREATE DATABASE`). The old `llapp` database is not dropped or reset.
9. **Docs:**
   - `README.md`: purpose, roles, and the rules list (drop the `TRANSITIONS` rule; add "the app never contacts anyone; TABC data is read-only").
   - `docs/PLAN.md`: mark the status approved and fix the § 2 "local head b72fa8a" line.
   - `docs/TASKS.md`: close the MinIO item as moot. Add the phone-source follow-up (decided later, its own plan if paid) and the Socrata token (Arvin's step, before D1).
10. **Checks** (from the worktree, with the commands in the handover pointed at `llapp_c0trim`): `pnpm db:generate && pnpm db:deploy && pnpm db:seed && pnpm exec next typegen && pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
11. **Commit** with the files staged by name (§ 10), e.g. `refactor!: trim C0 to the Texas TABC lead tool`.
12. **After Arvin's `workflow` scope** (his step):
    - Run `gh api user --jq .login` and confirm `abedubas-alchemydev`. **Changed 2026-12-22:** the repo moves to `akosiArvin081596`, and the push runs as that account (`docs/decisions.md`).
    - Push with a normal push (no force).
    - Update the PR #1 body to say main is unprotected because GitHub returned 403, and that the only path into main is the lead's squash-merge of a green, reviewed PR.
    - Wait for CI with `gh pr checks --watch`.
13. **Review:** one fresh-context HIGH review of the whole branch diff against `main` (§ 8).
14. **Merge:** squash-merge on green CI plus review GO. Then the T1 and T2 plan files go to Arvin.

## 6. Tests (each new or changed case fails on the code at 71c8005 first)
- `src/lib/authz.test.ts`:
  - **new:** "a legacy `counsel` role is refused with `no_role`". It fails at 71c8005, where `counsel` is a valid role.
  - Changed: the `requireWriter` cases are removed; `staff` passes `requireUser` and is refused by `requireRole("admin")`.
- `src/lib/auth.signup.test.ts`, all **new**:
  - "`counsel` cannot be assigned" (`createUser` with `role: "counsel"` rejects). It fails at 71c8005.
  - "a user created without a role gets `staff`". It fails at 71c8005, which defaults to `counsel`.
  - "staff cannot create users" replaces "counsel cannot create users".
- `src/lib/domain.enums.test.ts` (**new**, replaces `domain.transitions.test.ts`):
  - `LEAD_CATEGORIES`, `IMPORT_DATASETS` and `IMPORT_STATUSES` equal the Prisma enums;
  - `distributor` is first;
  - `leadSearchSchema` refuses a 4-digit ZIP, a window of 0 or 366, and a 101-character name.
- `src/lib/schema.leads.test.ts` (**new**, DB): a second `License` with the same `licenseId` and a second `PendingApplication` with the same `applicationId` are rejected. Fails at 71c8005 (no such tables).
- Unchanged and still green: `audit.trigger.test.ts`, `auth.twofactor.test.ts` and `safe-next.test.ts` (its sample paths change to `/search` only).
- `e2e/shell.spec.ts`:
  - the nav is New approvals / Search / Pending / Users at 1280 and 390 px;
  - a signed-out visit to `/search` keeps `next`;
  - **new:** a signed-in admin gets a 404 at `/applications`.
  - The sign-in, TOTP and backup-code cases are unchanged apart from their paths.

All test data is made up. No real TABC rows go into fixtures (owner names can be people).

## 7. Dependencies
None added and none removed. The stack and C0 packages are unchanged; `@radix-ui/react-select` was never installed.

## 8. Review gate
- One fresh-context review of correctness and security together, over the whole C0 branch against `main`, with the gate stated first.
- The earlier C0 review stopped at its first pause with no findings, so this one covers everything.
- High or Medium blocks the merge. At most one fix round, then stop and rethink with Arvin. Lows go to `docs/TASKS.md`.
- The lead squash-merges into `main` on green CI plus review GO.

## 9. Risks and rollback
- **A role gap after dropping `counsel`:** a stray `counsel` user would be refused everywhere (`no_role`), which fails closed. No real users exist yet.
- **Init migration rewrite:** safe only while no shared database has applied it (T-A1). From the merge on, migrations are append-only.
- **Schema misses a field T2 needs:** T2 asks for a contract amendment (a lead PR) rather than editing the schema itself.
- **Personal data:** owner names are public records but may be individuals. They never go into fixtures, logs, PRs or reports, and nothing real is imported until D1.
- **Rollback:** no deploy exists. Revert the trim commit on the branch (`git revert`), or, after the merge, revert the squash commit on `main` through a PR.

## 10. Files this commit touches
- **Modify:**
  - Schema and migrations: `prisma/schema.prisma`, `prisma/migrations/20261221052812_init/migration.sql`, `prisma/seed/index.ts`.
  - Lib: `src/lib/domain.ts`, `src/lib/permissions.ts`, `src/lib/auth.ts`, `src/lib/authz.ts`.
  - Tests: `src/lib/authz.test.ts`, `src/lib/auth.signup.test.ts`, `src/lib/safe-next.test.ts`, `e2e/shell.spec.ts`.
  - App and shell: `src/components/shell/app-nav.tsx`, `src/app/(app)/page.tsx`, `src/app/layout.tsx`.
  - Config: `docker-compose.yml`, `.env.example`.
  - Docs: `README.md`, `docs/PLAN.md`, `docs/TASKS.md`, `docs/decisions.md`, `docs/plans/C0-contract.md`.
- **Add:** `src/app/(app)/search/page.tsx`, `src/app/(app)/pending/page.tsx`, `prisma/seed/licenses.ts`, `src/lib/domain.enums.test.ts`, `src/lib/schema.leads.test.ts`.
- **Delete:** `src/app/(app)/applications/page.tsx`, `src/app/(app)/applications/[id]/page.tsx`, `src/app/(app)/deadlines/page.tsx`, `src/components/deadlines/deadlines-panel.tsx`, `src/components/documents/documents-panel.tsx`, `prisma/seed/applications.ts`, `prisma/seed/deadlines.ts`, `prisma/seed/documents.ts`, `src/lib/domain.transitions.test.ts`.

## 11. Done means
- The trim commit is on `feat/c0-contract`, with every § 6 new case failing at 71c8005 and passing after.
- Local checks are green.
- After the `workflow` scope: the push, CI green on PR #1, review GO, and the squash-merge into `main`.
- Next: the T1 (HIGH) and T2 (NORMAL) plan files go to Arvin. The wave 1 sessions start only after his yes.

## 12. Questions for Arvin
1. ~~Approve this C0-trim plan?~~ **Approved 2026-12-21: "Yes, as recommended".**
2. ~~When to start the build~~ **Go given 2026-12-22: "Yes to all 16" (item 1).**
