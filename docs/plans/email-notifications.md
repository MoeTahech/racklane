# Plan: Notifications, email v1 (going live step 7)

Branch: `feat/email-notifications`, from an up-to-date `main` (`747f663` at planning time). Right
after approval: `git switch main`, `git pull --ff-only`, `git switch -c feat/email-notifications`,
then save this plan as `docs/plans/email-notifications.md` (uncommitted, like every step) and stop.
Step 1 starts in a new conversation.

## Status

Steps 1 to 7 are written on the branch; none is merged yet. **Staging checks (decision 12 and the
Vercel Authentication check in Risks) have not run**: they are the unticked items under
"Notification emails" in `docs/deploy.md` section 7, and no result is recorded here until they
do. `CRON_SECRET` must be set in Vercel before the merge.

Where the code differs from this plan (the code wins):
- The cron route answers `500 { "error": "failed" }` and logs `[cron] membership-reminders failed
  { name, code }` when the run throws, which decision 8 doesn't list.
- `membership_reminders` also has `@@index([userId])`, for the foreign key.
- The claim inserts with `createManyAndReturn({ skipDuplicates: true })` and treats an empty
  result as the lost race, instead of catching `P2002`; the retry is the conditional
  `updateManyAndReturn`.
- `cooldownOutlastsPeriod` (`rules.ts`) is shared by the member read model and the partner-left
  notice; `RECIPIENT_SELECT` and `RecipientRow` are exported from `memberships/internal.ts`.

## Context

`docs/spec.md` going live step 7 lists four notifications: freeze approved or rejected; partner
removed or left; membership ends in 3 days; payment recorded (receipt). Reminders run as a daily
Vercel Cron job, and access never depends on it. Today the app sends only auth emails and invite
emails, so a member learns about a freeze decision, a removal or a payment only by opening the app.

What this branch adds:
- six emails: freeze approved, freeze rejected, partner seat ended, partner left, receipt, and
  membership ending;
- one notifications module that decides who gets which email;
- one table that records each reminder;
- one cron route, `CRON_SECRET`, and a `crons` entry in `vercel.json`.

It adds no dependencies. Nothing here touches access: usability is still computed from stored
dates.

## Findings that shape the decisions

- `sendMembershipInvite` is the pattern to follow. The service returns what the email needs, and
  the action sends it after commit. The send never throws and returns `false` on failure, and the
  action reports that to the user. `createEmailSender` already logs one line on failure,
  `[email] delivery failed { name, code, responseCode, command }`, with no address.
- `smtpTransport` sets no timeouts, so nodemailer's defaults apply: 2 min to connect, 30 s for the
  greeting and 10 min of socket idle. A hanging SMTP server would therefore hold a server action
  for minutes. This affects the existing invite emails too.
- Every service that needs a recipient already locks that user. `lockUsers` returns `email`,
  `emailVerified` and `anonymizedAt`; the name needs one extra read.
- `leaveMembership` locks only the partner, so the owner is read without a lock, which is enough
  for an email.
- When `resolveOpenBase` performs a switch, `endMembership` ends the partner seat, and nothing
  reports that seat back to the caller.
- The display helpers the emails need already exist and are client-safe: `freezeDaysText`,
  `formatPeriodEnd`, `formatPeriodEndDay`, `paymentCoversText` (`memberships-ui/display.ts`),
  `PAYMENT_METHOD_LABELS` (`labels.ts`), `formatMoney`, and `partnerAvailableFrom`.
- Spec: "Members never see who recorded a payment, its reference or note". The receipt follows
  that rule, so it shows **no reference** (owner's decision on 2026-12-21).
- Next 16 with Cache Components: a `GET` route handler that reads `request.headers` runs at
  request time. Route handlers are not cached by default. `dynamic = "force-dynamic"` is removed
  under Cache Components, but `maxDuration` is still allowed. `after()` exists.
- Vercel Cron Jobs (docs read 2026-12-21):
  - Hobby allows one run per day per job, and a run fires anywhere in the scheduled hour.
  - Schedules are in UTC.
  - A run is a `GET` to the production deployment, with `Authorization: Bearer <CRON_SECRET>` and
    `user-agent: vercel-cron/1.0`.
  - Delivery is best effort: Vercel never retries a failed run, a run can be missed or delivered
    twice, and two runs can overlap. Vercel recommends idempotent, reconciliation-based handlers.
  - Crons don't follow redirects: a 3xx is final. A cached response looks like a missed run.
  - Max duration on Hobby is 300 s, with or without Fluid compute.
  - To see runs: Observability → Schedules → Cron Jobs → View Logs. Legacy Cron Jobs have no
    "run now" button.
  - "Cron Jobs" is now called legacy. Its successor, "Schedules", is in beta. Schedules path
    targets keep the same `CRON_SECRET` Bearer header, so moving to them later only means a
    `vercel.json` change (`requestMethod: "GET"`, and remove `crons` in the same change).
  - **The docs don't say whether cron requests pass Vercel Authentication.** Staging protects all
    deployments, so this has to be checked on staging (see Risks).

## Decisions

| # | Decision |
|---|---|
| 1 | **Sending pattern: after commit, never throws.** A service returns its usual result plus `notices: NotificationEvent[]`, built inside its transaction from the rows it already locked. The action calls `notify(event)` for each notice after the service returns, that is, after commit. `notify` never throws and returns whether the email was sent. A failed send never undoes or fails the change. **What people see on failure:** for admin actions (approve, reject, admin remove, record payment, extend), the result stays a success and gets one more sentence, "The email to the member could not be sent." (or "…to the partner…"), so the admin can tell the member at the desk. For member actions (owner removes the partner, partner leaves), the result doesn't change: the actor can do nothing about the other person's email, and there is no resend. **What is logged:** exactly one line per failure, from `createEmailSender`, which gains a `kind` field: `[email] delivery failed { kind: "freeze_approved", name, code, responseCode, command }`. It never holds an address, name or link. If building the email fails (a bug), `notify` logs `[notify] <kind> not sent { name }` instead. **No `after()`:** the admin would never learn that the email failed. Explicit SMTP timeouts bound the wait instead (decision 9). |
| 2 | **No outbox table now.** An outbox gives durable retries, but it needs a worker that runs often. Hobby cron runs once a day, so emails would arrive up to a day late, unless the action sends inline and the worker only retries, which means two send paths. It would also add a table, a claim protocol and cleanup for four courtesy emails whose facts are already on the member page. Revisit with Classes, when waitlist promotions and in-app notifications need guaranteed delivery. The reminder already uses a claim table (decision 6), which shows the shape an outbox would take. |
| 3 | **One module decides who gets which email.** `src/lib/notifications/` (server-only): `events.ts` holds the `NotificationEvent` union, and `index.ts` holds `notify(event)`, one exhaustive `switch` from event kind to template and recipient. In-app notifications (later, with Classes) become a second channel inside `notify`. Nothing in-app is built now. Event kinds: `freeze_approved`, `freeze_rejected`, `partner_seat_ended`, `partner_left`, `payment_receipt`, `membership_ending`. Each event carries `recipient: { email, name }`, the gym `timeZone` from the transaction's clock, and plain values (dates, plan name, amounts). It never carries ids that the module would have to read again. |
| 4 | **Recipients must be verified and not anonymized.** The shared helper `notificationRecipient(user)` in `internal.ts` is a pure function over a plain user row (`{ name, email, emailVerified, anonymizedAt }`), locked or not. Each caller reads that row the way its lock order allows: from the rows it has locked (`lockUsers` returns `name` with `email`, `emailVerified` and `anonymizedAt`, so no extra read is needed), or with a plain unlocked read (decision 14). It returns `null` for an anonymized user (no usable address) or an unverified one: that account never signed in, and its address may be someone else's typo, so a receipt or a name would leak. A `null` recipient means no notice, so nothing is sent and nothing is logged. |
| 5 | **Content.** Plain text and HTML through the existing `render` layout. The only link is the plain app link `${BETTER_AUTH_URL}/account/membership` ("Open your membership"), except in the receipt, whose only link is its printable receipt `${BETTER_AUTH_URL}/receipts/{paymentId}` ("View and print receipt"; changed with the printable receipts, `spec.md`): no tokens and no query strings. The footer reads "You get this email about a membership on your {APP_NAME} account." (true for a removed partner too, and the membership is at the gym, not at the app). Free text is HTML-escaped as it is today. Per email: **Freeze approved** (to the requester, who is always the owner): "Your freeze is approved" — "Your {plan} freeze is approved for 10 to 17 Jan 2027 (8 days). You can't check in on those days. The last day of your membership is now {formatPeriodEnd(newEnd)}." **Freeze rejected** (to the requester): "Your freeze request wasn't approved" — "Your freeze request for 10 to 17 Jan 2027 (8 days) wasn't approved." Then "Reason: {reason}" only if the admin gave one (already free of emails and URLs through `noteSchema`), then "The last day of your membership is still {formatPeriodEnd(end)}." **Partner seat ended** (to the partner), with a `reason` field: `removed_by_owner` "{owner name} removed you from their {plan} membership."; `removed_by_gym` "The gym removed you from the {plan} membership you shared with {owner name}."; `plan_changed` "{owner name}'s membership was changed to another plan at the front desk, so your partner seat ended today." All three go on: "You no longer have access through this membership. You can join another membership at the front desk." The only names used are the owner's and the gym's; there are no emails. **Partner left** (to the owner): "{partner name} left your {plan} membership." Then "You can invite a new partner from {date}." from `partnerAvailableFrom`, left out when the cooldown outlasts the period (the same rule the member read model uses). **Receipt** (to the payer, who is the owner): "Your payment receipt" — plan, amount (`formatMoney`), method (`PAYMENT_METHOD_LABELS`), paid on (`formatLocal`, date only), covers (`paymentCoversText`, so an extension starts the day after the previous end), and a receipt number (the payment id). It shows no reference, note or recorder (spec rule). **Membership ending** (decision 6): to the owner, "The last day of your {plan} membership is {formatPeriodEnd(end)}. To keep access, renew at the front desk before then."; to the partner, "The last day of the {plan} membership you share with {owner name} is {formatPeriodEnd(end)}. {owner name} can renew it at the front desk." Subject: "Your membership ends on {formatPeriodEndDay(end)}". It names a date, not "in 3 days", so a late catch-up run still reads correctly. |
| 6 | **Reminder rule.** **Which memberships:** stored `ACTIVE`, `MANUAL`, plan `BASE` + `RECURRING`, not ended, not overdue. These are the ones a member renews at the desk. Excluded: trials and Day Pass (they last a day; the Class Trial lasts 7 days and is an add-on), Class Pack (an add-on, on the follow-up list), and Stripe (Stripe emails its own, and it isn't built). **Who:** the owner and the open partner seat, each with their own wording. The partner loses access too, and without an email would find out at the door. **When:** the period's last local day, `periodLastDay(currentPeriodEnd, tz)`, falls between today and today + 3 in the gym's local days (`localDateOf`, `addDaysToDate`, `localDaysBetween`), and `currentPeriodEnd > now`. Day 3 is the normal send day. Days 2, 1 and 0 are catch-up after a missed run or a failed send (decision 7). **What skips it:** an extension (the end has moved past the window, and the new end gets its own reminder later); an approved freeze (the end is already shifted, so the reminder uses the real end); a freeze approved after a reminder (new end, new key, a new reminder near the new end); ended, overdue or cancelled by a void (not `ACTIVE`, or the end has passed); a void or full refund that rolls the end back into the window gets a reminder **only if none was already sent for that same `period_end`**. The unique key `(membership_id, user_id, period_end)` enforces this: an end that already has a `SENT` row is skipped, and an end that never had one is sent. A pending freeze request doesn't hold the reminder back, since it may be rejected. |
| 7 | **Idempotency and catch-up.** A new table, `membership_reminders`: `id`, `membership_id`, `user_id`, `period_end` (the end the reminder is for), `status` (`PENDING`, `SENT`, `FAILED`), `attempts`, `claimed_at`, `sent_at`, `created_at`, with **unique `(membership_id, user_id, period_end)`**. Timestamps come from the run's `now` and have no column defaults. **Claim before send, in lock order User → Membership:** inserting into `membership_reminders` takes `FOR KEY SHARE` on the user row (the foreign key), which conflicts with `lockUsers`' `FOR UPDATE`. Locking the membership first and inserting afterwards would be Membership → User, which can deadlock with extend, void or freeze approval. So the claim transaction, for new claims and retries alike, first calls `lockUsers(tx, [recipientId])`, then `lockMembership`. Under those locks it re-checks everything: the membership is still in the rule (decision 6) and its last day is still in the window for `now`; `currentPeriodEnd` still equals the candidate's `period_end`; the recipient's seat is still open; and the locked user row is still verified and not anonymized (`notificationRecipient`). Any failed check means skip. The email is built from these fresh rows (recipient name, owner name, plan, end), never from the candidate query. The claim itself is an insert with `PENDING`, `attempts = 1`; losing the unique race (P2002) means another run has the row, so skip. Then send outside any transaction, then set `SENT` + `sent_at`, or `FAILED`. **Retry:** a `FAILED` row is claimed again in the same locked transaction, with a conditional update (`status = 'FAILED' AND attempts < 3` → `PENDING`, `attempts + 1`; zero rows updated means skip), on later runs while still in the window. That allows at most 3 attempts. A `PENDING` row left by a run that died has an unknown outcome and is **not** retried (at most once when unsure), but is counted in the run's log line. The `SENT` / `FAILED` update applies only to a row that is still `PENDING`. **One bad candidate doesn't stop the run:** an unexpected error while claiming or recording is caught, counted as failed, and logged in one line without personal data (`[reminders] claim failed` or `[reminders] record failed`, with `{ name, code }`), and the run goes on to the next candidate. If the email was sent but saving `SENT` fails, the row stays `PENDING`, so later runs count it as unknown and never send it again. **Catch-up:** the 4-day window means a missed or failed run is caught by the next one, as long as the end hasn't passed. **Delivered twice or overlapping runs:** the unique insert and the conditional update let exactly one run send each reminder. No global lock is needed: a Postgres session advisory lock doesn't survive the Neon pooler, and an advisory transaction lock would hold a transaction open across SMTP calls. |
| 8 | **Cron route.** `src/app/api/cron/membership-reminders/route.ts`, `GET` only (other methods get Next's 405). `export const maxDuration = 300`, the Hobby maximum. **Auth first:** `isCronAuthorized(header, secret)` in `src/lib/cron-auth.ts` compares `Bearer <secret>` with `timingSafeEqual` over the SHA-256 digests of both strings, so the lengths are equal and nothing leaks through timing. A missing `CRON_SECRET`, a missing header or a wrong one all give a `401` JSON `{ error: "unauthorized" }` before any database work. Then `await connection()` before `new Date()`, and `runMembershipReminders({ now, limit: 100, deadlineMs: 75_000 })`. The response is `200` JSON counts `{ candidates, sent, failed, skipped, pendingUnknown, remaining }` with `Cache-Control: no-store`, plus one log line `[cron] membership-reminders { …same counts }`, never an address. **Not cached and no redirect:** reading the request headers makes the route request-time. It has no trailing-slash config and no redirect. **Proxy and headers:** `src/proxy.ts` matches only `/admin`, `/trainer` and `/account`, so it isn't touched. The `/:path*` security headers apply and do no harm on JSON. **Batch:** sends are sequential. The run stops claiming at 100 recipients or after 75 s, and whatever is left stays in the window for the next day. A single gym has far fewer endings per day. **Why 75 s:** a claim made just before the deadline must finish before `maxDuration`, or its row stays `PENDING` and that reminder is never sent. Under the decision 9 timeouts, nodemailer gives one shared 10 s deadline to DNS, connect, greeting and the STARTTLS handshake, and 20 s of idle time to each reply after that. The worst send is EHLO, STARTTLS, EHLO again, AUTH LOGIN (3 replies; PLAIN is 1, and nodemailer prefers it when offered), MAIL, RCPT and DATA without PIPELINING, then the body: 10 + 10 × 20 = 210 s. Adding about 15 s of database work for the claim and the outcome gives 225 s, so 300 − 225 = 75 s. No overall send timeout (`Promise.race`): a send cut off by it may still have been delivered, so counting it as not sent risks a duplicate. **Accepted limit:** an idle timeout doesn't bound a server that keeps sending a byte every 19 s; such a send can outlast `maxDuration`, and its reminder is then lost (counted as `pendingUnknown` by later runs). **Schedule:** `"0 5 * * *"` in UTC. Hobby fires between 05:00 and 05:59 UTC, which is **07:00–07:59 in Beirut in winter (UTC+2) and 08:00–08:59 in summer (UTC+3)**: the morning, before most members come in. **Legacy `crons`, not Schedules (beta).** Cron Jobs are the documented, GA way. Moving later is config-only (follow-up). |
| 9 | **SMTP timeouts.** `smtpTransport` sets `connectionTimeout: 10_000`, `greetingTimeout: 10_000` and `socketTimeout: 20_000`. That bounds how long a slow server can hold an action or a reminder send. The invite emails benefit too. |
| 10 | **`CRON_SECRET` in `env.ts`.** Optional, at least 32 characters (the existing `secret` schema; Vercel asks for 16 or more). It is **required in production on Vercel** (`onVercelInProduction`), so a staging deploy without it fails its build or startup instead of returning 401 to every run without anyone noticing. Elsewhere (CI, local builds, tests) it is optional, and the route answers 401 while it is unset. It goes in `.env.example` with the generate command. Vercel uses the value from build time, so changing it needs a redeploy (`deploy.md`). |
| 11 | **Running it locally (PowerShell, against Mailpit).** Put a random `CRON_SECRET` in `.env` and run `npm run dev`. Copy the value to the clipboard, then: `$secret = (Get-Clipboard).Trim(); Set-Clipboard " "; try { Invoke-RestMethod -Headers @{ Authorization = "Bearer $secret" } http://localhost:3000/api/cron/membership-reminders } finally { Remove-Variable secret }`. Open http://localhost:8025. To get a membership into the window, use dev data only: `docker compose exec postgres psql -U <user> -d <db> -c "UPDATE memberships SET current_period_end = now() + interval '2 days' WHERE id = '<id>'"`. |
| 12 | **Staging checks.** Resend test mode delivers only to the owner's address, so Mailpit covers all six emails (tests plus a local walkthrough), and staging checks only emails to the owner's real account. A freeze approved and one rejected, with the real account owning a 3-month plan. Partner removed, with the real account as the partner: the alias owner removes it, then an admin does. Partner left, with the real account as owner and the alias partner leaving. A receipt and an extension receipt for the real account. A reminder for the real account: move its end into the window with SQL on staging test data, the same exception as the existing `email_verified` step, then run it manually with the bypass header and `CRON_SECRET`, and also wait for one scheduled run. A refused recipient (any alias): Resend answers 5xx, and the log shows `[email] delivery failed { kind, … }` without an address. For an admin action the result shows the extra sentence. For the reminder the row becomes `FAILED`, the run goes on to the next recipient, and it retries on the next 2 runs (expected noise in the staging logs). |
| 13 | **No new rate limits.** The cron route is protected by the secret: a wrong secret costs a hash compare and a 401, with no database work. The new emails ride on actions that are already limited or are naturally bounded. Freeze decisions, receipts and admin removals are admin-only. An owner's remove and a partner's leave each need a partner seat, which needs an accepted invite (10 per day) and is followed by a 15-day partner cooldown, so a member can't use them to flood someone. |
| 14 | **Switch removes a partner, with its own wording, and no extra lock.** `createManualMembership` has already locked `[actor, member]` and possibly memberships (`endOverdueMemberships`). A second `lockUsers` call inside `resolveOpenBase` would break "all users in id order, then memberships", and could deadlock with `removePartner`, which locks actor, owner and partner together. So the partner is **not** locked. After `resolveOpenBase` has locked the open membership, and before `endMembership`, it reads the open partner seat's user with a plain unlocked read (as `leaveMembership` reads the owner) and passes the row to `notificationRecipient`. For `switched` it returns that recipient, and `createManualMembership` adds a `partner_seat_ended { reason: "plan_changed" }` notice next to the receipt. Other ways a seat ends without a Remove click (void or refund cancelling the membership, expiry) are on the follow-up list. |

---

## Step 1: shared email pieces. **Sonnet**

Commit: `feat: add notification events, templates and SMTP timeouts`
- `src/lib/email/send.ts`: `sendEmail(message, options?: { kind?: string })`. `createEmailSender`
  adds `kind` to its one failure line. Existing callers stay unchanged.
- `src/lib/email/transports.ts`: the three timeouts (decision 9).
- `src/lib/email/templates.ts`: `render` takes an optional `details: [label, value][]` block,
  rendered as lines in text and a simple two-column list in HTML (for the receipt). Export `render`
  for the new file.
- `src/lib/email/notification-templates.ts` (new): `freezeApprovedEmail`, `freezeRejectedEmail`,
  `partnerSeatEndedEmail`, `partnerLeftEmail`, `paymentReceiptEmail`, `membershipEndingEmail`.
  They take plain values plus `timeZone` and format through the display helpers (decision 5).
  Exported through `src/lib/email/index.ts`.
- `src/lib/notifications/events.ts` and `index.ts` (new): the union, `NotificationRecipient`, and
  `notify(event): Promise<boolean>` (decision 3). The app link comes from `env.BETTER_AUTH_URL`.
- Tests:
  - `notification-templates.test.ts`: subject, text and HTML for each template; the dates in the
    `freezeDaysText` / `formatPeriodEnd` format; the reason line only when given; all three
    seat-ended reasons; the cooldown sentence left out when null; the receipt has no reference or
    note; names and the reason are escaped in HTML; the only URL is the app link, with no query
    string.
  - `src/lib/notifications/index.test.ts`: each kind reaches its recipient in Mailpit
    (`waitForMessages`). It returns `false` and never throws when `sendEmail` rejects. The
    `console.error` spy sees one line with `kind` and no address.
  - `send.test.ts`: `kind` in the log line.
  - `transports.test.ts`: the timeouts are passed.

## Step 2: freeze approved and rejected. **Opus** (sets the action pattern for steps 3 and 4)

Commit: `feat: email the member when a freeze is approved or rejected`
- `internal.ts`: `notificationRecipient(user)` over a plain user row (decision 4). `lockUsers` also
  returns `name`, so callers build the recipient from the rows they locked.
- `freezes.ts`: `approveFreeze` and `rejectFreeze` return `FreezeDecisionResult = FreezeResult &
  { notices }`, with the owner as recipient, the plan name, the freeze dates, `newEnd` (approve) or
  the current end plus the reason (reject), and the clock's `timeZone`. Request and cancel return no
  notices.
- `src/lib/membership-actions.ts`: a small helper
  `deliverNotices(notices): Promise<NotificationKind[]>`. It sends all notices in parallel
  (`Promise.all` over `notify`, which never throws), so two slow sends don't add up, and returns
  the kinds that failed (empty when all were sent, or when there were none). Plus
  `notDeliveredSentence(failedKinds)` for admin results: `payment_receipt` gives "The receipt
  email to the member could not be sent.", `partner_seat_ended` gives "The email to the partner
  could not be sent.", both give "The emails to the member and the partner could not be sent.",
  and any other kind gives "The email to the member could not be sent." It returns null when
  nothing failed. Plus `successWithNotices(message, notices): Promise<ActionResult>` for admin
  actions: it calls `deliverNotices`, appends `notDeliveredSentence` when something failed, and
  returns the success result. Only admin actions use it (approve, reject; admin remove, record
  payment and extend in steps 3 and 4). Member actions call `deliverNotices` and ignore the failed
  kinds (decision 1).
- Tests: `membership-actions.test.ts`: `deliverNotices` returns only the failed kinds and runs the
  sends in parallel (the first send is held on a promise the test controls; the second send starts
  while the first is pending; no timing limits); `notDeliveredSentence` for each combination.
- `src/app/admin/memberships/actions.ts`: approve and reject return `successWithNotices` after the
  service.
- Tests:
  - `freezes.test.ts`: the notice's contents. No notice for an unverified or anonymized owner.
    Cancel and request return no notices.
  - `admin/memberships/actions.test.ts`: approve and reject deliver to the owner in Mailpit with
    the dates and the new end; the reason appears only when given; with `sendEmail` rejecting, the
    result is a success with the extra sentence and the freeze is changed; the wrong roles are
    refused, nothing changes and no email arrives.

## Step 3: partner removed and left, including the switch. **Opus**

Commit: `feat: email partners when their seat ends and owners when a partner leaves`
- `invites.ts`: `removePartner` returns `partner_seat_ended` with `removed_by_owner` or
  `removed_by_gym` (from `via`). `leaveMembership` returns `partner_left` to the owner (read
  without a lock), with `newPartnerFrom` or null.
- `internal.ts` `resolveOpenBase`: on a switch with an open partner seat, it reads the partner
  user without a lock (after the membership lock, before `endMembership`) and returns the
  recipient (decision 14). The `switched` result carries `partner: NotificationRecipient | null`
  and `fromPlanName` (the email names the old plan). `RECIPIENT_SELECT` is the user select for
  these unlocked reads (here and the owner in `leaveMembership`). `manual.ts`
  `createManualMembership` returns `notices` and adds the `plan_changed` notice, with the owner's
  name from the member's locked row.
- Actions: member `removePartnerAction` and `leaveMembershipAction` deliver and keep their copy.
  `adminRemovePartnerAction` adds the sentence on failure. `recordPaymentAction` delivers the
  partner notice and builds its sentence from the failed kinds (step 2 helper).
- Tests:
  - `invites.test.ts`: the reason by actor; the leave notice's cooldown date, and null when the
    cooldown outlasts the period; no notice for an unverified or anonymized recipient.
  - `manual.test.ts` / `internal.test.ts`: a switch with a partner gives `plan_changed`; without a
    partner, or a supersede, gives none.
  - Action tests (member, admin memberships, admin members): Mailpit delivery with the right
    wording; refusal for the wrong roles is unchanged and sends nothing; the failure sentence on
    admin actions only.

## Step 4: payment receipt. **Sonnet**

Commit: `feat: email a receipt for manual payments`
- `manual.ts`: `createManualMembership` and `extendManualMembership` return a `payment_receipt`
  notice: payment id, amount, currency, method, `paidAt`, the period, the membership's period
  start (for `paymentCoversText`) and the plan name. `recordPayment` returns the stored row's
  values (it selects them on insert), and `receiptNotices` builds the notice from those, so the
  receipt never re-reads the plan's price. In `createManualMembership` the receipt comes first,
  then the `plan_changed` notice. No receipt when the owner has no recipient (unverified).
- `recordPaymentAction` and `extendMembershipAction` deliver the receipt and add the sentence on
  failure.
- Tests:
  - `manual.test.ts`: notice values for create and extend. On an extension, the covered days start
    the day after the previous end.
  - Action tests: receipt in Mailpit (amount, method label, covered days, no reference or note); a
    switch with a partner sends two emails; the failure sentence; wrong roles refused with no
    email.
  - A switch where only one of the two sends fails (`sendEmail` rejects for one address only):
    with only the partner's failing, the result names only the partner; with only the receipt
    failing, only the receipt; the other email arrives in Mailpit either way.

## Step 5: reminder table and service. **Opus**

Commit: `feat: record and send membership ending reminders`
- `/migration`: `enum ReminderStatus`, `model MembershipReminder` (decision 7), mapped to
  `membership_reminders`, with FKs to memberships and users (`Restrict`) and
  `@@index([status, period_end])`. Raw SQL: `CHECK (attempts BETWEEN 1 AND 3)`, and
  `CHECK ((status = 'SENT') = (sent_at IS NOT NULL))`. Drift check, `prisma generate`. On deployed
  databases the app role gets DML on the new table through the default privileges (`deploy.md`
  section 2), so no new grant is needed.
- `src/lib/services/memberships/reminders.ts`, three exported parts so a test can act between
  them:
  - `findReminderCandidates(now)`: the gym clock and the window (decision 6). The SQL prefilter is
    `currentPeriodEnd > now AND currentPeriodEnd <= startOfZonedDay(today + 4)`, followed by the
    exact last-day check in JS. Candidates are `{ membershipId, userId, periodEnd }` for open
    OWNER and PARTNER seats, without keys that are already `SENT`, stale `PENDING`, or `FAILED`
    with 3 attempts.
  - `claimReminder(candidate, now)`: one transaction, `lockUsers([userId])` then
    `lockMembership`, the re-checks, the insert or retry claim, and the email event built from the
    fresh rows (decision 7); returns the event or `null`.
  - `runMembershipReminders({ now, limit, deadlineMs, send = notify })`: find, then for each
    candidate claim, send outside the transaction and record `SENT` or `FAILED`, stopping at
    `limit` or the deadline. It returns the counts.
- Tests (fake `Date`):
  - `tests/db/membership-reminder-constraints.test.ts`: the unique key, the attempts range, and
    `sent_at` matching `SENT`.
  - `reminders.test.ts`:
    - which days count: last days 0 to 3 ahead are sent, day 4 is not; a midnight end maps to the
      day before; a DST week in Beirut;
    - which memberships count: trial, Day Pass, Class Pack, Stripe, ended, overdue and cancelled
      ones are skipped; the owner and the partner each get their own wording; unverified and
      anonymized recipients are skipped;
    - a second run sends nothing, and two runs in parallel (`Promise.all`) send each reminder once
      (Mailpit count);
    - after an extension, nothing is sent for the old end and the new end gets a reminder near it;
      an approved freeze leads to a reminder at the shifted end;
    - a void that rolls the end back to an end that already has a `SENT` reminder sends nothing;
      a rollback to an end that never had one sends it;
    - a partner removed between `findReminderCandidates` and `claimReminder` gets no reminder
      (`claimReminder` returns `null`, no row, no email); the same for a recipient who is
      anonymized in between, and for an end that moved in between;
    - a reminder run in parallel with `extendManualMembership` on the same membership completes
      without a deadlock (no `40P01`), and the reminder matches the end that won. A plain
      `Promise.all` didn't catch a swapped lock order, so the test is deterministic: a test
      transaction holds the membership row, each side starts once `pg_stat_activity` shows the
      previous one waiting for a lock, then the gate opens; once with the reminder queued first and
      once with the extension first (swapping the claim's locks fails the first case with `40P01`);
    - a send failure gives `FAILED` and is retried on the next run; it stops after 3 attempts; a
      stale `PENDING` row is not retried;
    - an error while claiming one candidate is counted and logged, and the next is sent; when the
      email was sent but saving `SENT` failed, the row stays `PENDING` and the next run doesn't send
      it again; the outcome is recorded only on a row that is still `PENDING`;
    - `limit` and the deadline leave the rest for the next run.

## Step 6: cron route, `vercel.json`, env. **Opus** (security)

Commit: `feat: run membership reminders from a daily Vercel cron`
- `src/lib/cron-auth.ts`: `isCronAuthorized`.
- `src/app/api/cron/membership-reminders/route.ts` (decision 8). Run `npx next typegen` afterwards.
- `src/lib/env.ts`: `CRON_SECRET` (decision 10). Add it to `.env.example`.
- `vercel.json`: `"crons": [{ "path": "/api/cron/membership-reminders", "schedule": "0 5 * * *" }]`.
- Tests:
  - `cron-auth.test.ts`: right secret; wrong secret; wrong scheme (`Basic`, a missing `Bearer `);
    empty header; secret unset; a different length.
  - `route.test.ts`: a missing header, a wrong secret and an unset secret each give 401 with no
    database work (the service is mocked and never called); with the right secret, 200, the counts
    and `Cache-Control: no-store`; one log line with no address.
  - `env.test.ts`: required with `NODE_ENV=production` + `VERCEL=1`; optional otherwise; fewer
    than 32 characters is refused.
  - `scripts/vercel-config.test.ts` (new): every `crons[].path` has a `route.ts` under `src/app`,
    and every schedule is daily (Hobby).

## Step 7: docs. **Sonnet**

Commit: `docs: email notifications and the reminder cron`. See the next section.

## Docs to update (step 7)

- `docs/spec.md`:
  - Going live step 7: what was built and the plan link.
  - A short "Notifications" section under Memberships: the six emails, their recipients, the
    reminder rule (decision 6), that the receipt shows no reference, note or recorder, and "access
    never depends on it".
  - Data model: `MembershipReminder`.
  - Security: the cron route is protected by `CRON_SECRET`.
- `CLAUDE.md`:
  - Architecture: the notifications module and the services that return `notices`; the cron route
    and `cron-auth.ts`; the reminder service; the SMTP timeouts; the `kind` field on the email
    failure line.
  - Env: `CRON_SECRET`.
  - Commands: the local run (decision 11).
  - Stack: Vercel Cron, schedule and hour.
  - Testing: `scripts/vercel-config.test.ts`.
- `docs/deploy.md`:
  - A `CRON_SECRET` row (Production, Sensitive, generate command), to be set **before** this
    branch is merged, since the build refuses to run without it.
  - A "Cron" section: where runs show up (Observability → Schedules → Cron Jobs → View Logs); what
    a good run looks like (`GET /api/cron/membership-reminders 200` and the `[cron]` counts line);
    a manual run with the bypass header and the Bearer secret (clipboard pattern); disabling it.
  - Smoke-test items for each email (decision 12) and for the Vercel Authentication check (Risks).
- `docs/security.md`:
  - Trust boundary row "Vercel Cron → app" (`CRON_SECRET`, constant-time compare, 401 before any
    work).
  - A09: the `kind` field; reminders log only counts.
  - A06: the reminder claims make sends idempotent.
  - A10: notification sends never fail the change.
  - Remove or close any line saying that a removed partner isn't told.
- `.env.example`: `CRON_SECRET` (in step 6).
- `docs/plans/email-notifications.md`: mark steps done and record the staging results.

## Verification

- Each step: `npx tsc --noEmit`, `npm run lint`, and only the test files that step touched (in
  PowerShell: `npx vitest run <files>`). Docker must be running for Mailpit and Postgres. Stop
  before committing.
- Before the push: the full suite (`npm test`), and the CI reproduction from `CLAUDE.md` on a fresh
  `fitgate_scratch`, which covers the new migration and the drift check.
- By hand, locally: all six emails in Mailpit through the UI (freeze approve and reject, owner and
  admin remove, leave, switch with a partner, record and extend), plus a cron run (decision 11).
- On staging, after the merge: decision 12, plus the cron checks in Risks.

## Risks and open questions

| Risk | Guard |
|---|---|
| **Double sends** (cron delivered twice, overlapping runs, a retried action) | Reminders: unique key, claim before send, conditional retry claim, parallel-run test (step 5). Action emails go out once per committed change; a failed action sends nothing, because notices exist only after commit. |
| **Missed reminders** (Vercel skips a run, a send fails, the function times out) | A 4-day catch-up window, up to 3 attempts, and the deadline leaving work for the next run (steps 5 and 6). A dead run's `PENDING` rows are not retried (at most once), but they are counted in the log line. Access never depends on it. |
| **Personal data in logs** | One failure line with `kind` and SMTP codes only. The cron logs counts. Templates are never logged. Tests assert there is no address in the log output (steps 1 and 6). Vercel request logs hold only the fixed cron path. |
| **A slow SMTP holding up an action or the cron** | Explicit nodemailer timeouts (step 1). The cron's 75 s deadline under `maxDuration = 300` leaves room for a worst-case send (210 s) plus the database work; a server that trickles a byte every 19 s isn't covered (decision 8, step 6). |
| **An email to the wrong person** | Only verified, non-anonymized recipients (step 2 helper). Recipients come from locked seat rows, never from form input. |
| **A wrong or missing `CRON_SECRET`** | Required on Vercel production (the build or startup fails); 401 otherwise; constant-time compare (step 6). |
| **Cron and Vercel Authentication (open)** | The docs don't say whether cron requests pass "All Deployments" protection. Check on staging: the morning after the merge, View Logs must show the `GET` with a 200. If nothing reaches the function, decide then between Deployment Protection Exceptions (if Hobby offers them), running it manually with the bypass header, or changing protection scope, which would reopen staging decision 13. **The protection bypass secret never goes into the cron path in `vercel.json`** (e.g. `?x-vercel-protection-bypass=…`): the repository is public, so that would publish the secret that opens all of staging. The cron entry carries only the path, and the route's only credential is `CRON_SECRET`, held in Vercel env. |
| **Legacy Cron Jobs migrated to Schedules** | The route keeps `GET` + Bearer, which Schedules path targets also send. The move is a `vercel.json` change (follow-up). |
| **Resend test mode** | Staging aliases get refused, which gives `FAILED` rows and log lines, retried twice. That is expected until the domain is bought (spec going live step 3). |

Open questions the spec leaves:
- A Couples partner isn't told about freezes, even though an approved freeze blocks their access
  too (scope says "the member who asked"). On the follow-up list.
- The owner isn't told when an admin removes their partner. On the follow-up list.
- "Ends in 3 days" is read as "the last local day is at most 3 days ahead", with catch-up down to
  day 0, and the email names the date.

## Out of scope (follow-up list)

- In-app notifications (with Classes) and class or waitlist reminders.
- Stripe emails (Stripe sends its own).
- An outbox table and a resend button for a failed notification.
- Emailing a partner whose seat ends through a void or refund cancellation, or through expiry.
- An email when a manual payment is voided or refunded, since the member holds a receipt for it.
- Telling the partner about freeze decisions, and the owner about an admin removal.
- A Class Pack expiry reminder (credits left), and a trial-ending email.
- Moving `crons` to Vercel Schedules.
- Alerting on cron failures (the Sentry gap in `docs/security.md`).
- Email preferences or unsubscribe. These are transactional emails, so none are needed for v1;
  revisit before marketing email.

Next, each its own PR:
- Done (`feat/partner-joined-email`): the Couples owner is told when the partner accepts the
  invite. `acceptMembershipInvite` returns a `partner_joined` notice for the owner, read without a
  lock (the owner can't be locked after the membership), none for an unverified or anonymized owner
  and none on a refused accept; `acceptInviteAction` sends it after commit with `deliverNotices`,
  and a failed email doesn't change the accepted result.
- Done (`feat/pending-freeze-count`): the admin menu shows the number of waiting freeze requests
  next to Memberships (`countPendingFreezes`, sharing `listPendingFreezes`' rule). It refreshes
  after admin actions and page loads, not on navigation alone; a member's new request shows on the
  admin's next action or page load.
