# T1 · Accounts · plan file (HIGH)

- Status: **approved by Arvin on 2026-12-22: "Yes to all 21"**, answering the command center's list of 21 items. For T1 that list carried: the plan (PR #6, commit `9df7611`), Q1 yes, Q3 yes, Q4 yes to both, and **Q6 hashed** (the command center's recommendation, not this plan's). Q2 and Q5 stand as the lead answered them. The answers are recorded in § 8.
- Written: 2026-12-22 by the T1 writer session.
- Tier: **HIGH** (auth, roles, the audit log). Model Opus 5.5 · high.
- Base: `main` at `72496ea`, which contains the C0 squash-merge `9e26716` (checked with `git merge-base --is-ancestor`).
- Brief: the lead's wave 1 brief, "T1 · Accounts (HIGH)", revised 2026-12-22.

## 1. Goal
Admins manage accounts from `/admin/users`: list, invite by single-use link, change role, deactivate and reactivate, reset 2FA. The first admin is made by the same kind of link. Every admin write is audit-logged. This slice also closes review items L1, L2, L3 and L6 from PR #1.

Principal words: Arvin, "Yes to all 16" (2026-12-22), item 6: "First admin and invites by single-use link. Nobody types another person's password; Arvin's own link goes to his clipboard and is never printed" (`docs/decisions.md`).

## 2. Facts (checked)
### This repo
- `src/lib/auth.ts:22-37` is the `hooks` block. It has a `before` hook only:
  - it refuses `/two-factor/disable` (lines 28-30);
  - it refuses every `/admin/*` path for a session whose user has not enrolled TOTP (lines 31-36). That includes `/admin/stop-impersonating`, which is the review note.
  - There is no `after` hook (L1). Nothing refuses `trustDevice` (L2).
- `src/lib/auth.ts:16-21`: `emailAndPassword` has no `sendResetPassword`, and `minPasswordLength` is 12. T1 does not edit these lines.
- `prisma/seed/first-admin.ts` takes `FIRST_ADMIN_PASSWORD` (lines 9, 12-14). It calls `auth.api.createUser` (line 19), then writes the audit row in a separate statement (lines 20-22; L3). A re-run with any admin present does nothing (lines 15-17).
- `prisma/schema.prisma`: `Verification` (identifier, value, expiresAt), `TwoFactor` (cascade on user), and `AuditLog`, which is append-only. `AuditLog.actor` is `onDelete: Restrict`. **No schema change is needed.**
- `src/lib/audit.ts:15`: `writeAudit(tx, entry)` takes a transaction client.
- `src/lib/authz.ts:62-66` `requireRole`; `src/lib/page-guards.ts:31-37` `requirePageRole` (refusal → 404).
- `src/proxy.ts:18`: the cookie gate skips paths that start with `api/auth`, `sign-in` or `two-factor`. So a page under `/sign-in/...` is reachable without a session, and `src/proxy.ts` does not need to change.
- `src/app/(app)/admin/users/page.tsx` is the C0 stub (T1 owns it). The nav already shows "Users" to admins only (`src/components/shell/app-nav.tsx:15-20,29`). T1 does not edit the nav.
- Tests: Vitest runs `src/**/*.test.ts` against `DATABASE_URL`, one file at a time (`vitest.config.ts:13-15`). Playwright runs the standalone build on port 3210 (`playwright.config.ts`). The helpers in `src/lib/auth.twofactor.test.ts:18-56` and `e2e/shell.spec.ts:33-45` show the patterns T1 reuses: `auth.handler` requests, TOTP from `test/totp.ts`, and waiting out the sign-in rate limit.

### Better Auth 1.7.31 (the installed version; read in `node_modules/better-auth/dist`)
- **The reset-password token flow** (`api/routes/password.mjs`):
  - `/request-password-reset` stores `identifier: "reset-password:<token>"`, `value: <userId>` in `verification` (lines 75-79). It refuses unless `sendResetPassword` is configured (lines 51-57). That isn't configured here, so the public endpoint stays off.
  - `POST /reset-password {token, newPassword}` does not need `sendResetPassword` (lines 135-172). It checks the row's own `expiresAt` (line 162). It consumes the row with the race-safe `consumeVerificationValue`, which makes it single-use (line 168). If the user has no credential account it creates one, inside a transaction (`utils/password.mjs:31-45`).
  - So T1 can **create the same verification row itself** and let Better Auth's own `/reset-password` finish the job. This needs no config change, no schema change and no email.
- Identifiers are stored as plain text unless `verification.storeIdentifier` is set (`db/verification-token-storage.mjs:8-23`). It is not set here. Session tokens are stored as plain text too.
- `/admin/create-user`: `password` is optional. "If not provided, the user will be created without a credential account" (`plugins/admin/routes.mjs:112`). With no headers and no session it runs as the server (lines 154-155).
- `/admin/ban-user` sets `banned` and deletes the user's sessions (`routes.mjs:519-551`). The admin plugin refuses new sessions for a banned user with `BANNED_USER` (`plugins/admin/admin.mjs:33-50`).
- `/admin/stop-impersonating` needs the impersonated session (`routes.mjs:641-668`). That session's user is the target, who may not have TOTP. So the C0 `/admin/` check refuses it today.
- **Hooks:** after hooks run for HTTP requests and for `auth.api.*` calls alike. Each sees `ctx.context.returned`, which is the endpoint's result or its `APIError` (`api/dispatch.mjs:264-266`).
- `trustDevice` is accepted by `/two-factor/verify-totp`, `/two-factor/verify-backup-code` and `/two-factor/verify-otp` (`plugins/two-factor/*/index.d.mts`; `otp/index.mjs:22,30`). It is acted on in `verify-two-factor.mjs:43`.
- Admin plugin write endpoints (`routes.mjs`):
  - `set-role` (45), `create-user` (135), `update-user` (235), `unban-user` (460), `ban-user` (519);
  - `impersonate-user` (570), `stop-impersonating` (641);
  - `revoke-user-session` (680), `revoke-user-sessions` (724), `remove-user` (767), `set-user-password` (817).
- `auth.$context` exposes `generateId` (`auth/base.mjs:53`; `context/helpers.mjs:54`). T1 uses it, so ids match Better Auth's own.

### Not checked
- Whether the local `llapp` role and CI's `ci` role can `CREATE DATABASE`. The first-admin test needs a throwaway database (§ 6). This gets checked in step 1. If it fails, I fall back to a separate Postgres schema and report it.

## 3. Options and recommendation
| Decision | Options | Pick | Why |
|---|---|---|---|
| How the UI writes | (a) Server Actions write with Prisma inside `prisma.$transaction`, with `writeAudit` in the same transaction; (b) Server Actions call `auth.api.*` and rely on the `after` hook for audit | **(a)** | The brief requires the audit row in the same transaction. Better Auth runs its own transactions, so (b) can't share one. With (a), the UI path never triggers the `after` hook, so no write is audited twice. |
| Invite token | (a) Better Auth's `reset-password:<token>` verification row, finished by Better Auth's `/reset-password`; (b) a new invite table | **(a)** | This is the brief's "look first" flow. It needs no schema change and gives single-use consumption and expiry for free. |
| Where the token sits in the link | (a) the URL fragment: `<BETTER_AUTH_URL>/sign-in/set-password#token=…`; (b) the query string | **(a)** | A fragment is never sent to the server. So it stays out of nginx access logs, app logs and `Referer`. The page reads it, then strips it with `history.replaceState`. |
| Admin API writes (L1) | (a) an `after` hook audits each successful write; (b) refuse all `/admin/*` writes over HTTP | **(a)** | This is the brief. Limit: Better Auth has already committed the write when the hook runs. If the audit insert then fails, the hook throws, so the caller gets a 500 and the failure is visible, but the write stays. The UI path (a, above) has no such gap. |

## 4. What gets built
### 4.1 `hooks` block of `src/lib/auth.ts` (T1's region only)
- **Before hook, added cases:**
  - **L2:** on `/two-factor/verify-totp`, `/two-factor/verify-backup-code` and `/two-factor/verify-otp`, refuse with 403 when `body.trustDevice === true`. TOTP is then asked on every sign-in. The sign-in form never sends it (`src/app/(auth)/sign-in/sign-in-form.tsx`).
  - **Review note:** let `/admin/stop-impersonating` past the "enrolled TOTP" check. Every other `/admin/*` path keeps the check.
  - **Q3:** refuse `/admin/set-user-password` for everyone.
- **After hook (L1):** for each successful write on the endpoints listed in § 2 (`returned` is not an `APIError`), write one `AuditLog` row:
  - `actorId`: the session user, or `impersonatedBy` for stop-impersonating, or `null` for a server-side call with no session (tests, scripts);
  - `action`: `user.created` / `user.role_changed` / `user.updated` / `user.deactivated` / `user.reactivated` / `user.password_set` / `user.removed` / `user.impersonation_started` / `user.impersonation_stopped` / `user.sessions_revoked`;
  - `entityType` `user`, `entityId` the target user;
  - `data: { via: "api", ... }`, holding at most the new role, or the **names** of the fields `update-user` changed.
  - Never passwords, tokens, links, emails or field values. For `revoke-user-session`, the target user is looked up from the session before it is deleted. The token is never stored.
- The hook logic lives in `src/server/users/auth-hooks.ts`, where it can be tested; the block calls it. **Lead, Q2 yes (2026-12-22):**
  - T1 adds one import line at the top of `src/lib/auth.ts` (`import { … } from "../server/users/auth-hooks.ts"`), plus the calls inside the hooks block. No other line outside the block changes.
  - `auth-hooks.ts` must not import `src/lib/auth.ts`, since that would be a cycle. It may use `prisma`, `APIError` and `getSessionFromCtx`.
  - D1's `advanced.ipAddress` key stays D1's. Whichever of T1 and D1 merges second merges `main` into its branch.

### 4.1a Edits to `src/lib/auth.ts` outside the hooks block (all four approved by the lead, 2026-12-22)
1. One import line: `import { afterAuthHook, beforeAuthHook } from "../server/users/auth-hooks.ts";`.
2. Line 3 trimmed to `import { createAuthMiddleware } from "better-auth/api";`. `APIError` and `getSessionFromCtx` moved to `auth-hooks.ts`, and leaving them in place would fail lint.
3. **`verification: { storeIdentifier: "hashed" },`** as a new top-level key right after `emailAndPassword` and before `hooks` (Arvin's Q6). It stays clear of D1's `advanced` key at the end of the object.
   - **Docs for the installed version** (better-auth 1.7.31, `@better-auth/core` `dist/types/init-options.d.mts:1220-1233`): `verification.storeIdentifier` is `"plain"` (the default), `"hashed"`, a custom hasher, or `{ default, overrides }` per identifier prefix.
   - `"hashed"` stores SHA-256, base64url without padding (`better-auth/dist/db/verification-token-storage.mjs:4-14`).
   - Every create, find and consume goes through the same hasher (`db/internal-adapter.mjs:781-800,881-884`). The consume step also accepts the plain identifier, so rows written before the change still work.
   - **Checked:** with the key on, the full unit suite passes, including C0's 2FA tests and the real `/reset-password` endpoint against rows T1 writes. The stored identifier is neither the raw token nor `reset-password:<token>`.

4. **`revokeSessionsOnPasswordReset: true`** inside the existing `emailAndPassword` block (review Low 5; approved by the lead in the fix round, 2026-12-22). `/reset-password` then deletes all of the user's sessions (`better-auth/dist/utils/password.mjs:34`), including one started after the link was issued.

Nothing else outside the hooks block changes. Whichever of T1 and D1 merges second merges `main` into its branch.

### 4.1b Review fix round (HIGH review NO-GO at 79c25cd, 2026-12-22)
- **Medium 1:** the before hook refuses `/admin/create-user` with a `password` (top level or in `data`) when the call carries a request or headers. Server code with no request (the seed, tests) may still pass one.
- **Low 2:** the before hook allows `/admin/update-user` only when `data` holds `name` alone.
- **Low 3:**
  - The before hook refuses a self-targeted `/admin/set-role`.
  - The UI transactions lock the actor and target rows (`SELECT … FOR UPDATE`, in id order) and re-check that the actor is still an active, enrolled admin (`not_admin`).
- **Low 4:** the after hook voids the user's set-password links on a successful `/admin/ban-user`. `revokeSetPasswordLinks` moved to `link-revoke.ts`, so the hooks can use it without importing `auth.ts`.
- **Low 5:** edit 4 above.
- **Low 6** (an API write and its audit row are not atomic): accepted. It goes to the task list.

### 4.1c Second fix round (re-review at 5c2c4cc: new Medium; needs Arvin's yes before push)
- **The Medium:** the admin endpoints coerce `userId` (`z.coerce.string()`), so `["<id>"]` reaches the handler as `"<id>"` while the hooks read the raw body. That let a set-role skip the self check, and a write commit with no audit row.
- **The fix:** the before hook refuses (400) every admin write that takes a `userId` (set-role, update-user, ban-user, unban-user, remove-user, impersonate-user, revoke-user-sessions) unless it is a non-empty string. This runs before the self check and `resolveTarget`.

### 4.2 `src/server/users/**` (no Next.js imports, so the seed script can use it)
- `invites.ts`:
  - `issueSetPasswordLink(tx, userId)` deletes the user's earlier `reset-password:` rows, then writes a new one: a 32-byte `crypto.randomBytes` token in base64url, `expiresAt` now + 24 h (Q1). It returns the URL built from `BETTER_AUTH_URL`.
  - The link is returned to the caller only. It is never logged, stored elsewhere or put in the audit data.
- `admin-users.ts`: one function per action. Each takes the acting admin, runs one `prisma.$transaction`, and calls `writeAudit` inside it:
  - **list** (name, email, role, 2FA on/off, active, password set yes/no);
  - **invite** `{name, email, role}`: creates the user with no credential account and `emailVerified` false, issues the link, audits `user.invited {role}`. A duplicate email (case-insensitive) is refused.
  - **new link** (Q4): for a user who has not set a password yet, or has forgotten it. It issues the link, deletes the user's sessions, and audits `user.set_password_link_issued`.
  - **change role**: refuses your own role. Audits `user.role_changed {from, to}`.
  - **deactivate**: sets `banned` (no expiry), deletes sessions and outstanding links, audits `user.deactivated`. Refuses yourself.
  - **reactivate**: clears `banned`. Audits `user.reactivated`.
  - **reset 2FA**: deletes the user's `twoFactor` rows (the review note), sets `twoFactorEnabled` false, deletes sessions, audits `user.two_factor_reset`. Refuses yourself.
  - Admins can't act on themselves. The acting admin always stays an active admin, so the app can never lose its last one through the UI.
- `schemas.ts`: zod input schemas. Roles use `roleSchema` from `src/lib/domain.ts`, unchanged.
- `actions.ts` (`"use server"`): every action calls `requireRole("admin")` first, then the function above, then `revalidatePath("/admin/users")`. A refusal returns no data.
- `first-admin.ts`: `ensureFirstAdmin(...)`, used by the seed script (§ 4.4).

### 4.3 Pages
- `src/app/(app)/admin/users/**`: the page is guarded with `requirePageRole("admin")`, so others get a 404. It has:
  - a users table on the house `Table`, `Badge`, `Button` and `Dialog` primitives;
  - an "Invite user" dialog. After submit it shows the link once, with a Copy button, and a note that the app sends no email;
  - row actions with a confirm dialog;
  - a layout that works at 1280 and 390 px.
- **New page `src/app/(auth)/sign-in/set-password/**`** (lead, Q5 yes, 2026-12-22: the page is T1's; `src/proxy.ts` stays unchanged).
  - It reads the token from the fragment.
  - **It checks the token server-side before showing the form.** The browser sends the token in the body of a Server Action POST (never in a URL), and the action looks up the unexpired `reset-password:` row. Used, expired and unknown links all get the same result.
  - Then it asks for the new password twice (min 12).
  - It calls Better Auth's `POST /api/auth/reset-password`, then sends the person to `/sign-in` with a "password set" note.
  - At first sign-in, C0's existing flow sends them to `/two-factor/setup`.
  - An expired or used link shows one neutral message: "This link has expired or was already used; ask an admin for a new one".

### 4.4 `prisma/seed/first-admin.ts` (L3, item 6)
- **Inputs:** `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_NAME`, `DATABASE_URL` and `BETTER_AUTH_URL`. It takes no password.
- **No admin yet:**
  - in **one transaction**: create the admin with no credential account, write the link row, write `user.first_admin_created` (actor `null`);
  - then write the link to **stdout as one line and nothing else**. All messages go to stderr.
- **An admin exists but has no `user.first_admin_created` row:** write that one row, for the earliest-created admin. Do nothing else and print no link.
- **An admin exists and the row exists:** do nothing.
- **`--new-link` (Q4):** only when the first admin has not set a password yet. It issues a fresh link to stdout and audits it.
- **Stdout guard:** the script refuses to run if stdout is a terminal (`process.stdout.isTTY`). So the link can only go into a pipe.
- **What it reads (for D1's `import` service, which passes these with `-e`):**
  - `DATABASE_URL`;
  - `BETTER_AUTH_SECRET` (read by `src/lib/auth.ts`, which the script loads for Better Auth's id generator);
  - `BETTER_AUTH_URL` (the link's base);
  - `FIRST_ADMIN_EMAIL` and `FIRST_ADMIN_NAME`;
  - the `--new-link` argument.
  - It no longer reads `FIRST_ADMIN_PASSWORD`.
- **Database rights:** it runs as staging's app role, `liquor_app` (D1, L4). Its test runs the real script as a role with exactly those grants: SELECT, INSERT, UPDATE and DELETE on the app tables, only SELECT and INSERT on `"AuditLog"`. The script:
  - inserts `user`, `verification` and `AuditLog` rows;
  - deletes only `verification` rows;
  - reads `account`;
  - never updates or deletes `AuditLog`, and runs no DDL.
- **How the link reaches Arvin (D1 step 8, run by the agent on Arvin's Mac, on his yes and Touch ID):**
  - `ssh <staging host> 'cd <app dir> && docker compose run --rm -T -e FIRST_ADMIN_EMAIL=… -e FIRST_ADMIN_NAME=… import node prisma/seed/first-admin.ts' | pbcopy`
  - `-T` gives no TTY. Stdout holds only the link, and it goes straight into the clipboard. The agent never prints it.
  - The command runs in D1's `import` service (PR #4), which passes `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` itself. `DEPLOYMENT.md` names the `FIRST_ADMIN_*` variables (D1).
- **README:** only the "First admin" lines change, to match (lead, Q5). The lead adds `pnpm import:tabc` elsewhere in the README after T2 merges.

### 4.5 Not in T1
- The TOTP QR code (needs a package ask).
- Self-service "forgot password" (that would need `sendResetPassword` and email; the app sends none).
- `prisma/seed/users.ts`: it stays empty.

## 5. Steps (all in this worktree and on this branch's draft PR)
1. Create my own database `llapp_t1` in `llapp-c0-pg` and migrate it. Check `CREATE DATABASE` rights for the first-admin test. **Done:** the C0 suite is green there.
2. Write the failing tests (§ 6) and run them on the C0 code. **Done:** each fails for the stated reason, and I record the output in the PR.
3. Build the `hooks` block (L1, L2, stop-impersonating, Q3) plus `src/server/users/auth-hooks.ts`. **Done:** the hook tests pass.
4. Build `src/server/users/**` (invites, admin actions, schemas, Server Actions). **Done:** the per-role and action tests pass.
5. Build `/admin/users` and `/sign-in/set-password`. **Done:** the e2e passes, plus a visual check at 1280 and 390 px.
6. Rewrite `prisma/seed/first-admin.ts` and the README lines. **Done:** the first-admin tests pass.
7. Run lint, typecheck and the related tests locally, then push. **Done:** CI is green on the draft PR. Then I report to the command center and the lead, and drop `llapp_t1` once the PR merges.

## 6. Tests (each one fails on the C0 code first)
Vitest (`src/lib/auth.hooks.test.ts`, `src/server/users/*.test.ts`) and Playwright (`e2e/admin.spec.ts`). Made-up users only (`@example.test`).

| Test | Why it fails on C0 |
|---|---|
| A staff session is refused for every admin Server Action (invite, new link, role, deactivate, reactivate, reset 2FA), and nothing changes. An admin is allowed. | the actions don't exist |
| An invite link sets a password once; a second use fails; an expired link fails; a new link voids the old one | no invite flow |
| The set-password page's server-side check gives the same result for a used, an expired and an unknown token | no page |
| A deactivated user can't sign in (`BANNED_USER`) and their sessions are gone; reactivate restores sign-in | no deactivate action |
| A 2FA reset forces re-enrollment: next sign-in has no 2FA, `/two-factor/enable` and verify then succeed (no `TOTP_ALREADY_ENABLED`) | no reset action |
| Audit rows for every UI action, in the same transaction: a forced audit failure rolls the change back | no actions |
| Audit rows for each `/api/auth/admin/*` write, with no password, token or link in `data`; failed calls write none | no `after` hook (L1) |
| `trustDevice: true` on verify-totp and verify-backup-code returns 403 and sets no trust cookie | accepted today (L2) |
| `/admin/stop-impersonating` works while impersonating an unenrolled user | refused today |
| `/admin/set-user-password` is refused (if Q3 is yes) | accepted today |
| First admin: one run creates the user, the link row and the audit row; stdout is the link only; a TTY stdout is refused; a re-run with the audit row missing writes only that row | the script needs a password; re-run does nothing (L3) |
| e2e: the admin invites a staff user, who opens the link, sets a password, enrolls TOTP and lands on `/`; role change, deactivate and reset 2FA through the UI | stub page |
| e2e (L6): a staff user gets 404 at `/admin/users` and sees no Users link, at 1280 and 390 px | no staff e2e |

The first-admin test needs a database with no admin in it, so it creates a throwaway database, migrates it, and drops it afterwards.

## 7. Risks and rollback
- **A Better Auth upgrade changes the `reset-password:` row format.** The invite tests run the real `/reset-password` endpoint, so CI catches it.
- **The admin API audit gap** described in § 3: a failed audit insert surfaces as a 500, but the write stays. The UI path is atomic.
- **A database reader can use an unused link,** because tokens are stored as plain text (Better Auth's default, the same as session tokens). Q6 covers hashing them.
- **After a 2FA reset, whoever holds the password can enroll a new TOTP.** That's inherent to resetting. An admin does it only at the user's request, and it is audit-logged.
- **Rollback:** revert the squash commit. There is no migration. Rows already written stay: users, links (they expire) and audit rows (append-only). Nothing is deployed until D1's server steps run on Arvin's yes.

## 8. Questions for Arvin (via the command center; the lead answers Q2)
1. **Invite and new-password links expire after 24 hours** and work once? Recommend **yes**.
2. **(Lead) May T1 add one import line at the top of `src/lib/auth.ts`,** so the hook logic lives in a tested module? **Answered by the lead, 2026-12-22: yes, with limits** (§ 4.1).
3. **Refuse `/admin/set-user-password` for everyone?** It lets an admin type another person's password, which item 6 rules out. Recommend **yes**.
4. **A "new link" action** for a user whose invite expired or who forgot their password (it signs them out everywhere)? And `first-admin.ts --new-link`, for when your own link expires before you use it? Recommend **yes** to both.
5. **Add `src/app/(auth)/sign-in/set-password/**` and the README "First admin" lines to T1's files?** The invitee isn't signed in, and `/sign-in/...` already passes the cookie gate, so `src/proxy.ts` stays unchanged. **Answered by the lead, 2026-12-22: yes, with limits.** The page checks the token server-side and shows one error for used, expired and unknown links. In the README, only the "First admin" lines change (§ 4.3, § 4.4).
6. **Keep link tokens as plain text** (Better Auth's default; session tokens are the same)? The alternative is `verification.storeIdentifier: "hashed"`, a one-line auth-config change outside T1's region, which the lead would add as an amendment. Recommend **keep plain now**, with a `docs/TASKS.md` item to revisit before production (D2).

**Answers** (Arvin, "Yes to all 21", 2026-12-22, relayed by the command center):
- **Q1:** yes. Links expire after 24 h and work once.
- **Q3:** yes. `/admin/set-user-password` is refused for everyone.
- **Q4:** yes to both: the "new link" action (it signs the user out everywhere) and `first-admin.ts --new-link`.
- **Q6: hashed now.** Set `verification: { storeIdentifier: "hashed" }` in `src/lib/auth.ts`. The lead decides whether the lead or T1 adds that key.
  - The tests must prove the invite and new-link flows work with hashed storage.
  - If hashed storage breaks `/reset-password`, stop and report with the evidence. Falling back to plain text needs a new answer through the command center.
  - Effect on § 4.2: T1 writes the link row inside its own transaction, so it stores Better Auth's hash of `reset-password:<token>`: SHA-256, base64url without padding (`db/verification-token-storage.mjs:4-7`).
  - A hashed identifier can't be matched by prefix. So "void the user's earlier links" deletes every `verification` row whose `value` is that user's id. That also clears the user's in-flight 2FA sign-in state (`plugins/two-factor/index.mjs:332`). This is harmless, because the same actions sign the user out.
- **Q2 and Q5:** as the lead answered them (§ 4.1, § 4.3).
