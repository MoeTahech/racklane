# Plan: Two-factor sign-in for admins

Branch: `feat/admin-2fa`, from `main` at `d8c0eff` (PR #37 merged). Going-live step 8 in
`docs/spec.md`, part 1. Approved 2026-12-24.

Checked against the Better Auth 1.7.27 source: `plugins/two-factor/*`, `api/index.mjs`,
`api/dispatch.mjs`, `api/rate-limiter`, `api/routes/{sign-in,sign-up,email-verification,password,update-user,update-session,session}.mjs`,
`db/{internal-adapter,with-hooks,schema,verification-token-storage}.mjs`, `crypto/index.mjs`,
`context/{create-context,secret-utils}.mjs`, `@better-auth/prisma-adapter`, `@better-auth/utils/otp`.

## Context

An admin can record payments, change roles and read every member's data, and today a leaked password
is enough to become one (`docs/security.md`, A07 and Known gaps). This must close before production.

## Goal

1. Every ADMIN needs an authenticator app (TOTP). Without it an admin can sign in and use the member
   pages, but has no admin power anywhere.
2. 10 single-use recovery codes, shown once after setup, replaceable.
3. No codes by email, no trusted devices, no bypass flag. Setup is for admins only; someone demoted
   later keeps the second step and can turn it off.
4. A script gets a locked-out admin back in.

## Findings that shape the decisions

- **Setup replaces only the current session.** `/two-factor/verify-totp` sets the user's flag, creates
  a new session, deletes the current one, then marks the secret verified, as separate writes. Other
  sessions stay. A crash before the last write leaves 2FA on with an unverified secret: app codes are
  refused.
- **A flag plus "delete the other sessions" has a gap.** Sign-in reads the user, spends about 100 ms
  on the password, then creates the session. A sign-in that straddles setup gets a password-only
  session after the delete. So does any sign-in while a rollback runs the old code.
- **Three endpoints give away the second factor for a session plus the password:** `disable`,
  `get-totp-uri` (returns the secret) and `generate-backup-codes` (returns working codes).
- **With a live session the verify endpoints have no attempt limit and no lock** (both apply only
  during sign-in), so they can be used to test guesses.
- **Two core endpoints tell a session holder whether a password is right.** `/verify-password` is
  reachable over HTTP: its `scope: "server"` metadata hides nothing (the router skips only
  `SERVER_ONLY`), and it has just the general limit of 100 per 10 s. `/change-password` answers
  `INVALID_PASSWORD` for a wrong current password, at 3 per 10 s. (`/delete-user` would too, but it
  is off and answers 404 first.)
- `verify-backup-code` accepts `disableSession: true`, which spends a code without signing in.
- `trustDevice: true` is honoured from any client. The sign-in hook then trusts the cookie.
- The before hook sees the endpoint's own path, so URL encoding can't dodge it. `disabledPaths`
  compares the raw URL, which can stay percent-encoded.
- `databaseHooks` run for users and sessions, but not for the `twoFactor` table. A `before` hook that
  throws stops the write. New sessions get `additionalFields` defaults again, so nothing is inherited.
- The lock error (`ACCOUNT_TEMPORARILY_LOCKED`) is a 429, like our rate limits: read the code first.

### Every path that creates a session

| Path | Asks for the code? | Result here |
|---|---|---|
| `/sign-in/email` | Yes: the plugin deletes the new session and starts a challenge | No session until a code is right |
| `/two-factor/verify-totp`, `/verify-backup-code` | They are the code step | The only two that mark a session as verified |
| `/verify-email` (auto sign-in) | **No** | Only runs for an unverified email, which a user with 2FA can't have. If it ever did, the session is unmarked, so refused |
| `/change-password` with `revokeOtherSessions` | **No** | Needs a live session; the new one is unmarked, so the user signs in again with a code. No UI uses it |
| `/reset-password` | Creates none; ends all sessions | 2FA stays on |
| `/sign-up/email` | Creates none (verification required) | n/a |
| `/two-factor/disable`, `/verify-otp` | Would create one | Refused over HTTP (decision 5) |
| Social sign-in, callbacks | Would | No provider configured |

## Decisions

| # | Decision |
|---|---|
| 1 | **Old sessions: end them, and also mark verified ones.** Setup runs one transaction of ours in `databaseHooks.user.update.before` (when the plugin sets the flag): lock the user, check they are still ADMIN, set the flag, mark the secret verified, delete every other session, write the audit row. The plugin then repeats the same values. **If any part fails, nothing is saved**: 2FA stays off and the user tries again. If a later plugin write fails, 2FA is on, audited, and the user signs in with a code.<br>**Added to your data list: `sessions.two_factor_verified`** (default false, `input: false`), set by `databaseHooks.session.create.before` on the two verify paths only. `readSessionUser` in `session.ts` treats an unmarked session of a user with 2FA as signed out. This covers the straddling sign-in, every "No" row above, and sessions made by old code during a rollback. |
| 2 | **One predicate, one gate.** `hasAdminAccess({ role, twoFactorEnabled })` in new `src/lib/auth/admin-access.ts` (client-safe). `SessionUser` gains `twoFactorEnabled`. `requireRole` throws `AuthError("TWO_FACTOR_REQUIRED")` when an admin without 2FA asks for a role that ADMIN would satisfy. `requirePageUser` redirects that to `/account/two-factor?next=…`. Actions answer "Set up two-factor sign-in on your account page to use the admin tools."<br>**Admin power outside `requireRole`:** `getPaymentReceipt` (`queries.ts:568`), `requireActiveAdmin` and `authorizeOwnerOrAdmin` (`memberships/internal.ts`; `lockUsers` also selects the flag), `changeUserRole` (`roles.ts:53`), `lockActiveAdmin` (`trainer-invites.ts:60`). They keep their error codes. The header, phone menu and freeze count use the predicate, so the admin menu is hidden until setup. A new test fails on any other `"ADMIN"` comparison in `src/` outside a short allowlist.<br>**Not gated on purpose:** the last-admin count, being invited, and `bootstrapAdmin`. |
| 3 | **Other ways to a session:** the table above, one test per row that can be reached. |
| 4 | **`trustDevice` is refused** with a 400 in the before hook, for any value except absent or `false`; so is `disableSession`. Also `trustDeviceMaxAge: 0`, so a cookie would be expired at once, and a trusted sign-in would be unmarked anyway. |
| 5 | **Turning off, new codes and changing the app need the password and a current code or recovery code.** They are our own server actions. Over HTTP the before hook answers 404 for `disable`, `get-totp-uri`, `generate-backup-codes`, `send-otp`, `verify-otp` and the core `/verify-password` (which would let a session holder guess the password outside `twoFactorChange`; our actions still call it through `auth.api`), and refuses the verify endpoints to a signed-in user, except `verify-totp` during setup. The password is checked first, so a wrong one doesn't spend a recovery code. **This goes further than you asked for new codes:** password-only would hand a stolen session a lasting second factor.<br>**Change authenticator app** = checked turn-off, then setup starts at the QR step in the same action. The plugin can't hold two secrets, and marking the old one unverified could lock the admin out if they stop halfway. Stopping halfway leaves 2FA off and admin power off. |
| 6 | **Limits.** `AUTH_IP_RULES`, per IP per 15 min: `verify-totp` 20, `verify-backup-code` 20, `enable` 10 (they replace the plugin's 3 per 10 s), and `/change-password` 10 (it replaces the core 3 per 10 s), because it reveals whether the current password is right. New policy `twoFactorChange`, 5 per 15 min **per user**, shared by enable, turn off, new codes and change app, and spent before the password is checked. The plugin's 5 tries per challenge, 10-minute challenge and 15-minute lock after 10 failures stay. |
| 7 | **Audit rows**, never with a secret or code: see the table below. |
| 8 | **Data** (`/migration`, additive): `users.two_factor_enabled`, `sessions.two_factor_verified` (both `NOT NULL DEFAULT false`, no table rewrite), and `two_factors`: string `id`, `user_id` unique with cascade delete, `secret`, `backup_codes`, `verified` (default **false**; the plugin always writes it), `failed_verification_count` (default 0, CHECK `>= 0`), `locked_until`. Prisma model `TwoFactor` with the plugin's field names; the adapter calls `db.twoFactor`. No index on `secret`: it is encrypted and never searched.<br>Hashed identifiers work: create, find and consume all hash the same way. The `REVOKE`s are unaffected: `audit_logs` isn't recreated, and the new table gets the app role's default grants. |
| 9 | **QR code: `uqr` 0.1.3 (approved).** MIT, no dependencies, 79 KB unpacked. Pinned exactly. `encode()` returns a grid that we draw as a React `<svg>`: no `dangerouslySetInnerHTML`, no request, CSP unchanged. Its light background is a shape inside the SVG, so forced colours can't make it unreadable. The key is shown as text in groups of four. |
| 10 | **`npm run auth:reset-2fa`**, interactive only: asks for the email, shows the name and role, and asks for the email again. One transaction removes the secret and codes, clears the flag, ends all sessions, deletes the user's pending challenges and writes the audit row. Challenges are stored hashed, so it deletes every verification row pointing at the user, **which also cancels an open password-reset link**. It never decrypts anything, so it works after a secret change. It ends by printing what to do next:<br>"If someone else may know the password, reset it first."<br>"Then sign in and set up two-factor sign-in right away." |
| 11 | **Rotating `BETTER_AUTH_SECRET`** signs everyone out, and makes the stored secrets and recovery codes unreadable: every user with 2FA gets an error at the code step. Recover by restoring the old secret, or by running `auth:reset-2fa` for each of them. Better Auth also reads `BETTER_AUTH_SECRETS` (versioned keys) straight from the environment; we don't set it, for the same reason as `BETTER_AUTH_TRUSTED_ORIGINS`. Follow-up. |

### Audit rows and how close they are to "same transaction"

| Action | When | Transaction |
|---|---|---|
| `user.two_factor_enabled` | setup confirmed | **Same** as the flag, the verified mark and ending the sessions |
| `user.two_factor_disabled` `{ reason: "turned_off" \| "change_app" }` | our action | **Same** |
| `user.two_factor_reset` `{ via: "script" }`, no actor | script | **Same** |
| `user.recovery_code_used` `{ during }` | sign-in, or one of our actions | **After** the code is spent, **before** the session or change. If the row can't be written, the code is lost but nobody gets in |
| `user.recovery_codes_regenerated` | our action | **After** the plugin stores the codes. If the row can't be written, the action fails and the new codes are never shown |

## Screens

- **Sign-in** (`sign-in-form.tsx`): on `twoFactorRedirect` the card becomes a code step inside the
  same form component, so the page's `ResetWhenHidden` covers it. One field with
  `autocomplete="one-time-code"` and a numeric keyboard, or "Use a recovery code". Focus moves to the
  new heading. A wrong code is a field error. An expired, used-up or locked challenge goes back to the
  password with a message saying which. Success calls `hardNavigate(next)`.
- **Setup** (`/account/two-factor`, `CenteredCard` with `focusTitle` per step): password; QR, key and
  confirm a code; recovery codes with Copy, Download and an "I saved them" checkbox that enables Done,
  which calls `hardNavigate` to `next` or the admin home. 404 for a non-admin without 2FA.
- **When it's on**, the same page offers new recovery codes, change authenticator app (admins) and
  turn off (with a `ConfirmDialog`).
- **Account page:** a "Two-factor sign-in" card for admins and for anyone who has it on.
- Everything stateful renders inside `ResetWhenHidden`. `reset-when-hidden-forms.test.ts` also scans
  `src/app/account/two-factor`.

## Steps

One conversation per step. Each runs tsc, lint and only the test files it touched, and stops before
committing. The full suite and one build run once, after step 8 and before the push.

### Step 1: Migration (`feat: add two-factor tables`). Suits Sonnet.

- `prisma/schema.prisma` and the migration (decision 8), through `/migration`.
- Tests, new `tests/db/two-factor-constraints.test.ts`: one row per user, cascade delete, the CHECK,
  and all defaults.

### Step 2: Plugin, hooks, limits, audit (`feat: two-factor sign-in on the server`). Opus.

- New `src/lib/auth/two-factor.ts`: plugin options, refused paths, the before-hook checks (including
  ADMIN only for `enable`). New `src/lib/services/two-factor.ts`: complete setup, and recovery code
  used at sign-in. It uses `audit()` and must not import `server.ts`.
- `server.ts`: `plugins: [breachCheck.plugin, twoFactor(…), nextCookies()]`, `databaseHooks`, the
  session field. In hooks the IP hash comes from `clientIpFromHeaders` on the request's headers.
- `session.ts`: `twoFactorEnabled`, and the unmarked-session rule. `rate-limit/index.ts`: decision 6.
  `client.ts`: `twoFactorClient()`.
- Helper `tests/support/two-factor.ts`: set up 2FA and get a current code through
  `auth.api.generateTOTP`.
- Tests, new `src/lib/auth/two-factor.test.ts`, through the route handler:
  - The password alone gives no session cookie and no session row; a right code gives a marked one.
  - Another session is dead after setup. With the audit insert failing, 2FA stays off and that
    session still works.
  - Each reachable row of the session table; an unmarked session reads as signed out.
  - A recovery code works once. `trustDevice` and `disableSession` are refused, and a hand-made
    trust cookie doesn't skip the code.
  - 5 tries per challenge; the lock after 10 failures, and its end (fake `Date`).
  - A password reset leaves 2FA on. A member can't enable it. Each limit on the endpoints.
  - Every refused path is a 404 over HTTP. `/verify-password` is a 404 with the right and the wrong
    password, while `auth.api.verifyPassword` still works. `/change-password` answers 429 on the 11th
    try from one IP in 15 minutes.
  - `/update-session` can't set the mark. Audit rows exist and hold no secret, code or email.

### Step 3: Sign-in code step (`feat: code step at sign-in`). Suits Sonnet.

- `sign-in-form.tsx`, new `two-factor-step.tsx` beside it, code and recovery-code schemas in
  `schemas.ts`, and a `twoFactorFailure(error)` mapping in `client-errors.ts`.
- Tests: `client-errors.test.ts` (each code, and the lock before the plain 429), a markup test of the
  step, the hidden-forms list. By hand in the browser: focus, paste, expired challenge.

### Step 4: Setup and recovery codes page (`feat: set up two-factor sign-in`). Opus.

Only setup and showing the first recovery codes.

- `npm install --save-exact uqr@0.1.3`.
- `src/app/account/two-factor/` (page, setup form), new `src/components/qr-code.tsx` and
  `recovery-codes.tsx`, and the account page card. With 2FA already on, the page only says so until
  step 5.
- Tests: markup tests for the QR, the recovery codes and the page (404 for a non-admin without 2FA);
  the hidden-forms list. By hand: scan with a real phone, Copy, Download, Back button, keyboard, axe,
  forced colours, no CSP errors.

### Step 5: Turn off, new codes, change app (`feat: manage two-factor sign-in`). Opus.

- Service: turn off, recovery code used in one of our actions, codes regenerated, with their audit
  rows (decisions 5 and 7).
- `src/app/account/two-factor/actions.ts` (turn off, new recovery codes, change authenticator app) and
  the manage view with the `ConfirmDialog`. New codes reuse `recovery-codes.tsx`; change app goes on
  at the QR step of the setup form.
- Tests, `actions.test.ts`: wrong password (no recovery code is spent), wrong code, a recovery code
  instead, the `twoFactorChange` limit shared by the three actions and `enable`, a demoted user can
  turn it off but not change the app, old codes die after new ones, change app returns a fresh key and
  leaves 2FA off until confirmed, each audit row and no secret in it, a failed audit insert leaves 2FA
  on or shows no codes. Markup test of the manage view and the hidden-forms list. By hand: focus after
  each action, the dialog, keyboard, axe.

### Step 6: The gate (`feat: require two-factor for admin access`). Opus.

- `admin-access.ts`, `guards.ts`, the five service checks, `messages.ts`, the users and trainers
  actions, `site-header.tsx` (decision 2).
- `createUser` in the test factories gives admins 2FA by default. A `sessionUser(row)` helper replaces
  the hand-built session objects; tsc lists them.
- Tests: `guards.test.ts`; an "admin without 2FA" case in every admin action test (new
  `trainers/actions.test.ts`), in the read-model role loops, and in the layout and page tests; someone
  else's receipt; someone else's membership (cancel a freeze, remove a partner, withdraw an invite);
  `changeUserRole` and trainer invites called directly; header and freeze count; during "change app"
  the admin has no admin power until the new app is confirmed; the allowlist test.

### Step 7: Reset script (`feat: add auth:reset-2fa`). Suits Sonnet.

- `resetTwoFactor` in the service, `scripts/reset-2fa.ts` (with the two closing lines from decision
  10), the npm script. `create-admin`'s closing message mentions setup.
- Tests: secret, sessions and a pending challenge are gone, one audit row, password sign-in works
  again without a code but gives no admin power; it works with an unreadable secret; unknown email and
  "not on" change nothing.

### Step 8: Docs (`docs: record admin two-factor sign-in`). Suits Sonnet.

- `docs/spec.md`: Auth & users, Security, auth limits, data model, Going live step 8.
- `docs/security.md`: assets, A01, A07, A09, and the gap row replaced by the remaining risks below.
- `CLAUDE.md`: the gate and predicate, the session mark, hooks, limits, script, test helpers, `uqr`,
  never set `BETTER_AUTH_SECRETS`.
- `docs/deploy.md`: **new section 12 at the end**: rollout, reset script against Neon (clipboard
  pattern from section 6) with the same two "what to do next" lines the script prints, secret
  rotation. Section 7 is not touched.
- Then the full suite and one build.

## Verification before the push

Locally, end to end: create an admin, sign in, get sent from `/admin/members` to setup, scan, save the
codes, land on `/admin/members`. Opening another admin page by its address, such as `/admin/payments`,
also lands on `/admin/members` after setup (notes from step 6). In a second browser signed in earlier,
check it is signed out. Sign in with an app code, then with a recovery code, then the same recovery code again (refused). Change the
app, demote the user and turn it off, then run the reset script.

## Out of scope

Passkeys; 2FA for members and trainers; an admin resetting another admin in the UI; the IDOR pass;
`/security-review`. **Follow-up list:** security alert emails (2FA on, off, reset, recovery code used),
versioned secrets, a warning when few recovery codes are left, and the later change-password form,
which must handle that a user with 2FA gets an unmarked session and has to sign in again. The later
account-anonymizing feature must also delete the `two_factors` row.

## Risks

- **Rollout.** After the merge deploys, every admin loses the admin pages until setup. Set up 2FA on
  staging right away: sign in, Account, Two-factor sign-in, save the codes. No data changes and members
  notice nothing.
- **Rollback.** The old code ignores 2FA: while rolled back, a password is enough for admin power. The
  tables stay. After rolling forward, sessions made in between are unmarked, so those admins sign in
  again with a code.
- **First setup trusts the password.** Whoever holds the password of an admin without 2FA can set up
  their own app. This applies right after the deploy, after a promotion, after a reset and during
  "change app". Set up at once; the script undoes a hostile setup.
- **A code can be reused** for up to about 90 seconds: the plugin doesn't remember used codes. An
  attacker would also need the password.
- **Someone with the password can keep an admin locked out**, 15 minutes at a time, by entering wrong
  codes. Resetting the password stops it.
- **Database access beats 2FA**: the script needs only `DATABASE_URL` and the app's env.
- **The setup transaction relies on plugin internals** (it sets the flag through `updateUser`). The
  step 2 tests fail if a Better Auth upgrade changes that; the version is pinned.

## Notes from step 2

Written 2026-12-25, for the later steps. Checked against the code and the Better Auth 1.7.27 source.

### Error codes at the code step (step 3 maps these)

With 2FA on, a right password answers 200 `{ twoFactorRedirect: true, twoFactorMethods: ["totp"] }` and
no session. Then `/two-factor/verify-totp` and `/two-factor/verify-backup-code` can answer:

| Status | Code | When | Show |
|---|---|---|---|
| 401 | `INVALID_CODE` | Wrong app code | Field error |
| 401 | `INVALID_BACKUP_CODE` | Wrong or already used recovery code | Field error |
| 401 | `INVALID_TWO_FACTOR_COOKIE` | No challenge, or it expired (10 minutes) or is used up. Also the loser of two submits at once | Back to the password |
| 400 | `TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE` | 6th try on one challenge, even with a right code | Back to the password |
| 429 | `ACCOUNT_TEMPORARILY_LOCKED` | Any try, right or wrong, for 15 minutes after 10 wrong codes in a row (app and recovery codes count together) | Back to the password, saying it is locked |
| 429 | none | IP limit: 20 per 15 minutes on each endpoint | Form message, as for other limits |
| 403 | `ALREADY_SIGNED_IN` | The browser already has a session, e.g. from another tab | `hardNavigate(next)` |
| 400 | `TOTP_NOT_ENABLED`, `BACKUP_CODES_NOT_ENABLED` | The secret is missing (for app codes, also unverified) | Back to the password |
| 409 | none | The recovery codes changed during the request. The challenge can't be used again | Back to the password |
| 400 | `OPTION_NOT_ALLOWED` | `trustDevice` or `disableSession` was sent. Our form never sends them | Generic error |
| 400 | `VALIDATION_ERROR` | `code` is missing or not text. Our schema catches it first | Generic error |
| 500 | none, or `FAILED_TO_…` | Server failure, e.g. an unreadable secret after a secret change, or a recovery code that couldn't be recorded. In the second case the code and the challenge are spent | Generic error |

- Check the code before the status: the lock and the IP limit are both 429.
- The 10th wrong code still answers `INVALID_CODE` or `INVALID_BACKUP_CODE`; the lock shows on the next
  try. While locked, the password step works as usual, so the lock only shows at the code step.

Setup only, so for **step 4**, not step 3:

| Status | Code | Endpoint and when |
|---|---|---|
| 401 | `UNAUTHORIZED` | `enable`: signed out |
| 403 | `NOT_ADMIN` | `enable`: not an admin. `verify-totp`: demoted or anonymized before confirming |
| 400 | `ALREADY_ENABLED` | `enable`: 2FA is on. `verify-totp`: another request turned it on first |
| 400 | `INVALID_PASSWORD` | `enable`: wrong password |
| 429 | none | `enable`: 10 per IP, or 5 per user (`twoFactorChange`), per 15 minutes |
| 401 | `INVALID_CODE` | `verify-totp`: wrong code |
| 400 | `TOTP_NOT_ENABLED` | `verify-totp`: setup was never started |
| 400 | `SETUP_NOT_STARTED` | `verify-totp`: the unverified secret disappeared during the request, or isn't the key on the screen that sent the code |
| 401 | `SESSION_ENDED` | `verify-totp`: the session ended during the request, e.g. by a password reset |
| 403 | `TWO_FACTOR_SETUP_REFUSED` | The flag was set any other way. No screen can cause it |

### Differences from the plan

- `sessionUser(row)` (`tests/support/session-user.ts`) came forward from step 6, in its own commit.
  Step 6 still adds 2FA by default to `createUser` admins.
- `enable` is also refused while 2FA is on, before the password is checked; the plugin's own answer
  would reveal whether the password is right.
- Setup rechecks more under the user lock than the ADMIN role: not anonymized, 2FA not already on, the
  session still exists, an unverified secret exists.
- `trustDevice` and `disableSession` are refused through `auth.api` too, not only over HTTP.
- `tooManyRequests` moved from `server.ts` to `src/lib/auth/api-errors.ts` to avoid an import cycle.
  `src/lib/services/two-factor.test.ts` is an extra test file.
- **For step 5:** `auth.api.enableTwoFactor` doesn't spend `twoFactorChange`, so our actions must.
  `auth.api.disableTwoFactor` works but writes no audit row, so use our own transaction.

### Remaining risk for step 8: unmarked sessions and Better Auth's own endpoints

Our code treats an unmarked session of a user with 2FA as signed out, but Better Auth's endpoints don't
check the mark. Such a session comes from a sign-in that overlapped setup, a sign-in during a rollback,
or `/change-password` with `revokeOtherSessions`. Normal sign-in never leaves one. The risk lasts only
while two-factor stays on: turning it off or changing the app ends these sessions (step 5), so they
never become usable that way.

**It can:**
- read the user's name, email, role and 2FA flag (`/get-session`), and the sign-in method
  (`/list-accounts`);
- list the user's sessions with IP, browser and token for its first 24 hours (`/list-sessions`). A
  token alone is no use: the cookie must be signed with `BETTER_AUTH_SECRET`;
- end any or all of the user's sessions (`/revoke-session`, `/revoke-sessions`,
  `/revoke-other-sessions`);
- change the name and image (`/update-user`);
- change the password, but only with the current one (`/change-password`, 10 tries per IP per 15 minutes).

**It can't:**
- open any page or run any action of ours that needs sign-in, so it has no admin or member access;
- mark itself, change the role or email, or delete the account;
- turn 2FA off or on, read the secret, get new recovery codes, or test codes (404, 400 or 403).

## Notes from steps 3 and 4

Written 2026-12-25. Differences from the plan. Hand checks of both steps: done on 2026-12-26.

- **Recovery codes screen.** It stays up even if the server renders the page again (`TwoFactorSetup`
  shows the codes before it looks at `enabled`). The browser also asks before a reload or closing the
  tab until "I saved these codes" is ticked. Following a link inside the app still loses the codes.
- **More cases load the setup page again** than `ALREADY_ENABLED`: the session is over
  (`UNAUTHORIZED`, `SESSION_ENDED`, `INVALID_TWO_FACTOR_COOKIE`), or the confirm step finds 2FA already
  on, which `verify-totp` answers with `ALREADY_SIGNED_IN`.
- **A dropped connection** shows the generic error on the new screens (`authResult` in
  `client-errors.ts`). The older auth forms, including the password step of sign-in, still stay
  pending. Not fixed here.
- **Back at the password step** of sign-in, the email stays filled in.
- **The QR code** is fixed black on white, not theme tokens: scanners need dark on light.
- **The setup password form uses `method="post"`**, so a submit before the script loads can't put the
  password in the address. The sign-in, sign-up and reset forms still have that gap; a separate fix.

## Notes from step 5

Written 2026-12-25. Hand checks: done on 2026-12-26.

- **Page renders.** A cookie written in a server action makes Next render the page again, and reading a
  session older than a day writes one. So the actions read it through `requireSession` (new in
  `session.ts`) and pass `disableRefresh` to every `auth.api` call. Later actions that show a secret
  must do the same.
- **Dev log.** `next dev` prints an action's arguments. A `FormData` prints as `{}`, a plain object in
  full, so these actions take only `FormData`.
- **Before the limit** come only checks that reveal nothing about the password or code: two-factor is
  on, the admin role for "change app", and the format of the fields.
- **Unknown outcome.** After a dropped connection or a server error the screen says that we can't tell
  whether the change was saved, instead of the generic error.
- **New codes that can't be recorded** (decision 7): the message says that the old codes are gone and
  asks for a code from the app.
- **After new codes**, Done goes back to the manage view, not to `next`, which someone who lost the
  admin role can't open. The account page link now reads "Manage two-factor sign-in".
- **For step 6:** the turn-off text for admins should say that the admin pages close. During "change
  app" the header can show the admin menu for up to 5 minutes, because it keeps the old user.
- **Password-only sessions end** in the transaction that turns two-factor off, for "turn off" and
  "change app" alike: unmarked sessions would become usable again once the mark no longer counts. The
  current session and the user's other verified sessions stay.
- **For step 8:** `requireSession` belongs in `CLAUDE.md`.

## Notes from step 6

Written 2026-12-26. Hand checks: done on 2026-12-26.

- **`canActAs(user, role)`** is a second helper in `admin-access.ts`: for ADMIN it asks
  `hasAdminAccess`, for any other role it compares the role. `requireRole` and the menus use it.
- **Someone else's membership.** An admin without 2FA gets `NOT_OWNER` there, like any member, not
  `ACTOR_NOT_ADMIN`.
- **The flag comes from the locked row** in every service that locks the actor. An admin whose 2FA was
  turned off after the session was read is refused there too.
- **Where the admin lands after setup.** Checked on `next dev` with plain requests. On a full page load
  the guard in `admin-area.tsx` comes first and only knows `ADMIN_HOME`, so `/admin/payments` goes to
  setup with `next=/admin/members`. The page's own guard answers with the exact path, but second. A
  link followed inside the app wasn't checked and may keep the exact path. No proxy header was added.
- **`MobileNav` takes `access`** (role and 2FA flag) instead of `role`. The turn-off form is its own
  component, `TurnOffForm`, so a test can read its text.
- **The allowlist** is in `src/lib/auth/admin-access.test.ts`. It matches whole lines, so changing an
  allowed line also fails the test. `requireRole("ADMIN")` and `requirePageUser(…, "ADMIN")` are the gate
  and need no entry. Allowed:

| Where | Why |
|---|---|
| `admin-access.ts` (2 lines) | The predicate, and `canActAs` passing ADMIN to it |
| `constants.ts` | The list of roles |
| `nav.ts` | Menu data, checked with `canActAs` |
| Setup page (2), account card, `two-factor/actions.ts`, `auth/two-factor.ts`, `services/two-factor.ts` (2) | Who may set up or change 2FA, which has to work before it is on |
| `role-confirm.ts` | The warning before an admin gives up their own role |
| `roles.ts` (3 lines) | The last-admin rule, not gated on purpose |
| `bootstrap-admin.ts` (3 lines) | The first admin, not gated on purpose |
| `trainer-invites.ts` | An admin who accepts a trainer invite keeps the role |

- **For step 8:** `CLAUDE.md` needs `hasAdminAccess`, `canActAs`, the allowlist test, `accessOf` in
  `tests/support/session-user.ts`, and that `createUser` gives admins 2FA by default.

## Notes from the code review

Written 2026-12-26. Five findings, all fixed.

- **A code turns on only the key on its own screen** (findings 1 and 3). A second setup replaces the
  key and the recovery codes, so the first screen could turn on the second key and show dead codes.
  The setup screen now sends `x-two-factor-key-hash`, the SHA-256 of its key, with `verify-totp`
  (`src/lib/auth/setup-key.ts`). `completeTwoFactorSetup` compares it with the stored unverified row
  under the user lock and answers `SETUP_NOT_STARTED` if the row is missing or different, or the
  header is absent. The key itself is never sent back or logged.
- **Accepted: `enable` at the same moment.** An `enable` request that passed its checks just before a
  confirmation commits can still overwrite the row afterwards. It takes the password, a live session
  and that exact moment; `auth:reset-2fa` repairs it.
- **Unknown outcome of the confirmation** (finding 2). After a dropped connection or a server error the
  screen says that we can't tell whether two-factor was turned on. If the next try finds it on, or the
  session over, a "may be on" screen says that the recovery codes were never shown and how to get new
  ones, instead of loading the page again without a word.
- **Leaving the setup page** (finding 4). `useRefreshOnLeave` calls `router.refresh()` when the route is
  hidden or unmounted after the app was removed, while recovery codes show, or after an unknown
  confirmation. That also drops Next's back/forward cache, so Forward asks the server again. Read in
  the Next source, not covered by a test: **check Back and Forward by hand**, from the QR step of
  "change app" and from the recovery codes.
- **Unknown outcome of "Get new recovery codes"** (finding 5) has its own message, because a reload can't
  show whether the codes were replaced.
