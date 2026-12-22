# C1a · official business facts · plan file (NORMAL)

- Status: **approved 2026-12-22.** Arvin, in the command center: "Yes to all nine", answering a list that carried Q1–Q4 and Q6 as recommended; relayed by the command center the same day. Q2 covers the § 10 set only; anything beyond it goes back through the command center, and only counts and key formats are reported, never a full permit or taxpayer number from live data. **Q5 answered by the lead, 2026-12-22: yes, with five conditions** (§ 11 Q5), folded into §§ 4, 5, 6 and 7.
- Personal data: **no C1a column holds a person's name, address, phone or email.** The tables hold permit numbers, entity taxpayer numbers (never one starting with `1`, A4), SOS file numbers, codes, dates and receipt totals. Sole owners' receipts are stored by permit number only, with no taxpayer number. So the tier stays NORMAL.
- Written: 2026-12-22 by the C1a writer session, on branch `feat/c1a-official-facts`.
- Tier: **NORMAL**. It adds public, non-personal business facts and a read-only section. No money handling, permissions or contact data. Officer names are C1b (HIGH), not here.
- Model: Opus 5.5 · high.
- Base: `origin/main` at `34bb9eb` (T3 detail view). Step 0 checked: `git merge-base --is-ancestor 34bb9eb HEAD` passes.

## 1. Goal
When Deshorn opens a Texas lead, the detail view shows **official facts about the business** from the Texas Comptroller: entity type, SOS file number, SOS charter date and NAICS code (`9cir-efmm`), and the latest monthly mixed-beverage receipts as a size signal (`naix-2893`). Each fact shows its source and "as of". A lead with no match says **"No public record found"**.

Principal words: Deshorn, WhatsApp 2026-12-21 22:10 ET, "click on the lead and expand The view figure out who they are, what they do" (`docs/PLAN.md` § 2 P6; `docs/plans/C-contacts.md` § 1).

## 2. Facts (with sources)

**The approved slice** (`docs/plans/C-contacts.md` § 5, approved by Arvin, "Yes to all phase C", 2026-12-22):
- `9cir-efmm` "Active Franchise Taxpayers" is "Public Domain". `naix-2893` "Mixed Beverage Gross Receipts" has no licence stated; Arvin approved using it, labelled "Source: Texas Comptroller" (`C-contacts.md` § 2; decision 2026-12-22, "Yes to both").
- Done when: matched leads show entity facts, unmatched leads say "no public record found", and tests use made-up rows only (§ 5). Verification: unit tests on the join, and a browser check at two widths (§ 7).
- Rollback: a down-migration drops the C tables (§ 8).

**What TABC gives us to join on** (checked in this repo):
- `License` (`prisma/schema.prisma:134-179`) has `licenseId` (TABC's `license_id`, a SODA **number**) and `licenseType` (a bare code such as `MB`). **There is no taxpayer number** in `License` or in T2's field list (`src/server/import/map.ts:20-48`; `docs/plans/C0-contract.md:58-66`, the 7hf9 fields C0 stores). Whether one of 7hf9's other 26 fields holds a taxpayer number: **not checked**.
- `PendingApplication` (`schema.prisma:182-211`) has `applicationId`, `primaryLicenseId` and `subordinateLicenseId`, and no permit or taxpayer number. A pending application has no permit yet.
- Types and codes from T2's approved live check (`docs/plans/T2-import.md:45-58`): `license_id` is `number`; `license_type` holds bare codes (AW, BB, BC, BE, BF, BG, … MB, N, NB, NE, … P, Q, W, X).

**What the Comptroller datasets hold** (C-R report, 2026-12-22, `chat-summaries/liquor-license-approval/2026-12-22-0206-ET-liquor-license-approval-c-r-vendor-research.md` § 5; `C-contacts.md` § 2):
- `9cir-efmm`: taxpayer name and address, organisational type, SOS file number, SOS charter and status dates, NAICS. No officer, agent or phone fields. Rows updated around 2026-12-19. **Row count: not checked.**
- `naix-2893`: location name and address, **`tabc_permit_number`**, and monthly liquor, wine, beer and cover-charge receipts. Rows updated 2026-12-19 09:34 UTC. **3,906,603 rows statewide** (SODA count, C-R). Its default view carries a saved Houston filter; the `/resource` endpoint is statewide.
- **Not checked** (needs the live check, Q2):
  - the exact field names in either dataset beyond `tabc_permit_number`. I expect `naix-2893` to have a `taxpayer_number`, a per-month obligation end date and a `total_receipts` field, and `9cir-efmm` to key on `taxpayer_number`. This comes from memory of the published layouts, not a check;
  - the **format of `tabc_permit_number`**: whether it is the licence type plus TABC's number (for example `MB` + `license_id`), or the number alone;
  - how many rows one month holds (my estimate: about 3.9M rows over the dataset's span, so tens of thousands a month).

**The approved live check** (Q2; run 2026-12-22 about 09:30 ET, no token, no rows; counts and key shapes only):
- **`naix-2893` metadata:** rows updated 2026-12-19T09:34:54Z; licence null. Fields used: `taxpayer_number` (text), `tabc_permit_number` (text), `obligation_end_date_yyyymmdd` (calendar_date), `liquor_receipts`, `wine_receipts`, `beer_receipts`, `cover_charge_receipts`, `total_receipts` (number). It also has taxpayer and location names and addresses, which C1a does not select.
- **`9cir-efmm` metadata:** rows updated 2026-12-19T08:59:25Z; "Public Domain". Fields used: `taxpayer_number`, `taxpayer_organizational_type`, `secretary_of_state_sos_or_coa_file_number`, `sos_charter_date`, `sos_status_code`, `sos_status_date`, and the NAICS code, whose field name is **`_621111`** (display name "NAICS Code"; the header looks like it was taken from a data value). Code meanings are in a "record layout" the metadata points to (not checked).
- **`9cir-efmm` size:** 3,579,156 rows. This confirms fetching by taxpayer number in batches, never the whole set.
- **`naix-2893` months:** the newest obligation month (2026-12-31) has 60 rows and 2026-11-30 has 13,576, because filings are still arriving. 2026-10-31 back to 2026-07-31 each have about 22,500–22,900. So a 3-month window from the newest month holds about 36,500 rows and always includes one complete month.
- **Permit prefixes in 2026-10 (22,879 rows):** `MB` 19,330; `N…` 1,308; `BG`, `BE` and `P` 0; starting with a digit 5. About 2,200 rows fall outside these prefixes (not checked). So mixed-beverage receipts come from MB and N-family permits, as expected.
- **Permit number shape:** two letters plus 6 digits (for example `TB` + 6), plus a few event-style permits (a 4-digit year, letters, digits).
- **Taxpayer numbers starting with `1`, 2026-10:** 5,387 of 22,879 rows (about 24%). These are never stored or queried (A4).
- **`7hf9-qc9f` `license_id`:** 9 digits, from about 100 million to about 200 million.
- **`7hf9-qc9f` metadata:** no taxpayer-number field. It has a **`legacy_clp`** text field, which C0 doesn't store, and a `master_file_id` number field.
- **TABC docs** ([AIMS FAQs](https://tabc.texas.gov/faqs/alcohol-industry-management-system-aims-faqs/), [public roster record layout](https://www.tabc.texas.gov/static/sites/default/files/2020-08/public-roster-record-layout.pdf), [excise tax guide](https://www.tabc.texas.gov/static/sites/default/files/2022-01/w-x-excise-guide.pdf); found by web search 2026-12-22, not opened):
  - in 2021 AIMS gave every licence a new number of up to 9 digits;
  - the legacy number was the two-letter type plus up to 7 digits.
- **A1 looked wrong at this point** (superseded by E1–E3 below: it holds for every licence issued under AIMS, which includes every new lead). `licenseType + licenseId` would give two letters plus 9 digits, while `naix-2893` permit numbers are two letters plus about 6 digits. The likely key is `legacy_clp`, and possibly `license_id` for licences issued after AIMS. Settling it needs calls beyond the approved set; I have asked the command center (§ 12).

**The second check, E1–E3** (Q7, approved 2026-12-22, Arvin "Yes to all three"; run about 09:40 ET; counts and shapes only, nothing written to disk, no identifier printed):
- **E1:** `legacy_clp` is set on 78,691 of 129,508 licences (16,023 start with `MB`). Its shape is two letters plus 6 digits, or one letter, a space and 6 digits.
- **E2:** in 2026-10, 12,121 of the 19,330 `MB` permit numbers in `naix-2893` are `MB` plus 9 characters, so licences issued under AIMS file under their type plus their 9-digit `license_id`.
- **E3:** 22,965 distinct permit numbers in the 3-month window, against 34,483 MB, N, NB and NE licences in `7hf9-qc9f`:

  | Licences | Count | Have `legacy_clp` | Match on type + `license_id` | Match on `legacy_clp` | Both | Either |
  |---|---|---|---|---|---|---|
  | All | 34,483 | 21,263 | 12,511 | 9,579 | 6 | 22,084 |
  | First issued in the last 90 days | 559 | 0 | 282 | 0 | 0 | 282 |
  | First issued in the last 30 days | 167 | 0 | 9 | 0 | 0 | 9 |
- **So A1 holds for new licences:** type plus `license_id` is the key for every licence issued under AIMS, which includes every new lead. `legacy_clp` is a second key that only adds older licences (9,579) and no new ones. Together they cover 22,084 of the 22,965 permits (about 96%).
- In the last 30 days only 9 of 167 new MB and N licences have receipts yet, because the first return comes later. By 90 days it is 282 of 559 (about 50%).

**What this means for the join** (inference from the facts above):
- The only exact key from a TABC licence into Comptroller data is the **permit number into `naix-2893`**. That row's taxpayer number then keys into `9cir-efmm`.
- Mixed-beverage receipts exist only for permits that owe the mixed-beverage tax. So **bars and restaurants with MB, N, NB or NE permits can match; package stores, distributors and beer-and-wine-only permits will show "No public record found"** unless a name match is added (Q3). Which TABC codes file this tax: **not checked** (the live check's prefix counts answer it).
- A **brand-new** licensee has no receipts until its first monthly return is filed, so many leads in the 30-day window will not match yet. The match rate is measured on staging after the first import (counts only).
- Pending applications have no permit, so they always show "No public record found".

**What T2 gives us to reuse** (checked):
- `src/server/import/soda.ts`: `createSodaClient` with `fetchRowsUpdatedAt`, `fetchCount` and `fetchPage`. It retries 429, 5xx and 202, honours `Retry-After`, has 60 s timeouts, sends the token only when set, and puts no body content in errors (T2 plan § 5). **It has no `$where`** (`soda.ts:107-123`); C1a adds an optional `where` to `fetchCount` and `fetchPage`, with tests.
- `src/server/import/run.ts:29-71`: the fail-closed fetch (count first, page, validate, then fetched must equal the count), and the `rowsUpdatedAt` check before and after (`run.ts:80-84`).
- `src/server/import/errors.ts`: fixed error messages and `safeErrorMessage`.
- `ImportRun` (`schema.prisma:214-232`) and `getSourceAsOf` (`src/server/leads/as-of.ts:9-17`), which gives "as of" per `ImportDataset`.
- T2's `runImport` and `applyImport` mirror a **whole** dataset and mark missing rows removed. C1a fetches a **filtered window**, so it needs its own small runner on the same client, errors and run record.

**Daily run and deploy** (checked): staging runs `node scripts/import-tabc.ts` daily at 12:00 UTC (`deploy/staging/docker-compose.yml:40-42`, `deploy/staging/systemd/liquor-staging-import.{service,timer}`). With no `--dataset` it runs licences, then pending, as separate runs (`scripts/import-tabc.ts:37-48`).

**Grants** (checked): `deploy/staging/grants.sql:6-7` grants `SELECT, INSERT, UPDATE, DELETE ON ALL TABLES` to `liquor_app` and is re-run after every `prisma migrate deploy`, so new tables get full DML automatically; only `"AuditLog"` and `_prisma_migrations` are revoked. `deploy/staging/test/grants.test.sh:96-99` checks "other tables" on `"user"` only. C1a adds checks on its new tables.

**Detail view** (checked): `src/components/leads/detail/lead-detail.tsx:22-28` lists the sections; its comment says Phase C adds entries there. `src/components/leads/detail/types.ts:3` says "Phase C adds sections, not fields here", so the new section loads its own data (an async server component), and `LeadDetailData` does not change.

**Schema ownership** (checked): `schema.prisma:2` says changes after C0 go through "a lead contract-amendment PR", and `docs/TASKS.md` (Phase C build) says C1a "needs a schema amendment from the lead". The C1a brief lists `prisma/schema.prisma` and a new migration among this writer's files. Q5 settles who writes it.

**Docs used:**
- Socrata SoQL `$where` and `IN (...)`: https://dev.socrata.com/docs/queries/where.html and https://dev.socrata.com/docs/functions/in.html (**not re-read today**; read before building).
- Prisma down migrations (a `down.sql` beside the migration, applied with `prisma db execute`): https://www.prisma.io/docs/orm/prisma-migrate/workflows/generating-down-migrations (**not re-read today**). **Checked locally 2026-12-22:** `prisma migrate resolve --rolled-back` refuses an applied migration (P3012, "not in a failed state"), so `down.sql` deletes its own `_prisma_migrations` row in the same transaction.
- PostgreSQL cannot drop an enum value (`ALTER TYPE … ADD VALUE` has no reverse; https://www.postgresql.org/docs/16/sql-altertype.html, **not re-read today**), so the down-migration recreates the type.

## 3. Assumptions
| # | Assumption | How it's confirmed |
|---|---|---|
| A1 | `tabc_permit_number` is the TABC code plus `license_id` (for example `MB` + digits), so the key is `licenseType + licenseId` | Live check (Q2): prefix counts, and `min`/`max` of the key in the latest month. If it is the number alone, the key is `licenseId` and only the type check changes |
| A2 | `naix-2893` carries the filer's taxpayer number, and `9cir-efmm` keys on the same 11-digit number | Live check: field names and types in both metadata files |
| A3 | Three recent obligation months are enough to find each permit's latest receipts | Live check: row counts for the latest six months; staging match counts later |
| A4 | Texas taxpayer numbers starting with `1` are based on a person's SSN (sole owners). Franchise tax doesn't apply to sole proprietorships, so dropping these loses no `9cir-efmm` match | **Not checked**. It costs nothing to drop them: C1a never stores, queries or shows a taxpayer number that starts with `1`. Live check: a count only, of how many latest-month rows start with `1` |
| A5 | One recent window of receipts and a few thousand franchise rows fit easily in memory | Live check counts; a local run on made-up rows at that size |

## 4. Options and picks
| Topic | Options | Pick | Why |
|---|---|---|---|
| Join | (a) exact keys only: permit to `naix-2893`, then its taxpayer number to `9cir-efmm`; (b) add a normalised-name match of TABC `owner` to `9cir-efmm` taxpayer name | **(a)**, Q3 | (a) never shows the wrong company's facts. (b) would cover package stores and distributors, but name matches go wrong on common names. It would also mean either loading all of `9cir-efmm` (size not checked) or sending owner names, sometimes a person's name, to the portal one query at a time. Measure (a)'s match rate on staging first |
| `naix-2893` volume | (a) `$where` on the obligation month: the latest **3 months** statewide, paged; (b) `$where tabc_permit_number IN (...)` in batches from our licences; (c) the whole set | **(a)** | (a) is a few requests, fully count-checked like T2. (b) needs thousands of long URLs. (c) is 3.9M rows. Only rows whose permit matches a `License` are stored |
| `9cir-efmm` volume | (a) `$where taxpayer_number IN (...)`, 100 numbers per request, for the distinct taxpayer numbers C1a just stored; (b) the whole set | **(a)** | Its size isn't checked and (a) fetches only what joins. A number not returned just means "not an active franchise taxpayer" |
| Fields stored | (a) only what the section shows plus the join keys; (b) everything | **(a)** | Data minimisation. No taxpayer or location name or address is stored: TABC already gives the trade name, owner and address. Taxpayer numbers are stored for the join and **never shown** |
| Write strategy | (a) fetch the whole window and validate it, then, in **one transaction**, insert, update, restore and mark removed by key, the way T2 does (`lastSeenAt`, `removedFromSourceAt`); (b) write page by page | **(a)** | Same as T2: a failed or partial fetch writes nothing, and the last good data stays. Rows are never deleted: a row missing from a complete fetch (aged out of the window, or no longer an active franchise taxpayer) gets `removedFromSourceAt` (the lead, Q5 condition 3) |
| Mass-removal guard | (a) fail when a run would newly mark more than half of the active rows removed; (b) none | **(a)** | A truncated but self-consistent source would otherwise empty the section for most leads. The same `--allow-mass-removal` flag overrides it |
| Run record | (a) reuse `ImportRun` with two new `ImportDataset` values; (b) a new run table | **(a)**, Q5 | "As of" then works the same way through `getSourceAsOf`. It needs an enum change in `schema.prisma` and `src/lib/domain.ts` (`domain.enums.test.ts` keeps them equal) |
| Daily run | (a) add `mixed_beverage` and `franchise` to `scripts/import-tabc.ts`'s dataset names, so the default run does licences, pending, mixed beverage, then franchise; (b) a new `scripts/import-comptroller.ts` plus a deploy change to call it | **(a)**, Q6 | No change to `deploy/staging/**`, and the existing timer covers it. Each dataset is still its own run: one failing doesn't undo another. Mixed beverage runs after licences (it keeps only matched permits); franchise runs after mixed beverage (it uses its taxpayer numbers) |
| Section data | (a) an async server section that runs its own query; (b) add fields to `LeadDetailData` | **(a)** | `types.ts:3` says Phase C adds sections, not fields. The two pages don't change |
| Receipts shown | (a) the source's `total_receipts` for the latest month, with the month, plus the liquor, wine, beer and cover-charge lines; (b) a computed total | **(a)** | The figure comes from the source as stored; the browser only formats it. Nothing is computed |
| NAICS | (a) the code only; (b) code plus the Census title (a code table) | **(a)** | No one asked for titles yet; a title table is a follow-up if Deshorn wants it |

## 5. Design

**Schema** (additive, one migration `<ts>_c1a_official_facts`, plus a hand-written `down.sql` in the same folder):
- `enum ImportDataset`: add `comptroller_mixed_beverage` and `comptroller_franchise`. The same two values go in `IMPORT_DATASETS` in `src/lib/domain.ts`.
- `model MixedBeverageReceipt` (`@@map` not used; table name as model):
  - `id String @id @default(cuid())`;
  - `permitNumber String`, `taxpayerNumber String?` (null when it starts with `1`, A4);
  - `obligationMonth DateTime @db.Date` (the month's end date);
  - `liquorReceipts`, `wineReceipts`, `beerReceipts`, `coverChargeReceipts`, `totalReceipts`: `Decimal @db.Decimal(14, 2)`;
  - the bookkeeping columns `License` has, with the same types and defaults: `firstSeenAt`, `lastSeenAt`, `removedFromSourceAt DateTime?`, `lastImportRunId String?` with the `ImportRun` relation (`onDelete: SetNull`), `createdAt`, `updatedAt`. `ImportRun` gets the two back-relation lists;
  - `@@unique([permitNumber, obligationMonth])` (the source key), `@@index([taxpayerNumber])`.
- `model FranchiseTaxpayer`:
  - `id`, `taxpayerNumber String @unique`;
  - `organizationType String?`, `sosFileNumber String?`, `sosCharterDate DateTime? @db.Date`, `sosStatusCode String?`, `sosStatusDate DateTime? @db.Date`, `naicsCode String?`;
  - the same bookkeeping columns as `License` (`firstSeenAt`, `lastSeenAt`, `removedFromSourceAt`, `lastImportRunId` with the `ImportRun` relation, `createdAt`, `updatedAt`).
- Additive only (Q5 condition 2): no existing column, model, index or the `AuditLog` trigger changes. The only edits to existing models are the two new back-relation lists on `ImportRun`, which add no column.
- The read-side queries use only rows where `removedFromSourceAt` is null, as the TABC pages do.
- No foreign key to `License`: the join is computed at read time on the permit key, so TABC and Comptroller imports stay independent.
- `down.sql`: drop both tables, delete `ImportRun` rows of the two new datasets, recreate `ImportDataset` with its two original values, and delete the migration's `_prisma_migrations` row, all in one transaction. Tested locally on `llapp_c1a`: up, down (a made-up TABC run survives), up.

**Import** (`src/server/import/comptroller/`):
- `map.ts`: a zod schema and mapper per dataset. Numbers arrive as strings; dates use T2's `toDate`. The permit key is built by one function, `permitKeyForLicense(licenseType, licenseId)`, used by both the import and the detail query (A1).
- `datasets.ts`: the SODA ids, the `$select` lists (only stored fields), the order keys and the window.
- `run.ts`:
  - `runMixedBeverageImport`: create the `ImportRun`, read `rowsUpdatedAt`, find the latest obligation month and take the 3-month window, `count(*)` with the window's `$where`, page through it (10,000 rows, ordered by permit and month), validate every row, require fetched = count, re-read `rowsUpdatedAt`, keep rows whose permit key matches a `License` still in the source, then apply the changes by key in one transaction under an advisory lock (insert, update, restore, mark removed), with the mass-removal guard.
  - `runFranchiseImport`: create the run, read `rowsUpdatedAt`, take the distinct non-null taxpayer numbers from active `MixedBeverageReceipt` rows, query them 100 at a time with `IN (...)` (each batch paged until short), validate, re-read `rowsUpdatedAt`, then apply the changes by key in one transaction under the lock, with the mass-removal guard.
  - On any error: the run is `failed` with a safe message (T2's `safeErrorMessage`), and no data rows change.
- `src/server/import/soda.ts`: an optional `where` on `fetchCount` and `fetchPage`. Without it, requests are byte-for-byte as today.
- `scripts/import-tabc.ts`: two more dataset names. The default runs all four in order. Output stays counts only.

**Detail view** (second PR):
- `src/server/leads/official-facts.ts`: `getOfficialFacts(db, lead)` returns, for a licence, the latest `MixedBeverageReceipt` for its permit key and the `FranchiseTaxpayer` for that row's taxpayer number, plus each dataset's "as of" from `getSourceAsOf`. For a pending application, or no match, it returns `null`.
- `src/components/leads/detail/official-facts.tsx`: "Official business facts". Entity type, SOS file number, SOS charter date, SOS status and NAICS code. "Latest mixed-beverage receipts": the month, the total and the four lines. The amounts are formatted on the server, and the browser only displays them; nothing is computed in the browser (house rule; the lead's note b). A source line: "Source: Texas Comptroller", the dataset name and link, and "as of". With no match: "No public record found." For a pending application: "No public record found. Pending applications have no permit yet."
- `lead-detail.tsx`: one entry in `SECTIONS`.
- `prisma/seed/`: a few made-up receipt and franchise rows joined to made-up seed licences, so the local view shows both states.

**Logs and run errors** hold counts, statuses, months, HTTP codes and field names only. No permit, taxpayer number, name, address, receipt figure or response body.

## 6. Steps (after Arvin's yes)
1. If Q2 is approved: the live check (§ 11 Q2), once, before any code. It fixes the field names, the permit format and the window size. Only counts and field names go in my report and the PR.
2. Create my local database `llapp_c1a` on the shared Postgres at `127.0.0.1:55433`, passing `DATABASE_URL` on the command line. I don't start or stop containers, and I don't touch anyone else's database.
3. **PR 1 (this PR): schema, import and tests.**
   - Commit 1, the contract commit (Q5 condition 1), and nothing else in it: `prisma/schema.prisma`, the new migration folder with `down.sql`, `IMPORT_DATASETS` in `src/lib/domain.ts`, and their tests (`domain.enums.test.ts` already checks the enum; a schema test for the new tables' columns). I send the lead its SHA for review as a contract change. The CI drift check (`.github/workflows/ci.yml:53-59`, L8) must pass.
   - Commit 1b: the `has_table_privilege` checks for the new tables in `deploy/staging/test/grants.test.sh`. `grants.sql` stays unchanged (Q5 condition 4).
   - Commit 2: `soda.ts` `where` with its tests.
   - Commit 3: `comptroller/map.ts`, `datasets.ts`, `run.ts` with their tests.
   - Commit 4: `scripts/import-tabc.ts` dataset names.
4. **PR 2: the detail-view section.** `official-facts.ts` with its test, the section, the `SECTIONS` entry and the seed rows. A visual check at 1280 and 390 px.
5. Locally for each PR: `pnpm db:generate`, `pnpm db:deploy` on `llapp_c1a`, `pnpm typecheck`, `pnpm lint`, the related tests one file at a time, and `bash deploy/staging/test/grants.test.sh`. CI runs the full suite on the draft PR.
6. Report green CI to the command center. NORMAL tier: the lead merges on green CI. After the last merge: drop `llapp_c1a` and delete my remote branches.

**Size:** PR 1 is about 350–400 changed lines of code plus about 300 of tests; PR 2 about 200 plus about 100 of tests. If the lead wants PR 1 smaller, franchise (commit 3's second runner) moves to its own PR.

## 7. Verification (tests fail on `main` first: the modules and tables don't exist there)
All rows are made up, with unique made-up keys (for example permit `MB9990001`, taxpayer `39990000001`). No network: `fetch` is a fake.

**Test database rule (the lead):** files run one at a time; each DB test creates its own rows with unique made-up keys, asserts only on them, and cleans up. No test clears `License`, `PendingApplication` or `ImportRun`. The C1a import writes only its own two tables, which no other test uses, and its tests delete only the rows they created.

- `comptroller/map.test.ts`: the permit key (`MB` + `123` gives `MB123`; codes trimmed and upper-cased); money strings to two-decimal values; dates on the same calendar day; a taxpayer number starting with `1` maps to null; a missing permit fails validation.
- `soda.test.ts` (added cases): `$where` is sent on count and page when given, and not sent when not.
- `comptroller/run.test.ts` (DB):
  - **only matched permits are stored**: two made-up licences, three receipt rows, one with no licence; one is stored per match;
  - the latest month per permit is the one the detail query reads;
  - **a failed page leaves the tables untouched and the run `failed`** (page 2 returns 500 four times), and the error has no permit or taxpayer number in it;
  - a count mismatch, or `rowsUpdatedAt` moving, fails the same way;
  - a row that ages out of the window gets `removedFromSourceAt` and is not deleted; when it returns, it is cleared;
  - a re-run on the same fixtures writes nothing (every row unchanged, `updatedAt` unchanged);
  - the mass-removal guard fails a run that would newly mark more than half of the active rows removed, and the override passes it;
  - franchise: numbers are sent in `IN (...)` batches of 100; numbers starting with `1` are never sent; a re-run on the same fixtures leaves the same rows.
- `src/server/leads/official-facts.test.ts` (PR 2, DB): a matched licence returns its facts and "as of"; an unmatched licence returns null; a pending application returns null; a licence removed from the source returns null.
- `deploy/staging/test/grants.test.sh`: `has_table_privilege` checks that `liquor_app` holds SELECT, INSERT, UPDATE and DELETE on `"MixedBeverageReceipt"` and `"FranchiseTaxpayer"` after `grants.sql` runs. `grants.sql` itself is unchanged.
- **Failing-first evidence** (PR body; broken locally, never committed): build the key from `licenseId` alone (the match test fails); write page by page (the failed-page test fails); drop the `1` filter (the taxpayer test fails).
- **Visual check** (PR 2): a matched and an unmatched licence and a pending application, at 1280 and 390 px, on local made-up data. The PR names the pages looked at.

## 8. Risks and rollback
- **Wrong key format** (A1): the live check settles it. If the format ever changes, matches fall to zero; the shrink guard then fails the run and the last good data stays.
- **Low match rate** (bars only; brand-new licensees not filed yet): expected. The section says "No public record found", never a guess. Staging counts tell Arvin whether a name match (Q3) is worth a later slice.
- **SSN-based taxpayer numbers** (A4): never stored, queried or shown.
- **`naix-2893` has no stated licence**: shown labelled "Source: Texas Comptroller", as approved. If Arvin withdraws it, the mixed-beverage dataset is dropped from the run and the section shows franchise facts only. That needs a different key, so in practice the section would then show nothing for TABC leads.
- **Throttling without a token**: a few requests a day, with T2's back-off.
- **Rollback:** code, revert the squash commits through a PR. Data: apply `down.sql` with `prisma db execute` as the owner role (it also removes the migration's history row). It is a by-hand rollback, **run only on Arvin's yes**: it deletes the Comptroller `ImportRun` rows and locks `ImportRun` while the enum is retyped (the lead, contract review, 2026-12-22).
- **App rollback without the data rollback** (the lead's note a): a pre-C1a app can't read Comptroller `ImportRun` rows. Today every `ImportRun` read filters by a TABC dataset (`getSourceAsOf`), so this is safe. C1a adds no unfiltered `ImportRun` listing. The C1a tables hold only public, re-importable data.

## 9. Files
- **Add:** `prisma/migrations/<ts>_c1a_official_facts/{migration.sql,down.sql}`; `src/server/import/comptroller/{map,datasets,run}.ts` and `{map,run}.test.ts`; `src/server/leads/official-facts.ts` and its test; `src/components/leads/detail/official-facts.tsx`.
- **Modify:** `prisma/schema.prisma` (two enum values, two models); `src/lib/domain.ts` (`IMPORT_DATASETS`); `src/server/import/soda.ts` and `soda.test.ts` (`where`); `scripts/import-tabc.ts` (dataset names); `deploy/staging/test/grants.test.sh` (new-table checks); `src/components/leads/detail/lead-detail.tsx` (one `SECTIONS` entry); `prisma/seed/licenses.ts` (made-up rows).
- **Not touched:** `deploy/staging/grants.sql` (its `ALL TABLES` grant already covers new tables), every other `deploy/staging/**` file, T1's files (`src/server/users/**`, `/admin/users`, `src/lib/auth.ts`), and the lead's files (CLAUDE.md, `.claude/`, `docs/decisions.md`, `docs/TASKS.md`, the C0 shell spec).

## 10. Live check (Q2): read-only, no token, no rows
About 14 requests to data.texas.gov. They return field lists, counts and two key values; no names, addresses or receipt figures.
1. Metadata for `naix-2893` and `9cir-efmm` (`/api/views/<id>.json`): field names, `dataTypeName`, `rowsUpdatedAt`.
2. `9cir-efmm`: `$select=count(*)`.
3. `naix-2893`: `$select=max(<obligation month field>)`, then `$select=<month>,count(*)&$group=<month>&$order=<month> DESC&$limit=6`.
4. `naix-2893`, latest month: `count(*)` where `tabc_permit_number` starts with `MB`, `N`, `BG`, `BE`, `P`, and where it has no letters (the key format and which codes file this tax).
5. `naix-2893`, latest month: `$select=min(tabc_permit_number),max(tabc_permit_number)` (two permit identifiers; only their shape goes in the report).
6. `naix-2893`, latest month: `count(*)` where the taxpayer number starts with `1` (A4).
7. `7hf9-qc9f`: `$select=min(license_id),max(license_id)` (the number's length, to match A1), and its metadata (whether an unstored field holds a taxpayer number).

## 11. Questions for Arvin (recommendation first)
1. **Approve this C1a plan?** Recommend **yes**.
2. **May I make the read-only live check in § 10 now (about 14 requests, no token, no rows)?** Recommend **yes**. Without it, the permit-key format and the field names first meet real data on staging, and a wrong guess means no lead matches.
3. **Exact keys only in C1a (permit, then taxpayer number), with no name matching?** Recommend **yes**. Package stores, distributors and beer-and-wine-only leads will then show "No public record found". A name match can be a later slice once staging counts show the gap.
4. **Two PRs: (1) schema, import and tests; (2) the detail-view section?** Recommend **yes**. PR 1 is at the top of the 200–400-line guide; the lead may ask to split the franchise import off too.
5. **For the lead: may the schema amendment (two `ImportDataset` values, two new tables) be PR 1's first commit, for the lead to review there, instead of a separate lead PR?** Recommend **yes**. It is additive and has a tested `down.sql`, and `docs/TASKS.md` expects the amendment for C1a.
   - **Answered by the lead, 2026-12-22: yes**, on five conditions: (1) a commit of its own, holding only the schema, the migration with `down.sql`, `IMPORT_DATASETS` and their tests, with the SHA sent to the lead for review as a contract change; (2) additive only: new enum values and tables, no change to existing columns or models or the `AuditLog` trigger; (3) the new tables follow `License`'s pattern (`lastSeenAt`, `removedFromSourceAt`, the `ImportRun` link), and the plan says whether any column holds personal data (it doesn't; see the header); (4) `has_table_privilege` checks for the new tables in `grants.test.sh`, with `grants.sql` unchanged; (5) the CI drift check (L8) passes.
6. **Run the Comptroller imports in the existing daily run (`scripts/import-tabc.ts`, after TABC), with no deploy change?** Recommend **yes**. A separate script would need a change to the D1 deploy files.

**Raised after the live check (2026-12-22), waiting on answers:**

7. **For Arvin: may I make a second read-only set of calls to settle the join key?** Recommend **yes**. It is about 25 requests, with no token and no names, addresses or receipt figures:
   - E1: on `7hf9-qc9f`, the `count(*)` where `legacy_clp` is not null, the `count(*)` where it starts with `MB`, and the shape of `min`/`max(legacy_clp)`.
   - E2: on `naix-2893`, 2026-10, the `count(*)` where `tabc_permit_number` is `MB` plus 9 characters. This tests whether licences issued after AIMS appear under their 9-digit number.
   - E3: an identifier-only match test.
     - Fetch only `tabc_permit_number` for the 3-month window from `naix-2893` (about 36,500 identifiers), and only `license_type`, `license_id`, `legacy_clp` and `original_issue_date` for the MB and N-family licences in `7hf9-qc9f`.
     - Compare them in memory in one process, and print only the counts matched by each candidate key, overall and for licences first issued in the last 30 and 90 days.
     - Nothing is written to disk, and no identifier is printed.

   Without this set, C1a would ship a key that may match almost nothing.
8. **For the lead: may C1a add one nullable column, `License.legacyClp String?`, filled by T2's import from `legacy_clp`?** Recommend **yes**, if E1–E3 show it is the key. It touches an existing model, which Q5 condition 2 rules out, so it needs the lead's OK. It also touches T2's `map.ts` and `datasets.ts` (one field each). The alternative, which keeps `License` unchanged, is a separate key table filled by the Comptroller import's own `7hf9-qc9f` fetch. It costs about 100 more lines and a second fetch of TABC data.

   - **Answered by the lead, 2026-12-22: yes, only if Q7's identifier-only test confirms `legacy_clp` is the key** (an exception to Q5 condition 2: a nullable column is additive and backward compatible). If Q7 says it is not the key, the column is not added, and the result goes back to the lead. Conditions:
     1. Its own contract commit, separate from the new-tables commit: schema, a migration (`ADD COLUMN`, nullable, no default, no backfill in SQL) and `down.sql`. The lead reviews it.
     2. A minimal import change (`map.ts`, `datasets.ts`) that keeps T2's rules:
        - the mass-removal guard is unchanged;
        - unchanged rows are never rewritten.

        The PR says what the first import after deploy does: about 130K rows are seen as changed once (`legacyClp` null to a value) and are rewritten, along with their `lastSeenAt`.
        - A test shows this can't make an old licence show as "new": the New approvals list and the New badge key on the issue date, not `lastSeenAt`.
        - The run stays within the 1536 MB import memory limit (PR #12).
     3. Made-up values in tests. No real `legacy_clp` value goes in fixtures, the PR or logs.
     4. The import is HIGH territory (owner names), so this part gets the HIGH review with the PR.

   - **E1–E3 result (2026-12-22): `legacy_clp` is a key only for older licences.** The type plus `license_id` key covers every new lead.
     - Recommendation, sent to the lead: build C1a on type plus `license_id` only. Add no `legacyClp` column now, so `License`, T2's import and the NORMAL tier are untouched, and there is no 130K-row rewrite.
     - `legacyClp` becomes a follow-up if Deshorn wants facts on older licences (about 9,600 more matches).
     - Waiting on the lead's call. The build of the new tables goes ahead meanwhile, since it doesn't depend on it.

## 12. Not checked
- The field names of `naix-2893` and `9cir-efmm` beyond `tabc_permit_number`; the permit-number format; the size of a month in `naix-2893`; the row count of `9cir-efmm` (all answered by Q2).
- Which TABC permit types file the mixed-beverage tax (Q2's prefix counts).
- The Texas taxpayer-number rule for sole owners (A4); it is handled safely either way.
- Whether one of `7hf9-qc9f`'s unstored fields holds a taxpayer number (Q2, item 7). If one does, it becomes a second exact key into `9cir-efmm` that covers every licence type, and I'll bring that back as a question before building.
- The Socrata `$where`/`IN` pages, the Prisma down-migration page and the PostgreSQL `ALTER TYPE` page were not re-read today; I read them before building.
- The data.texas.gov portal-wide terms (C-R: the page returned 404).
