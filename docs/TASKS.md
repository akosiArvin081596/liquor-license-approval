# Liquor License Approval · task list

The lead keeps this list. Follow-ups and review Lows go here as neutral pointers.

## Open
- [ ] **QR code for TOTP enrollment.** Enrollment shows the setup key and an `otpauth://` link only. A QR code needs a package ask (with T1).
- [ ] **Docker image build** is not checked locally; D1 builds it on GitHub runners and checks it first.
- [ ] **Project CLAUDE.md "Commands" section** still says the commands live on `feat/c0-contract`. C0 merged 2026-12-22 (`9e26716`); update it through the command center.
- [ ] **Trusted client IP for the sign-in rate limit** (D1). Better Auth keys its limit on `X-Forwarded-For` and by default trusts a single value from any client; behind a proxy that appends, it falls back to one shared bucket. D1 sets `advanced.ipAddress.trustedProxies` to the reverse proxy and has the proxy overwrite the header.
- [ ] **Socrata app token** (Arvin's step: store it in 1Password). The first import runs without it (decision 2026-12-22); add it to the staging import once stored.
- [ ] **Phase C build** (`docs/plans/C-contacts.md`, approved 2026-12-22): C1a is held until wave 1 merges and is assigned right after T3 merges (Arvin, "Yes to all three"). It needs a schema amendment from the lead and a section in T3's detail view. C1b also waits for the Comptroller key. C2 waits for the client's Hunter account and the Data Axle quote. C3 waits for the client's written DNC and consent confirmation.
- [ ] **Comptroller developer account** (Arvin's step, when C1b starts): create the free profile at `data-secure.comptroller.texas.gov` and store the API key.
- [ ] **Ask Deshorn:** count NY grocery and drug stores as leads, or not (1,130 or 1,510 a month; `docs/plans/C-contacts.md` § 2).
- [ ] **CI action upgrades and Dependabot** (D1 follow-up, Arvin "Yes to all 21", item 20): upgrade the SHA-pinned actions in `ci.yml` and `publish-staging.yml` to their current major versions, and add a Dependabot `github-actions` config. Dependabot PRs need Arvin's go to merge.
- [ ] **Merge the licence-type label lists** (lead, after T2 and T3 both land; item 13): fold T3's own code-to-label list into T2's `src/lib/categories.ts`, or one shared module, with one test.
- [ ] **Shared e2e sign-in helper** (lead): `e2e/shell.spec.ts`, T3's `e2e/leads.spec.ts` and T1's specs each carry a copy. Move it to one helper after wave 1.
- [ ] **README and CLAUDE.md commands** (lead, after T2 merges): add `pnpm import:tabc` to the README command table, and stage it for the project CLAUDE.md.

### PR #1 review Lows (review: GO, 2026-12-22; `chat-summaries/liquor-license-approval/2026-12-22-0209-ET-liquor-license-approval-pr1-high-review.md`)
- [ ] **L1** `src/lib/auth.ts:22-44`: the admin endpoints (`/api/auth/admin/*`) write no `AuditLog` row. An `after` hook (T1) should write one row per successful write. D1 publishes nothing to staging before it lands.
- [ ] **L2** `src/lib/auth.ts:39`: a client can send `trustDevice: true` to `/two-factor/verify-totp` or `/two-factor/verify-backup-code` and skip TOTP for 30 days on that browser. Refuse it in the `before` hook (T1).
- [ ] **L3** `prisma/seed/first-admin.ts:15-22`: the user and its audit row are written outside one transaction, and a re-run doesn't repair a missing row (T1 rewrites the script).
- [ ] **L4** `prisma/migrations/20261221060000_audit_log_append_only/migration.sql`: the table's owner can disable the trigger, and the app uses that same login. In D1, run migrations as the owner and the app as a role with INSERT and SELECT only on `"AuditLog"`.
- [ ] **L5** `prisma/schema.prisma:234`: the comment names the first migration; the trigger is in the second.
- [ ] **L6** No staff-role e2e test (404 at `/admin/users`, no Users link). Goes with T1's per-role tests.
- [ ] **L7** `.github/workflows/ci.yml:40-42,67`: the actions are pinned by tag. Pin them to full commit SHAs (D1 repo part, § 13 H8).
- [ ] **L8** `.github/workflows/ci.yml:47-50`: CI has no migration drift check. Add a `prisma migrate diff` step with a shadow database; the Prisma 7 flags are not checked.
- [ ] **T1 notes from the review:** a 2FA reset must also delete the user's `twoFactor` row; `/admin/stop-impersonating` is refused while impersonating a user who hasn't enrolled TOTP.
- [ ] **Guard set for this repo** (decisions 2026-12-22): held until guard-core p24 is settled (Arvin, "Do what is best"). It needs its own Touch ID helper. The command center briefs a fresh helper then (Read tool only, on the named reference files). Needed before the first D1 server write, not before C0 or wave 1.
- [ ] **Update Deshorn on WhatsApp** (Arvin's commitment, Dec 21 meeting; Deshorn asked again 2026-12-21 22:10 ET). The command center drafted the text; the send is Arvin's. Later updates: when the staging link is ready, and when the Phase C options and costs are ready.
- [ ] **Lead detail view** (Deshorn, WhatsApp 2026-12-21 22:10 ET: "click on the lead and expand"). Public fields in T3 (Phases A and B); contacts and "what they do" in Phase C (`docs/PLAN.md` § 5).
- [ ] **Make the GHCR packages public** (D1 § 13 H9, approved 2026-12-22) after the first publish.

## Closed
- [x] Branch protection on `main`: ruleset `protect-main` applied 2026-12-22 after the repo went public (D1 § 13 H7).
- [x] Repo move to `akosiArvin081596`: transfer accepted, `origin` repointed, C0 pushed, repo public (2026-12-22).
- [x] ~~Pin the MinIO image~~: moot. The C0 trim dropped MinIO and file storage (2026-12-22).
