# T3 · Search portal and lead detail view · plan file (HIGH)

- Status: **approved 2026-12-22.** Arvin, "Yes to all 21", given in the Liquor License command center and relayed by it. The answers are recorded in § 8. One answer differs from my recommendation: T3 ships as **two PRs**, (a) the lists and search, then (b) the detail view.
- Written: 2026-12-22 by the T3 writer.
- Tier: **HIGH**. The pages show owner names, which can be people (project data rule).
- Who: the T3 writer, in its own worktree and draft PR. Model: Opus 5.5 · high.
- Base: `main` at 72496ea, which contains the C0 merge 9e26716 (checked with `git merge-base --is-ancestor`).

## 1. Goal
Give Deshorn's sales team three pages and a detail view, all on the TABC public data the T2 import loads:
- **New approvals** (`/`): Harris and Montgomery first, distributors first, then newest; a switch to statewide.
- **Search** (`/search`): filters by county, window, category, ZIP, city and name.
- **Pending** (`/pending`): pending applications, with the same filters where they apply.
- **Lead detail view:** one page per licence or pending application, opened from any row. Deshorn, 2026-12-22: "I want to be able to click on the lead and expand The view figure out who they are, what they do" (`docs/PLAN.md` § 2, P6).

## 2. Facts (with sources)
**Principals' words**
- Deshorn, 2026-12-21: "every single new liquor license approvals within the last 30 days and Harris County Texas and Montgomery County Texas", "especially distributors", "also statewide", "make a portal so I can search my ZIP Code city" (`docs/PLAN.md` § 2, P1).
- Deshorn, 2026-12-22: the detail view quote in § 1 (P6).
- Phase A scope: no phones, no emails, no export (`docs/PLAN.md` § 5, Phase A). The detail view's Phase C sections are not shown, and no placeholders appear (`docs/PLAN.md` § 5, "Lead detail view" table and the line after it).

**The contract I build on (C0, on `main`)**
- `License`, `PendingApplication` and `ImportRun` are at `prisma/schema.prisma:132-233`.
  - The date fields are `@db.Date` (`:145-148`, `:164`, `:188`).
  - `removedFromSourceAt` is at `:168` and `:202`. Pages show only rows where it is null.
  - Indexes on `License`: `[originalIssueDate]`, `[county, originalIssueDate]`, `[category, originalIssueDate]`, `[zip5]`, `[city]` (`:174-178`).
  - `ImportRun.sourceRowsUpdatedAt` is the "as of" date (`:213-221`).
- The `LeadCategory` enum lists `distributor` first (`prisma/schema.prisma:113-119`).
- Vocabulary in `src/lib/domain.ts`, used as is:
  - `LEAD_CATEGORIES` and `LEAD_CATEGORY_LABELS` (`:8-16`);
  - `FOCUS_COUNTIES = ["Harris", "Montgomery"]` (`:25`);
  - `NEW_WINDOW_DAYS_DEFAULT = 30` and `NEW_WINDOW_DAYS_MAX = 365` (`:28-29`);
  - `leadSearchSchema` (`:42-52`): `county` (default `"focus"`), `windowDays` (1–365, default 30), `categories`, `zip5` (5 digits), `city`, `name` (up to 100 characters). It has no page number.
- Guards:
  - `requirePageUser()` (`src/lib/page-guards.ts:18-24`) requires a session, TOTP and a valid role; a refusal becomes a redirect or a 404.
  - The `(app)` layout also calls it (`src/app/(app)/layout.tsx:8`), but its comment says pages must still guard themselves.
- `safeNext()` (`src/lib/safe-next.ts:9-23`) limits a path to this site. I reuse it for the detail view's "back to results" link.
- UI primitives exist: `Table` (`src/components/ui/table.tsx`), `Badge` with `cyan`, `amber`, `success` and other variants (`src/components/ui/badge.tsx:10-19`), native `Select`, `Input`, `Card`, `PageHeader`.
- The three page stubs say "owned by T3": `src/app/(app)/page.tsx:9`, `search/page.tsx:9`, `pending/page.tsx:9`.
- The e2e suite signs in a made-up admin and enrols TOTP (`e2e/shell.spec.ts:23-79`). Playwright runs one worker against the standalone build (`playwright.config.ts:13-14, 25-38`). CI runs `db:seed`, unit tests, the build and e2e on Postgres 16 (`.github/workflows/ci.yml:46-64`).
- `prisma/seed/licenses.ts` is T2's and still empty (`:4`). T3 seeds its own made-up rows from `e2e/fixtures/leads.ts`.

**The TABC record link (the brief asked me to find an official format)**
- TABC's Public Inquiry page links one entry point, `https://apps.tabc.texas.gov/publicinquiry/`. It says the tool lets you "Find license and permit numbers" (https://www.tabc.texas.gov/public-information/tabc-public-inquiry/, no date shown; read 2026-12-22).
- **No per-record URL is documented.** Neither that page, TABC's 2022 note on the tool (https://www.tabc.texas.gov/news/articles/tabc-updates-public-inquiry-data-tool-to-improve-user-experience-2022, July 31, 2022) nor the 2021 data note (Sept 30, 2021) gives a URL that opens one licence.
- The dataset metadata (https://data.texas.gov/api/views/7hf9-qc9f.json) has no per-record link column. Its attribution link is `https://www.tabc.texas.gov/`. The human-readable dataset page is `https://data.texas.gov/dataset/TABC-License-Information/7hf9-qc9f/data`, linked from TABC's 2022 note.
- Not checked: TABC's "Site Policies" page (linked from the Public Inquiry page) on linking to the tool. Linking to its home page is not scraping; the app never calls it (`docs/PLAN.md` § 2: "The TABC Public Inquiry tool is not used").
- So, per the brief, the detail view links to the Public Inquiry home and shows the licence number next to it to copy (question 1).

**Licence type labels**
- The detail view shows "Licence type code and its plain label" (`docs/PLAN.md` § 5 table). C0 holds no code-to-label list. T2 owns `src/lib/categories.ts` (code to category); whether it also exports labels is not checked (T2 is building now). The source for labels is TABC's descriptions page (https://www.tabc.texas.gov/licensing/license_and_permit_description.asp, no date).

**Design reference**
- The round-2 mockups Deshorn saw (local only, not in this repo; never pushed or copied) show: a page header with "Source: TABC … as of <date>"; county and category chips; a table split into a "Distributors" group and a "Bars, restaurants, package stores and other" group; rows that open the record; cards instead of a table at 390 px; and a detail page with a "Business and contact" card and a "License" card plus a "View on TABC" button.
- Not in Phase A, so not built: the export button, the summary tiles with counts (no principal asked for them; question 4), and the mockup's "Phone not published by TABC" note (it reads as a contact placeholder; § 5 step 6).

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| A1 | "Within the window" means `originalIssueDate` from today minus `windowDays` up to today, both inclusive, with "today" taken in Texas time (`America/Chicago`). On 2026-12-21, a 30-day window starts 2026-11-21, which matches the counts in `docs/PLAN.md` § 2 | A window-edge unit test (§ 6). Question 3 if Arvin wants another reading |
| A2 | County names compare without case (`Harris`, `HARRIS`). The source holds plain names (`docs/PLAN.md` § 2) | Query test with mixed case |
| A3 | City search matches part of the city, without case: "woodlands" finds "The Woodlands". ZIP matches the 5-digit `zip5` exactly | Query tests |
| A4 | Name search matches part of the trade name or the owner, without case. `%` and `_` in the text are literal, never wildcards | Query test: a search for `%` finds only a row whose name holds `%`. Whether Prisma escapes them is **not checked**; the test decides, and if it doesn't, the query escapes them itself |
| A5 | Pending applications have no window filter: a pending application is listed whatever its age. County, category, ZIP, city and name apply | The brief: "the same filters where they apply". Stated here for Arvin to see |
| A6 | Case-insensitive part-matching over about 130K licences is fast enough without a new index (C0 T-A4) | Measured locally on a 130K-row made-up table in my own database (§ 5 step 9). If a search takes over 200 ms, I stop and ask the lead for a contract amendment (a `pg_trgm` index); I don't change the schema |
| A7 | Viewing a record writes no audit row. The data rule lists exports, not views (project CLAUDE.md, "Data rules") | Question 5 |

## 4. Options
| Topic | Options | Pick | Why |
|---|---|---|---|
| Filters in the URL | (a) a plain `<form method="get">` on a server page; (b) a client form that pushes the URL | **(a)** | Works without client JavaScript, back and forward work, and the server validates every request with `leadSearchSchema`. No new package. |
| Detail route | (a) `/search/license/[id]` and `/search/application/[id]`, keyed by the app's own row `id`; (b) keyed by TABC's `licenseId` | **(a)** | Phase B adds other states, whose numbers can collide with TABC's. The row `id` stays unique across states, so the route never changes. Both routes sit inside `search/**`, as the brief says. |
| "Distributors first, then newest" ordering | (a) ordered priority groups (for example distributors, then the rest), each sorted newest first, with paging across groups by counting each group; (b) raw SQL with `ORDER BY CASE` | **(a)** | Stays in Prisma's typed, parameterised queries, and matches the grouped table in the mockups. (b) is shorter but adds raw SQL to a page that takes user text. |
| Paging | (a) 50 rows a page, a `page` number in the URL, parsed by `leadSearchSchema.extend({ page })` in my own file; (b) no paging | **(a)** | A statewide 365-day search can return thousands of rows. Extending the schema in `src/server/leads/` leaves `domain.ts` unchanged. |
| Detail sections | (a) an ordered list of section components, one per `docs/PLAN.md` table row, each given the record; (b) one large component | **(a)** | Phase B and Phase C add or extend a section without touching the route or the others. Only the five Phase A sections are in the list. |
| Map link | (a) a Google Maps search URL built from the premises address (`https://www.google.com/maps/search/?api=1&query=…`, documented at https://developers.google.com/maps/documentation/urls/get-started); (b) no map link | **(a)** | The brief asks for a map link with no map API. This URL form needs no key. Only the premises address goes into it, never the owner name. Opens in a new tab with `rel="noopener noreferrer"`. |
| Licence type labels | (a) my own `src/components/leads/license-type-labels.ts` from TABC's descriptions page, with the code alone for unknown codes; (b) wait for T2 to export labels | **(a)** | No wait and no shared file. If T2's `categories.ts` ships labels, a later small PR points to it and removes mine (question 2). |

## 5. Steps
Every file below is in the brief's "Owns" list. I don't touch the schema, `src/lib/domain.ts`, the nav, `auth.ts` or T2's files.

1. **Queries** (`src/server/leads/`):
   - `window.ts`: today in Texas time and the window start, with the clock passed in for tests.
   - `search-params.ts`: `leadSearchSchema.extend({ page })`, parsing from URL search params (repeated `categories`), returning either the values or field errors.
   - `licenses.ts`: `searchLicenses(search, { now, scope })`. Where: `removedFromSourceAt` null; the window; county (`focus` = `FOCUS_COUNTIES`, `statewide` = no filter, or one county); categories; `zip5`; city; name over trade name and owner. Order and paging as in § 4. Also `getLicense(id)`, which returns null for a removed row.
   - `pending.ts`: the same for `PendingApplication`, with no window, newest by `submissionDate`. Also `getPendingApplication(id)`.
   - `as-of.ts`: `getSourceAsOf(dataset)`: the latest `ImportRun` with status `succeeded` for that dataset; its `sourceRowsUpdatedAt`, or `finishedAt` when that is empty; null when none exists.
   - Each list returns plain rows with only the columns the page shows. There are no phone or email fields in the schema, and none are added.
2. **Components** (`src/components/leads/`):
   - `lead-filters.tsx`: the GET form (county, window, categories, ZIP, city, name), with field errors.
   - `lead-table.tsx`: the grouped table at desktop widths and stacked cards below `md`. Each row is a link to its detail view and carries the current list URL as `back`.
   - `source-line.tsx`: "Source: TABC, as of <date>".
   - `empty-state.tsx`: "No TABC import yet" when `getSourceAsOf` is null, and "No matches" when a search finds nothing.
   - `detail/`: `lead-detail.tsx` with the ordered section list, and one file per section: `who.tsx`, `what-they-hold.tsx`, `when.tsx`, `where.tsx`, `source.tsx`.
   - `license-type-labels.ts` (§ 4).
   - Dates from `@db.Date` columns are shown as calendar dates (formatted in UTC so they never shift a day). The "as of" time is shown in Texas time.
3. **Pages:**
   - `/` (`src/app/(app)/page.tsx`): the focus counties by default, a "Statewide" switch (`?county=statewide`), the 30-day window, distributors first. No other filters; a link goes to Search.
   - `/search` (`search/page.tsx`): all filters.
   - `/search/license/[id]` and `/search/application/[id]`: the detail view. A missing or removed row gives a 404. "Back to results" uses `safeNext(back)`, so it can only point inside the site.
   - `/pending` (`pending/page.tsx`): the pending list.
   - Every page calls `requirePageUser()` first, before any query. With no succeeded import for the dataset, the page shows the empty state and runs no row query.
4. **Order on the statewide view:** distributors first, then Harris and Montgomery, then newest (question 3).
5. **New badge** on the licence detail view when the original issue date is inside the default 30-day window.
6. **Not built:** export, phone or email columns or notes, the Phase C sections and any placeholder for them, summary tiles (question 4), and any call to TABC's Public Inquiry tool.
7. **e2e fixture** (`e2e/fixtures/leads.ts`): made-up licences and pending applications, with dates relative to today in Texas time, covering:
   - Harris, Montgomery and one other county;
   - every category;
   - a row on the window's first day and one the day before;
   - a removed row;
   - two `ImportRun` rows (`succeeded`) with a made-up "as of" date.

   Every made-up ID is `E2E-T3-` plus `randomUUID()`, and the fixture deletes only those rows (and their `ImportRun` rows) in `afterAll`. Assertions only look at fixture rows, so rows from T2's seed don't break them. The fixture's `ImportRun` rows finish at the time the fixture runs, so they are newer than any seed run and the "as of" line shows the fixture's date.
8. **e2e spec** (`e2e/leads.spec.ts`): its own made-up admin with TOTP, as `shell.spec.ts` does. The sign-in helper is copied into the spec, because `e2e/shell.spec.ts` is not mine; a shared helper can follow with the lead.
9. **Local checks:**
   - Create `llapp_t3` in `llapp-c0-pg` (`CREATE DATABASE`), and pass `DATABASE_URL` on the command line. Never touch `llapp`. Drop `llapp_t3` when the PR merges.
   - Run `pnpm db:generate && pnpm db:deploy && pnpm exec next typegen && pnpm typecheck && pnpm lint`, the related unit tests, `pnpm build`, and `pnpm test:e2e -- e2e/leads.spec.ts`.
   - A 130K-row speed check (A6) with a throwaway made-up generator in the session's scratch folder, never committed. Only timings go in the report.
   - The visual check at 1280 and 390 px on `/`, `/search`, a licence detail, a pending detail and `/pending`, with the Playwright MCP against the local build on fixture rows. Screenshots stay local, outside the repo.
10. **Commits** (conventional; files staged by name): this plan; then queries with their tests; then components and pages; then e2e. **Two draft PRs** (Arvin, question 6):
    - **(a) Lists and search**, on PR #3: the queries, the filters, the three list pages, the licence type labels and the list e2e. In (a), rows don't link anywhere yet.
    - **(b) Detail view**: the two detail routes, the detail sections, the row links and the detail e2e. How (b) stacks on (a) is the lead's call.

## 6. Tests (each fails on `main` first)
On `main` the three pages are stubs and `src/server/leads/` does not exist, so every case below fails there: the unit tests can't import the module, and the e2e cases find the stub text instead of rows. I run them on `main` first and record the result in the PR.

**Query tests** (`src/server/leads/*.test.ts`, Vitest, on the test database, made-up rows only):
- **Shared database: the lead's settled pattern for T2 and T3 (2026-12-22).** CI runs every test file against one database, vitest first and then e2e. Test files run one at a time (`vitest.config.ts:15`, `fileParallelism: false`), and Playwright runs one worker (`playwright.config.ts:13-14`). Only T2's `run.test.ts` (draft PR #5) clears `License`, `PendingApplication` and `ImportRun`, and it restores the made-up seed in `afterAll`. So:
  - I don't change those settings, and DB tests never use `describe.concurrent` or `test.concurrent`.
  - Every T3 test creates its own rows, with unique made-up keys: a per-file prefix plus `randomUUID()` (e.g. `T3-Q-<uuid>`).
  - It filters and asserts only on those rows, by those keys: whether they are present, and their order relative to each other. It never asserts on table totals or on seed rows.
  - Each test also runs inside a Prisma transaction that is rolled back at the end; the query functions take the client as a parameter. The rollback always happens: one test helper runs the test inside `$transaction`, throws a sentinel error at the end of the callback, and catches only that error. So a failing assertion also rolls back, and nothing a test writes is ever committed. As a backstop, `afterAll` deletes any row with the file's prefix.
  - The "as of" tests create their own `ImportRun` rows and check that the latest `succeeded` run for that dataset is selected. They never assume there are no runs. The "null with no run" case deletes `ImportRun` rows only inside its rolled-back transaction, so nothing outside the test sees the delete.
- Window edge: a licence on the first day of a 30-day window is in; the day before is out; the same holds when the clock is just before and just after midnight in Texas (A1).
- Each filter on its own: county (focus, statewide, one county, mixed case), each category and a set of categories, ZIP, city (part, mixed case), name (trade name, owner, part, mixed case).
- `%` and `_` in the name and city text are literal (A4).
- Order: distributors first, then newest; on statewide, the focus counties after distributors (question 3).
- Paging across the two groups: page 2 starts where page 1 ended, with no row twice and none missed.
- Hidden removed rows: a row with `removedFromSourceAt` set never appears in a list, and its detail lookup returns null.
- Pending: the same filters, no window, distributors first, then newest submission.
- "As of": `running` and `failed` runs are ignored; the newest `succeeded` run wins; null with no run.
- `search-params.ts`: a 4-digit ZIP, a window of 0 and a 101-character name come back as field errors, never as a query.

**e2e** (`e2e/leads.spec.ts`, Chromium, one worker):
- The default view lists fixture licences in the focus counties only, distributors first, and shows "Source: TABC, as of <made-up date>".
- The Statewide switch adds the other county's fixture row.
- Each filter on `/search`: county, window, category, ZIP and city search, and name search by owner. The filters are in the URL, and reloading keeps them.
- A row opens its detail view, which shows the five Phase A sections, the map link, and the TABC link with the licence number. It shows no phone, email, Contacts or "What they do". "Back to results" returns to the same filters.
- `/pending` lists the pending fixture rows with their status, and a row opens its detail view.
- A removed fixture row is not listed, and its detail URL gives a 404.
- A signed-out visit to a detail URL goes to sign-in.

**Visual check:** one pass at 1280 and 390 px; I report the pages looked at.

## 7. Risks and rollback
- **Owner names in test output or screenshots:** fixtures are made up and visibly so (e.g. "Example Holdings LLC"). No real TABC row is fetched, stored or shown in this slice. Screenshots stay off the repo and off the PR.
- **Leaking data across users through caching:** every page reads the session first, which makes the page dynamic in Next.js, and nothing is cached by hand. The e2e suite runs signed-out checks against the same URLs.
- **Search speed on real data:** A6. If slow, I ask the lead for a contract amendment rather than changing the schema.
- **Merge order with T2:** no shared files. If T2 seeds made-up licences in `prisma/seed/licenses.ts`, my e2e still passes, because it only asserts on `E2E-T3-` rows.
- **The TABC link can't open one record:** the detail view says so next to the button ("Search the licence number on TABC's Public Inquiry").
- **Rollback:** no deploy and no migration. Revert the squash commit through a PR; the pages go back to stubs.

## 8. Questions for Arvin (recommendation first)
**Answered 2026-12-22.** Arvin said "Yes to all 21", answering the command center's list, which carried these recommendations (relayed by the Liquor License command center):
- Q1 yes.
- Q2 yes. The lead merges my list with T2's after both land.
- Q3, Q4 and Q5 yes.
- Q6: **two PRs**, (a) the lists and search, then (b) the detail view. This was the command center's recommendation, not mine, so T3 stays near the house guide of about 200–400 changed lines per PR.

The questions as asked:
1. **TABC record link:** TABC documents no link that opens one licence. Link the detail view to TABC's Public Inquiry home (`https://apps.tabc.texas.gov/publicinquiry/`) with the licence number beside it to copy, plus a link to the dataset page on data.texas.gov? Recommend **yes**.
2. **Licence type labels:** T3 keeps its own code-to-label list from TABC's descriptions page, and swaps to T2's list later if T2 adds one? Recommend **yes**.
3. **Order on the statewide view:** distributors first, then Harris and Montgomery, then newest? Recommend **yes**: Deshorn said "especially distributors", and the focus counties still come before the rest of the state.
4. **Summary tiles** (counts of new licences, distributors, by county, pending) from the mockups: leave them out of Phase A? Recommend **leave out**: no principal asked for them, and they add queries to every page load. They can come with Deshorn's staging feedback.
5. **Record views are not audit-logged** (only exports are, per the data rule)? Recommend **yes, no view logging** in Phase A.
6. **One draft PR for all of T3** (about 1,000–1,400 lines), or two (lists, then the detail view)? Recommend **one PR**, as the brief scopes it, with the commits split as in § 5 step 10.

## 9. Not checked
- TABC's "Site Policies" text on linking to the Public Inquiry tool.
- Whether Prisma 7 escapes `%` and `_` in `contains` (the A4 test decides).
- Whether T2's `categories.ts` exports labels.
- Search speed on 130K rows (§ 5 step 9).
