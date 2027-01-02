# Security: threat model and OWASP checklist

How to report a vulnerability: [`SECURITY.md`](../SECURITY.md). Plan behind this page:
[`plans/security-baseline.md`](plans/security-baseline.md); deployment:
[`plans/staging-deploy.md`](plans/staging-deploy.md) and [`deploy.md`](deploy.md). Last reviewed
2026-12-02, against the code on `feat/staging-deploy`; the two-factor parts (assets, A01, A07,
A09, known gaps) were added 2026-12-26 on `feat/admin-2fa`
([`plans/admin-2fa.md`](plans/admin-2fa.md)), and the public auth endpoints
(`fix/security-review-public`) and what members can do (`fix/security-review-members`) were
reviewed the same day.

## Assets

- Member personal data: names, emails, membership and payment history.
- Credentials and sessions (password hashes, session cookies, two-factor secrets and recovery
  codes).
- Admin privileges (role changes, manual payments, voids, refunds, freezes).
- Audit log integrity.
- Invite, email-verification and password-reset tokens.
- Money records (payments, refunds, prices).

## Attackers

- **Anonymous internet users:** credential stuffing, sign-up abuse, email flooding, token
  guessing, probing which emails have accounts.
- **A signed-in member** reaching other members' data or admin actions (IDOR, privilege
  escalation, sending ids that are not theirs).
- **A compromised member or admin account** (reused or phished password).
- **Supply chain:** a malicious or vulnerable npm package or GitHub Action.

## Trust boundaries

| Boundary | What crosses it | Control |
|---|---|---|
| Browser ↔ app | Form data, route params, search params, auth requests | Every input is parsed with Zod on the server. Authorization runs on the server in every action, route handler and read model; the UI hiding a button is never the check |
| Browser ↔ Better Auth (`/api/auth/*`) | Auth requests | Only the exact methods and paths in `AUTH_HTTP_ENDPOINTS` (`src/lib/auth/http-endpoints.ts`) reach Better Auth: the 11 endpoints our pages and emails use (the reset link's token is the one variable part: a single segment of letters, digits, `-` and `_`). Everything else answers 404, and a body over 16 KB, counted as it arrives, answers 413, both before Better Auth and its rate limiter run (`src/app/api/auth/[...all]/route.ts`). `http-endpoints.test.ts` fails when the list and the calls in our pages differ |
| Proxy headers ↔ app | Client IP | One header, chosen in `env.ts` (`x-vercel-forwarded-for` on Vercel), accepted only when it holds exactly one valid address (`src/lib/client-ip.ts`). Better Auth reads the same header. The raw IP is used only as a rate-limit identifier and stored only as `keyedHash("ip", …)` |
| `src/proxy.ts` | Requests to `/admin`, `/trainer`, `/account`, `/receipts` | Redirects visitors without a session cookie to sign-in. It is never an authorization decision |
| App ↔ Postgres, Redis (SRH/Upstash), SMTP | Queries, rate-limit counters, emails | Credentials only in env vars, validated by `src/lib/env.ts` at startup, never logged. Rate-limit keys hold only HMAC-hashed identifiers. SMTP to any non-loopback server is authenticated and encrypted (implicit TLS on 465, required STARTTLS otherwise; `src/lib/email/transports.ts`) |
| App role ↔ owner role (deployed databases) | Queries vs schema changes | The app connects as `fitgate_app` through the pooler: DML only, no DDL, nothing on `_prisma_migrations`, no `UPDATE`/`DELETE` on `audit_logs`. The owner role (`DIRECT_URL`) is used only by `prisma migrate deploy` in the Vercel production build (`deploy.md`) |
| Vercel Cron → app | `GET /api/cron/membership-reminders` | The route answers `401` before any database work unless `Authorization` is `Bearer <CRON_SECRET>`, compared in constant time over SHA-256 digests (`src/lib/cron-auth.ts`). `CRON_SECRET` is 32+ characters and required on Vercel in production (`env.ts`), so a missing one fails the deploy instead of leaving the route open or dead. Unset elsewhere, every request is refused. The cron entry in `vercel.json` carries only the path and the schedule, never a bypass secret (`scripts/vercel-config.test.ts`); the route does no work for a caller without the secret and runs only a bounded batch (100 reminders, 75 s) |
| Internet ↔ staging | Every request | Vercel Authentication on all deployments (only the owner gets in), `X-Robots-Tag: noindex` |
| App → Have I Been Pwned | The first 5 hex characters of the password's SHA-1 (k-anonymity) | No email, no user id, no full hash. 3 s timeout; fails open (see Decisions) |

**Public data.** The landing page (`/`) shows database content to every visitor, without a sign-in or a token, through
one read model (`src/lib/services/memberships/public-offer.ts`). It returns the name, price, length, class access,
people and freeze days of the plans on sale, the Day Pass price, and the gym's time zone and opening hours: no ids,
no Stripe fields and no user data. It reads no session, takes no arguments, and its result is cached for everyone, so a
visitor can neither steer the query nor cause one per visit. A failed read logs only the error's name and code. The
page loads nothing from other origins, so the CSP is unchanged.

## OWASP Top 10:2025 checklist

Edition checked against <https://top10.owasp.org/2025> on 2026-12-02.

| # | Category | Where the code handles it | Gaps |
|---|---|---|---|
| A01 | Broken Access Control | `requireUser`/`requireRole`/`requirePageUser` (`src/lib/auth/guards.ts`, uncached DB session read) in every action, route handler and read model. Membership services lock the rows and check the actor in the transaction (`authorizeOwnerOrAdmin`, `requireActiveAdmin` in `memberships/internal.ts`), so an id from the client never grants access. The ADMIN role alone gives no admin power: it takes two-factor sign-in too (`hasAdminAccess` in `src/lib/auth/admin-access.ts`), checked by the guards, by the services that act on an admin's behalf (from the locked row) and by the menus; `admin-access.test.ts` fails on any other comparison with the role outside a short allowlist. A role change revokes the user's pending trainer invites in the same transaction (`changeUserRole`), so an unused invite can't undo a later demotion. The receipt page (`/receipts/[paymentId]`) reads through `getPaymentReceipt`, which filters by payer unless the user is an admin and gives the same not-found page for a malformed id, an unknown payment, a pending or failed one and someone else's (a Couples partner's view of the owner's payment too), so a payment id reveals nothing; it never selects the reference, note, recorder or correction reasons (`src/app/receipts/[paymentId]/receipt-view.test.tsx`). The admin layout gate (`src/app/admin/admin-area.tsx`) renders no admin markup before the role check. Action tests check every action refuses the wrong roles and changes nothing (e.g. `src/app/admin/memberships/actions.test.ts`). CSRF (verified 2026-12-02): `src/lib/auth/server.ts` sets no `disableCSRFCheck`, `disableOriginCheck`, `trustedOrigins` (so only the `BETTER_AUTH_URL` origin is trusted; Better Auth would also read a `BETTER_AUTH_TRUSTED_ORIGINS` env var, which is in neither `env.ts`, `.env.example` nor CI) or cookie-attribute override, so Better Auth's origin check stays on and its session cookie keeps the default `SameSite=Lax`, `HttpOnly`; `next.config.ts` sets no `serverActions.allowedOrigins`, so Server Actions keep Next's same-origin check. A former partner sees only their own stay on a membership, never its later dates (`PastMembership` in `memberships/queries.ts`). Manual access check done 2026-12-26: every action, read model, page and route, tried as another member, a partner, a former partner, a trainer, an admin without two-factor and signed out | Non-admins on admin URLs get the not-found UI with status 200, not 404 (decision 10 in `plans/memberships-ui.md`) |
| A02 | Security Misconfiguration | `env.ts` validates all config at startup; production refuses the console email transport, an `http://` app URL other than localhost, and an unset client-IP header off Vercel. Secure cookies on HTTPS. Reset and invite pages send `no-referrer`; invite pages are `noindex`. Security headers on every response (`src/lib/security-headers.ts` via `next.config.ts`): CSP, HSTS without preload, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` (`no-referrer` on invite and reset pages), `Permissions-Policy`, and `X-Robots-Tag: noindex` unless `ALLOW_INDEXING=true` (production only). PR previews are off (`vercel.json` skips non-production builds; the build script refuses them) | None known |
| A03 | Software Supply Chain Failures | `package-lock.json` with `npm ci` in CI. GitHub Actions pinned to commit SHAs, workflow `permissions: contents: read`, no secrets in CI. New dependencies need the owner's approval; CLIs run as exact `npx <pkg>@<version>`; Prisma pinned. `npm audit` recorded in `plans/deploy-tradeoffs.md` (none in the production runtime) | No Dependabot or scheduled audit. The `effect` and `mysql2` ([GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9)) advisories wait for a Prisma update: both packages come only with the Prisma CLI, not the running app. Last `npm audit`: 2026-12-27, 4 high, 0 critical |
| A04 | Cryptographic Failures | Better Auth's scrypt password hashing (`bootstrapAdmin` uses the same configured hasher, `hashPasswordWithoutBreachCheck`). Tokens from `generateToken()` (32 random bytes), only their `sha256` stored; Better Auth verification identifiers stored hashed. IPs and rate-limit identifiers HMAC'd with `HASH_SECRET` (`keyedHash`). TLS from Vercel, Neon and Upstash; SMTP over TLS with authentication. HSTS (`max-age=63072000; includeSubDomains`) | HSTS preload for our own domain is a production decision |
| A05 | Injection | Prisma queries, and raw SQL only as tagged `$queryRaw` templates (parameterized; no `$queryRawUnsafe`/`$executeRawUnsafe`). React escapes output; `dangerouslySetInnerHTML` is used only for the landing page's two inline scripts, constants with no user or request data (`PIN_SCRIPT` in `src/app/(landing)/story-pin.ts` decides whether the story is pinned, `HEADER_LOOK_SCRIPT` in `src/components/layout/header-look.tsx` sets the header's look). Email templates escape user-supplied text in HTML (`src/lib/email/templates.ts`). Notes and reasons reject emails and URLs (`memberships/schemas.ts`), and so do names, which our emails show, also to unverified addresses (`nameSchema` in `src/lib/auth/schemas.ts`, which refuses control characters too; Better Auth's `/update-user`, which would skip it, answers 404 over HTTP, and sign-up refuses a name with spaces around it, since Better Auth stores it as sent). Better Auth's log messages, which can quote the request, lose their control characters and are cut at 500 characters (`src/lib/auth/logger.ts`), so a request can't forge a log line. Notes and reasons recognize a bare domain only by the common endings in `hasNoContactData`. Names also refuse any slash or backslash, and a domain with any ending, in any alphabet; only one whose part right before the ending is a single letter or digit, with an uncommon ending (`x.xyz`, `win.x.xyz`), still passes, since it looks like an initial. For names, notes and reasons the length check comes first and stops the rest, because these patterns get very slow on long text. A static CSP allows nothing external: no foreign scripts, no plugins, no `<base>` hijacking, no off-site form posts, `connect-src 'self'`, no framing. Zod runs `jitless` in the browser (`src/instrumentation-client.ts`), so production needs no `'unsafe-eval'` | `script-src` needs `'unsafe-inline'`: nonces would make every page dynamic, which the prerendered shells (Cache Components) can't do, and the streamed RSC scripts change per request, so hashes can't cover them. Revisit when Next supports nonces or hashes with prerendered shells; the landing page's two inline scripts then need a nonce or hash too |
| A06 | Insecure Design | Business rules in `src/lib/services/`, each change in one transaction with row locks in a fixed order (User → Membership → ClassSession). Database backstops: CHECK constraints, partial unique indexes, the `users_last_admin_guard` trigger. Prices come from the plan record, never the client. Money in integer cents. One `now` per call, no SQL `now()`. A manual extension is recorded only once: the form sends the period end it was shown, and the service refuses (`PERIOD_CHANGED`) when the stored end differs, under the row locks and before any write (`memberships/manual.ts`). Membership ending reminders are idempotent: a `membership_reminders` row per `(membership, user, period end)` is claimed before the send, so a cron run delivered twice or two overlapping runs send each reminder once, and a run that died mid-send is never retried for that row (`memberships/reminders.ts`). The claim locks the recipient before the membership, the same order as every other service. Freeze requests are limited to 10 a day per user (`freezeRequest`), refused ones included, so requesting and cancelling in a loop can't flood the audit log | Online payments (Stripe) not built yet: webhook signature and idempotency are planned rules |
| A07 | Authentication Failures | Better Auth email/password with required email verification, 10-128 character passwords, 7-day sessions, no cookie cache (a role change applies on the next request), sessions revoked on password reset. Rate limits per IP and per email (`src/lib/rate-limit/index.ts`, numbers in `spec.md`). Breached-password check on sign-up, reset and change password, and on the first admin (`src/lib/auth/breached-password.ts`). Sign-up, reset and verification-email requests answer the same for known and unknown emails: every auth email is sent after the response, so a slow or failed send doesn't show, and sign-up refuses any field but name, email, password and `callbackURL` with the same 400 (`signUpRequestSchema`). Confirming an email signs nobody in (`autoSignInAfterVerification: false`): whoever signed up may not own the address, so the owner still has to enter the password and finds out if someone else chose it, and `/verify-email` offers a reset, which ends every session. Verification links always come back to `/verify-email` (`verificationLink` in `src/lib/auth/redirect.ts`). Reset emails link to Better Auth's `GET /reset-password/<token>`, which checks the token without using it up and goes on to our `/reset-password`, with an error at once for an expired or used link. We build the link from the token with a fixed `callbackURL` (`sendResetPassword` in `server.ts`), so a `redirectTo` in the request can't send the token elsewhere, and Better Auth refuses a `callbackURL` on another site. Return paths go through `safeRedirectPath`, which also refuses a path that only becomes an off-site address once its dot segments are resolved (`/.//evil.com`). The last active admin can't be demoted (`changeUserRole` plus the trigger). Two-factor sign-in (TOTP and 10 single-use recovery codes, both stored encrypted) is required for admin access: a password alone gives no session to a user who has it on, a session not made by the code step reads as signed out, setup ends the other sessions, and there are no trusted devices or codes by email. Turning it off, new codes and changing the app need the password and a current code; over HTTP the endpoints that would do these with a password alone, and `/verify-password`, answer 404, like every endpoint outside `AUTH_HTTP_ENDPOINTS`. Code tries are limited per IP, per challenge (5) and by a 15-minute lock after 10 wrong codes (`src/lib/auth/two-factor.ts`) | No 2FA for members or trainers; the two-factor risks are under Known gaps. Refused breached passwords count against the per-IP limits (see Known gaps) |
| A08 | Software or Data Integrity Failures | `audit(tx, …)` rows written in the change's own transaction, so a change and its audit row commit or fail together. Single-use, expiring, hashed tokens. CI (`ci-passed`) is the required check on `main`. Lockfile integrity hashes checked by `npm ci`. On deployed databases the app role has no `UPDATE`/`DELETE` on `audit_logs`, so the audit table is append-only for the app (`deploy.md`). Deploys come only from `main`, whose merges require `CI passed`; migrations run only after a successful build | Locally and in tests the audit table is append-only by convention only (tests truncate it). Stripe webhook verification comes with Stripe |
| A09 | Security Logging and Alerting Failures | Sensitive actions audited (role changes, freezes, manual memberships and payments, voids, refunds, trials, invites, and two-factor: turned on, turned off, reset by script, recovery code used, recovery codes replaced; never a secret or code. A spent recovery code and new codes are recorded right after the change, not in its transaction: if the row can't be written, nobody gets in and no new code is shown). A membership's page pages through its whole audit trail, 50 rows at a time with no cut-off, so many newer rows can't hide an older one. Audit details and logs hold no emails, links, tokens or other personal data; IPs only as `keyedHash`. Email failures log one line with the error class and SMTP codes, plus a `kind` (for example `freeze_approved`) for notification emails, and never an address, name or link; a notification that can't be built logs only `[notify] <kind> not sent` with the error class. The reminder cron logs counts only (`[cron] membership-reminders`), and a failed claim or record logs the error class and code. Better Auth's logger stays at its default `warn`: its `info` line for sign-ups with an existing email contains the address. Its messages are cleaned and cut first (A05). Staging: Vercel runtime logs (kept 1 hour on Hobby), failed-deployment notifications, and the providers' usage emails | No error alerting and no security alert emails (see Known gaps) |
| A10 | Mishandling of Exceptional Conditions | Authorization fails closed: a missing session or role throws before any work. The HIBP check fails open only on its two known "could not check" outcomes (timeout, its own 500 without a code) and rethrows anything else. Redis failures fall back to a per-instance memory limiter rather than no limit. `toMembershipError` maps unique-index violations to domain codes; unknown errors are rethrown, not shown to users. Email delivery errors become a generic `EmailDeliveryError`. Notification emails go out after the change commits, and `notify` never throws: a failed send neither undoes nor fails the change (admin results add a sentence saying the email wasn't sent), and one failing reminder doesn't stop the cron run. SMTP has connect, greeting and socket timeouts (`SMTP_TIMEOUTS`), so a hung server can't hold an action for minutes | No outbox: a failed notification email is not retried, except reminders (3 attempts across runs); see the follow-up list in `plans/email-notifications.md` |

## Known gaps and owners

| Gap | Owner |
|---|---|
| CSP `script-src 'unsafe-inline'` (see A05) | Revisit when Next supports nonces or hashes with prerendered shells. Include the landing page's two inline scripts |
| Error alerting. Proposal: Sentry (`@sentry/nextjs`, a new dependency; free Developer plan, 1 user, about 5K errors/month). It adds instrumentation files, `SENTRY_DSN`, a source-map upload token in the build, and `connect-src` for its ingest host (or a tunnel route). It must scrub: `sendDefaultPii: false`, and a `beforeSend` that strips cookies, headers, query strings and the token segment of `/invite/*` paths | Production deployment |
| Database backups: Neon Free restores only the last 6 hours (enough for staging; the test restore is recorded in `deploy.md`) | Production deployment (paid Neon plan or a daily `pg_dump`) |
| Vercel has no build-only env vars, so functions can read `DIRECT_URL` (the owner role) at runtime. The app never reads it (`env.ts` and `db.ts` use `DATABASE_URL`) | Accepted (decision 5 in `plans/staging-deploy.md`) |
| Vercel request logs hold URL paths and queries: invite tokens, reset tokens (in the emailed link's path, then as `?token=`), admin `?q=` (names and emails, also in parts, since the search runs while typing). Tokens are single-use, stored hashed and expire; logs are kept 1 hour | Accepted (decision 15 in `plans/staging-deploy.md`) |
| Whether Vercel Cron requests pass "All Deployments" Vercel Authentication on staging is unverified (Vercel's docs don't say), and a failing cron run raises no alert (the error alerting gap above) | The staging check after the notifications merge (`deploy.md` sections 7 and 11) |
| Two-factor: **the first setup trusts the password.** Whoever holds the password of an admin without two-factor can set up their own app: right after the deploy, after a promotion, after a reset and during "change app" | Accepted. Set up at once; `auth:reset-2fa` undoes a hostile setup |
| Two-factor: **password-only sessions** can only end themselves and test whether an email is their own (see below) | Accepted |
| Two-factor: **rollback** to code from before it ignores it, so a password is enough for admin power while rolled back. Sessions made then are unmarked and need a new sign-in after rolling forward | Accepted |
| Two-factor: **a code can be used again** for up to about 90 seconds (the plugin doesn't remember used codes). It also takes the password | Accepted |
| Two-factor: someone with the password **can keep an admin locked out**, 15 minutes at a time, with wrong codes. Resetting the password stops it | Accepted |
| Two-factor: **database access beats it** (`auth:reset-2fa` needs only the database URL and the app's env) | Accepted |
| Two-factor: **rotating `BETTER_AUTH_SECRET`** makes the stored secrets and recovery codes unreadable (`deploy.md` section 12) | Versioned secrets, a follow-up |
| Two-factor: setup relies on the Better Auth plugin setting the flag through `updateUser`. The version is pinned and `two-factor.test.ts` fails if an upgrade changes it | Accepted |
| No security alert emails (two-factor on, off or reset, recovery code used) | Follow-up |
| Dependabot or a scheduled `npm audit` | Not planned yet |
| The trial start IP rate limit keys on the full IPv6 address (no `/64` grouping), so one user can rotate addresses inside their range (decision 7 in `plans/deploy-tradeoffs.md`) | A later rate-limit fix |
| Someone who signs up with another person's email first keeps a working password from the moment the owner confirms the address until the owner resets it. Our verification email says to ignore it if you didn't create an account, and the "already have an account" email and `/verify-email` offer the reset | Accepted |
| Someone can use up another person's 3 reset emails per hour. The links in those emails work for the owner, and the refused form says so for any address, with or without an account (`resetRequestFailure`) | Accepted; the limit stops email flooding |
| Refused breached passwords count against the per-IP limits (sign-up 5 / hour, reset 10 / 15 min) | Accepted (decision 7 in `plans/security-baseline.md`); revisit if real users hit it |

### Password-only sessions of a user with two-factor

Our code treats a session not made by the code step as signed out while two-factor is on, but
Better Auth's own endpoints don't check that mark. Such a session comes from a sign-in that
overlapped the setup or a sign-in during a rollback; normal sign-in and confirming an email never
leave one. Turning two-factor off or changing the app ends them, so they never become usable that way.

- **It can** sign itself out, and tell from the answer of `/send-verification-email` whether an
  email is the account's own, which whoever signed in with it already knows.
- **It can't** read the profile or the session list, end other sessions or change the password:
  those endpoints aren't in `AUTH_HTTP_ENDPOINTS`. Nor can it open a page or run an action of ours
  that needs sign-in, so it has no admin or member access; mark itself; change the name, image,
  role or email; delete the account; turn two-factor on or off; read the secret; get new recovery
  codes; or test codes.

Before `/change-password` joins the list (it has no page yet): with `revokeOtherSessions` it
replaces the current session with one without the mark, and an unmarked session could use it to
test the current password (10 tries per IP per 15 minutes).

## Decisions

- **Admin search keeps `?q=` in the URL** (`/admin/today`, `/admin/members`, `/admin/memberships`,
  `/admin/payments`, `/admin/users`, `/admin/trainers`). The GET form works before its script has
  loaded, and results can be bookmarked, reloaded and paginated. The value is typed by an admin,
  not built from stored data. Exposure: the query can reach the browser history, Vercel request
  logs and the `next` sign-in return path. The search runs while typing (250 ms after the last
  key), so the logs also hold parts of names and emails, several for one search; the history holds
  only the last one, because each search replaces the entry before it. Browsers
  already send only the origin cross-site by default, and an explicit
  `Referrer-Policy: strict-origin-when-cross-origin` is sent on every response.
- **The breached-password check fails open.** HIBP is a hardening layer on top of the length
  rules and rate limits, so an outage or a slow response (over 3 s) must not block sign-up or
  password reset. The password is accepted and one line without personal data is logged:
  `[auth] breached-password check unavailable (<timeout|unreachable>); password accepted`. Any
  other unexpected failure still refuses the request.
- **Invite tokens stay in URLs.** That is inherent to emailed links: single use, stored hashed,
  valid 7 days, and the invite pages send `no-referrer` (`plans/deploy-tradeoffs.md`).
- **Signed-out auth forms forget what was typed when their page is hidden.** With Cache
  Components a route the user leaves stays mounted in a hidden `<Activity>`, so on a shared
  browser the next person could see the previous sign-up address, a failed sign-in's email and
  password, or a success view. The auth forms render inside `ResetWhenHidden`, which remounts them
  as the route hides, also clearing unsubmitted input (`plans/auth-form-state.md`;
  `tests/ui/reset-when-hidden-forms.test.ts` keeps new ones covered). The invite accept forms are
  signed-in only and use the same wrapper just to clear a stale accepted view or error. Signed-in
  state is cleared by the full reload on sign-in and sign-out (`hardNavigate`).
