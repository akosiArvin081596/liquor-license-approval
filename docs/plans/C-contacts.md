# Phase C · contacts and the "who they are, what they do" view · plan file (HIGH)

- Status: **approved 2026-12-22** (Arvin, "Yes to all phase C": § 9 Q1–Q5, as recommended; `docs/decisions.md`). C-R is running in its own read-only session; C1 is assigned after C0 merges. Written on 2026-12-22 by the Liquor License lead, on Arvin's "Yes" to "Lead writes the Phase C plan now? Recommendation: yes, plan only." (`docs/decisions.md`).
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
  - This is free, official "who they are / what they do" context that joins to TABC by permit number. Its licence ("Public Domain") was shown for `9cir-efmm`; for `naix-2893` it is not checked.
- **Texas Comptroller account status search** (https://comptroller.texas.gov/taxes/franchise/account-status/search, no date shown) says "API access to this data is available". The page names no officer or director search, so an official officer list is **not checked** and not assumed.

### Volume (it sets the cost)
- Texas: **518** new licences statewide in 30 days (69 Harris, 9 Montgomery). Source: `docs/PLAN.md` § 2, SODA aggregate, 2026-12-21.
- New York: **2,440** licences with `originalissuedate` on or after 2026-11-22. This is a SODA count on 2026-12-22 across all types, not yet filtered to the types Deshorn wants.
- Florida and New Jersey: not checked (Phase B).
- On demand means cost follows **the leads Deshorn opens and asks to reveal**, not the licence count. That rate is unknown until he uses it.

### Providers: terms and prices (official pages, dated)
| Provider | Returns | Terms that matter | Price | Source and date |
|---|---|---|---|---|
| **Apollo** | Person email; mobile phone (reveal); company data | Licence "solely for your internal business purposes" (§2(a)). No reselling, distributing or disclosing to "any third party" (§3(d)(2)). No providing API access to third parties (§3(g)(2)(a)). Business contact info is not to be distributed without written authorization (§3(e)) | People enrichment 1–9 credits per person, charged only when data is found; **+8 credits if a mobile phone is returned**; phone waterfall "typically 8–25 credits". The price per credit is not public. Whether API access needs a Custom plan: the API pricing page doesn't say; the pricing page did (00:46 research report) | [Terms](https://www.apollo.io/terms), last updated 2026-08-10 · [API pricing](https://docs.apollo.io/docs/api-pricing), updated 2026-11-17 |
| **Hunter** | Email by domain or by name + domain; verification | No clause on showing data to third parties (**not stated**). No building "a similar or competitive service". The user is an "independent Controller" of personal data | Free 50 credits; Starter $49/mo (2,000 credits); Growth $149/mo (10,000); 1 credit per email found, none when nothing is found | [Terms](https://hunter.io/terms-of-service), last updated 2024-05-23 · [pricing](https://hunter.io/pricing), checked 2026-12-22 (research report) |
| **Data Axle** | Business listing with business phone; owner and executive add-ons | **Not checked**: official pages returned 403 twice (2026-12-22) | **Not checked** (search summaries put it at about $50–$75 per 1,000 records) | data-axle.com, blocked |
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
| **C-R · research** (read-only session) | LOW | Vendor terms and prices in writing: Data Axle licence and quote; whether Apollo allows a client's key in a contractor's app; Hunter display terms; NY volume by type; FL and NJ volume after Phase B. **Any request to a vendor is a send: Arvin's** | A dated report with sources; every price "checked" or "not checked" |
| **C1 · official business facts** | NORMAL | Import the Comptroller's `9cir-efmm` (entity type, SOS file number, charter date, NAICS) and `naix-2893` (latest monthly receipts as a size signal) and join them to TABC by taxpayer number or permit number. Show them in the lead detail view with source and "as of". Texas only | The detail view shows entity facts for matched leads, and unmatched ones say "no public record found". Tests use made-up rows only |
| **C2 · on-demand business contact** | HIGH | A "Find contact" button on the detail view: a business phone, then a business email (Hunter, where the business has a domain), on the provider picked in § 4. Server-side only. Each reveal writes an audit-log row (who, lead, provider, fields returned, units spent). A **monthly cap** is enforced in the database before any call. Behind a flag, off by default | With the flag on in staging: a reveal works, the cap blocks at the limit, and the audit row exists. A test fails on the old code (no route) and passes. One review GO |
| **C3 · named owner contacts and cell phones** | HIGH | Person-level match (name + company) for a point of contact; mobile phones only for leads in states the client has cleared. **Gated: written confirmation from the client on DNC scrubbing and consent first** | As C2, plus a per-state switch and the gate recorded in `docs/decisions.md` |

New Phase C screens follow the Phase B order: Texas first, then New York.

### Data and privacy rules for C2 and C3
- Revealed contacts are stored per lead, with source, date and the user who asked. They are cached for 90 days (as DOX does), then must be re-revealed.
- Owner cells and personal emails are marked "personal" and shown only to admin and staff. They are never put in exports unless Arvin approves.
- A delete-on-request path (admin removes a person's contact data and logs it).
- No contact data in logs, PRs, test fixtures or reports.
- Provider keys are server secrets and are never sent to the browser.
- **Spend is counted on the server.** The browser only shows the remaining cap.

## 6. Cost (estimates; Arvin sets the cap)
| Item | Unit cost | At 100 reveals a month | At 500 reveals a month |
|---|---|---|---|
| Hunter email (Starter $49/mo, 2,000 credits) | 1 credit per email found | Within Starter: **$49/mo** | Within Starter: **$49/mo** |
| Apollo person + mobile | 1 + 8 credits; credit price not public | Not checked | Not checked |
| Data Axle business phone | About $0.05–$0.08 per record (search summaries only; **not checked**) | About $5–$8 (not checked) | About $25–$40 (not checked) |
| Comptroller data (C1) | Free (public domain) | $0 | $0 |

**Recommended starting cap: $50 a month across all providers**, enforced in the app. It is raised only on Arvin's word.

## 7. Verification
- **C1:** unit tests on the join (made-up rows); a browser check of the detail view at two widths.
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

## 10. Not checked
- Data Axle terms and pricing (403).
- Whether Apollo API needs a Custom plan today, its credit price, and whether a client's key may run in a contractor's app.
- Hunter's separate API or data terms, if any.
- The licence on `naix-2893`; an official Texas officer or director search.
- NY volume by licence type; FL and NJ volume.
- The client's resale status and its DNC practice.
