# Liquor License Approval · task list

The lead keeps this list. Follow-ups and review Lows go here as neutral pointers.

## Open
- [ ] **Branch protection on `main`.** GitHub returned 403 for branch protection on this repo's plan (2026-12-21). Until it is on, the only path into `main` is the lead's squash-merge of a green, reviewed PR. Needs Arvin's call: a plan that allows protection on private repos, or a ruleset, or accept the gap.
- [ ] **QR code for TOTP enrollment.** Enrollment shows the setup key and an `otpauth://` link only. A QR code needs a package ask (with T1).
- [ ] **Pin the MinIO image** in `docker-compose.yml` (now `latest`, opt-in profile `storage`). With T3.
- [ ] **Docker image build** is not checked locally; D1 builds it on GitHub runners and checks it first.
- [ ] **Project CLAUDE.md "Commands" section** still says "None yet". The commands are in `README.md`; the CLAUDE.md update goes through the command center on Arvin's yes.
- [ ] **Trusted client IP for the sign-in rate limit** (D1). Better Auth keys its limit on `X-Forwarded-For` and by default trusts a single value from any client; behind a proxy that appends, it falls back to one shared bucket. D1 sets `advanced.ipAddress.trustedProxies` to the reverse proxy and has the proxy overwrite the header.
