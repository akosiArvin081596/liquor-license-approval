# T2 · TABC import · plan file (HIGH: stores owner names)

- Status: **approved 2026-12-22.** Arvin answered "Yes to all 21" to the command center's list, which carried § 11 Q1–Q5 as recommended. The command center relayed it the same day. The answers are recorded in § 11.
- Written: 2026-12-22 by the T2 writer session.
- Tier: **HIGH**. The import stores `owner`, which is often a person's name (project data rule).
- Who: the T2 task session, in its own worktree, on this draft PR. Model: Opus 5.5 · high.
- Base: `main` at `72496ea`, which contains the C0 squash-merge `9e26716` (Step 0 checked: fetch, `merge --ff-only`, `merge-base --is-ancestor`).

## 1. Goal
Fill `License` and `PendingApplication` from TABC's two public datasets on data.texas.gov, once a day and by hand. Each run is recorded as an `ImportRun`, re-runs are idempotent, and the import fails closed: a failed or partial fetch writes no lead rows, and the last good data stays in place.

## 2. Facts (with sources)
**Brief and plan**
- The T2 brief: the command center's `wave1-briefs.md`, section "T2 · TABC import" (2026-12-22).
- `docs/PLAN.md` § 2 holds the datasets and the category table. § 5 Phase A lists T2's scope; § 6 lists its tests.

**What T2 builds on (C0, merged as `9e26716`)**
- Schema: `License` at `prisma/schema.prisma:134-179`, `PendingApplication` at `:182-211` and `ImportRun` at `:214-232`. Enums `LeadCategory` (`:113-119`), `ImportDataset` (`:121-124`) and `ImportStatus` (`:126-130`).
- Field list: `docs/plans/C0-contract.md` § 5 step 2. The source fields are in § 2 of the same file (`7hf9-qc9f`: 53 fields; `mxm5-tdpj`: 26).
- Unique keys: `licenseId` (`schema.prisma:136`) and `applicationId` (`:184`). The source keys are unique too: `count(*)` = `count(distinct …)` on 2026-12-21 (C0 § 2).
- `src/lib/domain.ts` is used as is: `LEAD_CATEGORIES` (`:8`), `IMPORT_DATASETS` (`:18`), `IMPORT_STATUSES` (`:21`).
- `src/lib/db.ts:1-14` gives one Prisma client. It uses relative `.ts` imports, so plain `node` can load it, the way the seed scripts do (`package.json` `db:seed`). T2's script follows the same pattern.
- `prisma/seed/licenses.ts` is an empty stub owned by T2. It is called from `prisma/seed/index.ts:8`, which CI runs (`.github/workflows/ci.yml`, "Seed scripts load under Node").
- Vitest runs `src/**/*.test.ts` one file at a time against one shared database (`vitest.config.ts:13-15`).
- `.env.example:7-9`: `SOCRATA_APP_TOKEN` is optional and a server secret.
- D1 runs the import as `node scripts/import-tabc.ts` from the `-tools` image, through `docker compose run --rm import`, daily at 12:00 UTC (`docs/plans/D1-staging-deploy.md:41,74,114-115`). D1 step 7 checks the first import against a SODA `count(*)` (`:131`).

**Decisions that bind T2** (`docs/decisions.md`)
- "New" means `original_issue_date` in the window; renewals are excluded (2026-12-21, item 5).
- The first import runs without the app token (2026-12-22, item 9).
- No phone is stored (2026-12-21, item 3).
- Staging holds real public TABC data, handled like production (2026-12-22, item 3).

**Socrata (SODA) docs**, read 2026-12-22. No page shows a date, and `endpoints.html` looks partly stale.
- `$limit`: "defaults to 1,000 records per request". Version 2.0 endpoints have "a maximum $limit of 50,000"; 2.1 and 3.0 have no maximum ([limit](https://dev.socrata.com/docs/queries/limit.html)).
- Stable paging needs "an $order clause or at a minimum $order=:id" ([order](https://dev.socrata.com/docs/queries/order.html)). The paging page itself returned 404.
- App token: "Use the X-App-Token HTTP header"; "Using the header is the preferred method". Without a token, requests "come from a shared pool via IP address". No rate numbers are given ([app tokens](https://dev.socrata.com/docs/app-tokens.html)).
- Response codes: 429 "Too Many Requests", 500 "Server Error", and 202 "Request Processing" ("You can retry your request"). No `Retry-After` is mentioned ([response codes](https://dev.socrata.com/docs/response-codes.html)).
- Floating timestamps come back as ISO 8601 "with no timezone offset", e.g. `"2014-10-13T00:00:00.000"` ([floating_timestamp](https://dev.socrata.com/docs/datatypes/floating_timestamp.html)).
- Numbers are serialized "as strings" ([number](https://dev.socrata.com/docs/datatypes/number.html)). Checkboxes are JSON booleans or null ([checkbox](https://dev.socrata.com/docs/datatypes/checkbox.html)).
- The version is told by the response header `X-SODA2-Legacy-Types` ([endpoints](https://dev.socrata.com/docs/endpoints.html)). Which version `/resource/<id>.json` is on data.texas.gov is **not checked**, so T2 pages at 10,000 rows, under either cap.

**Principal words:** none on the import's internals beyond the decisions above. The category rules are `docs/PLAN.md` § 2, from TABC's licence descriptions.

**The approved live check** (Q2; 8 read-only calls, 2026-12-22 about 02:40 ET, no token, no rows fetched):
- **Metadata.**
  - `7hf9-qc9f`: `rowsUpdatedAt` 2026-12-21T13:33:08Z.
  - `mxm5-tdpj`: `rowsUpdatedAt` 2026-12-21T12:55:08Z.
  - Every field T2 selects exists under the C0 name.
  - Types: dates are `calendar_date`; `license_id`, `application_id`, `primary_license_id` and `subordinate_license_id` are `number`; **`fb` is `number`, not a checkbox**; all other selected fields are `text`.
- **Row counts.** `7hf9-qc9f` 129,508; `mxm5-tdpj` 812.
- **`fb` values.** `"1"` on 21,520 rows, null on 107,988.
- **`tier` values.** Distribution 898, Manufacturing 12,624, Other 1,682, Retail 114,304.
  - Distribution (898) equals BB 185 + BC 97 + W 496 + X 120, so Q4's tier rule moves no row today.
- **`license_type` holds bare codes**, and no row is missing one.
  - Licences: AW, BB, BC, BE, BF, BG, BN, BQ, BW, C, CD, D, DS, ET, FC, G, J/JD, MB, N, NB, NE, NT, P, PR, Q, S, TR, W, X.
  - Pending adds FB (169), LH (82), LP (6) and SD (1), which are certificate and permit applications of their own; they map to `other`.
- **Response headers.** No `X-SODA2-Legacy-Types` header was returned, which suggests 2.1. Not relied on: the pages stay at 10,000 rows.

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| A1 | `license_type` holds the bare codes (`MB`, `BG`, `P`…), not descriptions | **Confirmed** by the live check (§ 2) |
| A2 | ~~`fb` is a checkbox~~ **Corrected by the live check:** `fb` is a SODA number, sent as the string `"1"` or null | `foodAndBeverage` is true for a whole number above 0 and false for null or a missing field. Any other value fails validation, and the run fails loud |
| A3 | Date fields are floating timestamps, read as Texas calendar dates | Docs above. The parser takes the `YYYY-MM-DD` part and never passes a zone-less string to `new Date()`, which would shift it by the machine's offset |
| A4 | The field names in C0 § 2 are current | Q2's metadata check. In any case a missing field makes SODA return 400 for the `$select`, and the run fails loud |
| A5 | The pending dataset has no `fb` flag, so a pending `MB`/`BG` maps to `bar`, and a pending `FB` row maps to `other` | C0 § 2 field list. The restaurant rule needs the certificate flag, which only the licence dataset has; see § 12 |
| A6 | Holding one dataset in memory is fine (about 130K licence rows, 27 selected fields) | A local run on 130K made-up rows measures peak memory. The staging VPS's free RAM is D1's check |

## 4. Options and picks
| Topic | Options | Pick | Why |
|---|---|---|---|
| Write strategy | (a) fetch everything, validate, then write all changes in one transaction per dataset; (b) write page by page as it arrives | **(a)** | Only (a) meets "a failed or partial fetch writes no lead rows". A failure anywhere before commit rolls back every write |
| Completeness | (a) `count(*)` before paging, then rows fetched must equal it, and the metadata `rowsUpdatedAt` must be unchanged after paging; (b) trust that a short page means the end | **(a)** | A source refresh during paging can shift `$offset` pages, so rows are skipped or repeated. (a) catches it and fails the run; the next run retries. Two extra small requests |
| Fields fetched | (a) `$select` only the fields stored; (b) all 53 | **(a)** | Data minimisation: `phone` and unused fields never leave TABC. A renamed field fails loud (SODA 400) |
| Page size and order | 10,000 rows, `$order=<key>` (`license_id`, `application_id`) | — | The brief names the key. It is unique (C0 § 2), which gives the stable order the docs ask for. 10,000 is under the 2.0 cap |
| Unchanged rows | (a) leave them untouched; (b) bump `lastSeenAt` and `lastImportRunId` on every row seen | **(a)**, Q5 | The brief: "a re-run with the same source writes no changes". (b) rewrites about 130K rows a day for nothing. `lastSeenAt` then means "the last run that inserted, changed or restored this row", and "still in the source" is `removedFromSourceAt IS NULL` |
| Bulk writes | Prisma `createMany` in chunks of 1,000; one `update` per changed row; `updateMany … where id in` in chunks of 1,000 for removals | — | Stays under Postgres's 65,535 bind-parameter limit. After the first import, daily changes are small (C0 § 2: about 1,550 renewals in 30 days) |
| Two runs at once | (a) `pg_try_advisory_xact_lock` per dataset inside the write transaction; the loser fails; (b) nothing | **(a)** | A manual run during the timer run would otherwise race. One line of SQL, no schema change |
| Error text | (a) a fixed set of messages from T2's own code (HTTP status, page offset, counts, field names); database errors reduced to their class and code; (b) `error.message` | **(a)** | Prisma and HTTP error messages can carry row values. `ImportRun.error` and the logs must hold none |
| Audit log | (a) none: `ImportRun` is the record; (b) one `AuditLog` row per run | **(a)** | The brief asks for `ImportRun` only. No user acts, and nothing asked for a second record |
| Mass removal | (a) a run that would mark too many rows removed fails instead; (b) no limit | **(a)**, Q3 | A truncated but self-consistent source (for example a publisher error) would otherwise hide most leads in one run |
| Distributor rule | (a) the code is BB, BC, W or X, **or** `tier` is "Distribution"; (b) codes only | **(a)**, Q4 | `docs/PLAN.md` § 2 puts `tier` = "Distribution" on the distributor line. (a) keeps an unlisted distribution code out of `other`, and Deshorn's priority is distributors |

## 5. Design
**Modules** (all with relative `.ts` imports, so `node` runs the script without a build step):
- `src/lib/categories.ts`: `categorize({ licenseType, tier, foodAndBeverage })` returns a `LeadCategory`. Codes are trimmed and upper-cased first. The rules apply in this order:
  1. **Distributor:** BB, BC, W, X, or `tier` "Distribution" (Q4).
  2. **Restaurant:** MB or BG with `foodAndBeverage`.
  3. **Bar:** MB, BG, BE, N, NB, NE.
  4. **Package store:** P, Q, BQ, BF.
  5. **Other:** anything else, including an empty or unknown code. No row is ever dropped.
- `src/server/import/datasets.ts`: one config per dataset: SODA id, key field, `$select` list, row schema, mapper, `ImportDataset` value.
- `src/server/import/map.ts`:
  - A zod schema per source row. The key and `license_type` are required strings, and `fb` is a whole-number string or null (live check).
  - Mappers to the Prisma create shape:
    - `zip5` is the first 5 digits after removing non-digits, or null;
    - dates come from the `YYYY-MM-DD` part only, as UTC midnight, for `@db.Date`;
    - `phone` is not selected and not mapped.
- `src/server/import/soda.ts`: the HTTP client. It takes `fetch`, `sleep` and the token as parameters, so tests inject fakes.
  - **Requests:** `fetchMetadata` (`/api/views/<id>.json`, which gives `rowsUpdatedAt`), `fetchCount` (`$select=count(*)`) and `fetchPage` (`$select`, `$order`, `$limit`, `$offset`).
  - **Token:** the `X-App-Token` header is sent only when the token is non-empty. It is never logged and never part of an error.
  - **Timeout:** `AbortSignal.timeout(60s)` on every request.
  - **Retries:** 429, 5xx, 202, network errors and timeouts get up to 4 attempts, with back-off of 2, 4 and 8 s plus jitter. A `Retry-After` header is honoured up to 60 s. After that the run fails. Other 4xx codes fail at once.
  - **Bad responses:** a body that isn't JSON, or isn't an array, fails the run.
  - **Privacy:** response bodies never go into errors or logs.
- `src/server/import/apply.ts`: the write, inside one `prisma.$transaction` with a 10-minute timeout:
  1. take the advisory lock;
  2. load the existing rows (key and compared fields);
  3. sort each fetched row into insert, update (a mapped field differs), restore (`removedFromSourceAt` was set) or unchanged;
  4. find the newly removed rows: active rows whose key is missing from the fetch;
  5. apply the mass-removal guard (Q3);
  6. write the inserts, updates, restores (which clear `removedFromSourceAt`) and removals (which set it to the run's start time), with `lastImportRunId` set on every row written;
  7. mark the `ImportRun` `succeeded` with its counts, `finishedAt` and `sourceRowsUpdatedAt`.

  Restores count in `rowsUpdated`. A row already marked removed and still missing is not touched.
- `src/server/import/run.ts`: `runImport(dataset, deps)`.
  1. Create the `ImportRun` (`running`) first, so a failure is recorded.
  2. Read the metadata, then the count.
  3. Fetch every page, parse each row and check it. The keys must be unique, and the row count must be non-zero and equal to the source count.
  4. Read the metadata again: `rowsUpdatedAt` must be unchanged.
  5. Call `apply`.
  6. On any error, update the run to `failed`, with `finishedAt`, `rowsFetched` and a safe error message (§ 4), and re-throw.
- `src/server/import/errors.ts`: `ImportError` with fixed messages, and `safeErrorMessage(err)`.
- `scripts/import-tabc.ts`, run with `pnpm import:tabc [--dataset=licenses|pending] [--allow-mass-removal]`.
  - With no `--dataset`, it runs licences, then pending, as separate runs: one failing doesn't undo the other.
  - It prints one line per run, with the status and counts only. It exits 1 if any run failed.
  - It reads `DATABASE_URL` and the optional `SOCRATA_APP_TOKEN` from the environment.
- `prisma/seed/licenses.ts`: made-up rows in SODA shape, passed through the real mappers and `categorize`, then upserted by key (safe to re-run):
  - about 30 licences and 10 pending applications;
  - every category, including an unknown code mapping to `other`;
  - Harris, Montgomery and three other counties;
  - new rows (`original_issue_date` in the last 30 days) and renewals (old original, recent current);
  - one removed row;
  - one made-up `succeeded` `ImportRun` per dataset, so local pages show an "as of".

  Names are plainly fake (for example "Sample Trade Co 01", "Example Owner 01"). No real TABC row is used.
- `package.json`: only the new line `"import:tabc": "node scripts/import-tabc.ts"`.

**Logs and `ImportRun`** hold counts, statuses, durations, HTTP status codes, page offsets and field names. Never a row value, a name or an address, the token, or a response body.

## 6. Steps (after Arvin's yes)
1. Create my own local database `llapp_t2import` in `llapp-c0-pg`, and pass `DATABASE_URL` on the command line. I don't start or stop containers, and I don't touch `llapp`.
2. Commit 1: `categories.ts` with its tests, and `map.ts` with its tests.
3. Commit 2: `soda.ts` with its tests (mocked `fetch`).
4. Commit 3: `apply.ts`, `run.ts` and `errors.ts`, with the DB tests.
5. Commit 4: the script, the seed and the `package.json` line.
6. Local checks: `pnpm db:generate`, `pnpm db:deploy`, `pnpm db:seed`, `pnpm exec next typegen`, `pnpm typecheck`, `pnpm lint`, then the T2 tests and `schema.leads.test.ts`. CI runs the full suite.
7. If Q2 is approved: the live check (§ 11 Q2), once, before commit 1, so the fixtures match the real field types and codes.
8. Push with the brief's push form. Then green CI, then a report to the command center and the lead. The review is assigned by the command center. I never merge.
9. When the PR merges: drop `llapp_t2import`.

Size: about 600–800 changed lines without tests, which is above the 200–400 guide. The brief makes T2 one PR, so the commits above are each reviewable on their own. If the reviewer prefers, commits 1–2 can split into a first PR.

## 7. Tests (each fails on `main` first: the modules don't exist there)
All fixtures are made up and live in the test files. There is no network: `fetch` is a fake.

**DB test pattern** (the lead, 2026-12-22, for both T2 and T3):
- Test files run one at a time. `fileParallelism: false` and the Playwright `workers` and `fullyParallel` settings stay as they are, and no DB test uses `describe.concurrent` or `test.concurrent`.
- `run.test.ts` is the only T2 file that touches the database. It clears only `License`, `PendingApplication` and `ImportRun`, at its start in `beforeAll`. In `afterAll` it always restores the made-up seed, so the restore runs even when a test fails.
- The other T2 test files (`categories`, `map`, `soda`) don't touch the database.

- `src/lib/categories.test.ts`, one case per rule:
  - each distributor code;
  - `tier` "Distribution" with an unlisted code (Q4);
  - MB with FB and BG with FB are restaurants;
  - MB and BG without FB are bars;
  - BE with FB stays a bar;
  - BE, N, NB and NE are bars;
  - P, Q, BQ and BF are package stores;
  - an unknown code, an empty code and lower case with spaces are handled.
- `src/server/import/map.test.ts`:
  - `zip5` from a 9-digit and a dashed ZIP;
  - a floating date stays on the same calendar day under `TZ=America/Chicago` and `TZ=Asia/Manila`;
  - no `phone` key in the output;
  - `fb` parsing;
  - a missing key or a non-boolean `fb` fails validation.
- `src/server/import/soda.test.ts`:
  - the paging parameters (`$select`, `$order`, `$limit`, `$offset`) across three pages;
  - **the token header is sent only when set** (empty and unset send none);
  - **a timeout is retried, then fails**;
  - 429 with `Retry-After`, then success;
  - 500 four times fails;
  - 400 isn't retried;
  - a non-JSON body fails;
  - the error text holds no body content.
- `src/server/import/run.test.ts` (DB). It clears only `License`, `PendingApplication` and `ImportRun` first, and puts the made-up seed back in `afterAll`, so later steps see the seeded state. It never touches `AuditLog` or the auth tables, and no other test file clears or restores tables (the lead's ask, 2026-12-22).
  - **New vs renewal:** after an import, a "new in 30 days" query (`originalIssueDate >= today − 30`) returns the new row and not the renewal (old original, current issued last week). A mapping that fills `originalIssueDate` from `current_issued_date` fails this case.
  - First import: the counts match the fixtures, and the categories are stored.
  - **A re-run on the same fixtures writes nothing:** `rowsUnchanged` equals all rows, inserted, updated and removed are 0, and every row's `updatedAt` is unchanged.
  - A changed field: one update, and only that row's `updatedAt` moves.
  - **Removal and return:** a row missing from a complete fetch gets `removedFromSourceAt`, and when it comes back, it is cleared.
  - **A failed page leaves the data untouched and the run `failed`:** page 2 returns 500 four times. The lead tables equal their snapshot from before, and the run's `error` contains none of the fixture's names.
  - A count mismatch, or `rowsUpdatedAt` moving during the fetch, fails the same way.
  - Duplicate keys in the fetch fail the run.
  - A second concurrent run fails on the lock.
  - The mass-removal guard and its override (if Q3 is approved).

**Failing-first evidence**, for the PR body. On `main` every new test file fails (missing modules). Then, locally and never committed, I'll break five things and show the named test failing each time:
1. Map `originalIssueDate` from `current_issued_date`: the renewal case fails.
2. Drop the FB condition: the restaurant cases fail.
3. Skip the removal step: the removal case fails.
4. Always send the token header: the token case fails.
5. Write page by page: the failed-page case fails.

## 8. Verification
- Local: lint, typecheck, the tests above and `pnpm db:seed` on `llapp_t2import`.
- A local performance run on 130K made-up rows (generated in memory and never saved): the time and peak memory of a first import and of a re-run. Only the numbers go in the PR.
- CI: the full suite on the draft PR.
- On staging, later (D1 step 7, Arvin's yes): the first real import. Then the 30-day count equals SODA's `count(*)` for the same filter, and a second run writes no changes. Counts only in reports.

## 9. Risks and rollback
- **Owner names in logs or errors:** the fixed error set (§ 4), plus a test that the error holds no fixture names.
- **Source format drift** (renamed field, new type, a code written as a description): the run fails loud or maps to `other`. The data never drops, and the portal keeps the last good "as of". The Q2 check lowers the odds before staging.
- **A truncated source:** the `count(*)` check, and the Q3 guard.
- **Throttling without a token:** one run a day, with back-off. The token is added once Arvin stores it.
- **Shared test database:** `run.test.ts` clears the lead tables and restores the made-up seed afterwards. T3's query tests should create and filter on their own rows; I'll tell the lead.
- **A run killed mid-way** stays `running`. Its transaction never committed, so no lead rows changed. T3's "as of" reads the latest `succeeded` run. Cleaning up stuck runs is not in T2.
- **Rollback:** the import writes only this app's lead tables and `ImportRun`. Code: revert the squash commit through a PR. Data: re-run the import from the source.

## 10. Files
- **Add:**
  - `src/lib/categories.ts` and `src/lib/categories.test.ts`;
  - `src/server/import/{datasets,map,soda,apply,run,errors}.ts`;
  - `src/server/import/{map,soda,run}.test.ts`;
  - `scripts/import-tabc.ts`.
- **Modify:**
  - `prisma/seed/licenses.ts` (the stub);
  - `package.json`: the `import:tabc` line only.
- **Not touched:** `prisma/schema.prisma`, `src/lib/domain.ts`, `src/lib/auth.ts`, T1, T3 and D1 files, and `README.md`. The lead may add `pnpm import:tabc` to the README's command table and to the project CLAUDE.md.

## 11. Questions for Arvin (recommendation first)
**All five approved as recommended, 2026-12-22.** Arvin said "Yes to all 21" in the command center, answering its list, which carried these five. The command center relayed it to T2. Its notes on each:
- Q2 covers this one set of calls only; any other call goes back through the command center.
- Q5 is logged by the lead in `docs/decisions.md`.

The questions as asked:
1. **Approve this T2 plan?** Recommend **yes**.
2. **May I make one read-only set of calls to data.texas.gov now, during development?** Recommend **yes**. Without them, the code-to-category mapping and the `fb` type would first meet real data on staging (A1, A2), and a wrong guess would put every row in `other`. About 8 requests, no token, no rows fetched:
   - metadata for both datasets (`/api/views/<id>.json`: field names, `dataTypeName` and `rowsUpdatedAt`);
   - `count(*)` for both;
   - code-only aggregates: `$select=license_type,count(*)&$group=license_type` on both datasets, plus `tier` and `fb` on `7hf9-qc9f`.

   These return type codes and counts, with no names or addresses. Only counts and code lists go in my report; nothing goes into the repo except fixture codes such as `MB`.
3. **Mass-removal guard:** fail the run, writing nothing, when it would newly mark more than **10% of active licence rows** or more than **50% of active pending rows** as removed. A person can re-run with `--allow-mass-removal` after checking. Recommend **yes**. The pending limit is higher because applications leave that list as they are decided.
4. **Distributor rule:** also count a row as a distributor when its `tier` is "Distribution", even if its code is not BB, BC, W or X. Recommend **yes**. The code-count check in Q2 shows how many rows this moves.
5. **`lastSeenAt` meaning:** the last run that inserted, changed or restored the row, so unchanged rows are never rewritten and a re-run writes nothing. "Still in the source" is `removedFromSourceAt IS NULL`. Recommend **yes**. This settles a C0 field's meaning, so the lead may want it in `docs/decisions.md`.

## 12. Not checked
- Which SODA version data.texas.gov's `/resource/` endpoints are on (the 10,000-row pages work under either).
- ~~The real `license_type` values, the type of `fb`, and the `tier` values~~ Checked 2026-12-22 (§ 2).
- Whether TABC's pending dataset lists the FB certificate as its own application, linked by `primary_license_id`. If so, a later change could mark pending restaurants; T2 maps by code only.
- TABC's daily refresh time. D1 runs at 12:00 UTC; a refresh during a run fails that run (§ 4), and the next run retries.
- The staging VPS's free memory (D1).
