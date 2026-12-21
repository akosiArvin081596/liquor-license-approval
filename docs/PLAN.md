# Liquor License Approval · plan (re-scoped: Texas liquor-license lead tool)

Status: **re-planned 2026-12-21 after Arvin's scope correction; waiting on Arvin's approval** (questions in section 8).
- The earlier plan (an internal tracker for TTB, WA LCB and OLCC filings) is superseded and stays in git history (`docs/PLAN.md` at b72fa8a).
- The C0 contract work is on `feat/c0-contract` (draft PR #1), held: no push and no merge until this plan is approved.
- Written 2026-12-21 by the project lead session. This document is Tier LOW (research and planning). The product's auth and roles stay **HIGH**; the import and search slices are **NORMAL**.

---

## 1. Goal

A web portal that lists **every new Texas liquor license or permit approval in the last 30 days**, with **Harris County and Montgomery County** first and **statewide** coverage. It shows the type (bar, restaurant, liquor store, distributor, with **distributors the priority**), is **searchable by ZIP code and city**, and shows contact details **where the public record has them**. Its purpose is sales outreach for Java Lava in Texas.

The tool only shows public records. It never contacts anyone.

## 2. Facts (with sources)

### What the principals have said
| # | Who · when · where | What was said |
|---|---|---|
| P1 | Deshorn King, WhatsApp to Arvin, 2026-12-21 03:41 Manila (relayed by the main command center; requirements only) | "every single new liquor license approvals within the last 30 days and Harris County Texas and Montgomery County Texas", "bar restaurant liquor store distributor … especially distributors", "also statewide", "make a portal so I can search my ZIP Code city", "phone numbers their contact information if possible", "so that we can start pushing sales for Java lava in Texas" |
| P2 | Arvin, 2026-12-21 about 01:15 ET (relayed) | "hey the one that i ask for and the message of deshorn are the same project": this project **is** Deshorn's ask (`docs/decisions.md`) |
| P3 | Deshorn to Asim Sohail, 1:1, 2026-07-07 (Drive doc `1WvlQUG2UKFXwfW1NTFExVjgGTUJxfydDNY6-UMQriiE`, 00:41:42–00:48:58) | The earlier form of the same need: license-holder lists from public state lookups as distribution leads for Java Lava |

### Official data source: TABC on the Texas Open Data Portal (all checked 2026-12-21)
Each query was a small SODA aggregate or a 3-5 row sample, with no bulk download.

| Dataset | ID | What it holds | Refresh |
|---|---|---|---|
| **TABC License Information** | `7hf9-qc9f` | One row per primary license, 129,508 rows. 53 fields, including `license_type` (2-char code), `license_id`, `primary_status`, `license_status`, **`original_issue_date`** ("first issued to the owner"), `current_issued_date`, `expiration_date`, `tier` (Manufacturing / Distribution / Retail / Other), `subordinates` plus flags (`fb` food & beverage, `lh`, `lp`, `sd`…), `trade_name`, `owner`, `address`, `city`, `zip`, `county`, the six `mail_*` fields, `phone`, `application_id`, `application_submission_date` | Daily (rows updated 2026-12-20) |
| **Pending Original New Primary and Subordinate License Applications** | `mxm5-tdpj` | About 806 new original applications in "Received" / "In Review" status (no renewals): `application_id`, `license_type`, `applicationstatus`, `submission_date`, `trade_name`, `owner`, `address`, `city`, `zip`, `county`, `phone` | Daily (updated 2026-12-20) |
| TABCLicenses | `kguh-7q9z` | Legacy-number to current-number lookup, with no dates and no phone | Updated 2026-12-20 |

Sources:
- Metadata: https://data.texas.gov/api/views/7hf9-qc9f.json and https://data.texas.gov/api/views/mxm5-tdpj.json
- API endpoint: `https://data.texas.gov/resource/<id>.json`
- Catalog: https://api.us.socrata.com/api/catalog/v1?domains=data.texas.gov&q=TABC

What the data supports:
- **"New in the last 30 days" can be derived.** Use `original_issue_date`, which is separate from `current_issued_date` (renewals).
  - Since 2026-11-21: **518** new statewide, **69** in Harris, **9** in Montgomery.
  - For comparison, 1,553 rows had only a renewal in the same window.
  - Not checked: whether a change of owner gets a new `original_issue_date`.
- **County, city and ZIP are filterable.** `county` holds plain names ("Harris", "Montgomery"). ZIP comes as 5 or 9 digits. Out-of-state licensees have no county (118,801 of 129,508 rows do have one).
- **No public phone or email.** `count(phone)` is **0 of 129,508** in `7hf9`, and the `mxm5` metadata says its `phone` field is null. There is no email field. The public contact data is the trade name, the owner, the premises address and the mailing address.
- **API access:**
  - The Socrata SODA API is the only official bulk access found.
  - Without an app token, requests share an IP pool and may get HTTP 429. With an `X-App-Token` header they are not throttled unless abusive ([Socrata app tokens](https://dev.socrata.com/docs/app-tokens.html), no date).
  - The Socrata/Tyler terms of service text was **not checked** (the pages did not load).
- **The TABC Public Inquiry tool** (https://apps.tabc.texas.gov/publicinquiry/) builds lists by location, type, status or original issue date.
  - TABC's site policies forbid circumventing security features or "use … other than as intended" ([TABC Site Policies](https://www.tabc.texas.gov/about-us/tabc-site-policies/), no date).
  - **Not used**: the open-data API covers the same records without scraping.

### TABC license types mapped to Deshorn's categories
Source: [TABC license and permit descriptions](https://www.tabc.texas.gov/licensing/license_and_permit_description.asp) (no date).

| Category | Codes | Notes |
|---|---|---|
| **Distributor / wholesaler** (priority) | BB General Distributor, BC Branch Distributor (beer); W Wholesaler (spirits and wine); X General Class B Wholesaler (wine) | The dataset tags these as `tier` = "Distribution". Subordinate permits: LP Local Distributor, SD Brewer's Self-Distribution |
| **Bar / on-premise** | MB Mixed Beverage, BG Wine and Malt Beverage Retailer, BE Retail Dealer On-Premise, N / NB Private Club, NE Private Club Exemption | |
| **Restaurant** | MB or BG **with** the FB Food and Beverage Certificate | There is no separate restaurant license type. Detected from the `fb` flag and `subordinates` |
| **Liquor / package store** | P Package Store, Q Wine-Only Package Store, BQ Wine and Malt Off-Premise, BF Retail Dealer Off-Premise | |
| Manufacturer / other | BW, G, D, DS, BN, S, NT, CD, J/JD, AW, C, PR, ET | Shown as "Other". Filterable, not the default view |

In the last 30 days the new licenses in Harris and Montgomery were MB 31, BG 15, Q 10, BQ 8, P 5, NT 5, BF 2, W 1 and D 1.

### Outreach rules to flag (general information, not legal advice; counsel to confirm)
- **Texas Public Information Act:** an agency "may not inquire into the purpose" of a request (Gov't Code §552.222(b), https://tcss.legis.texas.gov/resources/GV/htm/GV.552.htm). No provision limiting commercial use of this data was found. About the last 15K characters of the chapter were **not checked**.
- **TCPA, 47 CFR 64.1200** (read on the LII mirror, https://www.law.cornell.edu/cfr/text/47/64.1200, amended 2026-10-26; the official eCFR is **not checked**):
  - Autodialed or prerecorded calls and texts to cell phones need prior express consent, with no B2B exception; telemarketing of that kind needs written consent.
  - The national Do-Not-Call list covers residential subscribers (and wireless numbers).
  - Calls only 8am–9pm.
  - Keep an internal do-not-call list and honor requests within 10 business days.
- **Texas no-call (Bus. & Com. Code ch. 304):** calls to a business are exempt unless the business asked not to be called (§304.004(3), https://tcss.legis.texas.gov/resources/BC/htm/BC.304.htm).
- **Texas telemarketing registration (ch. 302):** a certificate is required (§302.101), with an exemption for selling to a business that resells (§302.056, https://tcss.legis.texas.gov/resources/BC/htm/BC.302.htm). That likely fits selling to licensed retailers and distributors; counsel to confirm.
- **CAN-SPAM:** "no exception for business-to-business email". Requires honest headers, an ad disclosure, a physical address, and an opt-out honored within 10 business days ([FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business), edited Jan 2024).

### House context
- C0 on `feat/c0-contract` (local head b72fa8a, remote 7dad67c) contains:
  - Next 16 + Better Auth with **required TOTP** (including the before-hook that refuses `/admin/*` without enrolled 2FA), invite-only accounts, roles and guards
  - Prisma 7 + Postgres 16 with the append-only `AuditLog` trigger
  - the house design system, the app shell, CI, Docker, and Vitest/Playwright tests
- Local checks were green on 2026-12-21: typecheck, lint, 29 unit tests, build, 7 e2e. CI has never run, because the push needs the GitHub `workflow` scope (Arvin's step).

## 3. Assumptions (each to be confirmed)
| # | Assumption | How to confirm |
|---|---|---|
| A1 | "New approval" means a license whose `original_issue_date` is in the window. Renewals are excluded. Pending new applications are shown separately as "coming soon". | Question 4 |
| A2 | Users are Deshorn and his sales team, a handful of people, not the public. | Question 3 |
| A3 | Phone numbers are not in the official data, so v1 shows the trade name, owner, premises and mailing address, plus a link to the TABC record. | Question 2 |
| A4 | One daily import is enough, since the source refreshes daily. | Settled by the source cadence |
| A5 | Owner names can be individuals (sole proprietors). They are public records, but they stay out of the repo, tests, logs and reports. Fixtures use made-up rows. | Data rule, no question |

## 4. Options

| | Option | Trade-offs |
|---|---|---|
| **A (recommended)** | **Reuse C0, plus a daily import into Postgres and a search portal.** A small server-side job pulls `7hf9-qc9f` and `mxm5-tdpj` through SODA into a `License` / `PendingApplication` table, keyed by `license_id` / `application_id`, with an `ImportRun` log. The portal queries Postgres. | Fast filters and saved "as of" history (the source only holds current state), and the portal keeps working when Socrata is slow. Reuses the auth, 2FA, audit, shell and CI already built. Cost: one scheduled job, decided in D1. Needs no new package (native `fetch`). |
| B | Live proxy: each search queries SODA directly, with no copy of the data | Less code and no job. But every search depends on Socrata's uptime and throttling, there is no history of what was new on a past day, and it is harder to tag categories consistently. |
| C | No app: a daily CSV or Google Sheet emailed to Deshorn | Quickest. Fails "make a portal so I can search my ZIP Code city" (P1), and it sends data (a send needs Arvin's yes). |

**Stack:** the approved stack still fits (Next.js 16, Better Auth, Prisma, the Postgres client). Changes:
- The **S3/MinIO file storage is no longer needed**; drop it.
- A **scheduled import** is needed. Recommended: a `pnpm import:tabc` script in the repo, run once a day by a timer on the VPS, settled in the D1 plan.
- GitHub Actions cron is **not recommended**: it would spend Actions minutes, and spend stays $0.

### Reuse of C0
| Keep | Drop or replace |
|---|---|
| Better Auth sign-in, required TOTP, the admin 2FA gate, invite-only accounts, `safeNext`, the proxy, page guards | The `counsel` role. Roles become `admin` and `staff` (Question 3) |
| `AuditLog` with its trigger, and `writeAudit()` | Tracker models: `Entity`, `Facility`, `Application`, `StatusEvent`, `RegulatorRequest`, `Deadline`, `Document` (plus their domain enums and seed stubs) |
| Design system, app shell, nav component, CI, Dockerfile, e2e harness | Stub routes `/applications`, `/applications/[id]`, `/deadlines`, and the documents and deadlines panel slots |
| `docker-compose` Postgres | The MinIO service (`storage` profile) |
| | **Add:** `License`, `PendingApplication`, `ImportRun` models; routes `/` (new this month), `/search`, `/pending`, `/admin/users` |

## 5. Slice plan (after Arvin approves this plan)

**Working model** (Arvin, 2026-12-21; `docs/decisions.md`):
- The lead plans and writes the contract commit.
- One task session per task, each in its own worktree with its own draft PR.
- The lead merges per tier.

| Slice | Tier | Who | Owns | Done means |
|---|---|---|---|---|
| **C0 trim** (on `feat/c0-contract`) | HIGH (auth and schema) | Lead, inline | Schema and migration, `src/lib/domain.ts`, routes and nav, seed stubs, `docs/plans/C0-contract.md` (revised, approved by Arvin first) | Tracker parts removed; `License`, `PendingApplication`, `ImportRun` added; stubs for `/`, `/search`, `/pending`; CI green; the one HIGH review GO; squash-merge |
| T1 Accounts | HIGH | Task session | `src/app/(app)/admin/**`, `src/server/users/**`, `e2e/admin.spec.ts` | Admin invites, sets the role and deactivates; tests per role |
| T2 TABC import | NORMAL | Task session | `src/server/import/**`, `scripts/import-tabc.ts`, the category mapping in `src/lib/categories.ts`, `prisma/seed/licenses.ts` | Paged SODA pull of both datasets; idempotent upsert (a re-run changes nothing); an `ImportRun` row with counts and errors; category mapping per section 2; unit tests on made-up fixtures, including the renewal-vs-new rule |
| T3 Search portal | NORMAL | Task session | `src/app/(app)/page.tsx`, `src/app/(app)/search/**`, `src/app/(app)/pending/**`, `src/components/leads/**`, `e2e/leads.spec.ts` | Default view: new in the last 30 days in Harris and Montgomery, distributors first. Filters: county (Harris / Montgomery / statewide), window, category, ZIP, city, name. A detail view with address, mailing address, owner and a link to the TABC record. Every row labeled "Source: TABC, as of <import date>". e2e at two widths |
| T4 Export | NORMAL | Task session (after T3) | `src/app/api/export/**`, `src/server/export/**` | CSV of the current filter; each export audit-logged (who, filter, row count); an outreach-rules notice on the page (section 2) |
| D1 Deploy | HIGH | Its own plan file | Workflows and server config | Staging and production on the CRM VPS, built off-box, plus the daily import timer, `trustedProxies` for the rate limit, and a Socrata app token if approved |

Waves:
- **Wave 1:** T1 + T2, after C0 merges.
- **Wave 2:** T3, then T4.
- **D1** is planned while wave 2 runs.

No two tasks edit the same file. C0 owns the nav and the schema.

## 6. Verification
- Import: a unit test per mapping rule and for "new vs renewal" (it must fail on a mapping that counts renewals); a re-run of the import on the same fixtures writes nothing new.
- Portal: e2e for the default view, each filter, and ZIP/city search, using made-up seeded rows; a visual check at 1280 and 390 px.
- Auth: the existing failing-first tests stay (admin 2FA gate, `safeNext`, guards).
- After D1: one read-only check that the staging import count matches a SODA `count(*)` for the same filter.

## 7. Risks and rollback
- **No phone numbers in the official data:** the biggest gap against "phone numbers … if possible". v1 shows only what is public; a phone source needs its own decision (Question 2).
- **Category mapping errors:** the mapping lives in one file with tests; unknown codes show as "Other" and never drop.
- **Source changes** (field renames, outages): the import logs and fails loud, never writes partial rows, and the portal shows the last good "as of" date.
- **Outreach misuse:** the tool does not dial, text or email. The page states the TCPA / CAN-SPAM / Texas rules, and compliance stays with the client.
- **Personal data in owner names:** names stay out of the repo, logs, PRs and reports; exports are audit-logged.
- **Rollback:** the import only writes this app's own tables, so a bad run is reverted by re-running from the source. Deploys roll back to the previous image tag (D1).

## 8. Questions for Arvin (numbered, recommendation first)
1. **Approve this re-plan (Option A: reuse C0 + daily TABC import + search portal; slices C0 trim, T1–T4, D1)?** Recommend **yes**. On the yes, the lead writes the revised `docs/plans/C0-contract.md` (HIGH) for approval before any code.
2. **Phone numbers:** TABC publishes none (0 of 129,508). Recommend **v1 without phones**: show the trade name, owner, addresses and a TABC link, and ask Deshorn if that is enough. A business-listing lookup (for example the Google Places API) would be a new paid vendor with caching limits, and needs its own plan and ask. No people-data enrichment.
3. **Users and roles:** recommend **invite-only with required 2FA kept, roles `admin` and `staff`, `counsel` dropped**. Deshorn's team are `staff`.
4. **"New approval" rule:** recommend **`original_issue_date` in the last 30 days** (window adjustable), with renewals excluded and pending new applications on their own "Pending" page.
5. **Branch `feat/c0-contract` and draft PR #1:** recommend **keep and trim**:
   - one more commit drops the tracker parts and adds the lead-tool schema, on the revised C0 plan;
   - push once the `workflow` scope is added;
   - then CI, the one HIGH review, and squash-merge.

   Closing it would throw away the reviewed-ready auth, 2FA gate, audit and CI work.
6. **Socrata app token:** recommend **yes, before D1**. It is free but needs a data.texas.gov account, which is Arvin's step (accounts and keys). It is stored as a server secret. One daily import works without it, at some risk of throttling.
7. **Project CLAUDE.md facts** (scope, out-of-scope list, systems of record, data rules) now describe the old tracker. Recommend **yes to updating them**; the lead stages the change and the command center applies it on Arvin's yes.
8. **GitHub `workflow` scope** for abedubas-alchemydev: already a yes; still Arvin's step (`gh auth refresh -h github.com -s workflow`). Needed before the C0 push.

## 9. Not checked
- The Socrata/Tyler terms of service text, and whether data.texas.gov has its own data-use page.
- The official eCFR text of 47 CFR 64.1200 (the LII mirror was used), and FCC guidance on business wireless numbers and DNC.
- Whether a change of ownership gives a new `original_issue_date`.
- The TABC Public Inquiry page itself (it redirect-looped). It is not used.
- The 2021 TABC license-types PDF (unreadable); the HTML page was used instead.
