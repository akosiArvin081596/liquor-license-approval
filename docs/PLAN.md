# Liquor License Approval · plan (phased: Texas on staging first, then more states, then contacts)

Status: **phased re-plan approved 2026-12-22** (Arvin, "Yes to all 16"; section 9 and `docs/decisions.md`). Phase A is being built: the C0 trim first.
- Arvin said "Yes, re-plan in phases" (2026-12-22, relayed by the Liquor License command center; `docs/decisions.md`).
- The earlier one-phase plan (Texas lead tool, approved 2026-12-21) stays in git history: `docs/PLAN.md` at 2334298. Its decisions stand unless this plan names a change (section 8).
- The tracker plan before that: `docs/PLAN.md` at b72fa8a.
- Written 2026-12-22 by the Liquor License lead. This document is planning only (LOW). Each phase carries its own tier (section 5).

---

## 1. Goal

Give Deshorn King a link he can open to **every new Texas liquor license or permit approval in the last 30 days** (Harris and Montgomery first, then statewide; distributors first; searchable by ZIP and city), with the owner name, trade name and addresses that TABC publishes. Do it on **staging first**, as fast as the approved rules allow.

Then grow toward his full ask, one approved phase at a time:
- the same directory for Florida, New York and New Jersey;
- emails, phone numbers and points of contact, "like DOX".

The tool only shows records. It never contacts anyone.

## 2. Facts (with sources)

### What the principals have said
| # | Who · when · where | What was said |
|---|---|---|
| P1 | Deshorn King, WhatsApp to Arvin, 2026-12-21 03:41 Manila (relayed by the main command center; requirements only) | "every single new liquor license approvals within the last 30 days and Harris County Texas and Montgomery County Texas", "bar restaurant liquor store distributor … especially distributors", "also statewide", "make a portal so I can search my ZIP Code city", "phone numbers their contact information if possible", "so that we can start pushing sales for Java lava in Texas" |
| P2 | Arvin, 2026-12-21 about 01:15 ET (relayed) | "hey the one that i ask for and the message of deshorn are the same project" |
| P3 | Deshorn to Asim Sohail, 1:1, 2026-07-07 (Drive doc `1WvlQUG2UKFXwfW1NTFExVjgGTUJxfydDNY6-UMQriiE`, 00:41:42–00:48:58) | The earlier form of the same need: license-holder lists from public state lookups as distribution leads for Java Lava |
| **P4** | Deshorn, "LogisX & OQG daily meeting with Deshorn King", 2026-12-21 (Gemini notes and transcript, Drive doc `1o6YGO-sRTOCr_Uo86VgKTxekpZ6cy5aD0kK9U1kpy1Y`, 00:30:16–00:31:11; checked by the Liquor License command center, note `chat-summaries/liquor-license-approval/2026-12-22-0027-ET-…-deshorn-dox-style-scope-ask.md`) | Wants it "like docs" (Arvin: "just like with Doc, uh Doc was a broker dealer"); owner information, email, phone number and points of contact; Texas, Florida, New York and New Jersey ("cuz all this stuff be supposed to be public information"); "send me the the link so I can take a look at it". Arvin said he would push it to staging once approved. |
| **P5** | Arvin, 2026-12-22 (relayed by the Liquor License command center) | "Yes, re-plan in phases", answering the three-phase recommendation (section 5) |
| **P6** | Deshorn King, WhatsApp to Arvin, 2026-12-22 11:10 Manila (2026-12-21 22:10 ET); read read-only by the Liquor License command center in WhatsApp Web; requirements only, not an approval | Wants updates on "New York, New Jersey Miami" ("Miami" very likely means Florida: an inference). "I need to be able to find names, email address, phone numbers, etc based on the contact" (repeats P4; Phase C). New: "I want to be able to click on the lead and expand The view figure out who they are, what they do" (a lead detail view: Phase A public fields, Phase C enrichment) |

"Doc" being DOX (the broker-dealer lead-gen app, `../fis-lead-gen`, rebuild `../dox-rebuild`) is an **inference** from the transcript wording and the DOX README ("a paid-API email/contact enrichment pipeline (Apollo/Hunter)"). Deshorn has not confirmed it.

### What P4 adds beyond the approved v1
| Deshorn's ask (P4) | Approved v1 (project CLAUDE.md, 2026-12-21) | Where this plan puts it |
|---|---|---|
| A link he can open | No deploy path yet | **Phase A**: staging |
| Owner names | Yes, from TABC (HIGH, personal data) | Phase A |
| Texas | Texas (Harris, Montgomery, statewide) | Phase A |
| Florida, New York, New Jersey | Out of scope | **Phase B**, after research |
| Emails, phones, points of contact | Out of scope (people-data enrichment; paid phone source) | **Phase C**, its own HIGH plan, after Arvin's yes |

### Official data source for Texas: TABC on the Texas Open Data Portal (checked 2026-12-21)
Each query was a small SODA aggregate or a 3-5 row sample, with no bulk download.

| Dataset | ID | What it holds | Refresh |
|---|---|---|---|
| **TABC License Information** | `7hf9-qc9f` | One row per primary license, 129,508 rows, 53 fields: `license_type`, `license_id`, `primary_status`, `license_status`, **`original_issue_date`**, `current_issued_date`, `expiration_date`, `tier`, `subordinates` and flags (`fb`, `lp`, `sd`…), `trade_name`, `owner`, `address`, `city`, `zip`, `county`, the `mail_*` fields, `phone` (always empty), `application_id`, `application_submission_date` | Daily (rows updated 2026-12-20) |
| **Pending Original New Primary and Subordinate License Applications** | `mxm5-tdpj` | About 806 new applications in "Received" / "In Review" | Daily (updated 2026-12-20) |

Sources: https://data.texas.gov/api/views/7hf9-qc9f.json, https://data.texas.gov/api/views/mxm5-tdpj.json, endpoint `https://data.texas.gov/resource/<id>.json`.

What the data supports:
- **"New in the last 30 days"** comes from `original_issue_date` (renewals move `current_issued_date` instead). Since 2026-11-21: **518** new statewide, **69** in Harris, **9** in Montgomery; 1,553 rows had only a renewal. Not checked: whether a change of owner gets a new `original_issue_date`.
- **County, city and ZIP are filterable.** `county` holds plain names. ZIP is 5 or 9 digits.
- **No public phone or email.** `count(phone)` is 0 of 129,508; no email field. Public contact data is the trade name, owner, premises address and mailing address.
- **API access:** SODA is the only official bulk access found. Without an app token, requests share a throttled pool; with `X-App-Token` they are not throttled unless abusive ([Socrata app tokens](https://dev.socrata.com/docs/app-tokens.html), no date). The data.texas.gov registration is done; the token is not yet stored (Arvin's step).
- **The TABC Public Inquiry tool** is not used (TABC site policies; the open-data API covers the same records).

### TABC license types mapped to Deshorn's categories
Source: [TABC license and permit descriptions](https://www.tabc.texas.gov/licensing/license_and_permit_description.asp) (no date).

| Category | Codes | Notes |
|---|---|---|
| **Distributor / wholesaler** (priority) | BB, BC (beer); W (spirits and wine); X (wine) | `tier` = "Distribution". Subordinates LP, SD |
| **Bar / on-premise** | MB, BG, BE, N / NB, NE | |
| **Restaurant** | MB or BG **with** the FB certificate | No separate restaurant type |
| **Liquor / package store** | P, Q, BQ, BF | |
| Manufacturer / other | BW, G, D, DS, BN, S, NT, CD, J/JD, AW, C, PR, ET | "Other"; filterable, not the default view |

### Outreach rules to flag (general information, not legal advice; counsel to confirm)
- **Texas Public Information Act:** an agency "may not inquire into the purpose" of a request (Gov't Code §552.222(b)). No limit on commercial use found; about the last 15K characters of the chapter **not checked**.
- **TCPA, 47 CFR 64.1200** (LII mirror; official eCFR **not checked**): autodialed or prerecorded calls and texts to cell phones need prior express consent, with no B2B exception; telemarketing of that kind needs written consent; national DNC; calls 8am–9pm; internal DNC list honored within 10 business days.
- **Texas no-call (Bus. & Com. Code ch. 304):** calls to a business are exempt unless it asked not to be called (§304.004(3)).
- **Texas telemarketing registration (ch. 302):** certificate required (§302.101), with an exemption for selling to a business that resells (§302.056); counsel to confirm.
- **CAN-SPAM:** "no exception for business-to-business email" ([FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business), Jan 2024).
- These matter most in Phase C (emails and phones), where the app would hold the contact points the rules govern.

### House context (checked 2026-12-22)
- `feat/c0-contract` at 2334298, 13 commits ahead of `origin` (at 7dad67c), not pushed. Draft PR #1 is open at 7dad67c. C0 holds Next 16 + Better Auth with required TOTP, Prisma 7 + Postgres 16 with the append-only `AuditLog`, the design system, shell, CI, Dockerfile and tests. Local checks were green on 2026-12-21; CI has never run (the push needs the GitHub `workflow` scope).
- The C0-trim plan (`docs/plans/C0-contract.md`, revised) is approved and on hold "until Deshorn has seen the UI mockups and Arvin says go". Deshorn's P4 words read as his feedback (command center note, 2026-12-22 00:27 ET); Arvin's go is question 1.
- Deploy precedent: `../alchemydev-crm` builds images on GitHub runners, pushes to GHCR, and deploys and runs scheduled jobs on a `[self-hosted, vps]` runner (`.github/workflows/deploy.yml:12-18,59-71`; `automations.yml:6,16`), behind nginx with Let's Encrypt (`DEPLOYMENT.md:79-104`). Details in `docs/plans/D1-staging-deploy.md`.
- This repo has no guards installed (`.claude/` holds only `worktrees/`; checked 2026-12-22). Server writes in D1 need the standard production guard first (question 5).

## 3. Assumptions (each to be confirmed)
| # | Assumption | How to confirm |
|---|---|---|
| A1 | "New approval" = `original_issue_date` in the window; renewals excluded; pending applications on their own page | Approved 2026-12-21 |
| A2 | Users are Deshorn and his sales team, a handful of people, invite-only with required 2FA | Approved 2026-12-21 |
| A3 | Deshorn's P4 words count as his mockup feedback: he wants a working link, not another mockup round | Question 1 |
| A4 | Staging may hold the real public TABC data and Deshorn's real account, handled like production (2FA, audit log, no data in logs or reports) | Question 3 |
| A5 | "Like DOX" means DOX's contact-enrichment pattern (Apollo/Hunter), not DOX's code or UI | Phase C research; Deshorn not asked yet (Arvin, 2026-12-21: phones decided without asking him now) |
| A6 | Florida, New York and New Jersey publish usable licensee data | Phase B research session (the command center started it) |

## 4. Options for the phasing

| | Option | Trade-offs |
|---|---|---|
| **A (recommended, approved as P5)** | **Phases: A Texas on staging; B more states after research; C contacts as its own HIGH plan** | Deshorn gets a real link soonest, from data we already verified. Paid and personal-data work waits for its own yes. Each state is added as data behind the same portal. |
| B | Build all four states and enrichment before any link | Matches the full ask at once, but the link waits on research, a paid vendor, legal review and four data adapters. |
| C | Send another mockup round first | No working data; Deshorn asked for a link (P4). |

**Schema for later states.** The C0 trim stays as approved (TABC-shaped `License`, `PendingApplication`, `ImportRun`). Phase B adds a source or state column with an additive migration once the research shows each state's fields. Adding it now would guess at sources not yet researched.

## 5. Phases

### Phase A · Texas on staging (the link for Deshorn)
- **Tier:** HIGH overall: auth and roles, owner names (personal data, project data rule) and a server deploy. Each slice keeps its own tier below.
- **Scope:** TABC public data only; Harris and Montgomery first, statewide too; distributors first; filters by county, window, category, ZIP, city and name; the pending-applications page; trade name, owner, premises and mailing addresses, and a TABC link; "Source: TABC, as of <date>" on every row. **No phones, no emails, no export, no production.**
- **Done means:** the staging URL works over HTTPS with a fresh daily import; Arvin and Deshorn each have an account with 2FA; Arvin sends Deshorn the link himself (any send is Arvin's).

| Slice | Tier | Proposed who (the command center assigns) | Owns | Done means |
|---|---|---|---|---|
| **C0 trim** | HIGH | Lead, inline, worktree `c0-trim` | As in `docs/plans/C0-contract.md` § 10 | Trim commit; push after the `workflow` scope; CI green; one HIGH review GO; squash-merge |
| **T1 Accounts** | HIGH | Task session | `src/app/(app)/admin/**`, `src/server/users/**`, `prisma/seed/first-admin.ts`, `e2e/admin.spec.ts` | Admin invites by **single-use link** (no email send; nobody types another person's password), sets the role, deactivates, resets 2FA; the first admin is made the same way (question 6); tests per role |
| **T2 TABC import** | HIGH (owner names) | Task session | `src/server/import/**`, `scripts/import-tabc.ts`, `src/lib/categories.ts`, `prisma/seed/licenses.ts` | Paged SODA pull of both datasets with native `fetch`; optional `X-App-Token`; idempotent upsert; `ImportRun` row; category mapping per § 2; fails loud and writes nothing partial; unit tests on made-up fixtures, including new-vs-renewal |
| **T3 Search portal** | HIGH (shows owner names) | Task session | `src/app/(app)/page.tsx`, `src/app/(app)/search/**`, `src/app/(app)/pending/**`, `src/components/leads/**`, `src/server/leads/**`, `e2e/leads.spec.ts`, `e2e/fixtures/leads.ts` | Default view, filters, **lead detail view** (below), as-of label; e2e at 1280 and 390 px on made-up rows that T3 seeds in its own fixture file |

**Lead detail view** (Deshorn, P6: "click on the lead and expand The view figure out who they are, what they do"). One view per licence (and per pending application), opened from any list row, built by T3 so later phases add sections to it without changing its route:

| Section | Fields | Phase |
|---|---|---|
| Who (public record) | Trade name (DBA); owner or legal name | A (Texas); B (NY legal name and DBA; FL owner name and DBA) |
| What they hold | Licence type code and its plain label, category, tier, subordinate permits, food-and-beverage flag | A; B per state's codes |
| When | Original issue date ("new" badge if in the window), current issue, expiration, status and status-change date; for pending: submission date and application status | A; B |
| Where | Premises address with county; mailing address; a map link built from the address (no map API) | A; B (NY has no mailing address) |
| Source | "Source: TABC, as of <date>", a link to the TABC record (or the TABC public inquiry home if no deep link is verified) | A; B per state |
| Contacts: who to call or email, their role | Business main phone, email where found, named contact and role, with each value's source and date | **C only** (own HIGH plan; on demand per lead, audit-logged, capped; business lines first) |
| What they do (business profile) | Business description, website, business type beyond the licence | **C only** |

In Phase A the two Phase C sections are not shown (no empty placeholders that suggest data is coming without a yes).
| **D1 Staging deploy** | HIGH | Plan: lead. Repo part: task session. Server part: per `docs/plans/D1-staging-deploy.md`, each server write on Arvin's yes | See the D1 plan | Staging live, daily import running, health check green |

**Fastest order** (nothing is cut from the checks):
1. **Now, in parallel:** Arvin's go on the C0 trim (question 1); this plan and the D1 plan approved (questions 2, 4); the guard set installed for this repo (question 5); the `workflow` scope (Arvin's browser approval; an agent starts it).
2. **Lead:** builds the C0 trim inline (about one sitting), pushes, CI, review, merge.
3. **After the C0 merge, four task sessions at once:** T1, T2, T3 and the D1 repo part. Their files don't overlap (table above and D1 § 10). T3 works on made-up rows and does not wait for T2.
4. **Merges one at a time** (HIGH: green CI plus review GO each).
5. **D1 server part** (can run while 3 and 4 finish): read-only VPS check, then the approved server writes, then the first deploy, import and health check.
6. **First admin, then Deshorn's invite link;** Arvin sends him the staging link.

### Phase A2 · after Deshorn has looked at staging (each needs a later yes)
- Changes from Deshorn's review (planned when they come in).
- **T4 Export** (CSV of the current filter, each export audit-logged, outreach-rules notice). **Tier raised to HIGH**, per the project data rule "exports (each one audit-logged)" (section 8).
- **D2 Production deploy**, its own plan file, on Arvin's yes.

### Phase B · New York, then Florida, then New Jersey (research in; order approved)
- **Research:** `chat-summaries/liquor-license-approval/2026-12-22-0046-ET-liquor-license-approval-research-state-data-contacts.md` (read-only, 2026-12-22). **Order approved** (Arvin, "Yes to all 16", item 12): NY, then FL, then NJ.
- **Tier:** each state is its own slice and plan file. HIGH while it stores owner or legal names (project data rule).
- **B1 New York.** data.ny.gov SODA, the same pattern as Texas:
  - `9s3h-dpkz` Current Liquor Authority Active Licenses (metadata checked by the command center: rows updated 2026-12-22 01:35Z; fields include `originalissuedate`, `legalname`, `dba`, `actualaddressofpremises`, `city`, `zipcode`, `premisescounty`, `type`, `class`; no phone or email);
  - `f8i8-k2gm` Current Pending Licenses (metadata per the research report; not checked by the lead).
  - Gaps: no mailing address; the owner is the legal name (often an LLC). Terms: OPEN-NY Terms of Use, any lawful use; whether its bot clause binds SODA API use is not checked.
  - Shape: the T2 importer made generic over a per-state field map; an additive migration adds the state (and source) to `License`, `PendingApplication` and `ImportRun`; a state filter in the portal; NY's own category mapping.
- **B2 Florida.** Source check done read-only in Arvin's Chrome (`chat-summaries/liquor-license-approval/2026-12-22-0104-ET-liquor-license-approval-florida-dbpr-check.md`; no challenge appeared):
  - DBPR ABT Public Records page: free CSV extracts ("ASCII text, quote/comma delimited"): all licensees, Distributors/Importers/Exporters/Manufacturers (profession 4005), Retail Alcoholic Beverage (4006), a Daily Activity file, and others. Files dated 12/21/2026 on the day checked.
  - Published layout (26 columns): owner/primary name, DBA, series/rank and class modifier, mailing and location address with ZIP and county **code**, licence number, primary and secondary status codes, **Original Issue Date**, effective and expiration dates. **No phone or email.**
  - "New in 30 days": yes, by Original Issue Date (current-status codes only).
  - Terms: none beyond the ch. 119 public-records disclaimer; no reuse limit stated.
  - Cadence: DBPR's pages disagree ("updated every morning" vs "refreshed weekly"); the importer records each file's own updated date as "as of".
  - **Not checked:** CSV contents (column order, whether applicants appear, giving a Pending page); Daily Activity columns; `license_types.pdf` (series/class → category); the county-code list; whether a transfer keeps the Original Issue Date.
  - **Main build risk, not checked:** whether a server-side fetch of `/sto/file_download/extracts/*.csv` passes Cloudflare (earlier automated reads were challenged). **First task of the B2 slice:** one read-only fetch check from the build environment and from the VPS. If challenged, stop: Arvin decides another way to get the files. Never bypass the check.
  - Shape: daily HTTP download of the 4005 and 4006 extracts into the generic per-state importer (no SODA); map county codes to names; map series/class to categories from `license_types.pdf`.
- **B3 New Jersey,** labelled "monthly". Only `.xlsx` listings on the Licensing Reports page and a lookup tool; retail licences are issued by municipalities. "New in 30 days" only by comparing snapshots, unless the listing carries an issue date (not checked).
- No scraping where a state's terms forbid it, and no getting past bot checks.

### Phase C · Emails, phones and points of contact (placeholder)
- **Tier: HIGH** (personal data of business owners, often individuals; paid vendor; outreach law: TCPA, CAN-SPAM, Texas ch. 302/304).
- **Status: placeholder; its own HIGH plan file still needs writing and Arvin's yes.** Nothing is bought or built until then. The research report (Q2, Q3) holds the sources, cost and legal notes.
- **Settled so far** (Arvin, "Yes to all 16", items 14–16):
  - **No reuse of DOX's Apollo key** (Apollo's standard terms: "internal business use only"). The plan compares the client's own provider accounts, an Apollo Custom plan or written OK, and a business-data licence that allows display (e.g. Data Axle).
  - **Business main lines first;** owner cell phones only after the client confirms in writing that it handles DNC scrubbing and consent.
  - **On demand, per lead, audit-logged, with a monthly cap Arvin sets;** never bulk enrichment.
- **Where it shows:** the "Contacts" and "What they do" sections of the lead detail view (Phase A table above), filled on demand per lead. Deshorn asked again on 2026-12-22 (P6). Whether the lead writes this plan now is Arvin's call (asked by the command center).
- Florida note (research, not checked): DBPR's site says email addresses sent to DBPR are public records; whether ABT holds licensee emails a ch. 119 request would release is not checked. Not in the published extracts.
- DOX's enrichment code is a pattern to learn from (Apollo match, Hunter and Snov by domain, caches and cooldowns), not an account to share. A paid API is a new vendor and a dependency ask; keys are secrets Arvin creates.

### Out of scope until a later yes
- Contacting anyone from the app (calls, texts, emails).
- Emails, phones and points of contact (Phase C).
- States other than Texas (Phase B).
- Exports (Phase A2) and production (Phase A2).
- Scraping the TABC Public Inquiry tool or any site whose terms forbid it.
- People-data enrichment beyond an approved Phase C plan; writing to TABC or data.texas.gov; payments.

## 6. Verification
- Import: a unit test per mapping rule and for new-vs-renewal (it must fail on a mapping that counts renewals); a re-run on the same fixtures writes nothing new.
- Portal: e2e for the default view, each filter and ZIP/city search, on made-up rows; a visual check at 1280 and 390 px.
- Auth: the existing failing-first tests stay; T1 adds per-role tests.
- Staging: the D1 checks (HTTPS, health, database not published, import count equal to a SODA `count(*)` for the same filter, read-only).

## 7. Risks and rollback
- **Deshorn expects phones and emails in the first link.** Phase A shows what TABC publishes. Arvin's message with the link can say contacts come in a later phase (his words, his send).
- **Personal data on staging:** owner names are public records but may be individuals. Staging gets production-grade handling: invite-only, 2FA, audit log, nothing in logs, PRs or reports.
- **Shared VPS load:** the box hosts many stacks and was at 82% disk on 2026-08-11 (`../alchemydev-crm/VPS-DISK-HANDOFF.md:11`; today's figure not checked). Nothing builds on the box; D1 checks headroom first.
- **Source changes:** the import fails loud and keeps the last good data; the portal shows the last good "as of" date.
- **Rollback:** the import only writes this app's tables (re-run from the source). Staging rolls back to the previous image tag (D1 § 9). Code rolls back by reverting the squash commit through a PR.

## 8. Changes to earlier decisions
- **Slice order:** T3 joins wave 1 with T1 and T2 (it used to wait for wave 2), because the link needs the portal. T4 moves to Phase A2.
- **Tiers:** T2, T3 and T4 go from NORMAL to **HIGH**, because they store, show or export owner names, which the project CLAUDE.md lists as HIGH. Each gets a plan file, a failing-first test and the one review.
- **D1** is split: staging now (`docs/plans/D1-staging-deploy.md`), production later (D2).
- **Import scheduling:** a scheduled GitHub workflow on the self-hosted VPS runner (CRM precedent), instead of a systemd timer (D1 § 4).
- **Socrata token:** no longer blocks the first deploy. The daily import runs without it at first (one run a day); the token is added when Arvin has stored it.
- **Project CLAUDE.md:** the scope and out-of-scope lines change (staged separately; question 7).

## 9. Questions for Arvin (numbered, recommendation first)
**All approved 2026-12-22 as recommended** (Arvin, "Yes to all 16"; `docs/decisions.md`). Kept below as asked.
1. **Go on the C0 trim build now?** Deshorn's Dec 21 words read as his feedback, and he wants a link. Recommend **yes**: the lead builds it inline today.
2. **Approve this phased plan** (Phase A as in section 5, with T3 in wave 1, T2/T3/T4 raised to HIGH, T4 and production moved to A2; Phases B and C as placeholders)? Recommend **yes**.
3. **Staging holds the real public TABC data and Deshorn's real account**, handled like production? Recommend **yes**: it's the only way he sees real leads, and the records are public.
4. **Approve the D1 staging plan** (`docs/plans/D1-staging-deploy.md`), including its hostname question? Recommend **yes**.
5. **Install the standard guard set** (production, secrets, git, guard-edit) for this repo before any D1 server write? Recommend **yes**: a subagent stages it, and your Touch ID approves it.
6. **First admin and invites by single-use link** (T1 changes `db:first-admin` so no one types a password for someone else; the agent puts your link on your Mac's clipboard, never printed)? Recommend **yes**.
7. **Apply the staged project CLAUDE.md change** (scope and out-of-scope lines for the phases)? Recommend **yes**, on your look at the diff.
8. **Phase C (emails and phones):** keep it parked until the Phase B research report is in? Recommend **yes**: that report gives the cost and legal notes Phase C needs.

## 10. Not checked
- The Socrata/Tyler terms of service text, and any data.texas.gov data-use page.
- The official eCFR text of 47 CFR 64.1200, and FCC guidance on business wireless numbers.
- Whether a change of ownership gives a new `original_issue_date`.
- The VPS's current disk, RAM, ports, nginx vhosts and runners (D1 step 0).
- That "Doc" is DOX (inference) and what Deshorn means by "points of contact".
- Florida, New York and New Jersey data (Phase B research).
