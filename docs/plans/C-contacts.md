# Phase C · contacts and the "who they are, what they do" view · plan file (HIGH)

- Status: **approved 2026-12-22** (Arvin, "Yes to all phase C": § 9 Q1–Q5, as recommended; `docs/decisions.md`). C-R is done (2026-12-22). C0 merged on 2026-12-22, so the command center assigns C1 next. Updated the same day with the C-R results, the C1b officer lookup and `naix-2893` (Arvin, "Yes to both"), Apollo kept as an option only (Arvin, "Keep it as option"), and the Data Axle quote request (Arvin, "Done"). Written on 2026-12-22 by the Liquor License lead, on Arvin's "Yes" to "Lead writes the Phase C plan now? Recommendation: yes, plan only." (`docs/decisions.md`).
- Tier: **HIGH**. It covers personal data (owner names, emails and phones), outside paid systems, money (provider spend) and legal exposure (TCPA, DNC, CAN-SPAM).
- Settled before this plan (`docs/decisions.md`, 2026-12-22, Arvin "Yes to all 16", items 14–16):
  - no reuse of DOX's Apollo key;
  - business main lines first, and owner cells only after the client confirms DNC scrubbing and consent in writing;
  - enrichment on demand, per lead, audit-logged, with a monthly cap Arvin sets.
- Nothing in this plan is built until Arvin approves it. Each slice below still needs its own go.

---

## 1. Goal
When Deshorn opens a lead, he can see **who the business is and what it does**, and he can ask for **a way to reach it** (a business phone, then an email, then a named point of contact). Each lookup is on demand, logged, capped in cost, and comes from a source whose terms allow showing it to him.

Principal words:
- Deshorn, WhatsApp 2026-12-21 22:10 ET: "click on the lead and expand The view figure out who they are, what they do"; "I need to be able to find names, email address, phone numbers, etc based on the contact" (`docs/PLAN.md` § 2 P6).
- Deshorn, Dec 21 meeting: owner information, email, phone number and points of contact, "like docs" (P4).

The app still never contacts anyone.

## 2. Facts (with sources)

### What the public data already gives (no enrichment)
- **Texas TABC** (`7hf9-qc9f`): trade name, owner, premises and mailing address, licence type. `phone` is always empty, and there is no email (`docs/PLAN.md` § 2, checked 2026-12-21).
- **New York SLA** (`9s3h-dpkz`): legal name, DBA, premises address, type, class and description. There is no phone, email or mailing address. Field list checked 2026-12-22 from https://data.ny.gov/api/views/9s3h-dpkz.json.
- **Texas Comptroller, public domain, on data.texas.gov** (checked 2026-12-22):
  - `9cir-efmm` "Active Franchise Taxpayers": taxpayer name and address, organisational type, SOS file number, SOS charter and status dates, and NAICS. It has no officer, agent or phone fields. Rows were updated around 2026-12-19.
  - `naix-2893` "Mixed Beverage Gross Receipts": location name and address, `tabc_permit_number`, and monthly liquor, wine, beer and cover-charge receipts. Rows were updated around 2026-12-19.
  - This is free, official "who they are / what they do" context that joins to TABC by permit number. `9cir-efmm` is "Public Domain". `naix-2893` has **no licence stated** in its portal metadata (`license: null`, `provenance: official`). Arvin approved using it, labelled "Source: Texas Comptroller" (decision 2026-12-22). Its default view carries a saved filter (city = Houston), but the SODA endpoint is statewide (3,906,603 rows; C-R report).
- **Texas Comptroller franchise-tax API: an official officer lookup** ([Public API docs](https://api-doc.comptroller.texas.gov/public-data/), "CPA API Documentation" v1.0.0, no date shown; C-R report 2026-12-22).
  - `GET https://api.comptroller.texas.gov/public-data/v1/public/franchise-tax/{id}` returns the account by taxpayer number, with:
    - name, DBA and mailing address;
    - SOS status and file number;
    - `registeredAgentName` and the registered office address;
    - `officerInfo[]`: name, title, active year, address, source (e.g. "SOS").
  - It has no phone or email.
  - It needs an `x-api-key` from a free developer profile at `data-secure.comptroller.texas.gov`. **Arvin creates that account himself.**
  - Price and terms of use: not stated in the docs (**not checked**).
  - Approved for C1 (decision 2026-12-22, "Yes to both").
  - The Texas SOS search costs $1.00 a search and has no API. It is not used.

### Volume (it sets the cost)
- Texas: **518** new licences statewide in 30 days (69 Harris, 9 Montgomery). Source: `docs/PLAN.md` § 2, SODA aggregate, 2026-12-21.
- New York: **2,440** licences with `originalissuedate` from 2026-11-22 to 2026-12-21, across all types. By type (C-R report, SODA grouped by description, 2026-12-22):
  - **1,130** are Deshorn's core types: restaurants 685, bars, taverns and clubs 325, liquor and wine stores 85, wholesalers and importers 35.
  - **1,510** with grocery and drug stores (380) added.
  - The rest are temporary permits (501), additional bars at existing premises (216), other on-premises, manufacturers, and direct shippers.
  - **Open with Deshorn:** count grocery and drug stores, or not.
- Florida and New Jersey: not checked (Phase B).
- On demand means cost follows **the leads Deshorn opens and asks to reveal**, not the licence count. That rate is unknown until he uses it.

### Providers: terms and prices (official pages, dated)
| Provider | Returns | Terms that matter | Price | Source and date |
|---|---|---|---|---|
| **Apollo** (an option only; not in the first C2 build) | Person email; mobile phone (reveal); company data | §1(b): Authorized Users include "your employees or service providers". §2(a)(i): "solely for your internal business purposes". §3(d)(iii): no access "on behalf of any person or entity other than you". §3(e)(i): no distributing business contact info without Apollo's written OK. §3(g)(ii)(1): no providing API access to third parties. A client's own Custom-plan key in a "Private" integration built by its contractor is plausible, but **not confirmed** | **API access only on Custom plans** (pricing FAQ). People enrichment 1–9 credits, **+8 if a mobile is returned**. The price per credit is **not published** | [Terms](https://www.apollo.io/terms), last updated 2026-08-10 (first ~40k characters read verbatim) · [API pricing](https://docs.apollo.io/docs/api-pricing), updated 2026-11-17 · [pricing](https://www.apollo.io/pricing) · [create API key](https://docs.apollo.io/docs/create-api-key), updated 2026-11-06 |
| **Hunter** (C2 email, client's account) | Email by name + domain, or by domain; verification | No separate API or data terms. §4: API use "through a third-party product" must comply. §11: the user is an "independent Controller". The DPA says data is "for its own purpose and use". Nothing allows or forbids showing results to a client; under option A the client is the account holder. A **451 "claimed_email"** response must not be processed | Free $0 (50 credits); **Starter $49/mo, or $34/mo billed yearly** (2,000); Growth $149/mo or $104/mo yearly (10,000); Scale $299/mo or $209/mo (25,000). 1 credit per email found, none when not found; repeats count once per period; no rollover. **From 2027-01-12**, a filtered Domain Search costs 1 credit per email returned, so use Email Finder | [Terms](https://hunter.io/terms-of-service), last updated 2024-05-23 · [pricing](https://hunter.io/pricing), checked 2026-12-22 · [API docs](https://hunter.io/api-documentation) · [privacy](https://hunter.io/privacy-policy), last updated 2026-04-13 |
| **Data Axle** (C2 phones, once quoted; client's account) | Business listing with main phone; owner and executive add-ons | Its own "Licensed Data Agreement" (the EULA linked from Data Axle's AWS Marketplace listings, no date shown): "solely for Licensee's internal business purposes", "non-transferable, non-sublicenseable"; contractors are covered as Representatives. **Prohibited:** use in a service offered to third parties; "Caching or otherwise downloading or storing Data Axle Data"; resale; display on public or external sites. Users are responsible for TCPA, CAN-SPAM and DNC | **Not checked** (official site 403 on 11 URLs). Two secondary sources: $50 (standard) / $75 (enhanced) per 1,000 records at 3,001–100,000 a month. **Arvin has sent the quote request** asking for display and storage rights (decision 2026-12-22) | [AWS listing, Business Data](https://aws.amazon.com/marketplace/pp/prodview-shl7ccdi3nly4) and its EULA PDFs (read 2026-12-22) |
| **Google Places** | Business phone, website | Ruled out: no caching beyond `place_id`, and not for "a listings or directory service" | — | [Maps ToS](https://cloud.google.com/maps-platform/terms); Service Terms modified 2026-12-16 (research report) |

### DOX's own experience (read-only, `../fis-lead-gen`; research report Q2)
- Apollo match and phone reveal by webhook. Hunter and Snov for email when a domain is known.
- "Email is the weak channel". Apollo coverage of brand-new firms is partial.
- DOX has **no global spend cap**.
- Its runbook guesses $0.10–$0.50 per Apollo phone reveal, unconfirmed.

### Law (facts, not legal advice; research report Q3, 2026-12-22)
- **CAN-SPAM** covers B2B email in full.
- **TCPA** autodialer and prerecorded rules cover any cell phone, B2B included.
- **DNC** covers residential subscribers, and an owner's cell can count as one.
- **NY GBL § 399-z** covers NY-resident natural persons.
- **NJ** reportedly bans unsolicited sales calls to cell numbers (N.J.A.C. 13:45D-4.1, from an unofficial copy).
- **Texas ch. 302** requires telemarketer registration unless an exemption applies.
- Compliance stays with the client; the app shows these rules on the export and reveal pages.

## 3. Assumptions (each with how it gets confirmed)
1. **Deshorn's team is the only user**, and they use the contacts for their own sales. Confirm: Arvin asks Deshorn in the next update.
2. **Whether the client's product is sold for resale** decides several B2B exemptions (TX 302.056, FL 501.604(10)(b), NY 399-pp). Confirm: Arvin asks Deshorn. Not checked.
3. **New licensees often have no website or LinkedIn yet**, so person-level match rates will be low. Confirm: the C2 staging pilot measures the match rate on 25 real leads, with results reported as counts only.
4. **Apollo under the client's own account** fits "internal business purposes" if the client is the one using the data. Whether Apollo lets a contractor's app call the API with the client's key on the client's behalf is not checked. Confirm: in writing from Apollo, requested by the client or Arvin.

## 4. Options

| | A · The client's own provider accounts | B · A display licence held by AlchemyDev (Data Axle-type) | C · Apollo Custom plan or written OK for AlchemyDev |
|---|---|---|---|
| How | The client signs up (Hunter, Apollo or another provider) and its keys are stored server-side as secrets for this app only; every reveal runs on its account | AlchemyDev licenses business listings with the right to show them to its client | AlchemyDev's own Apollo contract, amended to allow showing data to the client |
| Terms fit | Best: the data is used for the account holder's own business | Good, if the licence says so (**not checked**: pages blocked) | Possible only with a written change; standard terms forbid it |
| Cost owner | The client pays the provider directly; AlchemyDev's cap still limits use | AlchemyDev pays and re-bills | AlchemyDev pays; the price is not public |
| Coverage for new bars and stores | Business phone: weak (Hunter has none; Apollo partial). Email: needs a domain | Business phone: likely best (built from local listings), but very new licensees may be missing | As A, with AlchemyDev's terms |
| Speed | As fast as the client signs up | Needs a quote and contract | Needs a sales call and contract |

**Recommendation: A for email and person contacts, plus a free official slice first (C1 below).** Get B's quote in parallel for business phones, and take C only if Apollo confirms in writing. Reasons:
- A is the only option whose standard terms fit today.
- The free Comptroller data answers "who they are, what they do" at no cost and with no terms risk.
- B's licence and price are unknown, so it can't be picked yet.

## 5. Slices (each its own go; the command center assigns who builds)
| Slice | Tier | What | Done when |
|---|---|---|---|
| **C-R · research** (read-only session) | LOW | **Done 2026-12-22** (`chat-summaries/liquor-license-approval/2026-12-22-0206-ET-liquor-license-approval-c-r-vendor-research.md`). Covered the vendor terms and prices, NY volume by type, and the Texas officer lookup | Done |
| **C1a · official business facts** | NORMAL | Import the Comptroller's `9cir-efmm` (entity type, SOS file number, charter date, NAICS; Public Domain) and `naix-2893` (latest monthly receipts as a size signal; licence not stated, labelled "Source: Texas Comptroller"). Join them to TABC by taxpayer number or permit number. Show them in the lead detail view with source and "as of". Texas only | The detail view shows entity facts for matched leads, and unmatched ones say "no public record found". Tests use made-up rows only |
| **C1b · officers and registered agent** | **HIGH** (officer names are personal data) | On demand, per lead: call the Comptroller franchise-tax API by taxpayer number and show the registered agent and the officers and directors (name, title, source, as of). The key is a server secret. **Arvin's step when C1b starts:** create the free developer profile at `data-secure.comptroller.texas.gov` and store the key. Each lookup is audit-logged. Behind a flag, off by default | A test fails on the old code and passes; the flag-off path is tested; the API is stubbed in CI; one review GO |
| **C2 · on-demand business contact** | HIGH | A "Find contact" button on the detail view: a business email from **Hunter** (Email Finder, name + domain; honour 451 "claimed_email"), then a business phone from **Data Axle** once quoted. Both run on the **client's own accounts** (option A). **Apollo is not in the first C2 build:** it stays an option only after Apollo confirms in writing that the client's own key may run in this app, and gives a price. Server-side only. Each reveal writes an audit-log row (who, lead, provider, fields returned, units spent). A **$50 monthly cap** is enforced on the server before any call. Behind a flag, off by default | With the flag on in staging: a reveal works, the cap blocks at the limit, and the audit row exists. A test fails on the old code (no route) and passes. One review GO |
| **C3 · named owner contacts and cell phones** | HIGH | Person-level match (name + company) for a point of contact; mobile phones only for leads in states the client has cleared. **Gated: written confirmation from the client on DNC scrubbing and consent first** | As C2, plus a per-state switch and the gate recorded in `docs/decisions.md` |

New Phase C screens follow the Phase B order: Texas first, then New York.

### Data and privacy rules for C2 and C3
- Revealed contacts are stored per lead, with source, date and the user who asked. They are cached for 90 days (as DOX does), then must be re-revealed.
- **Data Axle exception (C2 design note):** Data Axle's standard licence forbids "Caching or otherwise downloading or storing Data Axle Data". Unless the quote grants storage in writing, C2 shows Data Axle results **live, without storing them**. Only the audit row is kept (provider, fields returned, units; no values). This overrides the 90-day cache for Data Axle. Hunter results follow the 90-day rule.
- Owner cells and personal emails are marked "personal" and shown only to admin and staff. They are never put in exports unless Arvin approves.
- A delete-on-request path (admin removes a person's contact data and logs it).
- No contact data in logs, PRs, test fixtures or reports.
- Provider keys are server secrets and are never sent to the browser.
- **Spend is counted on the server.** The browser only shows the remaining cap.

## 6. Cost (estimates; Arvin sets the cap)
Source: the C-R report, 2026-12-22.

| Item | Unit cost | At 100 reveals a month | At 500 reveals a month | Status |
|---|---|---|---|---|
| Hunter email (client's Starter plan, 2,000 credits) | 1 credit per email found; none when not found | $49/mo ($34/mo billed yearly) | $49/mo ($34/mo billed yearly) | **Checked** 2026-12-22 |
| Apollo person + mobile (option only) | 1–9 credits + 8 for a mobile; API on Custom plans only; credit price not published | Quote needed | Quote needed | **Not checked** (no public price) |
| Data Axle business phone | About $0.05 (standard) to $0.075 (enhanced) per record; 3,001+ records/month tier | About $5–$7.50, if sold below 3,001/month | About $25–$37.50, same caveat | **Not checked** (two secondary sources; official site 403; quote requested) |
| Comptroller datasets (C1a: `9cir-efmm`, `naix-2893`) | Free | $0 | $0 | **Checked** (free SODA); `naix-2893` licence not stated |
| Comptroller franchise-tax API (C1b: officers, registered agent) | Free key; no price stated | $0 (not checked) | $0 (not checked) | Price and terms **not checked** |
| Texas SOS entity search (manual; not used) | $1.00 per search | $100 if used per lead | $500 | **Checked** |

**Cap: $50 a month across all providers** (approved 2026-12-22), enforced on the server. It is raised only on Arvin's word.

## 7. Verification
- **C1a:** unit tests on the join (made-up rows); a browser check of the detail view at two widths.
- **C1b:** a test that fails on the old code; the API is stubbed (made-up officers); a test of the flag-off path and of the audit row per lookup.
- **C2 and C3:** a test that fails on the old code; tests for the cap (blocks at the limit, resets monthly), the audit row and the flag-off path. The provider is stubbed in tests (no real calls in CI).
- **Staging pilot:** 25 reveals on real leads, with only counts (matched or not) in the report.
- **Before the flag goes on:** a read-only "what would change" report (expected spend at the cap, fields shown) for Arvin.

## 8. Risks and rollback
- **Terms breach** if the wrong account is used. Mitigation: option A, or a written licence. Rollback: flag off, delete stored contacts, revoke the keys.
- **Low match on brand-new businesses.** Mitigation: the pilot measures it before any spend beyond the cap.
- **Personal data of sole proprietors.** Mitigation: the "personal" marking, admin and staff only, delete on request, 90-day cache.
- **TCPA/DNC misuse by the client.** Mitigation: cells gated (C3), the rules shown on screen, and the client's written confirmation.
- **Cost creep.** Mitigation: the server-side monthly cap; DOX has none.
- **Rollback for every slice:** the flag off hides it at once. A down-migration drops the C tables. Provider keys are revoked in the provider's console (Arvin's step).

## 9. Open questions for Arvin
1. Approve this plan's shape: C-R research, then C1 (free official facts), then C2 (on-demand business contact, flag off), with C3 gated on the client's written DNC and consent confirmation? **Recommendation: yes.**
2. Whose provider accounts for C2? **Recommendation: option A, the client's own accounts.** Ask Deshorn in the next update whether his team will sign up, and get a Data Axle quote in parallel (the request to the vendor is your send).
3. Monthly cap? **Recommendation: $50 a month across all providers to start.**
4. Ask Deshorn in the next update: (a) is the product sold to bars and stores for resale? (b) will his team scrub DNC and keep consent records, in writing, before owner cells (C3)? **Recommendation: yes, both in one message; the send is yours.**
5. Can the command center assign C-R (read-only research) now? **Recommendation: yes.** It makes no vendor contact.

## 10. Not checked (updated from the C-R report, 2026-12-22)
- **Data Axle:**
  - its own website terms and prices (HTTP 403 on 11 URLs);
  - volume minimums below 3,001 a month;
  - which AWS EULA PDF belongs to which listing.
  - Its price and display or storage rights wait for the quote Arvin requested.
- **Apollo:**
  - the price per credit (not published);
  - the terms past the first ~40k characters;
  - whether a client's own key may run in this app (needs Apollo in writing).
- **Hunter:** which plans include the API; the rest of the API docs and the DPA.
- **Texas Comptroller:**
  - the API's terms and price;
  - the data.texas.gov portal-wide licence;
  - the SOS bulk-file record layout.
- **Volumes:** Florida and New Jersey (Phase B). Whether Deshorn wants NY grocery and drug stores counted (1,130 or 1,510 a month).
- **The client:** its resale status and its DNC practice.
