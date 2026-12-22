# Liquor License Approval · task list

The lead keeps this list. Follow-ups and review Lows go here as neutral pointers.

## Open
- [ ] **Branch protection on `main`.** GitHub returned 403 for branch protection on this repo's plan (2026-12-21). Until it is on, the only path into `main` is the lead's squash-merge of a green, reviewed PR. Needs Arvin's call: a plan that allows protection on private repos, or a ruleset, or accept the gap.
- [ ] **QR code for TOTP enrollment.** Enrollment shows the setup key and an `otpauth://` link only. A QR code needs a package ask (with T1).
- [ ] **Docker image build** is not checked locally; D1 builds it on GitHub runners and checks it first.
- [ ] **Project CLAUDE.md "Commands" section** still says the commands live on `feat/c0-contract`. Update it through the command center once C0 merges.
- [ ] **Trusted client IP for the sign-in rate limit** (D1). Better Auth keys its limit on `X-Forwarded-For` and by default trusts a single value from any client; behind a proxy that appends, it falls back to one shared bucket. D1 sets `advanced.ipAddress.trustedProxies` to the reverse proxy and has the proxy overwrite the header.
- [ ] **Socrata app token** (Arvin's step: store it in 1Password). The first import runs without it (decision 2026-12-22); add it to the staging import once stored.
- [ ] **Phone and contact source:** Phase C, its own HIGH plan (`docs/PLAN.md` § 5). Nothing before Arvin's yes.
- [ ] **Guard set for this repo** (decision 2026-12-22): on hold while the shared guard-core changes; it needs its own Touch ID helper. The command center brings the timing to Arvin and briefs a fresh helper (Read tool only, on the named reference files). Needed before the first D1 server write, not before C0 or wave 1.

## Closed
- [x] ~~Pin the MinIO image~~: moot. The C0 trim dropped MinIO and file storage (2026-12-22).
