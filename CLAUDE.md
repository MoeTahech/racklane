# RackLane

The product name lives in `APP_NAME`; the repository, the npm package name and the lowercase `fitgate` internal ids (cookie prefix, keyedHash prefix, lock keys, DB names) keep the old name on purpose.

Gym management web app: memberships + billing, QR check-in with live occupancy,
class booking with waitlists. Goal: production-quality, deployed, portfolio piece.
Full spec: docs/spec.md (read it before planning a new feature).

## Next.js version warning
Per [AGENTS.md](AGENTS.md): this is Next.js 16.4.6 / React 19.3 with breaking
changes versus common training data. Before writing Next.js code, read the
relevant guide in `node_modules/next/dist/docs/` and heed deprecation notices.
Leave the AGENTS.md block in place (auto-written by `next dev`).

## Environment
- Windows + PowerShell. Use PowerShell syntax, not bash (no `rm -rf`, `export`).
- Package manager: npm.
- Windows PowerShell 5.1 reads UTF-8 files without a BOM as ANSI, so
  `Get-Content`/`Set-Content` round-trips corrupt non-ASCII text (e.g. `…`).
  Edit files with editor tools, not PowerShell read/write.
- Edit files only with the Edit/Write tools, never with Python or shell one-liners.
- Line endings: `.gitattributes` (`* text=auto eol=lf`) keeps LF in the repository and in
  checkouts on every OS, so Windows shows no LF/CRLF warnings. Don't set per-file `eol`
  overrides.
- Node: `engines.node` in `package.json` (`24.x`) is the one source of truth. CI's
  `actions/setup-node` and Vercel both read it; there is no `.nvmrc`.

## Stack
- Next.js (App Router, `src/` dir) + TypeScript strict + Tailwind v4
- PostgreSQL 17 (local: Docker on host port 5433; prod: Neon, must be PG 17)
- Prisma 7.10.1 pinned (npm `latest` tag points to an 8.x RC; do not upgrade
  without asking). Driver adapter `@prisma/adapter-pg`.
- Better Auth 1.7.27 (email/password, `@better-auth/prisma-adapter`; no admin
  plugin). Roles MEMBER, TRAINER, ADMIN in `users.role`. CLI only via
  `npx auth@1.7.27`, not installed.
- Zod 4 for validation. Vitest 5 for tests. `uqr` (pinned) draws the two-factor QR code.
- Redis via `@upstash/redis` (prod: Upstash; local: `redis` + `srh` REST proxy
  in compose). Rate limiter is our own Lua script, not `@upstash/ratelimit`
  (its scripts use an Upstash-only flag that local Redis rejects).
- Hosting (staging): Vercel Hobby, functions in `fra1`; Neon Postgres 17 and Upstash in AWS
  `eu-central-1`; Resend over SMTP in test mode. Setup, smoke test, backups and rollback:
  `docs/deploy.md` (plan in `docs/plans/staging-deploy.md`). One Vercel Cron job (`crons` in
  `vercel.json`, legacy Cron Jobs, not Schedules): `0 5 * * *` UTC, the Hobby limit of one run a day
  that fires anywhere in the hour (07:00 to 08:59 in Beirut); `docs/deploy.md` has the Cron section.
- Email via nodemailer: Mailpit locally (`EMAIL_TRANSPORT=smtp`) or `console`; Resend SMTP
  on Vercel (`SMTP_USER`/`SMTP_PASSWORD`, both or neither; required in production unless
  `SMTP_HOST` is loopback, so CI and local builds use Mailpit without them). Ports 465 and
  2465 are implicit TLS; any other port to a non-loopback host requires STARTTLS. The sender is `{ name: APP_NAME, address:
  env.EMAIL_FROM_ADDRESS }` (a bare address, `z.email()`), passed to nodemailer as an address
  object; never put a display name in env. SMTP timeouts: 10 s to connect, 10 s for the greeting,
  20 s of socket idle (`SMTP_TIMEOUTS` in `transports.ts`), so a hung server can't hold an action.
- UI: shadcn/ui (`base-nova` style, `components.json`) on Base UI (`@base-ui/react`),
  `class-variance-authority`, `lucide-react` icons, `tw-animate-css`. Class merging via
  `cn` from `@/lib/utils` (re-exports the `cn` package; never import `cn` directly). The
  shadcn CLI only via `npx shadcn@4.23.0`, not installed; the state variants its
  `tailwind.css` would add are copied into `globals.css`.
- Playwright MCP server for driving the app in a browser: project-scoped in `.mcp.json`,
  `npx -y @playwright/mcp@<exact version>` (not an npm dependency; bump the pin by hand).
  A new or changed project MCP server needs a one-time approval in `/mcp` after a window
  reload before its tools connect. It uses the installed Chrome. No Playwright Test, no E2E yet.
- Accessibility tooling: `eslint-plugin-jsx-a11y` recommended rules run in `npm run lint`
  (`eslint.config.mjs` adds only the rules; `eslint-config-next` registers the plugin), and
  `axe-core` (both pinned devDependencies) is injected by `scripts/axe-audit.js` through
  `browser_run_code_unsafe` with `filename: "scripts/axe-audit.js"`; manual only, nothing in CI.
  `.playwright-mcp/` is git- and lint-ignored.
- Planned, not installed yet: Stripe (test mode only).

## Commands
- `npm run dev` / `npm run build` / `npm run start`
- `npm run build:vercel` is Vercel's build command (`vercel.json`): `next build`, then
  `prisma migrate deploy` against `DIRECT_URL`. It refuses to run unless `VERCEL=1` and
  `VERCEL_ENV=production`, and refuses a pooled `DIRECT_URL`; never run it locally.
- `npm run lint` (ESLint 9 flat config in `eslint.config.mjs`)
- `npx shadcn@4.23.0 add <item>` add a UI primitive to `src/components/ui/`; then switch
  its `cn` import to `@/lib/utils` and adjust it to our tokens.
- `npx tsc --noEmit` type check. Route types (`PageProps`, `LayoutProps`) are
  generated: after adding or renaming routes run `npx next typegen` first.
- `docker compose up -d` start local services (Postgres, Redis + SRH REST proxy
  on 8079, Mailpit SMTP 1025 / UI http://localhost:8025); `docker compose ps` status
- `npm run db:migrate` (`prisma migrate dev`), `npm run db:deploy` (prod migrations)
- `npm run db:seed` seed plans, gym settings, opening hours (create-only, safe to re-run)
- `npm run db:studio`; `npx prisma generate` (also runs on `postinstall`; Prisma 7
  `migrate dev` does not run it, so run it after schema changes)
- `/verify` (project skill in `.claude/skills/verify/`): tsc, lint, tests in order;
  stops at the first failure.
- `/migration` (project skill in `.claude/skills/migration/`): the full schema
  change workflow (create-only, raw SQL, drift check, generate, constraint tests).
- `npm test` (`vitest run`) / `npm run test:watch`. Needs Docker running and
  `TEST_DATABASE_URL` (database name must end in `_test`).
- Run the reminder cron locally (PowerShell, against Mailpit at http://localhost:8025): put a random
  `CRON_SECRET` (32+ characters) in `.env`, start `npm run dev`, copy the value, then:
  `$secret = (Get-Clipboard).Trim(); Set-Clipboard " "; try { Invoke-RestMethod -Headers @{ Authorization = "Bearer $secret" } http://localhost:3000/api/cron/membership-reminders } finally { Remove-Variable secret }`.
  It prints the counts. To bring a manual recurring membership with a verified owner into the
  window, on dev data only: `docker compose exec postgres psql -U <user> -d <db> -c "UPDATE memberships SET current_period_end = now() + interval '2 days' WHERE id = '<id>'"`.
- `npm run auth:create-admin` create the first admin (only while none exists);
  prompts, or reads `ADMIN_NAME`/`ADMIN_EMAIL`/`ADMIN_PASSWORD`. Scripts that
  import server code run with `tsx --conditions=react-server --env-file-if-exists=.env`.
- `npm run auth:reset-2fa` remove a locked-out user's two-factor sign-in; interactive only, names
  the database first (`scripts/reset-2fa-flow.ts`; steps for Neon in `docs/deploy.md` section 12).
- CI (`.github/workflows/ci.yml`, plan in `docs/plans/ci.md`) runs on every PR to `main` and
  on pushes to `main`, with no secrets. Jobs `check` (`npm ci`, `next typegen`, type check, lint,
  build; no services) and `test` (Postgres 17, Redis + SRH, Mailpit service containers; then
  `prisma migrate deploy` on an empty scratch database, the drift check with `--exit-code`, the
  seed, and `npm test`) run in parallel; `ci-passed` ("CI passed") fails unless both succeed and
  is the one required status check in branch protection. Reproduce it locally in PowerShell.
  The scratch database is `fitgate_scratch` on the compose Postgres: `<port>` is `POSTGRES_PORT`
  from `.env` (default 5433); take it, the user and the password from `.env` without printing
  them. `loadEnvFile` and `--env-file` never override variables already set, so these win over
  `.env`. `npm run build` runs with `NODE_ENV=production`, so `.env` must pass the production env
  rules: `EMAIL_TRANSPORT=smtp` (`console` is refused) and `CLIENT_IP_HEADER=x-forwarded-for`
  (required in production off Vercel). The migration checks match CI's empty
  database only on a fresh `fitgate_scratch` (`migrate deploy` creates it): on one kept from an
  earlier run it applies only new migrations and the seed changes nothing, so drop it first (the
  separate command below). Each step runs only if the previous one exited 0 (PowerShell 5.1 has
  no `&&`), so the last output shows the failure:
  ```powershell
  docker compose up -d
  if ($LASTEXITCODE -eq 0) { npx next typegen }
  if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }
  if ($LASTEXITCODE -eq 0) { npm run lint }
  if ($LASTEXITCODE -eq 0) { npm run build }
  $env:DATABASE_URL = "postgresql://<user>:<password>@localhost:<port>/fitgate_scratch"
  $env:DIRECT_URL = $env:DATABASE_URL
  if ($LASTEXITCODE -eq 0) { npx prisma migrate deploy }
  if ($LASTEXITCODE -eq 0) { npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code }
  if ($LASTEXITCODE -eq 0) { npm run db:seed }
  Remove-Item Env:DATABASE_URL, Env:DIRECT_URL
  if ($LASTEXITCODE -eq 0) { npm test }
  if ($LASTEXITCODE -ne 0) { Write-Error "Stopped: exit code $LASTEXITCODE" }
  ```
  Dropping the scratch database (before a run, for a fresh one, or afterwards) is destructive
  and separate:
  `docker compose exec postgres psql -U <user> -d <POSTGRES_DB> -c "DROP DATABASE IF EXISTS fitgate_scratch"`.

## Testing
- Vitest, config in `vitest.config.mts`. Tests are colocated as `src/**/*.test.ts(x)`
  and `scripts/**/*.test.ts` (e.g. `scripts/vercel-build.test.ts`; `scripts/vercel-config.test.ts`
  checks that every `crons` path has a `route.ts`, runs daily, and carries no query string or
  secret); shared setup and helpers live in `tests/`.
- Component tests (`.test.tsx`, Node environment, no DOM) render with `renderMarkup` from
  `tests/support/markup.ts` (`renderToStaticMarkup` + a small parser) and assert structure and
  attributes with `find`/`findAll`/`byTag`/`byAttr`/`textOf`/`classesOf`. Behaviour that needs
  a browser (focus, events) is checked by hand. Async server components: `renderMarkup` doesn't
  wait (a pending one shows its `<Suspense>` fallback), so on a route tree it gives the
  prerendered shell; `renderServerMarkup` awaits every boundary and rejects with the first error
  React reports, e.g. a `notFound()`/`redirect()` digest (see `src/app/admin/layout.test.tsx`).
- Global setup runs `prisma migrate deploy` against `TEST_DATABASE_URL` (creating
  the database if missing); workers get it as `DATABASE_URL`. Test files run
  sequentially and all tables are truncated before each file.
- `server-only` is aliased to its empty module so server code can be imported.
- Integration tests hit real local services: Redis through SRH (use a unique key
  prefix) and Mailpit (`tests/support/mailpit.ts`). Requests to Better Auth go
  through the route handler with a random `x-forwarded-for` (the header outside Vercel) so per-IP
  limits don't collide across runs. Factories in `tests/support/factories.ts` (plan presets, e.g.
  `createThreeMonthPlan` (30 freeze days) and `createYearlyPlan` (60); `createPlan` defaults to
  `maxFreezeDaysPerYear: 0`, so freeze tests use one of those; `createFreeze` takes a `category`,
  default `OTHER`; `createOwnedMembership`); `expectMembershipError` in `tests/support/membership-errors.ts`.
- Tests never reach the internet: `tests/setup.ts` installs the `fetch` guard from
  `tests/support/outbound-fetch.ts`. Only the hostnames `localhost`, `127.0.0.1` and `[::1]` pass
  through, on any port (SRH, Mailpit); any other host throws `Outbound request to <host> blocked
  in tests`. Requests to `api.pwnedpasswords.com` are answered by a fake that defaults to "clean"
  and is reset after each test; steer it with the `pwned` helpers (`breached`, `malformed`,
  `unavailable`, `requests`, `reset`). The guard covers `fetch` only, not `node:http`/`https` or
  raw sockets, so new code that reaches the network another way needs its own stub.
- CI runs the same suite with fixed throwaway env values (workflow-level `env:` in `ci.yml`,
  none of them secrets) and service containers published on `localhost`: Postgres 5432 (compose
  uses 5433 on the host only), SRH 8079, Mailpit SMTP 1025 / UI 8025. Tests must not assume
  5433, and the Mailpit helpers honour `MAILPIT_UI_PORT`. Service `env:` values in the workflow
  are literal copies of the workflow `env:`; keep them in step.
- Time-dependent tests fake only `Date`: `vi.useFakeTimers({ toFake: ["Date"] })` +
  `vi.setSystemTime(...)`, restored with `vi.useRealTimers()` in `afterEach`.
- Code that calls `requireUser`/`requireRole` is tested by mocking `@/lib/auth/session` with the
  real guards over a hoisted user: `vi.mock("@/lib/auth/session", async () => (await
  import("@/lib/auth/guards")).createGuards(async () => session.user))`, with `session` from
  `vi.hoisted` and reset in `afterEach` (see `memberships/queries.test.ts`). `requirePageUser`
  comes from `createGuards` too, so the mock covers page guards (`src/app/admin/admin-pages.test.tsx`).
- `createUser` gives an ADMIN two-factor by default (`twoFactorEnabled: false` for one without).
  Build session users with `sessionUser(row)` and role/flag pairs with `accessOf`
  (`tests/support/session-user.ts`). `tests/support/two-factor.ts` goes through the real setup
  and sign-in (`createAdminWithTwoFactor`, `currentCode`, `Browser`; `browser.postToBetterAuth` goes
  past the route handler to endpoints outside `AUTH_HTTP_ENDPOINTS`).
- Server action tests (`actions.test.ts` beside `actions.ts`) call the real action on the test
  database. Same session mock, but spread the guards module too (`{ ...guards,
  ...guards.createGuards(...) }`) so `isAuthError` stays; mock `next/cache` (`refresh: vi.fn()`)
  and `@/lib/request-ip` (`getRequestIp`, `getRequestIpHash`). Build the FormData with the
  form's field names (dialog fields too) and check every action is refused for the wrong roles
  and changes nothing (see `src/app/admin/memberships/actions.test.ts`).

## Architecture
- `next.config.ts` enables `cacheComponents` and `partialPrefetching`; consult
  the bundled docs before writing data fetching or caching code.
- Security headers: `src/lib/security-headers.ts` (pure, imported relatively by `next.config.ts`,
  which loads in plain Node: no `server-only`, `env.ts` or `@/` imports there) builds the
  `headers()` rules: a static CSP (no nonces: they would make every page dynamic; `script-src`
  has `'unsafe-inline'`, plus `'unsafe-eval'` only in `next dev`), HSTS without preload,
  `X-Frame-Options`, `nosniff`, `Referrer-Policy` (`no-referrer` on invite and reset pages),
  `Permissions-Policy`, and `X-Robots-Tag: noindex` unless `ALLOW_INDEXING=true`. A new external
  origin (scripts, images, `fetch` from the browser) needs a CSP change. `src/instrumentation-client.ts`
  sets Zod `jitless` so its `Function("")` probe doesn't trip the CSP in production, and hands Next's `onRouterTransitionStart` to
  `src/lib/navigation-start.ts` (`onNavigationStart(listener)`: a client navigation starts, long before a slow answer arrives).
- Tailwind v4 runs through a Turbopack rule; imported via `@import "tailwindcss"`
  in `src/app/globals.css`.
- Path alias: `@/*` -> `src/*`.
- The app name lives only in `APP_NAME` (`src/lib/brand.ts`, client-safe), guarded by
  `tests/ui/app-name.test.ts`, which fails when APP_NAME's current value appears (case-sensitive) in
  any `.ts`/`.tsx` under `src/` or `tests/` outside `brand.ts` and `src/generated`, so a rename is
  a one-line edit in `brand.ts`. Lowercase `fitgate` internal identifiers (cookie prefix, keyedHash
  prefix, lock keys, DB names) are not the brand and must not follow a rename. The guard scans only
  `.ts`/`.tsx` under `src/` and `tests/`, and `GymSettings.name` (seeded in `prisma/seed.ts`) is
  the gym's name, not the product name, so it does not follow a rename. A rename also needs a new
  `src/app/(landing)/opengraph-image.jpg`, which has the wordmark drawn in.
- Landing page (`/`, plan `docs/plans/landing-page.md`): route group `src/app/(landing)/` holds the page, its
  sections, photos (`photos/SOURCES.md`) and link preview image.
  - Nothing on `/` reads the database while prerendering: a component that needs plans or hours sits in its own
    `<Suspense>` and starts with `await connection()`, then `loadPublicOffer()` (null when it can't be read).
  - Public offer: `src/lib/services/memberships/public-offer.ts`, the one read model without a user check: no
    arguments, no user data, `"use cache: remote"` for hours. A future plan or hours editor calls
    `updateTag(PUBLIC_OFFER_TAG)`.
  - `src/lib/memberships-ui/plan-builder.ts` (choices, monthly price, savings; `planGroups` and `lowestMonthPrice` are for My membership) and `src/lib/opening-hours.ts`
    (`openingStatus`, `openingHoursLines`) are pure and client-safe.
  - Its header is its own bar over the photo: `HeaderLook`'s marker has `data-home` only on `/`, and `globals.css` styles it by that (the other pages' bar: see Layout).
  - Its light lanes, motion and pause button come from `src/components/lanes/` (next point).
  - `LandingGlow` wraps the panels and the plans; never give it `overflow-hidden`, which would stop the plan card from sticking on phones.
- Light lanes (`src/components/lanes/`), on `/` and on the membership card (`CardLanes`); no other page has motion that runs by itself.
  - `frame-loop.ts` is a page's only continuous `requestAnimationFrame` loop: new motion subscribes with `onFrames`. What moves by itself passes `continuous: true`, so
    `PauseButton` stops it (WCAG 2.2.2; `look` says where it stands). The pause holds for both pages until a reload.
  - `lanes.ts` has the settings per `LanesShape` and the tokens per `LanesPalette`. The card's shape is `calm`: it follows no pointer and doesn't run faster while the page scrolls (`Motion.calmTime`).
    Its speed is one number, `CARD_PACE`, in px a second at every size of the card; `createClock` turns it into the time a canvas draws.
  - Motion that replaces something still asks `useMotionAllowed()`: false before the script runs and with reduced motion, so the card keeps its still picture then. The pause button's place on the
    card is kept by CSS (`motion-safe:`), so nothing moves when it arrives.
- Landing feel on the other pages (plan: "Landing feel" in `docs/plans/tighter-pages.md`). `/` and the pages with the athlete's photo have none of it: the
  `plain-page:` variant and the same selector in `globals.css` leave them out.
  - `PageGlow` (root layout): the still light behind the header and the title, `glow-*` tokens, weaker above the admin area (`above-admin:`). Its lines are `GlowLines`, shared with `LandingGlow`. After
    a change, measure the contrast again; `glow-text`, `glow-link` and `glow-white` hold the lightest pixel behind a text.
  - Parts rise in when a page opens: the children of `data-rises` (`PageParts`, `PageSections`, the member pages), by CSS alone, a later group from `--rise-from` on. `Main` settles the page (`openPage`,
    `data-settled`) after 3 s, or at the first navigation or submitted form, so nothing rises after a search or an action. A section in its own `<Suspense>` is a `StreamedSection`, which rises once.
  - `PointerEffects` (root layout) has one set of listeners for the mouse effects of every page, also the landing page's buttons: `hover-fill` (orange buttons), `lit-edge` (a panel's warm edge) and `data-tilts` (`PassCard`), at most one update a frame,
    with a mouse only and not with reduced motion. New mouse effects go there.
  - `useLinkVisit()` (`src/lib/link-visit.ts`) is true once per visit by a link, never for a page load: `LinkedSection` scrolls with it, `DaysCount` counts the days left up, once per page load.
- Business logic goes in `src/lib/services/`; route handlers stay thin.
- Audit rows: `audit(tx, entry)` from `src/lib/services/audit.ts`, always with the
  transaction of the change.
- Memberships: `src/lib/services/memberships/`. `rules.ts` pure rules (usability, overdue,
  periods, `freezeDisplayStatus`, `remainingUsableDays`, and `openBaseReplacement`: decision 13's
  supersede/switch/conflict outcome, shared by `resolveOpenBase` and the record-payment read
  model). Period ends are end-of-day: `periodEndOn(lastDay, clock)` is the closing time of a local
  day (the start of the next day when closed), `periodLastDay(end, tz)` the local day of `end - 1 ms`
  (a midnight end maps to the day before). `computePeriod`, `extendPeriod` and `shiftPeriodEnd(end,
  days, clock)` (negative `days` moves back) all go through them: extensions and freeze shifts move
  whole days from `periodLastDay`, never by milliseconds. Freeze cap helpers: `freezeLocalDays`,
  `freezeCapWindowStart`, `freezeDaysInWindow`, `freezeDaysLeft`. `partnerAvailableFrom` and
  `PARTNER_CHANGE_COOLDOWN_DAYS` (15) give the partner cooldown. `internal.ts` shared transaction helpers for the membership services only
  (`lockUsers`/`lockMembership`, `requireActiveAdmin`, `authorizeOwnerOrAdmin`, `getGymClock`,
  overdue cleanup and `endIfOverdue`, `endMembership`, `resolveOpenBase`, `consumeRateLimit`, whose `RATE_LIMITED`
  copy in `messages.ts` says "try again tomorrow" because every membership limit is per day); `errors.ts` `MembershipError(code, details?)` and
  `toMembershipError`, which maps backstop unique-index violations to domain codes;
  `schemas.ts` shared Zod schemas (`noteSchema`/`reasonSchema`: trimmed, max 500, no email
  or URL; `referenceSchema`, `manualPaymentMethodSchema`); `manual.ts` manual create/extend
  (`extendManualMembership` needs `shownEnd`, the period end the admin saw: `extension.currentEnd` of
  the read model, sent as a hidden field. It is compared with the stored end under the locks, before
  any write, and never used in the calculation; a different end is `PERIOD_CHANGED`, so a second tab,
  another admin or a retry can't record the extension twice, and the action refreshes the page. Tests
  extend with `extendFromCurrentEnd` from `tests/support/memberships.ts`);
  `corrections.ts` void and manual refund of manual payments (`correctionOptions` reports which
  corrections a payment accepts); `freezes.ts` request, approve,
  reject, cancel (a request spends the `freezeRequest` limit, 10 a day per user, before its
  transaction, and needs a `category`, never stored in audit details; the plan's
  `maxFreezeDaysPerYear` is the cap: 0 is `FREEZE_NOT_ON_PLAN`, and approved plus completed freeze
  days in the 12 months ending on the new freeze's last day plus the new ones over it is
  `FREEZE_LIMIT_REACHED { daysLeft, capDays }`, both checked at request and again at approval;
  approval shifts the period end and valid payment periods; cancel undoes it);
  `trials.ts` `startTrial` (rate limited per user and IP before its transaction) and the
  read-only `trialEligibility`, which share one check and report the same codes; `invites.ts`
  couples invites (create/resend share the `membershipInvite` limit; send the email with
  `sendMembershipInvite` after commit; create, resend and accept refuse a membership still in its
  partner cooldown with `PARTNER_COOLDOWN { availableFrom }`, and an accept refusal leaves the invite
  pending), accept (returns the owner's `partner_joined` notice), remove partner, leave, and the public
  `findMembershipInviteByToken` for `/invite/membership/[token]`. Accept failures that record a
  change (invite found expired, overdue membership ended) commit it, then throw.
  `queries.ts` read models for pages: member (`getMyMemberships`, `getMyTrialEligibility`,
  `listJoinablePlans`) and admin (`listMembers`, `getMemberDetail`, `listMemberships`,
  `listPendingFreezes` (`limit`, and the `total`) and `countPendingFreezes`, which share `pendingFreezesWhere`, so the menu's
  count and the queue never disagree; for the Today page `listMembershipsToExtend`, `listNewWithoutMembership`
  (at most `TODAY_LIST_LIMIT` rows, with the total), `getTakenToday` (totals only) and `getGymMoment`; `getMembershipDetail(id, { auditPage })`, whose audit trail is
  paged by `AUDIT_PAGE_SIZE` (50; `?auditPage=` on the page) and never cut off; `listPayments`). Each calls `requireUser`/
  `requireRole("ADMIN")` first, works out display status from stored dates via the rules (SQL
  status filters mirror `effectiveStatus`), never writes, and returns the gym `timeZone`.
  The lists filter by `?status=`: `MEMBER_FILTERS` (together they hold everyone once; `ended` is a base membership in the
  past and none running, `none` never had one) and `MEMBERSHIP_FILTERS` (`running` is the default). Each filter has one `where` builder
  (`memberFilterWhere`, `membershipFilterWhere`), used by the list and its `counts`, so a filter and its number can't disagree.
  A row says when it ends only through `membershipEndText` (`display.ts`), shown by `MembershipEndCell` and, on phones, `MembershipRowDetail`
  (`src/components/membership-end.tsx`): in the last 7 days "3 days left" in yellow with a clock. `isEndingSoon` (`rules.ts`) is that rule, in the
  gym's local days like the text, and `endingSoonWhere` its SQL twin, so the lists and Today agree. **The running memberships come in groups** (`END_GROUPS`,
  `endGroupWhere`): 7 days left or fewer, 8 to 30, later, and passes, packs and trials. Each running membership is in exactly one (tested), the first is Today's list
  (`listMembershipsToExtend` has the same `where`), and pages of 25 go on across them (`groupsOnPage` in `src/lib/list-pages.ts`). A change to one group's `where` has to keep both. `isUsedUp` (credits only, none left) is display only: the "Used up"
  label and grey bar on the admin's pages; the stored status and access don't change. Its words come from `creditsText`.
  Every admin list takes `?q=` (`parseListSearch`, name or email through `userSearchWhere`, both in `services/users.ts`): `listMembers`, `listUsers`,
  `listTrainers`, `listTrainerInvites` (the email only), `listMemberships` (the owner and partners with an open seat), `listPayments` (the payer), and
  `searchMembers` for Today (`TODAY_SEARCH_LIMIT` rows and the total). Counts, pages and totals follow it. **An empty search adds no user filter to
  memberships and payments:** `userSearchWhere("")` leaves out anonymized people, whose memberships and payments still count.
  `listPayments` takes `?range=` (`PAYMENT_RANGES`; `week`, the last 7 local days, is the default) or typed `from`/`to`, which win (`dates`);
  pending and failed payments have no paid date, so only `all` holds them. **Its totals follow every filter but the method,** which changes only
  the list, its `total` and its pages. Per currency they list each method's net, count and share, in the order of `PAYMENT_METHODS`: the methods add up to
  the net and the shares to 100 (`wholePercents` in `rules.ts`). There is always one currency at least, the chosen method is in it even at 0, and
  `notCounted` is how many matching payments are voided, pending or failed. `getMemberDetail` lists what runs first (`past` null), the gym membership before packs; its and the
  membership's `getsEmail` (`notificationRecipient`) decides whether a payment form promises a receipt.
  `getPaymentCurrency(paymentId)` (admin) gives the refund action a payment's currency; the form
  never sends it. `getPaymentReceipt(paymentId)` (payer or admin) backs `/receipts/[paymentId]`: null,
  so one not-found page, for a malformed id, an unknown, pending or failed payment (`hasReceipt` and
  `RECEIPT_PAYMENT_STATUSES` in `rules.ts`) or someone else's; it selects no reference, note,
  recorder or reasons. Its lines come from `receiptLines` (`display.ts`), which `paymentReceiptEmail`
  uses too, so the page and the email can't drift apart. Build the page's URL only with
  `receiptPath(paymentId)` (`ReceiptLink`, and the receipt email's "View and print receipt" button,
  the one notification that doesn't link to `/account/membership`). The member read model reports
  `freezeRequest` (`available` with `daysLeft`, a lower bound, and `capDays`; `not_on_plan`; `no_days_left`), `partnerAvailableFrom` (null when the
  cooldown outlasts the period: `partnerCooldownOutlastsPeriod`) and `canInvite`; a freeze's `category` is null for a partner.
  `getMyMemberships().past` is its own narrow type, `PastMembership`, with only what the table shows:
  a partner whose seat ended before the membership did gets `LEFT` with the day they joined and the
  day they left, never the membership's dates, so nothing that happens to it later reaches them.
  `partnerLeftAt` tells such a seat from one that ended with the membership by the exact end
  `endMembership` writes, not by "earlier than" (a voided extension can end a membership before the
  day a partner left). `pastPeriodText` (`display.ts`) shows the period; for a membership that ended before its
  period did, only the days it ran, without a closing time (`membershipPeriodText`, also the header of the admin's
  membership page: never `periodText` for one that may have ended).
- Membership pages: member `/account/membership` (`membership-overview.tsx` puts `period-card.tsx`, or that there is no membership, beside
  `membership-panel.tsx`: one `SidePanel` with a freeze part ("Need a break?", "On a break" while frozen, else "Freezes"), a partner part and a
  line per add-on and trial, each only when it has something to say, and no panel at all when `hasPanel` is false; `FreezeRequestButton` in
  `membership-actions.tsx` opens the freeze form in a dialog, which says under the last day what the chosen dates come to (`FreezeDaysHint`, the form's
  one live region) and, in a box, the end date now and after the freeze (`FreezeEndDates`). Below: the payments, then Change
  plan, Past freezes and Past memberships folded (`Fold`), the last one open from the start for somebody without any membership now. Without a base membership the plans stand open under "Join at the front desk"). `/account` is `MembershipRows` and `SecurityRows`.
  Admin: `/admin/today`
  (`ADMIN_HOME`, the start; the only list of freeze requests, `?freezes=all` for all of them), `/admin/members[/[userId]]`,
  `/admin/memberships[/[id]]`, `/admin/payments`.
  The payments on My membership, a member's page and a membership's page show the 3 newest from 5 on (`shortenedPayments` in `display.ts`, for `DataTable`'s
  `shortened`; at the read models' `MEMBER_PAYMENTS_LIMIT` the button doesn't say "all"). A member's Earlier memberships and a membership's Freezes and
  Invites are a `Fold`. **What needs the admin is never closed away:** `freezesFold` and `invitesFold` (`display.ts`) open it while one is waiting, approved
  and ahead, or running, and give its note ("1 waiting, 2 past freezes"). `remainingDaysText` (`messages.ts`) adds "without the freeze" to the days a plan
  change would lose while an approved freeze is ahead or running (`openBase.withoutFreeze`), since the page's own number includes the freeze.
  Each part of Today is its own component in its own `<Suspense>`, checks the admin itself
  and loads through `loadOrNull(message, load)` (`src/lib/load-or-null.ts`: null and one log line on a failure, null without one on an
  auth error, Next's own errors go on), so one failed part never breaks the page; a new part does the same. With `?q=` Today shows `FindMember`'s results in place
  of its lists, as `MembersTable` (`members/members-table.tsx`), the members list's own table. A page's data component sits in a sibling file
  (`members-list.tsx`, …) because `page.tsx` may only export what Next allows. The four paged lists export a loader beside it
  (`loadMembersList(searchParams)`: the admin check, then the read model): the page starts it once and gives the promise to the list and to the title's `…Pages`, each in
  its own `<Suspense>`, so the title waits for nothing and the query runs once. `admin/layout.tsx`
  gates the whole admin area: inside its `<Suspense>` (neutral `AdminAreaFallback`), `AdminArea`
  (`admin-area.tsx`) awaits `requirePageUser(ADMIN_HOME, "ADMIN")` and only then renders the
  sidebar and the page, so no admin markup (headings, `<main>`, skeletons) is in the prerendered
  HTML shell. New admin pages get this from the layout. Accepted gaps (decision 10 in
  `docs/plans/memberships-ui.md`): the `metadata` title, and the static headers in the list pages'
  prefetch segments. An admin data component still first calls
  `requirePageUser(returnTo, "ADMIN")` (built in `createGuards`, re-exported by `session.ts`;
  keeps the exact sign-in return path), then a read model that checks the role again.
  Non-admins get the not-found UI with status 200 + `noindex`: Cache Components sends the shell
  with a 200 before any check, and a 404 status would need a DB session read in Proxy (deferred).
  In dev, non-admin visits to admin pages show a "could not validate instant" overlay; expected,
  because the layout calls `notFound()`.
- Membership server actions: `actions.ts` beside the pages, each `(previous, formData) =>
  ActionResult` over `runMembershipAction` (`src/lib/membership-actions.ts`, server-only). It checks
  the actor (`audience: "admin"` means `requireRole("ADMIN")`), parses the FormData with Zod,
  calls the service with `ipHash`, maps errors to copy, and `refresh()`es on success. `schema` may
  be a function, built after the admin check from server-side data (the refund schema uses
  `getPaymentCurrency`). An error on a field not in `visibleFields` (a stale id) becomes the
  message; `refreshOnError` refreshes a stale page. Invite emails go out after commit.
- Role changes: `changeRoleAction` (`src/app/admin/users/actions.ts`) calls
  `revalidatePath("/admin/trainers")` before `refresh()`, so the trainers list (`listTrainers` in
  `src/lib/services/users.ts`) is current on the next visit; another page that lists users by role
  needs the same. `changeUserRole` also revokes the target's pending trainer invites
  (`revokeInvitesOnRoleChange`, audit reason `role_changed`).
- Trainer invites (`src/lib/services/trainer-invites.ts`): the lock order is user rows, then the
  email's advisory lock (`lockInviteEmail`), then invite rows. Code that has only an invite id reads
  the email without a lock first and checks the status again under both locks. `listTrainerInvites({ q, page })` gives a page of 10, newest first
  (`?invites=2` on `/admin/trainers`; past the end it is the last page), with the total and how many wait counted in the database; the team above has no pages.
  The links under the list end in `#trainer-invites`, so the "Invites" title comes into view and not the team; the arrows beside that title don't scroll, so theirs don't.
- `src/lib/memberships-ui/` (client-safe): `labels.ts` (incl. `FREEZE_CATEGORY_LABELS`); `display.ts`
  (period, freeze and correction text, record-payment notice; show a period end only through
  `formatPeriodEnd`/`formatPeriodEndDay`, never `formatDay(end)`, since a midnight end would show
  the next day. One period-end format: `formatPeriodEnd` is `periodEndParts` on one line ("17 Mar
  2027, until 23:00", "…, end of day"), and a card that shows the parts apart uses the same words.
  Date ranges (`periodText`, `paymentCoversText`, `freezeDaysText`) all read "26 Nov to 26 Dec
  2026". Show a payment's covered days only through `paymentCoversText`, which starts an
  extension on the day after the previous end; `planPriceText` for prices in plan lists ("/month"
  on monthly plans only, since longer plans name their period); `periodProgress` (union `pass` | `period`: Day X of
  Y in local days, days left, end parts via `periodEndParts`, the progress bar's value text, and `freezeNote`, whose
  `frozen` kind also has the days added, the freeze's dates and the day the membership starts again: the blue card and
  "On a break" follow it), `lastPayment`, `freezeDaysText` ("10 to 17 Jan 2027 (8 days)"), `groupFreezes` (running, open, past: each freeze has one
  place on the member page), `addOnLines` and `membershipLineText` (an add-on's or membership's line on My membership and Account);
  `primaryMemberAction` picks the page's one filled button: request a freeze, else Gym Trial, else
  Class Trial, else send invite, else none, and every other action is outline or `secondary`; `changePlanOptions` for the member page's
  Change plan (owned manual recurring base only; the own plan is in the list, and it is empty when there is no other); `paymentHistoryLines`: recorder, reference, note,
  void/refund who/when/why, admin pages only; `paidText` "$81 in cash"; `paymentRangeText`; `nearDayText`: "today", "yesterday", else "Friday 1 January"; `endsSoonText`); `freeze-preview.ts` (`freezePreview`: what the freeze
  form says about the chosen days before they are sent, on local dates; its new last day is the one `shiftPeriodEnd` gives, tested against it, and the
  service still decides); `audit-text.ts` (`auditEntryText`: an audit row
  in words for the admin's history. A new membership audit action gets its words there; until then it shows as stored); `messages.ts` (typed `Record` per audience over
  every `MembershipErrorCode`, so a new code fails `tsc`); `forms.ts` (schemas shared by client
  and server, `ActionResult`); `use-membership-form.ts` (`useMembershipForm(action, schema)` for
  forms with fields: dispatches the action itself so a failed submit keeps what was typed, resets
  only after success; `onStart`/`onSettled` options hand the pending text and outcome to an
  `ActionResultsProvider`'s `announce`/`report` when the form may unmount on success, as the member
  invite form does; it passes `report(outcome, { focus: focusesResults(outcome) })`,
  true for any outcome without field errors (a success, or an error after which the refresh may
  have removed the form, e.g. an invite created but not emailed), so focus moves to the results
  message instead of dropping to `<body>`. A form in a dialog or panel gets its options from
  `FormPanel`).
- `src/lib/money.ts`: `formatMoney` for pages (`$81`, `$27.50`), `formatReceiptMoney` for the receipt page and email
  (`$81.00`), `parseAmountToCents` (strict decimal, currency-aware),
  `centsToAmountInput`. Forms take currency units. `formatDollars` is for the landing page only.
- `getRequestIp()` (`src/lib/request-ip.ts`): raw client IP, only for `startTrialAction`'s
  rate-limit identifier (hashed by the limiter). Never store, audit or log it; use
  `getRequestIpHash()`. It reads `CLIENT_IP_HEADER` through `clientIpFromHeaders` in
  `src/lib/client-ip.ts` (a separate file so the `@/lib/request-ip` mocks stay valid): a header
  holding exactly one valid address, else null (multiple values, ports, zone ids). Better Auth reads
  the same header (`advanced.ipAddress.ipAddressHeaders`); in production both agree on whether there
  is an IP, while in development and test Better Auth falls back to `127.0.0.1` when there is no
  valid IP and `getRequestIp()` returns null. `env.ts` chooses the header: in production `VERCEL=1`
  forces `x-vercel-forwarded-for` and refuses `x-forwarded-for`; otherwise production requires
  `CLIENT_IP_HEADER` (no default, so a client header is never trusted silently); development and
  test default to `x-forwarded-for`, even with `VERCEL=1` (`vercel env pull`). Off Vercel,
  `CLIENT_IP_HEADER` must name a header that holds exactly one address: a proxy that appends to
  `x-forwarded-for` gives every request no IP.
- Database: schema in `prisma/schema.prisma`, config in `prisma.config.ts`
  (loads `.env` itself; migrations use `DIRECT_URL`, falling back to `DATABASE_URL`).
  Import the client only via `db` from `src/lib/db.ts`. Generated client lives in
  `src/generated/prisma` (git-ignored). Seed: `prisma/seed.ts`.
- Tables/columns are snake_case (`@@map`/`@map`), table names plural. App IDs are
  UUIDv7 generated by Prisma (no DB default); Better Auth tables use string IDs.
  All timestamps are `timestamptz`.
- Env: read server config only via `env` from `src/lib/env.ts` (Zod-validated;
  `src/instrumentation.ts` validates at startup). Add new vars there and to `.env.example`.
  One exception: `ALLOW_INDEXING` is read at build time in `next.config.ts` (strict
  `true`/`false`/unset; only the future production project sets `true`).
  Never set `BETTER_AUTH_TRUSTED_ORIGINS` or `BETTER_AUTH_SECRETS`: Better Auth reads them
  directly from the environment, bypassing `env.ts`; the first would widen the trusted origins
  beyond `BETTER_AUTH_URL` (see `docs/security.md`). Changing `BETTER_AUTH_SECRET` makes stored
  two-factor secrets unreadable (`docs/deploy.md` section 12). `CRON_SECRET` (32+ characters,
  the Bearer token Vercel Cron sends) is required on Vercel in production and optional
  elsewhere, where the cron route answers 401 while it is unset; Vercel reads it at build time, so a change needs a redeploy.
- Auth (`src/lib/auth/`): `server.ts` is the Better Auth instance, `client.ts`
  the browser client (forms call it over HTTP so every attempt is rate limited),
  `session.ts` the guards, `schemas.ts` shared Zod schemas. Names go into our emails, so every name a
  user enters goes through `nameSchema` (no links, email addresses or control characters; its own
  rule refuses any domain or slash, so "Dr.Haddad" needs a space, while notes and reasons use only
  `hasNoContactData`).
  `src/app/api/auth/[...all]/route.ts` mounts it and, before Better Auth and its rate limiter run,
  answers 404 for every method and path outside `AUTH_HTTP_ENDPOINTS` (`http-endpoints.ts`) and 413
  for a body over 16 KB. In that list `:token` stands for one segment of letters, digits, `-` and `_`
  (`GET /reset-password/:token`, the reset link). `auth.api` still reaches every endpoint. A page that calls a new
  `authClient` method adds its endpoint to that list (`http-endpoints.test.ts` fails otherwise)
  after checking what it lets a session holder do; `/change-password` waits for its page
  (`docs/security.md`). Sign-up over HTTP accepts exactly `signUpRequestSchema`, so a new sign-up
  field goes there too. `breached-password.ts` wraps Better Auth's
  `haveIBeenPwned` plugin (`breachedPasswordCheck().plugin`, first in `plugins` so it captures the
  configured hasher, `nextCookies()` stays last) for `BREACHED_PASSWORD_PATHS` (sign-up, reset,
  change password; a new path that sets a password goes into that list). The plugin fails closed,
  so `withFailOpen` runs only its lookup (the plugin over a no-op hash) under the timeout, then
  the configured hasher once: a breached password (error code `PASSWORD_COMPROMISED`) is refused,
  while an unreachable service (its 500 without a code) or a timeout (`BREACH_CHECK_TIMEOUT_MS`)
  logs one line without personal data and accepts the password; errors are sorted by code, never
  by message text. `bootstrapAdmin` has no request context, which the plugin needs, so it checks
  `isBreachedPassword` itself (after the ADMIN_EXISTS/EMAIL_TAKEN checks) and hashes with
  `hashPasswordWithoutBreachCheck` from `server.ts` (the configured hasher; never import
  `hashPassword` from `better-auth/crypto`).
- Links in auth emails: never pass Better Auth's `url` through, since the request can steer where it
  goes on to. `sendResetPassword` builds `/api/auth/reset-password/<token>?callbackURL=%2Freset-password`
  from the token (Better Auth checks the token without using it up, then redirects to
  `/reset-password` with `token`, or with `error=INVALID_TOKEN` for an expired or used link), and
  `verificationLink` makes every verification link come back to `/verify-email?verified=1&next=…`
  (`verified` tells the "Email verified" view from a visit without a link; an added `error` wins).
  Confirming an email never creates a session (`autoSignInAfterVerification: false`). Auth emails are
  sent in `after()`; `sendVerificationEmail` calls `runInBackground` itself, because
  `/send-verification-email` awaits it and a failure would show that the account exists. Any path taken
  from a request goes through `safeRedirectPath` (`src/lib/auth/redirect.ts`) before a redirect.
- Two-factor sign-in (plan `docs/plans/admin-2fa.md`; plugin checks and hooks in
  `src/lib/auth/two-factor.ts`, writes and audit rows in `src/lib/services/two-factor.ts`):
  - **Admin access is `hasAdminAccess({ role, twoFactorEnabled })`, never the role alone**
    (`src/lib/auth/admin-access.ts`; `canActAs(user, role)` for any role). `requireRole` throws
    `TWO_FACTOR_REQUIRED` and `requirePageUser` sends the admin to `/account/two-factor`.
    A service that locks the actor reads the flag from the locked row. `admin-access.test.ts`
    fails on any other line comparing with `"ADMIN"` outside its allowlist (whole lines).
  - `sessions.two_factor_verified` is set only by the two code-step endpoints. An unmarked
    session of a user with two-factor reads as signed out; Better Auth's own endpoints don't
    check it (`docs/security.md`).
  - `databaseHooks` must throw to refuse; returning `false` still lets the plugin create a
    session. The two-factor endpoints that need only a password, codes by email and
    `/verify-password` are never added to `AUTH_HTTP_ENDPOINTS`. Over HTTP the before hook refuses
    the verify endpoints to a signed-in user (except to confirm setup); it always refuses
    `trustDevice`/`disableSession`.
  - Limits: `AUTH_IP_RULES` per IP; `twoFactorChange` per user, which our actions must spend
    before checking the password (`auth.api` calls don't).
  - Actions that change two-factor or show a secret read the session with `requireSession()`,
    pass `disableRefresh` to every `auth.api` call (a cookie written in an action re-renders
    the page) and take only `FormData` (`next dev` logs plain-object arguments). Forms that
    post a password use `method="post"`.
- `src/proxy.ts` only redirects signed-out visitors (cookie presence) on
  `/admin`, `/trainer`, `/account`, `/receipts`. It is never an authorization decision.
- Security: `SECURITY.md` (how to report), `docs/security.md` (threat model, OWASP Top 10
  mapped to the code, known gaps and which PR owns each). Update it when a change touches a row.
- Rate limiting: `rateLimit(policy, identifier)` from `src/lib/rate-limit`;
  policies in its `index.ts`. Redis failures fall back to a per-instance memory limiter.
- Email: `sendEmail(message, { kind? })` + templates from `src/lib/email`. A failed send logs one
  `[email] delivery failed { kind?, name, code, responseCode, command }` line and throws
  `EmailDeliveryError`; `kind` (e.g. `freeze_approved`) is set only for notifications.
- Notifications (`src/lib/notifications/`, server-only; plan `docs/plans/email-notifications.md`):
  `events.ts` is the `NotificationEvent` union (`freeze_approved`, `freeze_rejected`,
  `partner_seat_ended`, `partner_left`, `partner_joined`, `payment_receipt`,
  `membership_ending`), `notify(event)` in `index.ts` picks the template in
  `src/lib/email/notification-templates.ts` and returns whether the email was sent. It never
  throws; a failure to build the email logs `[notify] <kind> not sent`, and no log line holds an
  address. The pattern: a membership service builds `notices:
  NotificationEvent[]` inside its transaction from rows it has locked, and the action sends them
  after commit (never inside the transaction, never in `after()`, so the admin sees a failure). Admin
  actions return `successWithNotices(message, notices)` from `src/lib/membership-actions.ts`, which
  adds "The email to the member could not be sent." (or the receipt, partner or both variant,
  `notDeliveredSentence`) to a success; member actions call `deliverNotices(notices)` and ignore the
  failed kinds, since the actor can't resend. A failed email never undoes the change, and access
  never depends on one. `notificationRecipient(row)` (`memberships/internal.ts`) gives null, so no
  notice, for an unverified or anonymized user. `lockUsers` rows carry `name`, so a service builds
  the recipient from rows it locked; where lock order forbids another lock (the partner in
  `resolveOpenBase`'s switch, the owner in `leaveMembership` and `acceptMembershipInvite`), read the
  user unlocked with `RECIPIENT_SELECT` and pass it to `notificationRecipient`. The invite page's
  `acceptInviteAction` delivers the owner's `partner_joined` notice like a member action. The
  receipt shows no reference, note or recorder.
- Reminders (`memberships/reminders.ts`): `findReminderCandidates(now)` (unlocked read), `claimReminder`
  (one transaction) and `runMembershipReminders({ now, limit, deadlineMs, send })`. A running manual
  recurring base membership whose last local day is today to 3 days ahead reminds the owner and the
  open partner. A `membership_reminders` row per `(membership, user, period_end)` makes it
  idempotent: claim as `PENDING`, send outside the transaction, record `SENT` or `FAILED` (3
  attempts at most); a `PENDING` row left by a dead run is counted, never retried. **The claim locks
  the recipient (`lockUsers`) before the membership.** Its insert takes `FOR KEY SHARE` on the user
  row through the foreign key, which conflicts with `lockUsers`' `FOR UPDATE`; locking the
  membership first would make it Membership → User and deadlock with extend, void or freeze
  approval. It re-checks everything under both locks and builds the email from those rows.
- Cron route `src/app/api/cron/membership-reminders/route.ts` (`GET`, `maxDuration = 300`): 401
  without `Authorization: Bearer <CRON_SECRET>` before any database work (`isCronAuthorized` in
  `src/lib/cron-auth.ts`: SHA-256 digests, `timingSafeEqual`, so length and content don't leak).
  Then `await connection()` before `new Date()`. Reading `request.headers` already makes the route
  request-time, so neither call is strictly needed; `connection()` is used because it throws inside
  a `"use cache"` scope, while `io()` resolves there and could silently reuse a cached `now`. It claims up to 100
  reminders or 75 s, returns the counts as JSON with `Cache-Control: no-store` (a 500
  `{ error: "failed" }` if the run throws) and logs `[cron] membership-reminders` with counts only. New
  cron routes follow it. The Vercel protection bypass secret never goes into `vercel.json` (public repo).
- Crypto: `generateToken`, `sha256`, `keyedHash(purpose, value)` from `src/lib/crypto.ts`.
- Time zones: all zone math and local-time display go through `src/lib/time.ts`
  (`zonedParts`, `zonedToInstant`, `addDaysZoned`, `addMonthsZoned`, `startOfZonedDay`,
  `localMinutes`, `localElapsedMs`, `formatLocal`, `formatLocalTime`). Calendar-date math on a
  `LocalDate`: `addDaysToDate`, `addMonthsToDate` (clamped), `localDaysBetween`, `localDateOf`
  (instant to date), `formatLocalDate` ("12 Dec 2026"), `formatLocalDateParts` (its day, month and year pieces, for ranges), `formatLocalDateInWords` ("Monday 18 January"), `formatLocalDayMonth` ("18 January"). New code does no ad-hoc offset
  arithmetic and builds no own `Intl.DateTimeFormat`. DST gaps resolve forward, overlaps
  to the earlier instant.
- UI: design tokens in `src/app/globals.css`: one dark look in `:root` (plan `docs/plans/app-look.md`), no
  light values, no theme switch, `color-scheme: dark` on `html`. `@custom-variant dark` stays only so that
  Tailwind's `dark:` doesn't follow the system; nothing sets `.dark`. Black on white stay the printed pages, the
  QR code, the paper receipt on the landing page (`landing-paper-*`) and all emails. Brand orange is only `primary`, `link`,
  `ring`, `header-active`; statuses use the `status-*` tokens, feedback `success`/`warning`/
  `info`/`destructive` (+ `-subtle`). `tests/ui/theme-contrast.test.ts` checks every token pair
  for WCAG AA; add new pairs there. `muted`/`secondary` equal the page and `card`/`popover` are lighter;
  `accent` is lighter still, for hover surfaces and skeletons. `@media print` right after the tokens sets
  the pages' tokens back to black on white: a new text or surface token needs its print value there.
  The `short:` variant is a window below 500 px high.
  **The admin area is compact** (`data-compact` on `AdminArea`): the shared components carry its smaller sizes as `compact:` classes (`compact-row:`
  for buttons and fields in a list row or a filter form), so other pages keep theirs. Heights of controls are `compact:pointer-fine:`, so touch
  sizes stay; a size that has a `md:` twin needs a `compact:md:` one too. Dialogs, panels and menus are portals, outside it. My membership and
  Account use the same sizes (`PageContainer`'s `compact`); what only the admin area may have goes by `in-data-admin-area:`. Admin pages
  space their parts with `PageParts`, `PageSections`, `PageColumns` (`wideAside` for a column that holds lists) and `ListWithPanel` (a list with a
  panel on its right, above it where the list would get too narrow and on paper; a link in place of its rows is a `ListLink`, which moves the focus
  to the list's place before it goes away; `page-parts.tsx`), never with own gaps. A container's upper limit
  is written `@max-2xl/name:`; `max-@2xl/name:` makes no CSS.
  Orange also marks what waits for the admin (`CountChip` with `waiting`). `panel` is the raised panel of `PaymentsPanel` and the title bar of a `DataTable` group (`CountChip` `onPanel` there); a `method-*` colour
  belongs to its payment method, whatever it kept, always beside the name (3:1 on `card` and `panel`, tested).
  `border-strong` is only the outline button's edge (panels and rows keep `border`,
  controls use `input`). `header-*` tokens style the header; `primary` on `header` is a tested
  pair. Fonts come from `next/font/google` in `layout.tsx` (Geist; Barlow Condensed 800 as
  `--font-display`), self-hosted, so the CSP is unchanged. `display-heading` (condensed, uppercase
  in CSS only) is for headings 18 px and up, and only through `PageHeader`, `SectionHeader`,
  `CardTitle`, `CardTitleHeading`, the title of a `FormDialog` panel, a `DataTable` group or a `Fold`, `ProfileHeader` and the name on `PassCard`; pages never use it. The one exception is `DisplayTitle`, for the landing
  page only, as are the `landing-*` tokens and the `Badge` variants `landing-*`. `display-figure` is the same font without
  the uppercase, for figures that aren't headings, only through `StatValue` and the largest `InitialsAvatar`. `CardTitle` in a `size="sm"` card
  reverts to Geist semibold through `group-data-[size=sm]/card:` classes. Buttons are pills
  (`rounded-full`) and every variant keeps `border border-transparent`. Their focus indicator is
  an offset outline (`focus-visible:outline-2 outline-solid outline-offset-2 outline-ring`), never
  a ring: `outline-solid` must follow the base `outline-none`, and the outline reaches 4 px, so a
  container that clips or scrolls buttons needs `py-1 scroll-py-1` (decision 15). Forced colours:
  state shown only by a fill gets a transparent border or a rule in the `@media (forced-colors:
  active)` block of `globals.css`, the only place system colours (`Highlight`, `Canvas`, …)
  appear. Keep `forced-color-adjust: none` on the current nav link there: without it Chrome draws
  a Canvas backplate that hides `HighlightText` (decision 14). `src/components/ui/` holds the shadcn primitives (edit
  freely). `src/components/` holds the app components pages use: `PageContainer`,
  `PageHeader`/`SectionHeader`, `AthletePage` (auth and invite pages: the card beside `photos/athlete.webp`; its
  `<main data-athlete>` makes the header transparent through `globals.css`, so the header's markup stays the same; the
  `--centered-*` variables it sets widen the card and enlarge its title), `CenteredPage` (`/account/two-factor`), both
  around a `CenteredCard` (pass
  `focusTitle` on a success view that replaces a form without a page load so focus moves to its
  heading),
  `ResetWhenHidden` (remounts its children when Activity hides the route; see Conventions),
  `FormField`/`InputField`/`SelectField`/`TextareaField`/`CheckboxField` (native, submits without script; `optional` adds "(optional)" to the label (`OptionalMark`, for anything else that says it)),
  `NoteField` (an optional note behind an "Add a note (optional)" button (`Button` `quiet-link`: link
  colour, underlined only on hover, no side padding), which it replaces and focuses; an error opens it; closed, the empty field still submits), `ChoiceField` (one of a few, as native radios that look like tiles, 42 px high with a mouse and 48 px otherwise; each as wide as its words or wider, up to 160 px, wrapping), `SubmitButton`, `FormAlert` (form-level messages),
  `InlineStatus` (result line next to a row action; both are always-mounted live regions built
  on `LiveRegions`: in client components render them unconditionally and pass the message or
  nothing, and keep them at the same tree position when a success view replaces a form), `TextLink`,
  `Pagination` (Previous and Next at a list's end) with `ListPages` ("1 to 25 of 42" and two arrows at the end of the title's row, from `md` up and not on paper: the `pages` of `PageHeader`, or of `SectionHeader` for a list that is one section, like the trainer invites; the client part `PageSwitch` keeps the focus), `EmptyState` (`headingLevel`
  makes its title a heading when it stands in for a section, e.g. level 2 on the membership page),
  `CountBadge` (a count after a link's label: nothing at 0, "99+" above 99, an `aria-hidden` inverse
  chip `bg-foreground text-background` plus sr-only ", {description}", inverted in a current nav
  link under forced colours),
  `StatusBadge` (+ `MembershipStatusBadge`, `InviteStatusBadge`; each status enum
  gets a typed tone/label map there; also `FreezeStatusBadge`, `PaymentStatusBadge`. Tones name a look, each with
  its decorative `StatusSign`: bright `ice`, `problem`, `waiting` ask for a look, grey `good`, `over`, `stopped`,
  `refunded` are fine or over; `inRow` leaves only the green sign of Active in a stacked list, with the word for screen readers, and `inRow="phone"` does so on phones in rows
  that aren't a `DataTable`'s), `ConfirmDialog` (destructive or irreversible actions; posts its own hidden form to `action`, or
  submits an existing form via `form` (id); pass `finalFocus` when the action can remove its own
  trigger, and show row-action results above the list, not in the row. `fields(formId)` renders
  inputs in the dialog body; give each control `form={formId}` (the dialog is a portal).
  `validate(form)` runs on confirm when `fields` is set (failure keeps the dialog open; call
  `showFieldErrors`), otherwise before opening. `submitValue` makes the confirm button the
  submitter, so only a confirmed submit carries that name/value (`confirmSwitch`);
  `open`/`onOpenChange` control it from outside; `triggerContext` adds sr-only text after the
  visible label where a list repeats the button, e.g. `paymentButtonContext` on Void/Refund, so
  the name still starts with the visible word),
  `ActionResultsProvider` + `ActionResults` + `useActionResults()` (row actions via `run({ key,
  pendingMessage, action, formData })`; render `<ActionResults />` once above the list and use its
  `resultsRef` as `finalFocus`, since rows and cards move or unmount after an action; forms with
  fields use `useMembershipForm` instead), `DetailList` (responsive `dl` grid; `look="rows"` for a narrow card, `look="box"` for a raised panel of
  pairs whose height doesn't depend on the values),
  `Timeline` (what happened, newest first), `PaymentAmountCell`/`PaymentNotes` (a payment in an admin list),
  `ReceiptLink` (a payment row's "Receipt" link; pass `receiptLinkContext(...)`, with the payer's
  name where a list mixes members),
  `DataTable` (record lists: column config; a table when its container is at least `@2xl`
  wide, a stack of cards below; a `grow` column takes the remaining width and wraps, never
  truncates, so keep the other columns few and narrow. Table pattern: group secondary details
  under the main column as muted extra lines, not extra columns, with `stackedLabel: false` on
  it. `look="rows"` is one panel with a compact row per record while stacked: `stacked: "end"` puts a cell beside the
  grow column, `"hidden"` leaves it out where the grow column says it; `wideOnly` shows a column only from `@4xl`, or from 46rem with `"46rem"`; `headless` keeps the header row for screen readers only;
  `groups` in place of `rows` gives each group its own `<tbody>` under a title, which is its row header and an `<h2>`; `stacked` may be a function of the row; `shortened` shows only the first rows, with a button at the panel's end for the rest: every row is in the
  HTML and on paper, and the client part `MoreRows` only holds the open state, so the table stays a server component; `rowLinks`, only where a row leads to one
  page, lets a mouse click anywhere in a row open the page of its `PersonCell` (Members, Memberships, Seats, Today's lists and search; not Payments or Users). The
  client part `RowLinks` listens on the document, so the keyboard and screen readers notice nothing of it and keep the one link; `src/lib/row-click.ts` says which
  clicks count: none on a link, a control or a menu, none that ends a text selection, and Ctrl or Cmd opens a new tab), `RowButtons` (a row's
  buttons in that look: equal columns below the text while stacked, above the row's link), `PersonCell` (that column for a person: initials, left out below 360 px, linked name, a
  second line, `phoneDetail` for phones, `narrowDetail` for a table without its `wideOnly` columns, `highlight` for the searched text, which also keeps a matching email on
  phones; the link covers the whole row there) with `OpenRowLink` (the arrow, for the mouse only),
  `PaymentsPanel` (what was kept, per currency: the amount, a decorative bar and a box per method, each a link to its payments; on Payments and Today),
  `FilterChips` (a list's filters as links, with counts where they help; `after` puts a `FilterSelect` in the same row: a select that goes to the chosen
  option's address at once, so it needs the script; a choice made before it loaded is applied then; `short` cuts long choices off) and `SearchForm` (`path` is the list, `keep` its filters, `found` the result in words from `foundText`), side by side in a `ListToolbar`; build their addresses with
  `listHref` (`src/lib/list-href.ts`), which leaves out empty values and page 1. `SearchForm` is a GET form without a button that searches while typing, 250 ms after the
  last key, with `router.replace`. **Typing is never interrupted:** the field is uncontrolled and owns its text, so never give it a `value` or a `key` that follows the
  address, and keep it at one place in the tree whatever the list shows. The rules are in `LiveSearch` (`src/lib/forms/live-search.ts`, no DOM, tested with fake timers):
  another navigation or form drops a waiting search, and the next one builds on its address, without `page` and `invites`: a list whose page has another name adds
  it in `parseAddress`, or a search would start on that page. A word still being composed is searched too (Android
  composes every word), but nothing writes into the field before it is finished, and Enter then only ends it. A list a search found nothing in shows `NoMatches` (the
  sentence and one link); `HighlightedText` marks the matching letters with `<mark>`. Tests that render a `SearchForm` need `withTestRouter`. `FormDialog` (a button that opens a form in a dialog: `close({ focus })`,
  `setBusy` keeps it open while the action runs; `look="panel"` is a side panel, full width on phones; `wide` is a 480 px dialog; known gap:
  without JavaScript it can't be opened) and `FormPanel` (that panel, or with `look="dialog"` a dialog, around a `useMembershipForm` form,
  inside an `ActionResultsProvider`: hand its options to the hook. Success closes it and focuses the page's message, an error keeps it open;
  `ExtendButton`, `RecordPaymentButton` and `FreezeRequestButton` use it. The panel has
  three parts: the title with Close, the fields, and a footer with the submit button, so its form is a `FootedForm`. Tests that need
  the form mock `@/components/form-dialog` open, see `src/app/admin/admin-panels.test.tsx`). `FootedForm` (`footed-form.tsx`, a direct child of a
  `FormDialog`'s popup, either look: only the fields scroll, and only when they don't fit; in a `short:` window the whole popup scrolls. The footer
  has a line above it and holds `button` across its width, the server's `error` above it and a centered `note` under it; `errorRef` is the error's
  place for a confirm dialog's `finalFocus`. The form reaches the popup's edges through `--form-x` and `--form-bottom`, which both looks set, and
  the dialog look turns into a column only when it holds a footer. It sets `method="post"` itself). `OpenedFormDialog` is the same dialog without its own button, for one a
  `RowMenu` opens (the "…" button of a row, on `ui/dropdown-menu.tsx`): it takes `open`, `onOpenChange` and the `opener` that gets the focus back (`UserActions` on the Users page);
  `Button` `secondary` is the quiet button for an action repeated on every row; `SectionHeader` takes `count`, words made with `countText` ("5 people") in a `CountChip`, and `waiting`, which makes it orange because the admin has to act; `PageHeader` takes `note` (a fact beside the title, e.g. the date), puts its `actions` below the title where both don't fit, and takes `back` (the link to its list), `person` (initials beside a name) and `eyebrow` (inside the h1); `Card` sizes `sm` and
  `lg` (more room, 24 px title: member pages); membership and account page
  pieces `PassCard` (the member's card: gradient `pass-*` tokens, `tone="cold"` while frozen, moving lanes as decoration.
  Text on it is `foreground`, `pass-muted` or `pass-ice`; `mask-pass-lanes` and the lanes' lower opacity below `md` keep it above 4.5:1,
  which axe can't check over a picture: after changing either, or the lanes, measure again, over at least 10 seconds of motion and with the still picture), `StatValue` (a figure; `stat-value.tsx`), `ProgressBar` (ARIA progressbar, text always shown beside it,
  transparent borders for forced colours; `tone` `over` is grey, `ice` blue; `look="ticks"` is cut into 40 ticks by the `mask-ticks` utility),
  `SidePanel` with `SidePanelPart`, `SidePanelLines` and `SidePanelLine` (one card of things to do beside the page's main one), `Fold` (a section that
  starts closed: native `<details>`, so it opens before the script has loaded; its `note` says what is inside, `startsOpen` opens it, and on paper it is open; `flush` lets a table reach its edges. Its
  client part `FoldDetails` keeps a refresh from closing it: `startsOpen` turning true opens it, turning false leaves it as it is), `PlanGroups` (the front
  desk's plans from `planGroups`), `DateTiles` (two calendar pages, for the eye only), `LinkedSection` (a streamed `<section>` that a link with `#id` from another page
  scrolls to), `LinkRows`/`LinkRow` (rows of different things, a whole row as the link), `ProfileHeader` and `StatusPanel` (muted inset panel: the receipt's notice); plus
  primitives `Button`/`buttonVariants` (links styled as buttons), `Card`, `Skeleton` (Suspense
  fallbacks).
- Layout (`src/components/layout/`): `nav.ts` holds the nav config (`MAIN_NAV` with role
  filters, `ADMIN_NAV_GROUPS` and `ADMIN_NAV`, the same links flat for the phone menu; add new sections there; `exact` marks an item active only on its own
  path, e.g. `/account` vs `/account/membership`; `inSheet: false` keeps an item out of the phone
  menu), the link styles (`navLinkVariants`: `pill`, `bar`, `sidebar`, `sheet`, `tab`) and `NAV_ICONS` (every
  item names its icon; the header doesn't show them). `APP_NAME_PARTS` in `brand.ts` is the
  name's source and `APP_NAME` its join; `Wordmark` is a home link that draws `LogoMark` in
  place of the first letter, then the rest of the parts (the second `text-primary`), all `aria-hidden`
  next to the whole name in `sr-only` text; the mark is a drawn R, so a test fails if `APP_NAME` starts
  with another letter. `LogoMark` is an inline SVG with the detailed dumbbell (`label` where no name
  stands next to it); only the icon files in `src/app/` use the simpler one. `SiteHeader` (user
  part behind `<Suspense>` via `getCurrentUser()`; its classes are the plain bar that prints, its look on screen is in `globals.css`): see-through at the
  top of the page, filled after 8 px of scrolling, 740 px wide after 60 (`HeaderLook`'s marker, whose script also runs before React). It is sticky only with
  the script and not in `short:` windows; `scroll-padding-top` keeps focused controls and linked sections clear of it. Above the admin area it scrolls away. Over
  the athlete's photo it has no bar. From `md` it is a grid of wordmark, a centered pill
  `<nav aria-label="Main">` (`MAIN_NAV`; the current link is white, never orange, and its fill slides from link to link: `HeaderNavLinks` with `useSlidingFill`, which
  `SegmentedControl` uses too) and `AccountPill` (decorative
  `InitialsAvatar` + `shortName`, from `src/lib/display-name.ts`; Account is not in the center
  group). Signed out, `SignedOutLinks` shows "Sign in" and a filled "Join", each left out on its
  own page; it reads `usePathname`, so keep it in `<Suspense>`. `MobileNav` (Sheet below `md`):
  `SheetHeader` holds the account row (avatar, short name, "View account"), then one scroll area
  (`data-slot="mobile-nav-scroll"`, `py-1 scroll-py-1`) with the main `<nav>` and, for admins, the
  admin `<nav>` below a divider, then `SheetFooter` with Sign out; the account row and Sign out
  stay pinned (decision 16). `AdminNav` (a floating panel from `md`, 12 px from the window's top while scrolling, a labelled list per group) and `AdminTabBar` (`admin-tab-bar.tsx`, below `md`: the
  front desk's links, sticky at the bottom, not in `short:` windows) are rendered by `AdminArea` in `src/app/admin/admin-area.tsx`;
  admin pages render their own `Main`. The panel is 190 px wide, or 60 px of icons with tooltips (`ui/tooltip.tsx`, for the eye only: the links keep their names)
  once its "Full menu" button shrinks it. The choice is in the cookie `fitgate-admin-menu` (`admin-menu.ts`; `full` or `icons`, anything else is no choice), which
  `AdminArea` reads, so a reload doesn't jump; without one it is shrunk below 1000 px by CSS alone (the `menu-icons:` variant, the same width as `MENU_WIDE_QUERY`). The admin area is up to 1366 px wide (`max-w-admin`); its `data-admin-area` widens the header
  through `globals.css`, which also keeps focused controls above the bottom bar (`scroll-padding-bottom`). `NavLinks` reads `usePathname`, which suspends under
  dynamic params: always wrap it in `<Suspense fallback={<NavLinksFallback …/>}>`. `NavLinks`
  takes `badges` (`NavBadges`, server-rendered nodes by `href`; the fallback shows none):
  `adminNavBadges()` (`pending-freeze-count.tsx`) puts the waiting freeze requests on Today,
  each behind its own `<Suspense>`, rendering nothing on an auth error or a failed query. Only
  admins get it: `AdminArea` passes it to `AdminNav` and `AdminTabBar`, and `UserNav` to `MobileNav` when the header's
  user has admin access (`MobileNav` takes `access`, role and flag; an admin without
  two-factor gets no admin menu). Layouts don't re-render on client navigation, so the count refreshes only on a
  page load or a server action's `refresh()`; another layout-level count must accept the same.

## Conventions
- Pages and feature components build only from the shared components and tokens: no raw
  Tailwind palette classes (`zinc-`, `red-`, …), no `dark:` utilities, no one-off styling of
  buttons, inputs, cards, badges, alerts or tables. Layout utilities (flex, grid, gap, margin,
  width, responsive visibility) are fine. If a pattern is missing, add it to `src/components/`
  first. Displayed dates go through `formatLocal`/`formatLocalTime`. Record lists use
  `DataTable`, never the `Table` primitive directly in pages.
  `tests/ui/no-raw-styles.test.ts` fails on palette colors, black/white, arbitrary colors,
  `dark:` or a `ui/table` import in `src/app` and `src/components` (`src/components/ui/` excluded).
- Validate all external input with Zod. Client forms show Zod field errors with
  `showFieldErrors(form, errors, setErrors)` from `src/lib/forms/field-errors.ts` (flushes the
  errors, then focuses the first invalid field so its error is read out). Code that focuses an invalid field itself uses `focusInvalid` from the
  same file: above a `FootedForm`'s footer it brings the whole field into view, where the browser alone can leave part of it under the footer.
- A form with `onSubmit` always has `method="post"`, so a submit before its script loads can't put
  the fields in the address (`tests/ui/form-method.test.ts`).
- Focus after a result: when a result replaces the control the user acted on (a form that unmounts
  on success, a form swapped for an error view), focus moves to the message, never to `<body>`.
  Use `useFocusOnResult(ref, shown)` from `src/lib/forms/focus-on-result.ts`: call the returned
  function once the outcome is known, and focus moves to `ref` (an always-mounted message wrapper
  with `tabIndex={-1}`) after the first commit where `shown` is true. `ActionResultsProvider` uses
  it for `report`'s `focus` option; the invalid `/reset-password` view uses it directly. A success
  view with its own heading uses `CenteredCard`'s `focusTitle` instead.
- Accessibility target is WCAG 2.2 AA (plan: `docs/plans/responsive-a11y.md`).
  - Skip link and `<main>`: `SkipLink` is the first element in `<body>` (`layout.tsx`) and jumps to
    `Main` (`src/components/main.tsx`), which owns `id="main-content"` and `tabIndex={-1}`. Every
    page (and `not-found.tsx`) renders `<Main>`, never a raw `<main>`, so each page renders one.
    Routes kept in hidden `<Activity>` boundaries keep their `<main>` (up to 3 more with the same
    id), so on click `SkipLink` focuses the first visible one (`firstVisible`: `checkVisibility`,
    else `offsetParent`); without script its `href="#main-content"` still works.
  - Reduced motion: one `prefers-reduced-motion: reduce` block in `globals.css` shortens all
    animations and transitions; new motion needs no per-component handling, except an animation with a delay, which it doesn't shorten:
    that goes inside `prefers-reduced-motion: no-preference`.
  - Print: every page prints black on white through the tokens' `@media print` block, which also turns the plain header white and its logo dark (not on `/` and
    the photo pages). Admin pages print only the logo of the header and no controls: `Button`, `SearchForm`, selects, `Pagination`'s links and the filters that aren't chosen are
    `print:hidden`; the chosen filter stays as text, and the search, selects and dates print through `PrintOnly`. A new admin control or filter does the same. A `DataTable` row is
    never split across pages. The only other print
    rules are the receipt block at the end of `globals.css`, scoped to a
    visible `[data-print="receipt"]` (the `:not([style*="display: none"] …)` skips a receipt kept
    in a hidden `<Activity>`) and a named `@page receipt`; it also keeps the receipt's title size and small
    label without a sign. Another printable page gets its own `data-print` value there, never unscoped layout rules. The landing
    page's `pinned` and `pinned-closed` variants apply only `@media not print`, so its story prints as a list. The admin
    area's columns are `not-print:` too, since its menu isn't printed.
  - Touch targets: under `pointer-coarse:` buttons grow (default `h-11`, `sm` `h-10`, icons
    `size-11`/`size-10`) and nav links are `h-11`; a new interactive style adds its
    `pointer-coarse:` size (44 px aim, 24 px minimum).
  - Pending buttons stay focusable: `SubmitButton` and the `ConfirmDialog` trigger use
    `focusableWhenDisabled` plus `aria-busy` while pending, so focus doesn't drop to `<body>` when a
    submit starts. A new button that shows a pending state does the same, never plain `disabled`.
  - Dev only: in `next dev`, an email typed just as an auth page loads can be cleared, because React
    Strict Mode remounts `ResetWhenHidden`'s children once. Production keeps the value; no fix.
  - Stale `.next`: after token or class changes `next dev` can keep serving old CSS. Stop the dev
    server, delete `.next` (`Remove-Item -Recurse -Force .next`), and start it again. `next build` can do the same right after an edit of `globals.css`;
    editing the file once more helps too.
- With `cacheComponents`, a route the user leaves stays mounted in a hidden `<Activity>` (up to
  3 routes) and comes back with its React state and DOM input values. The auth forms (signed-out)
  and the invite accept forms (signed-in, matching email) are rendered inside `<ResetWhenHidden>`
  where the page renders them (directly around the form, inside the page segment, never in a
  shared layout, which doesn't hide between sibling pages). For the auth forms that is privacy: a
  typed or submitted email, a password or a success view never shows for the next person on a
  shared browser, and half-typed input is cleared on purpose. For the invite forms it only clears
  a stale accepted view or error (`docs/plans/auth-form-state.md`).
  `tests/ui/reset-when-hidden-forms.test.ts` lists each form and the file that renders it, and
  fails on a client component under `src/app/(auth)`, `src/app/invite` or
  `src/app/account/two-factor` that holds state or renders a `<form>`, `<input>` or `InputField`
  and isn't listed. Other forms keep their state across navigations (an open dialog or panel comes back open);
  their result messages don't: `useMembershipForm`, `ActionResultsProvider`, the trainer invite forms and the admin role form hide a result that was on screen before the
  user came back with a link (`useStaleAfterNavigation` in `src/lib/forms/stale-after-navigation.ts`,
  keyed on the route's `bfcacheId`, so back/forward, `refresh()` and a `<Suspense>` re-hide keep
  a result not yet cleared, and a result that settled while the route was hidden still shows).
  Once cleared, a result stays cleared on later visits, Back included, except on the history entry
  where it was first shown. Fields and field errors stay. That hook doesn't see a filter, a search or another page of the same
  list, so an admin list passes its `address` (built from the raw search params, page included) to its provider: the result goes when
  the list shows other rows (`useLeftAddress` in `left-address.ts`). A new component that keeps a result in
  state does the same. It calls `useRouter()`, which throws outside the App Router, so tests that
  render one mock `next/navigation` with `withTestRouter` from `tests/support/navigation.ts`.
- Authorization is enforced on the server, never only in the UI.
- Guest-only pages (`/sign-in`, `/sign-up`) redirect signed-in users on the server through
  `GuestOnly` (`afterSignInPath`), inside the page's `<Suspense>`, never in Proxy.
- Store times in UTC; convert to the gym's time zone (`GymSettings.timeZone`) only for
  display and for local-calendar math (periods, opening hours), via `src/lib/time.ts`.
- Money as integer cents.
- Booking, waitlist, and credit changes run inside a DB transaction.
- Explicit time in membership (and later booking) services: take one `now` per call and pass
  it down; every timestamp written comes from it, including `createdAt` on inserted rows and
  audit rows. No SQL `now()`/`CURRENT_TIMESTAMP` or column defaults in time-dependent logic,
  queries, or constraints: tests fake only the JS `Date`.
- Row locks via `tx.$queryRaw ... FOR UPDATE`; lock order is always
  User -> Membership -> ClassSession to avoid deadlocks.
- Audit log rows are written in the same transaction as the change. Details
  never contain emails, links, tokens, or other personal data; IPs only as
  `keyedHash("ip", ...)` (`getRequestIpHash()`).
- Authorization: every server action, route handler, and data-access function
  that requires a signed-in user calls `requireUser()`/`requireRole(...)`
  (uncached, reads the DB session). `getSessionUser()` (the same uncached read,
  returning null when signed out) is allowed only where a signed-out visitor gets
  a normal response, e.g. the invite accept pages and actions showing "sign in to
  accept". Pages use `requirePageUser(returnTo, ...roles)` (sign-in redirect, 404
  on a missing role). `getCurrentUser()` is browser-cached and for display only.
  Services that change privileges also verify the actor inside their transaction.
- After the current user's auth state changes on the client (sign-in, sign-out,
  own role change), leave with `hardNavigate()` from `src/lib/auth/navigation.ts`,
  not `router.push/replace/refresh`: client navigations keep the root layout and
  the browser-cached `getCurrentUser()` result, so the old user would still show.
  The invite accept forms (`src/app/invite/*/[token]/accept-form.tsx`) hard-navigate to their own
  invite URL after every successful accept (their actions don't call `refresh()`); the page then
  shows an "Invite accepted" card to the user in the invite's `acceptedById`, and "This invite has
  been used" to anyone else (`docs/plans/invite-accept.md`).
- Session reads and other request data sit behind `<Suspense>` (`cacheComponents`).
  With `partialPrefetching`, prefetch prerenders can read `headers()`/`cookies()`/
  `params`, so those are no suspension point: call `await io()` (from `next/cache`)
  before rendering code that reads the current time or randomness, directly or
  inside a library (e.g. Better Auth session validation, `new Date()` in queries).
- Tokens (invites, etc.): `generateToken()` in the link only, `sha256` stored.
- Keep the Better Auth logger at `warn` or above: its info line for a sign-up with an existing email
  contains the email. `server.ts` sets only `logger.log` (`logBetterAuth`: removes control characters,
  cuts at 500) and no `level`, since setting even `warn` makes it log every refused request too.
  Better Auth skips its origin check in tests; a test that needs it sets `skipOriginCheck = false`
  on `auth.$context` and restores it (`src/lib/auth/logger.test.ts`).
- Rate limit new sensitive endpoints; limited responses must not reveal whether
  an account exists.
- The last active admin can't be demoted, anonymized, or deleted
  (`changeUserRole` locks admin rows; trigger `users_last_admin_guard` is the backstop).
- Stripe webhooks: verify signature, handle idempotently.

## Rules
- Ask before adding a dependency.
- Never edit an applied migration; create a new one.
- Migrations are backward compatible (expand/contract): deployed databases migrate in the
  Vercel build while the previous deployment is live, and an instant rollback runs old code on
  the new schema. Drops, renames and tightened constraints ship in a later PR.
- Deployment: only `main` deploys (no PR previews; `vercel.json` skips non-production builds).
  Never "Redeploy" an old commit in Vercel (it would migrate with an older migrations folder);
  roll back with Instant Rollback (`docs/deploy.md`).
- Prisma can't express CHECK constraints or partial unique indexes. Create the
  migration with `npx prisma migrate dev --create-only`, append the raw SQL, then
  apply. Afterwards `npx prisma migrate diff --from-config-datasource --to-schema
  prisma/schema.prisma --script` must print an empty migration.
- Never read, print, or commit `.env`; keep `.env.example` updated.
- Changes to booking, billing, or access logic need tests.

## Git
- Never work on `main`; one branch per feature (`feat/...`, `fix/...`, `ci/...`).
- Conventional commit messages (`feat:`, `fix:`, `chore:`), small commits.
- Never push, force-push, or delete branches without asking me.

## Workflow
- Non-trivial work: plan first, wait for my approval, then implement in small steps.
- Before saying a task is done: run lint and type check (and tests once they exist).
- After each task, give a short, clear summary: what changed, which files,
  and anything I need to do or decide. No tutorials or long explanations
  unless I ask.
- Always implement the production-grade approach. No tutorial-style comments in code.
- When the setup changes (new tool installed, new command, new folder
  convention), update CLAUDE.md in the same branch and mention it in your summary.