# Liquor License Approval · task list

The lead keeps this list. Follow-ups and review Lows go here as neutral pointers.

## Open
- [ ] **QR code for TOTP enrollment.** Enrollment shows the setup key and an `otpauth://` link only. A QR code needs a package ask (with T1).
- [ ] **Docker image build** is not checked locally; D1 builds it on GitHub runners and checks it first.
- [ ] **Project CLAUDE.md "Commands" section** still says the commands live on `feat/c0-contract`. Update it through the command center once C0 merges.
- [ ] **Trusted client IP for the sign-in rate limit** (D1). Better Auth keys its limit on `X-Forwarded-For` and by default trusts a single value from any client; behind a proxy that appends, it falls back to one shared bucket. D1 sets `advanced.ipAddress.trustedProxies` to the reverse proxy and has the proxy overwrite the header.
- [ ] **Socrata app token** (Arvin's step: store it in 1Password). The first import runs without it (decision 2026-12-22); add it to the staging import once stored.
- [ ] **Phone and contact source:** Phase C, its own HIGH plan, `docs/plans/C-contacts.md` (being written, decision 2026-12-22). Nothing is built before Arvin's yes on that plan.
- [ ] **Guard set for this repo** (decisions 2026-12-22): held until guard-core p24 is settled (Arvin, "Do what is best"). It needs its own Touch ID helper. The command center briefs a fresh helper then (Read tool only, on the named reference files). Needed before the first D1 server write, not before C0 or wave 1.
- [ ] **Update Deshorn on WhatsApp** (Arvin's commitment, Dec 21 meeting; Deshorn asked again 2026-12-21 22:10 ET). The command center drafted the text; the send is Arvin's. Later updates: when the staging link is ready, and when the Phase C options and costs are ready.
- [ ] **Lead detail view** (Deshorn, WhatsApp 2026-12-21 22:10 ET: "click on the lead and expand"). Public fields in T3 (Phases A and B); contacts and "what they do" in Phase C (`docs/PLAN.md` § 5).
- [ ] **Make the GHCR packages public** (D1 § 13 H9, approved 2026-12-22) after the first publish.

## Closed
- [x] Branch protection on `main`: ruleset `protect-main` applied 2026-12-22 after the repo went public (D1 § 13 H7).
- [x] Repo move to `akosiArvin081596`: transfer accepted, `origin` repointed, C0 pushed, repo public (2026-12-22).
- [x] ~~Pin the MinIO image~~: moot. The C0 trim dropped MinIO and file storage (2026-12-22).
