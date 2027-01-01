# RackLane — Product Spec

Gym management web app for a single gym (multi-gym is out of scope for v1).
Members get open gym access and/or class access depending on their plan.

The gym is in Lebanon: gym time zone `Asia/Beirut` (observes DST), currency USD.

## Roles
- **Member** — buys a plan, checks in, books classes, sees own history.
- **Trainer** — sees and manages own classes, marks attendance.
- **Admin** — manages plans, members, classes, trainers; sees analytics; scans check-ins.

## Plans
A plan defines what a membership grants.

| Field | Meaning |
|---|---|
| `type` | `BASE` (main membership) or `ADDON` (bought on top of, or without, a base plan) |
| `openAccess` | Can enter the gym freely |
| `classAccess` | `NONE`, `UNLIMITED`, or `CREDITS` |
| `credits` | Class credits granted (when `CREDITS`) |
| `billing` | `RECURRING` or `ONE_TIME` |
| `intervalMonths` | Billing period for recurring plans: 1, 3, 6, or 12 |
| `durationDays` | For one-time plans (e.g. Day Pass = 1, Class Pack = 60) |
| `durationMode` | For one-time plans: `CALENDAR_DAYS` or `ROLLING` (see Plan periods) |
| `trialKind` | `GYM` or `CLASS` for the free trial plans, empty otherwise |
| `priceCents` | Price per billing period in integer cents (USD) |
| `maxMembers` | People covered by one membership (1 = single, 2 = couple) |
| `maxFreezeDaysPerYear` | Freeze days allowed per 12 months (see Freezes); 0 means the plan can't be frozen. At most 60, and only recurring `BASE` plans may allow any |
| `active` | Whether new members can buy it (old plans stay valid for existing members) |

Example plans: Basic (open access), Premium (open + unlimited classes),
Day Pass (open access until closing), Class Pack (add-on, see below).

### Plan periods
All period math runs in the gym time zone and is DST-safe. The period start is the
exact start time. Recurring and `ROLLING` periods end at the closing time of their last
local day, or at the end of that day when the gym is closed then (see End-of-day period
ends under Membership usage limits).
- **Recurring:** the last day is `intervalMonths` calendar months after the start day
  (clamped to the last day of a shorter month).
- **One-time `ROLLING`:** the last day is `durationDays` days after the start day
  (Class Pack: 60 days, Class Trial: 7 days).
- **One-time `CALENDAR_DAYS`:** ends at the closing time of the start day (Day Pass,
  Gym Trial). Only `durationDays = 1` is allowed. The end is computed from the
  opening hours when the membership starts and stored; a later change to the opening
  hours doesn't move it. Such a plan can't start once today's closing time has
  passed, or on a day with no opening hours.

### Base plans and add-ons
- A person has at most one active `BASE` membership at a time, whether as its
  owner or as a couples partner.
- `ADDON` plans can be held alongside a base membership, or on their own.
- **Class Pack** (add-on): one-time purchase, 10 credits, valid 60 days from
  purchase, no open access. Members buy it to add classes to a plan without classes
  (e.g. Basic + Class Pack); non-members buy it to come for classes only.
- When booking, a person with `UNLIMITED` class access never uses credits;
  otherwise credits are taken from the active pack that expires soonest.

### Entry rules
- **Open access** (e.g. Basic, Premium, Day Pass, Gym Trial): check-in allowed
  any time during opening hours while the membership is usable.
- **Class-only** (Class Pack or Class Trial, no open-access base plan): check-in allowed only
  for a class they have booked, from 30 minutes before start until 15 minutes
  after start. The check-in marks the booking `ATTENDED` and auto-closes when
  the class ends. No free gym use outside it.

### Bundles and offers
- **Multi-month plans:** the same plan sold for 3, 6, or 12 months at a lower
  monthly price (e.g. Basic: 30/month, 81 per 3 months, 288 per year).
  Each is its own plan row with its own `intervalMonths` and `priceCents`.
- **Couples plan:** available as Couples Basic and Couples Premium, monthly
  only in v1. One membership with `maxMembers = 2`. The buyer pays and
  invites a second person by email; both get their own account, QR code, and
  check-in history, sharing one membership status.
  - The owner sends the invite from their membership page; an admin can see and
    revoke it. Invites are valid 7 days, single use, and stored hashed. A new invite
    revokes the previous pending one. Only the most recent invite can be resent.
    Sends and resends are rate limited.
  - The accepter's verified email must match the invite. Sending an invite never
    reveals whether the email already holds a base seat; that is only checked at
    acceptance and shown to the accepter.
  - The invite page shows the invited email; its sign-in and sign-up links carry only
    `next`, never the email.
  - The owner or an admin can remove the partner, and the partner can leave; either
    frees the seat. A new partner can join only after a cooldown (see Partner cooldown
    under Membership usage limits). Ending the membership ends all its seats and revokes
    its pending invite.
- **Promo codes:** time-limited discounts (e.g. 20% off the first month) handled
  with Stripe coupons and promotion codes, created by the admin.

### Free trials
Two free trials, price 0, no payment. The member starts them from their membership
page (verified email required; verified phone optional later to limit abuse).
- **Gym Trial** (`BASE`, open access, no classes): valid from when it starts until
  today's closing time (a `CALENDAR_DAYS` plan). Before starting, the app shows
  "valid today until closing (HH:MM)" and asks for confirmation, with "Not now".
  It can't start after closing, on a closed day, or while the person holds a base seat.
- **Class Trial** (`ADDON`, class-only, 1 credit): valid 7 days from activation.
  It grants entry only for the class booked with it (check-in, milestone 3).
- **Eligibility goes by access type.** Gym Trial: the person never held a seat on a
  paid membership with open access. Class Trial: the person never held a seat on a
  paid membership with class access (`UNLIMITED` or `CREDITS`). So a past Day Pass,
  or a paid open-access membership without classes (e.g. Basic), blocks the Gym Trial
  but not the Class Trial. Memberships that were superseded or switched still count;
  a membership cancelled because its activating payment was voided or fully refunded
  doesn't. A partial refund still counts.
- Each kind can be used once per account and once per email address (tracked by
  hash, so a new account with the same email can't repeat it).
- When a trial ends, the app shows the active plans with a "join at the front desk"
  message (with Stripe: online purchase, optionally with a first-month promo code).

### Seed plans (demo and tests)
Prices are placeholders in USD, editable by the admin; not final.

| Plan | Type | Open access | Classes | Billing | Price | Freeze days / 12 months |
|---|---|---|---|---|---|---|
| Basic | BASE | Yes | NONE | Recurring, 1 month | 30 | 0 |
| Basic 3 months | BASE | Yes | NONE | Recurring, 3 months | 81 | 30 |
| Basic Yearly | BASE | Yes | NONE | Recurring, 12 months | 288 | 60 |
| Premium | BASE | Yes | UNLIMITED | Recurring, 1 month | 50 | 0 |
| Premium 3 months | BASE | Yes | UNLIMITED | Recurring, 3 months | 135 | 30 |
| Premium Yearly | BASE | Yes | UNLIMITED | Recurring, 12 months | 480 | 60 |
| Couples Basic | BASE | Yes | NONE | Recurring, 1 month, 2 people | 50 | 0 |
| Couples Premium | BASE | Yes | UNLIMITED | Recurring, 1 month, 2 people | 85 | 0 |
| Day Pass | BASE | Yes | NONE | One-time, until today's closing | 10 | 0 |
| Gym Trial | BASE | Yes | NONE | One-time, until today's closing | 0 | 0 |
| Class Trial | ADDON | No | CREDITS (1) | One-time, 7 days | 0 | 0 |
| Class Pack | ADDON | No | CREDITS (10) | One-time, 60 days | 70 | 0 |

## Modules

### 1. Auth & users
- Email/password sign-up and login (Better Auth), email verification required
  before sign-in. Passwords 10–128 characters. Password reset by single-use link
  (1 hour) signs the user out everywhere. When an address has used up its reset emails,
  the form says that a link sent in the last hour still works if there is an account,
  whether or not there is one.
- Confirming an email doesn't sign anyone in. `/verify-email` then shows "Email verified"
  with a button to sign in (keeping the page they were headed to) and a link to reset the
  password if it doesn't work: someone else may have signed up with that address first.
- Signing up with an existing email returns the same response and emails the
  owner instead (no account-existence leak). Sign-up accepts only a name, an email, a
  password and where to go on to; anything else is refused the same way for every email.
- Sessions: database-backed, 7 days, refreshed daily, `HttpOnly`, `SameSite=Lax`,
  `Secure` over https. No cookie cache, so revocations and role changes apply
  on the next request.
- Role-based access, enforced on the server.
- Admin can change roles (`/admin/users`). At least one active admin always
  remains. Demoting someone revokes their sessions. Demoting to member is
  blocked while they have upcoming classes or active class templates.
- Admin can invite trainers by email (`/admin/trainers`): the link is valid
  7 days and single use. The invitee signs in or signs up with that email and
  accepts; an admin who accepts stays admin. Invites can be revoked or resent.
  Changing someone's role revokes their pending invite, so an unused one can't
  make them a trainer again after a demotion.
- `/admin/users` lists everyone who can sign in: search by name or email, filters by
  role with counts, and "Change role" for each person, which opens the form in a dialog.
- `/admin/trainers` lists the team above the invites: every
  user with the trainer role, however they got it (invite or Users page),
  anonymized accounts left out, sorted by name (case-insensitive), with name,
  email and the day they joined. One search covers both: the team by name or email, the invites
  by the email they went to. "Invite a trainer" opens the invite form in a dialog.
  Each invite says what became of it (link works until, accepted, ran out, withdrawn). Roles are still changed only on the Users page, which it links to.
  A role change there invalidates the trainers page, so its list is current on
  the next visit.
- The first admin is created with `npm run auth:create-admin`.
- Every role change and invite action is audit-logged.
- **Two-factor sign-in** (plan in `docs/plans/admin-2fa.md`). Required for admin access: an
  admin without it can sign in and use the member pages, but has no admin power anywhere, and
  opening an admin page leads to the setup (`/account/two-factor`).
  - An authenticator app (TOTP) with 10 single-use recovery codes, shown once after setup. No
    codes by email and no trusted devices: every sign-in asks for a code.
  - Only admins can set it up. Someone demoted later keeps the second step and can turn it off.
  - Setting it up ends the user's other sessions.
  - Turning it off, replacing the recovery codes and changing the authenticator app need the
    password and a current code or recovery code. Changing the app turns two-factor off until
    the new app is confirmed.
  - A password reset leaves it on.
  - `npm run auth:reset-2fa` gets a locked-out user back in: it removes their two-factor, ends
    all their sessions and cancels an open password-reset link.
  - Turning it on or off, a reset, a used recovery code and new codes are audit-logged.

### 2. Memberships & billing
- Member chooses a plan and pays via Stripe Checkout (test mode).
- Subscriptions renew automatically; one-time plans end as described under Plan periods.
- Membership status: `ACTIVE`, `PAST_DUE`, `FROZEN`, `CANCELLED`, `EXPIRED`.
- Failed payment → `PAST_DUE` with a grace period (3 days), then access denied.
- Member can cancel (effective at period end) and request a freeze (see Freezes).
- Stripe webhooks drive status changes; handlers verify signatures and are idempotent.
- **Memberships are non-refundable.** There is no refund feature or refund request
  flow for members. Stripe cancellations take effect at period end with no proration.
  Refunds or disputes made outside the app (Stripe dashboard, chargebacks) arrive via
  webhook and are only recorded, so revenue stays accurate; they do not change the
  membership automatically.

**Membership usability.** A membership grants access at time `t` only if it is
`ACTIVE` and `currentPeriodStart <= t < currentPeriodEnd`, or `PAST_DUE` and
`t < pastDueSince + 3 days`, and in both cases no `APPROVED` freeze covers `t`.
`FROZEN`, `CANCELLED`, and `EXPIRED` never grant access.
Booking also requires that a non-auto-renewing membership (including a credit pack)
is still valid when the class starts. Access never depends on a background job having run.

**Ended memberships.** A non-auto-renewing membership counts as ended once
`currentPeriodEnd <= now`, even before anything marks it; the app shows it as `EXPIRED`.
Manual and trial memberships never auto-renew.

**Overdue cleanup.** Purchase, manual membership creation and extension, invite
acceptance, and trial start first end the person's non-auto-renewing memberships whose
period is over (`EXPIRED`, or `CANCELLED` for a Stripe subscription cancelled at period
end, with `endedAt = currentPeriodEnd`) in the same transaction, then apply the
one-base-membership rule. Ending a membership ends its open seats, revokes its pending
invite, and settles its freezes. Auto-renewing Stripe subscriptions are only ended by
Stripe webhooks.

### Freezes
- Only the owner can request a freeze, and only on a recurring `BASE` membership
  (not a Day Pass, trial, or Class Pack) whose plan allows freezes
  (`maxFreezeDaysPerYear > 0`; see Freeze cap under Membership usage limits). Until the
  Stripe milestone adds pausing the subscription in Stripe, only manual memberships can
  be frozen.
- Freezes cover whole local days, start at least 2 days ahead (the day after tomorrow
  or later), last 1 to 30 days, and must start before the period end. One open freeze
  per membership. Each request has a reason category (see Freeze reason category).
  A member can send 10 requests a day, refused ones included; after that the form says to
  try again tomorrow.
- An admin approves or rejects the request before its start date. A request whose
  start passes undecided lapses (`CANCELLED`).
- Approval re-checks the plan and its freeze cap. It leaves the stored status `ACTIVE`
  and pushes the period end back by the freeze length; the membership isn't usable
  inside the freeze window and is shown as `FROZEN` there. Access never depends on a job
  flipping the status.
- The owner or an admin can cancel a freeze before it starts; cancelling an approved
  one undoes the shift. A freeze that has started can't be ended early.

### Membership usage limits
Limits on partner changes and freezes, and how periods end (milestone 2a.4; plan in
`docs/plans/membership-usage-limits.md`). The partner cooldown is a fixed constant;
the freeze cap is set per plan.
- **Partner cooldown.** After a Couples partner seat ends (the partner left, or the owner
  or an admin removed them), a new partner can join from the start of the local day
  `PARTNER_CHANGE_COOLDOWN_DAYS = 15` days after the day the last partner seat ended
  (a partner who left on 1 Dec can be replaced from 00:00 on 16 Dec). This is checked
  when an invite is sent or resent and again when one is accepted; the error names that
  date. While the cooldown runs, the owner's invite form is replaced by "You can invite a
  new partner from {date}." Admins can still remove a partner at any time. Only the
  membership waits, not the person who left: they can join any other membership right
  away.
- **Freeze cap.** Each plan sets `maxFreezeDaysPerYear`: 0 for the monthly plans (Basic,
  Premium, Couples Basic, Couples Premium), 30 for the 3-month plans, 60 for the yearly
  plans. Other plans (e.g. 6-month) have 0 until an admin sets a value. The freeze days
  of the membership's approved and completed freezes that fall within the 12 months
  ending on the new freeze's last day, plus the new freeze's days, may not exceed the
  plan's value. The window starts the day after the same date 12 months earlier (29 Feb
  clamps to 28 Feb), and only days inside it count. Cancelled, rejected, and lapsed
  requests don't count. The cap is checked when the freeze is requested and again when
  it is approved, so a lowered cap applies to pending requests; the error says how many
  days are left for those dates. Each freeze still lasts 1 to 30 days. The cap counts per
  membership, so a new membership (a switch, or a late payer's new one) starts afresh.
- **Freezes only on plans that allow them.** A plan with `maxFreezeDaysPerYear = 0` can't
  be frozen: requests and approvals are refused, and instead of the freeze form the
  member page says in one line that the plan doesn't include freezes. A monthly member
  who wants a break doesn't renew. Only recurring `BASE` plans may have a value above 0
  (database constraint).
- **Days left.** The page shows the freeze days left above the freeze form, counted for a freeze ending
  on the earliest allowed start day. That is a lower bound: a later freeze may have more
  days left, never fewer, and the server checks the exact dates. When it is 0 the form is
  hidden and the page says the plan's freeze days for the last 12 months are used up.
- **Freeze reason category.** A freeze request requires a category: Travel, Injury or
  illness, Work, or Other. There is no free text, so no health details are stored. The
  owner sees it on their own requests; admins see it in the freeze requests on Today and on
  the membership's freezes. A Couples partner never sees it. It is kept out of audit
  details, like notes and reasons.
- **Change plan hint.** A member who owns a current recurring `BASE` membership (not a Day
  Pass or Gym Trial) sees the other active recurring `BASE` plans with their prices (not
  their current plan, trials, Day Pass, or add-ons), with "To change plan, visit the front
  desk. Days left on your current plan aren't refunded." Partners don't see it. There is
  no in-app switch request; the switch itself is the admin's (see Replacing an open base).
- **End-of-day period ends.** Recurring and one-time `ROLLING` plans end at the closing
  time of their last local day instead of at the start's local time. The last day is
  the one Plan periods gives today (`intervalMonths` months or `durationDays` days after
  the start day). For example, a Class Trial started 26 Nov at 21:17 is valid until
  closing on 3 Dec, and a monthly plan recorded 26 Nov at 14:37 is valid until closing
  on 26 Dec. If the gym is closed on the last day, the period ends at the end of that
  local day. The period start stays the exact start time. Like `CALENDAR_DAYS` ends, the
  end is computed from the opening hours and stored; a later change to the opening hours
  doesn't move it. Day Pass and Gym Trial (`CALENDAR_DAYS`) are unchanged. Extensions
  and freezes keep moving whole days: an extension moves the last day by the plan's
  months, a freeze by its length, and the new end is the closing time of the new last
  day (end of day when closed). The closing time is read when the new end is computed
  and stored, like Day Pass, so later opening-hour changes don't move it; cancelling an
  approved freeze recomputes the end the same way, from the last day moved back. Void
  and full-refund rollbacks still return to the payment's stored period start. Stored
  ends from before this rule are not rewritten; it applies to ends computed from then on.
  A displayed end shows its last day (an end at local midnight reads as "end of day" on
  the day before).

### Manual payments
Admins can record payments made outside Stripe.
- Methods: `CASH`, `WHISH`, `OMT`, `BANK_TRANSFER`, `OTHER`, with an optional
  `reference` (transaction number), the recording admin, and a note. The same
  method + reference cannot be recorded twice. Notes and reasons (void, refund,
  freeze rejection) are capped at 500 characters and must not contain personal data:
  text with an email address or a URL is rejected.
- The amount always comes from the plan's price on the server.
- A first manual payment creates the membership (no Stripe). Manual memberships
  never auto-renew and end at period end unless a new payment extends them.
- Extension applies only to manual memberships on recurring plans, while the period
  is still running (`now < currentPeriodEnd`). The new period starts at the current
  period end, so coverage has no gaps. A plan that is no longer active can still be
  extended, at its current price.
- An extension is recorded only once. The extend form sends the period end the admin was
  shown, and the server compares it with the stored end under the row locks, before it
  writes anything. If the end has moved since (a second tab, another admin, a retry after a
  lost connection, an approved freeze), nothing is recorded and no email is sent: the admin
  is told the end date has changed, the page refreshes to show the new one, and what they
  typed stays. A missing or malformed value is refused too. The value is only compared; the
  new period is always worked out from the stored end. A second, intended extension from the
  refreshed form works.
- Manual extensions add months from the current end, not from the start date, so a
  month-end start clamps once and stays there (31 Jan -> 28 Feb -> 28 Mar). This is
  accepted; Stripe billing anchors come in milestone 2b.
- A lapsed membership is not extended: a late payer gets a new membership, and
  overdue cleanup closes the old one in the same transaction.
- One-time plans (Day Pass, Class Pack, trials) are never extended; buying one again
  always creates a new membership.
- **Replacing an open base.** When the member already holds an open base seat,
  recording a new base plan works as follows:
  - An open trial or Day Pass is superseded by a recurring base plan: it ends now,
    without confirmation.
  - A manual recurring membership the member owns can be switched to a different
    recurring base plan after the admin confirms. The old membership ends now; its remaining
    days are lost (no refund), and on a Couples plan the partner is removed. The form
    shows the usable days left (excluding a future approved freeze).
  - The same plan is rejected; use Extend instead.
  - Everything else is rejected: a one-time base plan (e.g. a Day Pass) on an open
    manual recurring membership, a Day Pass on an open trial or Day Pass, a Stripe
    base, or a member who is only the partner on someone else's membership (the
    owner's membership is never ended by the partner's purchase).
  - Scheduled switches at period end come with the Stripe milestone.
- Every manual payment is audit-logged.

### Manual payment corrections
- An admin can **void** a manual payment recorded by mistake (status `VOIDED`,
  reason required). Only a `SUCCEEDED` payment with nothing refunded can be voided.
  Payments are never deleted.
- In exceptional cases an admin can record a **manual refund** with a reason.
  This is an admin correction, not a member-facing refund flow. Each payment gets
  at most one refund, partial or full, of at most the payment amount.
- Only the latest valid manual payment of a membership can be voided or fully
  refunded. Voiding or a full refund rolls the membership's period end back to
  that payment's period start, or ends the membership (`CANCELLED`) if it was the
  activating payment. Open freezes that would start at or after the new end are
  cancelled; if the rolled-back period is already over, the membership ends in the
  same transaction. A partial refund changes amounts only.
- On a membership that has already ended, a correction changes only the payment.
- Stripe payments are never voided or refunded in the app.
- All corrections are audit-logged.

### Membership pages
Built for the manual-payment phase; Stripe checkout comes in milestone 2b.
- **Member** (`/account/membership`, phone first):
  - The current base membership is a membership card with the member's name and the status: the days
    left, "Day X of Y", a progress bar (with the same information as text) and the start and end
    dates. A Day Pass or Gym Trial shows "Today" and its closing time instead of a bar. Under the bar
    a line names an approved freeze that is coming. While the membership is frozen the card is blue,
    says how many days are added at the end, and shows the freeze's dates and the new last day. A
    base plan with class credits also shows the credits left.
  - Two stat tiles stand beside the card, below it on smaller screens: freeze days left (the owner of
    a plan with freezes) and the last payment (the member's own, so a partner never sees the owner's).
  - Add-ons (Class Pack, Class Trial) show a compact period card with their credits left.
  - A partner card and a freeze card hold what the member can do. On a Couples membership the owner
    manages the partner (invite, resend, withdraw the invite, remove) and the partner can leave.
    Everyone on a membership sees its freezes, including the reason of a rejected one. An open freeze
    (requested, or approved and not started) is a status panel: a requested one says it waits for
    approval, an approved one says where the end date moved. While one runs, the card says "On a
    break" and the day the membership starts again. The owner can withdraw or cancel one until it
    starts. "Request a freeze" opens the request form in
    place; it asks for the dates and a reason category, below the freeze days left. On a plan without
    freezes, or with no days left, a one-line explanation replaces it. Only the owner sees
    the reason category. During the partner cooldown the invite form is replaced by the date
    from which a partner can be invited. The page fills one button as its main action: the freeze
    request, else a free trial, else the partner invite. Neither card is shown when it would only
    hold a link to the payment history.
  - "Change plan" (owners of a current recurring base only): the other recurring base plans
    with their prices and the front desk message (see Change plan hint).
  - Free trials: a trial the member can start shows a card and a confirmation dialog (see
    Free trials; "Not now" cancels). If it can't start only because the gym is closed for
    the rest of today or the email isn't verified, the card says so; any other ineligible
    trial is hidden.
  - "Join at the front desk" lists the active plans (trials excluded) with their prices,
    while the member holds no current base membership. With no current membership at all,
    the page tells them to start a trial (if one is offered) or visit the front desk.
  - Payments (date, plan, amount and refunded amount, method, status, period covered) and
    past memberships (status, including "Left", end date, period), folded unless the member has no
    membership now. A partner who left or was
    removed sees "Left", the day they left and the days they were on it, whatever happens to
    the membership afterwards. Members never see
    who recorded a payment, its reference or note, or void and refund reasons.
- **Admin Today** (`/admin/today`, where the admin area starts): what the front desk has to do.
  A member search that shows the first eight people it finds in place of the lists, with a link to
  all of them on the members list; the pending freeze requests (soonest start first, with
  each request's reason category; approve, or reject with an optional reason the member sees),
  front-desk memberships of recurring gym plans that end within 7 days (soonest first, "Extend,
  $x"), members who joined in the last 14 days and never had a membership (newest first), and what
  was taken today (kept after refunds, by method; each method leads to its payments). Each list shows five
  and says how many there are, with a link to the rest. Each part loads on its own, so one that
  can't be loaded says so and the others work.
- **Admin Members** (`/admin/members`): search by name or email, with each member's base
  membership and what its end means today ("54 days left", "Back on 6 Jan 2027"). Filters with
  counts: all, active, frozen, past due, ended (had a base membership, none running), no
  membership. Every list in the admin area is searched while typing, by name or email; the
  matching letters are marked, a search keeps the filter and a filter keeps the search. A member's page has one main action:
  "Extend, $81" when their membership can be extended, else "Start a membership" when a payment
  can be recorded; "Change or add plan" stands beside Extend. Each opens a side panel with the
  payment form (the switch confirmation described under Replacing an open base appears only when
  recording would end another membership). Below are what runs now, with its days left and freeze
  days left, their payments (with recorder and reference), earlier memberships, their details and
  the trials they used.
- **Admin Memberships** (`/admin/memberships`): while freeze requests wait, one line that leads to
  them on Today; below it the memberships: running (the start, soonest end first), ending in
  7 days, past due, frozen, or ended (latest first), each with its count, narrowed by plan,
  source and a search for the owner or a partner who is on it now. "Past due" shows in both lists only when there is one, or while it is chosen. A
  membership's page shows how it stands, "Extend, $x" (the same side panel), seats, invites, payments
  with their full history and the void or refund each still accepts, freezes with their reason
  category (approve, reject, or cancel an approved one), credits for credit plans, and its whole
  history (newest first, 50 per page) in words, with the audit rows as stored one click away.
  The admin menu (sidebar, phone menu, and the bar at the bottom of a phone with the front
  desk's pages) shows the number of waiting freeze requests next to
  Today, by the same rule as the list there and without its limit: nothing at 0, "99+" above 99,
  read out as "Today, 3 freeze requests waiting". It updates after any admin action and
  on a page load, not while the admin only navigates (no polling).
- **Admin Payments** (`/admin/payments`): the payments of the last 7 days, today, this
  month, any days chosen, or all of them (whole local days, inclusive), narrowed by method,
  status and a search for the member, with a panel beside them that totals, per
  currency, what was kept after refunds and what went back, then each method's amount, number of
  payments and share (whole percents that add up to 100). The totals cover all payments matching
  the dates, status and search, not just the page, and never follow the method: choosing one in
  the panel narrows only the list. Totals exclude
  voided, pending, and failed payments. Disputed payments are counted for now; the Stripe
  milestone revisits that.
- **Confirmations.** These actions ask in a dialog: void (reason required), refund (amount
  and reason), reject a freeze (optional reason), cancel an approved freeze, remove a
  partner, revoke or withdraw an invite, leave a membership, cancel or withdraw a freeze
  (member), start a trial, and a switch. Approving a freeze asks nothing.
- **Access.** Each admin page here 404s for members and trainers and redirects signed-out
  visitors to sign-in. Its read models and actions check the ADMIN role again, and the
  services check the actor in their transaction.

### Notifications
Email only, plain text and HTML, in the gym's time zone. Each email has one link and nothing else
(no tokens, no query strings): `/account/membership` ("Open your membership"), except the receipt,
which links to its printable receipt `/receipts/{paymentId}` ("View and print receipt"). An email
goes only to a verified, non-anonymized user, and is sent after the change commits: a failed send never undoes or
fails the change. When an admin's action can't send its email, the result says so
("The email to the member could not be sent."), so the admin can tell the member at the desk;
member actions show nothing, and there is no resend. Access never depends on an email or on the
reminder job.

| Email | To | When |
|---|---|---|
| Freeze approved | the owner who asked | an admin approves; shows the dates and the new last day |
| Freeze rejected | the owner who asked | an admin rejects; shows the reason only if one was given, and the unchanged last day |
| Partner seat ended | the partner | the owner or an admin removes them, or an admin switches the owner to another plan (each with its own wording) |
| Partner left | the owner | the partner leaves; names the day a new partner can be invited, left out when the cooldown outlasts the period |
| Partner joined | the owner | the invited partner accepts a Couples invite; names the partner and the plan. None when the accept is refused |
| Receipt | the owner (the payer) | an admin records a manual payment or an extension; plan, amount, method, date, days covered, receipt number |
| Membership ending | the owner and the open partner, each with their own wording | see below |

- The receipt shows no reference, note or recorder, in line with "Members never see who recorded
  a payment".
- **Printable receipt.** `/receipts/[paymentId]` shows one payment's receipt to its payer and to
  admins, with the email's lines (receipt number, plan, amount, method, paid on, days covered) plus
  the gym's name (`GymSettings.name`) and the payer's name. A "Print" button opens the browser's
  print window, whose "Save as PDF" gives a PDF; there is no PDF file of our own. Printed, only the
  receipt shows (no header, menus, buttons or links), in black on white, on one A4 or Letter page.
  - Only payments that collected money have one: pending and failed payments don't. A voided,
    refunded, partly refunded or disputed payment says so at the top in words, with the date and
    the refunded amount, on paper too.
  - A malformed id, an unknown payment, a pending or failed one and someone else's payment all
    give the same not-found page. A Couples partner is not the payer and gets not found too.
  - Never the reference, the note, who recorded or corrected the payment, or why, for admins too.
  - Linked as "Receipt" from the member's payment history and from each payment on the admin
    membership page and the Payments page. The receipt email's button, "View and print receipt",
    leads there too, instead of "Open your membership": `{BETTER_AUTH_URL}/receipts/{paymentId}`,
    with no token or query string. The page still asks for sign-in as the payer or an admin, and a
    signed-out visitor comes back to the receipt after signing in.
  - The page reads the payment as stored now, the email as it was sent. An approved freeze that
    starts inside a payment's period moves that period's end (and the start of later payments), and
    cancelling the freeze moves it back, so after a freeze the page's "Covers" can differ from the
    email's. The page is the current record.
- **Ending reminder rule.** A running (active, not overdue) manual membership on a recurring base
  plan gets one reminder per seat when its period's last local day is today to 3 days ahead. Day 3
  is the usual send day; days 2 to 0 catch up after a missed run or a failed send. Trials, Day
  Pass, Class Pack and Stripe memberships get none (Stripe sends its own). The email names the
  date, never "in 3 days". An extension or an approved freeze moves the end, so the reminder
  follows the new end; a void or full refund that moves the end back sends a reminder only if none
  was sent for that end before. A pending freeze request doesn't hold it back.
- **The job.** A daily Vercel Cron run (05:00 UTC, which is the morning in Beirut) calls
  `/api/cron/membership-reminders`. Each reminder is recorded (`MembershipReminder`) before it is
  sent, so a run delivered twice or two overlapping runs send it once. A failed send is retried on
  the next two runs; a run that dies mid-send leaves a reminder that is not sent again. A run
  handles at most 100 reminders or about 4 minutes, and the rest wait for the next day.
- Not emailed yet: a partner's freeze (the owner's freeze also blocks the partner), the owner
  when an admin removes their partner, a partner whose seat ends because a payment was voided or
  refunded or the membership expired, a voided or refunded payment, and trial endings. Class
  and waitlist notifications come with Classes.

### 3. Check-in & occupancy
- Each member has a QR code in the app containing a short-lived signed token
  (rotates every 30 s) so screenshots can't be shared.
- Staff scan it on a check-in screen; server validates token + membership and
  logs a `CheckIn`, applying the entry rules above. Result shown clearly:
  allowed / denied + reason (e.g. "Class-only: no booked class right now").
- One open check-in per member at a time; check-out optional.
- Open check-ins auto-close after 4 hours.
- Live occupancy = open check-ins that have not passed their auto-close time;
  shown to members as a busy level (occupancy relative to the gym capacity set by the admin).

### 4. Classes
- Admin/trainer creates a class template (name, trainer, capacity, duration,
  weekly recurrence); sessions are generated for the coming weeks.
- A person can book a session if their base plan has `UNLIMITED` class access
  or they have credits left (from an active Class Pack or Class Trial).
  - With credits: 1 credit deducted on booking, refunded on valid cancellation.
- Free cancellation until 2 hours before start; later = late cancel (credit kept).
- Fair-use rules (apply to everyone, including unlimited plans):
  - Max 1 class booking per day.
  - Max 3 upcoming bookings at a time (waitlist entries count).
  - 3 no-shows within 30 days → booking blocked for 7 days.
- Full session → waitlist; when a spot frees up, the first waitlisted member is
  promoted automatically and notified.
- Waitlist and credits: joining a waitlist deducts 1 credit (reserved); it is
  refunded if the person is never promoted or cancels in time. Unlimited plans
  use no credits.
- Waitlist cutoff: auto-promotion stops 1 hour before start, and nobody can join
  a waitlist after that. A spot freed later stays open for direct booking until
  start. When the session starts, remaining waitlisted bookings are cancelled
  and their reserved credit is refunded.
- Booking statuses: `BOOKED`, `WAITLISTED`, `CANCELLED`, `LATE_CANCELLED`,
  `ATTENDED`, `NO_SHOW`.
- Checking in for a booked class marks it `ATTENDED` and counts as gym entry.
- After a session ends, unattended bookings become `NO_SHOW`.

### 5. Trainer view
- List of own upcoming sessions, attendee list, mark attendance.

### 6. Admin dashboard
- Active members, new sign-ups, churn, revenue (from payments).
- Attendance by hour and weekday (peak times).
- Class fill rate and no-show rate.
- Memberships expiring soon.

### 7. Landing page
The public page at `/`, for people who aren't members yet (plan in `docs/plans/landing-page.md`).
- **Sections:** an opening ("Own your lane. Get stronger.") with the opening hours and whether the
  gym is open now; "Pick your spot", four areas of the gym and its classes; "Build your plan", where a visitor
  chooses who it is for, gym floor or gym floor and classes, and how long, and sees the price, with
  the Day Pass under it, which links to how to join; what a membership does, in four steps with example
  cards marked "Example"; an ending with how to join; and a footer with the opening hours, a sample
  address and links to the sections.
- **Prices, savings and freeze days** come from the active plans, never from the page's text or
  code. The price per month is rounded up and the saving rounded down, and the total for the period
  is always shown. A choice with no plan is shown but can't be picked, so Couples plans are monthly
  only as long as no longer one exists.
- **Opening hours** come from the gym's settings, in its time zone, and "open now" stays current
  while the page is open.
- The page shows only public plan and gym data, no user data. Plans and hours are cached, so a
  change to them can take up to a day to show; the front desk charges the current price. If they
  can't be loaded, the page says to ask at the front desk.
- **Signed-in visitors** get one link to their account instead of "Create an account" and "Sign in".
- **It promises only what exists.** No phone check-in or class booking until those modules ship, no
  member quotes and no invented numbers. The people in the photos are never presented as members.
- It works without JavaScript, except that prices and hours are replaced by a line that says to turn
  it on or ask at the front desk. With reduced motion nothing moves; everyone else can pause the moving
  background with a button in the opening or the ending.

## Data model
Source of truth: `prisma/schema.prisma`. CHECK constraints and partial unique
indexes live as raw SQL in the migrations.

- `User`, `Session`, `Account`, `Verification` — Better Auth tables; `User` adds
  role, phone, Stripe customer id, booking block, `anonymizedAt` (GDPR) and
  `twoFactorEnabled`; `Session` adds `twoFactorVerified` (made by the code step).
- `TwoFactor` (user, encrypted secret and recovery codes, verified, failed count, locked
  until) — one per user.
- `TrainerInvite` (email, hashed token, inviter, status PENDING | ACCEPTED |
  REVOKED | EXPIRED, expiresAt, acceptance and revocation details); one pending
  invite per email.
- `GymSettings` (singleton: name, time zone, capacity) and `OpeningHours` (per weekday).
- `Plan` — as described under Plans (including `durationMode`, `trialKind` with one
  active plan per trial kind, and `maxFreezeDaysPerYear`, 0–60 and above 0 only on
  recurring `BASE` plans), plus `sortOrder`, Stripe product/price ids.
- `Membership` (owner, plan, source: STRIPE | MANUAL | TRIAL, status, period dates,
  cancelAtPeriodEnd, pastDueSince, endedAt, Stripe ids, createdBy for manual).
- `MembershipMember` (membership, user, role OWNER | PARTNER, plan type, joinedAt,
  endedAt) — who is covered; every membership has an OWNER seat, a couples partner
  gets a PARTNER seat with plan type `BASE`; one active base seat per person.
- `MembershipInvite` (membership, email, hashed token, status PENDING | ACCEPTED |
  REVOKED | EXPIRED, expiresAt, revokedAt and revoker; no revoker means the system
  revoked it when the membership ended).
- `MembershipFreeze` (start and end at local day starts, status REQUESTED | APPROVED |
  REJECTED | CANCELLED | COMPLETED, reason category TRAVEL | INJURY_OR_ILLNESS | WORK |
  OTHER, requester, admin decision with an optional rejection reason) — one open freeze
  per membership.
- `TrialRedemption` (user, membership, kind GYM | CLASS, hashed email/phone) — each
  kind once per user, per email hash, and per phone hash.
- `MembershipReminder` (membership, user, period end the reminder is for, status PENDING |
  SENT | FAILED, attempts 1–3, claimedAt, sentAt only when SENT) — one row per
  membership, user and period end; the unique key makes the ending reminders idempotent.
- `Payment` (membership, payer, method, status, amount and refunded amount,
  covered period, Stripe ids, manual reference/recorder/note, void and refund details).
- `StripeEvent` (processed webhook event ids, for idempotency).
- `CheckIn` (user, membership, booking for class entries, source QR | CLASS,
  enteredAt, autoCloseAt, exitedAt, close reason) — one open check-in per member.
- `ClassTemplate` (name, trainer, capacity, duration, weekdays, local start time, validity).
- `ClassSession` (template, trainer, startsAt/endsAt, capacity, status).
- `Booking` (session, user, status, cancel reason) — waitlist order by creation time.
- `CreditLedger` (membership, user, delta, reason, booking) — balance = sum of deltas;
  at most one debit and one refund per booking.
- `AuditLog` (actor, action, target, details without personal data, createdAt).

## Key business rules
- Access is checked on the server for every check-in and booking.
- A session can never exceed capacity, even with concurrent bookings
  (transaction + row lock on the session).
- Credit balance never goes negative; every change is a ledger entry.
- Membership usability is checked from stored dates and status at request time
  (see Memberships & billing), never only by background jobs.
- All times stored in UTC; gym time zone used for display and recurrence.
- Money stored as integer cents.

## Security
- Auth via Better Auth: hashed passwords, email verification, secure session
  cookies; password reset by single-use, expiring links.
- Of Better Auth's own HTTP endpoints only the ones our pages and emails use are reachable;
  the others answer 404, and a request body over 16 KB answers 413. There is no page to
  change a password while signed in yet, so that endpoint is closed too.
- Passwords on sign-up, reset and change are checked against Have I Been Pwned
  (k-anonymity: only a 5-character SHA-1 prefix leaves the server). A breached password
  is refused; if the service can't be reached the password is accepted and the outage
  is logged. The first admin's password gets the same check.
- Every response carries security headers: a Content Security Policy that allows nothing
  external, HSTS, frame denial, `nosniff`, a strict `Referrer-Policy` and a
  `Permissions-Policy`. Only the production deployment may be indexed; staging is
  `noindex` and behind Vercel Authentication.
- Admin access requires two-factor sign-in (see Auth & users). The authenticator secrets and
  recovery codes are stored encrypted.
- Vulnerability reports go through GitHub private vulnerability reporting (`SECURITY.md`).
  The threat model, the OWASP Top 10 mapped to the code, and the known gaps and who owns
  them are in `docs/security.md`.
- Every request checks role and ownership: users only access their own data,
  whatever ID is sent.
- Prices always come from the server's plan record, never from the client.
- Invite and reset tokens are single-use, expire, and are stored hashed.
- Sensitive actions (role changes, freezes, manual membership edits and switches,
  manual payments, voids, manual refunds, trial starts, couples invites and seat
  changes) are written to an audit log in the same transaction as the change.
- Account deletion (GDPR): personal data is removed or anonymized; payment and
  attendance records are kept anonymized for the gym's accounting.
- The reminder cron route answers `401` before any work unless the request carries
  `Authorization: Bearer <CRON_SECRET>` (compared in constant time; the secret is required in
  production on Vercel). Notification emails and logs never hold an address, and the logs
  only name the kind of email.
- Secrets only in environment variables; never logged. Card data is handled
  by Stripe Checkout and never reaches the server.

## Non-functional requirements
- Deployed on Vercel + Neon, with a seeded demo account per role.
- Tests for booking/capacity (including concurrency), waitlist promotion,
  credits, access rules, and webhook handling.
- CI on GitHub Actions on every PR to `main`: type check, lint, build, migrations applied to an
  empty database, the schema drift check, the seed, and the tests (with Postgres and Redis).
- Input validated with Zod; rate limiting on auth and check-in endpoints.
  Auth limits (sliding window, Redis with an in-memory fallback): sign-in
  5 / 15 min per IP + email and 20 / 15 min per IP; sign-up 5 / hour per IP;
  reset request 3 / hour per email and 10 / hour per IP; reset 10 / 15 min per IP;
  sign-up emails 3 / hour per address; trial start 3 / day per user and 10 / day
  per IP; couples invites (sends and resends together) 10 / day per user; freeze requests
  10 / day per user; two-factor per IP and 15 min: app code 20, recovery code 20, starting
  the setup 10; change password 10 / 15 min per IP; two-factor changes that ask for the
  password (setup, turn off, new codes, change app) 5 / 15 min per user. A sign-in challenge lasts 10 minutes and takes
  5 tries; 10 wrong codes in a row lock the code step for 15 minutes.
  Limited requests get 429 with `Retry-After`. Rate-limit keys hold only
  HMAC-hashed identifiers.
- Responsive UI (members use phones; check-in screen used on a tablet).
- Accessible UI: WCAG 2.2 AA (keyboard, screen readers, reflow at 320 px, forced colours,
  reduced motion, 44 px touch targets).

## Milestones
The order below goes live before online payments: payments are recorded at the desk
until Stripe arrives (2b).

1. **Foundation:** auth, roles, database schema, plans. Done. (The deployment
   pipeline moved to Going live.)
2. **2a — Memberships and manual payments.** Done (PRs #4-#8). Plan in
   `docs/plans/memberships.md`, in this order:
   1. Backend PR: schema, membership services (manual payments, corrections,
      freezes, free trials, couples invites), tests. Done (PR #4).
   2. **UI foundation:** design tokens, shared components, layout (plan in
      `docs/plans/ui-foundation.md`). Done.
   3. Pages PR: member membership page, admin members, memberships, and
      payments pages (plan in `docs/plans/memberships-ui.md`). Done.
   4. **Membership usage limits** (plan in `docs/plans/membership-usage-limits.md`):
      partner cooldown, per-plan freeze cap (freezes only on plans that allow them), a
      freeze reason category, a change plan hint, and end-of-day period ends (see
      Membership usage limits). Done.

### Going live (before online payments) — current milestone
In this order:
1. **CI** on GitHub Actions: type check, lint, tests with Postgres and Redis, build,
   and the migration drift check. Moved up from the old milestone 5. Done (plan in
   `docs/plans/ci.md`); requiring the `CI passed` check in branch protection is the owner's
   setting in GitHub.
2. **App name** in one `APP_NAME` constant, also used as the email sender name (the
   address comes from `EMAIL_FROM_ADDRESS`). Done.
3. **Name and domain:** name chosen (RackLane) and `APP_NAME` renamed. Buying the domain is
   deferred (budget): racklane.com is taken, so it will be racklane.app or getracklane.com,
   bought when staging must email other people, at the latest before the production
   deployment.
4. **Deployment trade-offs:** take the invited email out of invite URLs, read the client
   IP from Vercel instead of the first `x-forwarded-for` value, and recheck `npm audit`.
   Done (plan in `docs/plans/deploy-tradeoffs.md`). Audit on 2026-12-01: 4 advisories, none in
   the production runtime; `cross-spawn` is fixed by lockfile in `chore/audit-fix`, `effect`
   waits for a Prisma release.
5. **Staging deploy** on `*.vercel.app` (Vercel + Neon + Upstash + an
   email provider). The email provider stays in test mode (sends only to the account owner)
   until the domain is bought. Moving staging to `staging.<domain>` later is configuration
   only (Vercel domain, DNS, app URL env vars, email domain verification). Plan in
   `docs/plans/staging-deploy.md`, runbook in `docs/deploy.md`: Vercel Hobby (`fra1`), Neon
   Postgres 17 and Upstash in Frankfurt, Resend over SMTP; no PR previews; migrations in the
   Vercel production build after `next build`; security headers and a CSP; staging behind
   Vercel Authentication and `noindex`. Code done; provisioning and the smoke test follow.
6. **Responsive and accessibility pass**, tested on real phones against staging. Moved up
   from the old milestone 6. Done (plan in `docs/plans/responsive-a11y.md`); the staging checks
   passed on 2026-12-21 and the rest moved to step 9.
7. **Notifications (email v1):** freeze approved or rejected; partner removed or left (tell
   the removed partner, and tell the owner when a partner leaves), and partner joined (tell
   the owner when the invite is accepted); membership ends in 3
   days; payment recorded (receipt). Reminders run as a scheduled job (Vercel Cron);
   access never depends on it. In-app notifications and class reminders come later with
   Classes. Stripe sends its own payment emails. Code done (plan in
   `docs/plans/email-notifications.md`; behaviour under Notifications in module 2);
   staging checks follow the merge (`docs/deploy.md` section 7, and `CRON_SECRET` must be set in
   Vercel before it).
8. **Security before production** (baseline in `docs/plans/security-baseline.md`, gaps in
   `docs/security.md`). Done (2026-12-27): admin two-factor authentication (plan in
   `docs/plans/admin-2fa.md`), set up on staging on 2026-12-26 (`docs/deploy.md` section 12); a
   manual access check (IDOR) of the actions, read models, pages and routes (2026-12-26); and a
   security review of the whole app, with its findings fixed in PRs #40, #41, #42 and #43.
9. **Logo and landing page.** Done (logo in PR #45; landing page plan in
   `docs/plans/landing-page.md`, behaviour in module 7). Then the **production deployment** on
   the real domain. Before the launch, run the accessibility checks deferred from step 6: NVDA
   and TalkBack runs, Windows High Contrast by hand, invite accept with JavaScript off,
   submitting an invalid reset link, and the Android keyboard and dialog height.

### Remaining milestones
In this order:
1. **2b — Stripe:** Checkout, subscriptions (incl. multi-month plans and promo
   codes), webhooks, Stripe-driven membership status, Stripe purchase of
   couples plans, Stripe membership freezes (pause in Stripe).
2. **3 — Check-in:** QR tokens, scan screen, occupancy.
3. **4 — Classes:** templates, sessions, booking, waitlist, credits, tests.
4. **5 — Trainer view, admin dashboard, README, demo data.**

## Out of scope for v1
Multiple gyms, mobile native app, personal training slots, workout logs,
in-app chat, door hardware integration.
