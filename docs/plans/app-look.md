# Plan: The landing page's look on every page

Design approved by the owner on 2026-12-30. Pictures of every screen: `design-kit/app-look/screens/` (ignored by Git).
They show the result, not the code: we build it with our own components and tokens. No new dependency. No migration expected.

## Context

`/` is dark, with glowing orange lanes. Every other page is still light grey with white cards. All pages become dark.
The admin area stays calm: same colours, type and cards, but no photos, no lanes and nothing that moves.

## Pull requests, in this order

| PR | Branch | What |
|---|---|---|
| 1 | `feat/dark-look` | Dark values in the tokens, primitives, status labels, title size. Every page changes at once; no layout changes. |
| 2 | `feat/auth-look` | Sign-in, sign-up, forgot and reset password, two-factor step, verify email and invite pages: card beside the athlete, still lanes. |
| 3 | `fix/dollar-sign` | `$81.00` instead of `US$81.00`. |
| 4 | `feat/membership-look` | My membership as the landing page's membership card, blue while frozen; account and receipt pages. |
| 5 | `feat/admin-lists` | Admin menu groups, bottom bar on phones, wider area, filter chips with counts on the lists. |
| 6 | `feat/admin-details` | Member and membership pages with one main action, Extend in a side panel, payment totals per method. |
| 7 | `feat/admin-today` | New start page: freeze requests, ending in 7 days, new without a membership, taken today. |

The colours go first, not the sign-in pages: they share their inputs, buttons and cards with every other page, so
restyling them alone would mean a second, temporary set of components.
The branches are stacked: each starts from the end of the one before. The owner reviews and opens the pull requests one by one.

## Decisions for all PRs

1. **One look.** The dark values go into `:root`. The light values and the `.dark` block are removed. No theme switch.
   `@custom-variant dark` stays: without it Tailwind's `dark:` would follow the visitor's system setting.
2. **Always dark whatever the system says:** `color-scheme: dark` on `html`, so native selects, scrollbars, date fields and
   autofill are dark too.
3. **What stays black on white:** the printed receipt, the two-factor QR code, the paper receipt in the landing page's story, all emails.
4. **WCAG 2.2 AA** stays the target. Every new pair goes into `theme-contrast.test.ts`.
5. **Colour has a job.** Orange: the main action, links, the current page, what waits for you. Bright status colours: look at this.
   Grey status: it is fine, or it is over.

## PR 1: dark look

### Tokens

| Token | Value | Token | Value |
|---|---|---|---|
| `background`, `secondary`, `muted` | `#111113` | `foreground` and the `*-foreground` of the surfaces | `#ffffff` |
| `card` | `#1b1b1f` | `popover` | `#1f1f24` |
| `muted-foreground` | `#c4c4cb` | `accent` | `#2a2a30` |
| `primary` | `#ff6b2c` | `primary-foreground` | `#0b0b0c` |
| `primary-hover`, `link` | `#ff8a57` | `link-hover` | `#ffb38f` |
| `border` | `#34343b` | `border-strong`, `input` | `#84848e` |
| `ring` | `#ff6b2c` | `header`, `header-foreground` | `#161618`, `#ffffff` |
| `header-muted` | `#c4c4cb` | `header-active`, `header-border` | `#ff6b2c`, `#26272b` |
| `destructive` | `#f87171` | `destructive-foreground`, `-subtle` | `#0b0b0c`, `#450a0a` |
| `success`, `-subtle` | `#86efac`, `#052e16` | `warning`, `-subtle` | `#fde047`, `#422006` |
| `info`, `-subtle` | `#93c5fd`, `#172554` | `landing-*` | unchanged |

Tried in a copy of the app: every pair in today's contrast test passes with these values (status labels not included, they are new).

### Status labels

28 px high, corner radius 9 px, 14 px semibold, a 16 px sign in front, always with the word. The sign is decorative (`aria-hidden`).

| Look | Background | Text | Sign | Used for |
|---|---|---|---|---|
| Good | `#2c2c33` | `#ffffff` | green disc `#3ddc84`, dark check | Active, Completed, Paid, Accepted |
| Ice | `#8fe3ff` | `#06283d` | two pause bars | Frozen, Approved (freeze) |
| Problem | `#e3271b` | `#ffffff` | white disc, red `!` | Past due, Failed, Disputed |
| Waiting | `#ffffff` | `#111113` | clock | Pending (freeze, payment, invite) |
| Over | `#2c2c33` | `#d6d6dc` | grey disc `#a9a9b3`, dark cross | Expired, Rejected |
| Stopped | `#2c2c33` | `#d6d6dc` | grey disc `#a9a9b3`, dark minus | Cancelled, Voided, Withdrawn |
| Money back | `#2c2c33` | `#d6d6dc` | back arrow `#c4c4cb` | Refunded, Partly refunded |

Lowest text contrast: 4.59:1 (white on the red). Signs on the grey: 5.95:1 or more.
In forced colours the label keeps its visible edge and the sign takes the text colour.

### Titles

`PageHeader`: 44 px from `sm` (48 px today), 36 px on phones as today. Section titles stay at 24 px.
The larger title of My membership comes with PR 4.

### Traps

- The paper receipt in `(landing)/example-cards.tsx` uses `bg-card` and `muted-foreground`. It must stay a white paper, so it needs
  its own `landing-*` tokens. `/` must look exactly as before, apart from the orange of focus and hover states.
- `dark:` classes in the primitives never apply today, and won't after this PR either. Take over the values we want, then delete the classes.
- Hover: `accent` is now lighter than the surface, not darker. Check `link` text on it.
- Comments and rules that give light contrast numbers (`nav.ts`, `globals.css`, `CLAUDE.md`, `responsive-a11y.md`).
- Printing any page other than the receipt: text must be readable on paper.

## PR 2: sign-in pages

Pictures: `Main`, `SignInPhone`. Photo: `assets/athlete.webp` (athlete and still lanes in one picture; Pexels 10350339,
cottonbro studio, free licence: record it in a `SOURCES.md` beside it, like the landing page's).

1. **Where:** every page in `(auth)` and both invite pages. Not `/account/two-factor`, which stays a plain centred card.
2. **Layout:** from `md` the card is on the left (about 440 px), the picture fills the right 64 % of the first screen and fades out
   towards the card. Below `md` the picture is the top 380 px and the card starts at about 236 px, over its lower part.
   A card taller than the window (sign-up, two-factor step) scrolls; the picture stays at the top. In windows below
   500 px high (sideways phone, open keyboard) there is no picture and the card starts under the header.
3. **The picture is decoration:** empty `alt`, `next/image` with a static import, right `sizes`, loaded early. Nothing moves, so no pause button.
4. **Header:** transparent over the picture on these pages, scrolling away with the page. Use the `HeaderLook` marker as `/` does; no other
   page's header markup changes. Header text over the picture reaches 4.5:1. If that can't be done cleanly, keep the solid header and report it.
5. **Behaviour stays:** `ResetWhenHidden`, `GuestOnly`, `focusTitle`, live regions, `method="post"`, all error texts. Only this copy is new:
   "Pick up where you left off." under "Sign in".

## PR 3: dollar sign

1. `formatMoney` shows the narrow symbol: `$`, not `US$`. Whole amounts have no `.00` on pages: `$81`, `$27.50`.
2. Receipts (page and email) keep the cents: `$81.00`. One function per format, both in `money.ts`, both tested, also for a
   currency without cents. `formatDollars` stays as it is for the landing page.

## PR 4: my membership, account, receipt

Pictures: `Membership`, `MembershipPhone`, `MembershipFrozen`, `MembershipFrozenPhone`. Asset: `assets/lanes.webp`.

1. **Period card** becomes the membership card: warm dark gradient, still lanes at the right (decoration), mark and member name, status label, big days
   left, a bar made of slanted ticks, then the dates. The lanes never reduce text below 4.5:1, on phones too.
2. **The bar stays one ARIA progressbar** with today's label and value text; the ticks are drawn with CSS, not with 40 elements.
3. **Frozen now** (the display status is Frozen, not only an approved freeze in the future): the card is blue, a "Paused" line says how many days are added,
   the last ticks are ice blue, and "On a break" below says when it starts again.
4. **Numbers come only from the read model and `periodProgress`.** The pictures use sample numbers. If a picture needs a value we
   don't have, add it to the rules with a test, or leave it out and report it. Never work a date out in a component.
5. The page title is larger here only: 72 px from `lg`, 44 px on phones, smaller for long plan names. A new size option of `PageHeader`.
6. **Everything the page does today stays:** passes, add-ons, trials, change plan, partner and invites, an open freeze request, credits, past
   memberships, and one filled button chosen by `primaryMemberAction`.
7. `/account` and `/receipts/[id]` get the same cards and spacing. The printed receipt stays exactly as it is.

## PR 5: admin menu and lists

Pictures: `Members`, `MembersPhone`, `Memberships`, `Payments` (menu only), `Users`, `Trainers`.

1. **Width:** the admin area uses the window up to 1366 px, menu about 230 px wide.
2. **Menu groups:** Front desk (Members, Memberships, Payments; Today joins in PR 7) and Team (Users, Trainers). Each group is a labelled
   list. The current page has the orange fill. The waiting-freezes badge stays on Memberships until PR 7.
3. **Phones:** a bottom bar with the Front desk links, rendered by `AdminArea`, so only admins get it. It respects the safe area, never covers
   focused controls or the last row (padding and scroll padding), and hides in windows below 500 px high. The phone menu keeps
   every admin link.
4. **Filters are links** (`?status=`), so they work without JavaScript and with Back. They carry a count and `aria-current`. Search keeps the filter,
   a filter keeps the search, and both start at page 1. Unknown values are ignored, as today. A chip whose count is 0 stays, except Past due: hidden at 0 unless chosen.
5. **Members:** All, Active, Frozen, Past due, Ended, No membership. A member's status is the display status of their open base seat. Without a running one:
   Ended if they ever had a base membership (the latest one is shown), else No membership. The filters together add up to All. Cancelled and Expired both count as Ended.
6. **Memberships:** Running (start), Ending in 7 days, Past due, Frozen, Ended; plan and source filters stay. Running and Ending are sorted by soonest end,
   Ended by latest end. The freeze requests stay on this page as today until PR 7.
7. **Counts** use the same `where` builders as the lists, so a chip and its list never disagree; tested with one membership of every kind. No `N+1` queries.
8. **Users:** Everyone, Admins, Trainers, Members. "Change role" is a quiet button that opens a dialog with today's role form and all its checks. The
   last-admin and own-role rules don't change. **Trainers:** team and invites as pictured; "Invite a trainer" opens the form.
9. Lists stay `DataTable`. New columns or chips become shared components, not page styling. New read queries call `requireRole("ADMIN")` first.

## PR 6: admin details and payments

Pictures: `Member`, `MemberExtend`, `MemberPhone`, `MembershipDetail`, `Payments`.

1. **One main action:** "Extend, $81" when the membership can be extended, else "Start a membership" when a payment can be recorded. "Change plan" is
   the outline button beside it. Each opens a side panel (our `Sheet`) with today's form in it.
2. **The forms keep every rule:** `shownEnd` and `PERIOD_CHANGED`, `recordPaymentNotice`, `confirmSwitch`, field errors, notices about emails. The
   services and actions don't change. The panel stays open on an error and closes on success; then focus goes to the result message on the page.
   Payment methods are native radio buttons that look like the picture.
3. Without JavaScript these forms can't be opened. Accepted for the admin area; write it down with the freeze form's gap.
4. **Membership page:** seats, payments, freezes on the left, history on the right (below on phones). Void and Refund keep their dialogs. Use a small
   menu button as pictured only if focus goes back correctly after the dialog; otherwise keep two quiet buttons.
5. **Payments:** quick ranges Last 7 days (start), Today, This month, All, and Choose dates (`from`, `to` as today). Ranges are worked out in the gym's time
   zone through `time.ts`. Totals: kept after refunds, then per method, per currency; voided, pending and failed payments never count. The
   methods add up to the total; tested, also around midnight.

## PR 7: Today

Pictures: `Today`, `TodayPhone`. New page `/admin/today`; `ADMIN_HOME`, the header's Admin link and the start after two-factor setup go there.

1. **Find a member:** a search form that opens the members list with `?q=`. (Since `tighter-pages.md` PR 1 the results show on Today.)
2. **Freeze requests:** soonest start first, Approve and Reject with today's actions and dialogs. The badge moves from Memberships to Today. The Memberships
   page shows one line with a link instead of the list.
3. **Ending in the next 7 days:** running front-desk memberships of recurring base plans, soonest first, each with "Extend, $x" (the panel from PR 6).
4. **New, without a membership:** members who joined in the last 14 days and never had a membership; "Start a membership" opens their page.
5. **Taken today:** the totals from PR 6 for today, and the latest payments. (Since `tighter-pages.md` PR 3 the payments panel, without the latest payments.)
6. Each list shows at most 5 and links to the full list with the total. Each part has its own `<Suspense>` and a short empty text ("No freeze requests").
   One failed part never breaks the page. All read models check the admin first and are tested for the wrong roles.

## Decided while building

Built in one run without questions; where this plan was silent or wrong, the safest choice that keeps today's behaviour was taken.

### PR 1

- **Status tokens are named after the look, not the status** (`status-good`, `-ice`, `-problem`, `-waiting`, `-over`, `-refunded`), because
  one look serves several statuses. `StatusSign` draws the sign. A partner who left has the "Stopped" look.
- **The landing page keeps its own labels** (`landing-label-*`, `Badge` variants `landing-active` and `landing-frozen`): its cards used
  `StatusBadge`, which now looks different. The paper receipt has `landing-paper-*`, the grey opening-hours dot `landing-closed`.
  What changes on `/`: focus and hover orange, the page's edges and scrollbar (now dark), and the signed-in header's grey, which the header shares.
- **Paper:** `@media print` gives the pages' tokens their black-on-white values again, for every page. Browsers leave backgrounds out, and
  not all of them darken white text. The receipt's own print block also restores the title size and the small label without a sign, so the
  printed receipt is unchanged, pixel for pixel.
- **`border-strong` is now a real edge** (3:1 or more), so the outline button is transparent instead of filled like a card.
- **Payment history:** the wider labels cut off the "Receipt" links between 700 and 800 px. The method moved under the plan's name, as the
  table pattern says; no column was lost.
- `link` on `accent` is 6.13:1, so the old rule against it is gone; the pair is tested.

### PR 2

- **The page marks the photo, not the header:** `AthletePage` puts `data-athlete` on its `<main>`, and `globals.css` makes the header
  transparent while a visible one is on the page. The `HeaderLook` marker needs the path, which isn't known yet when an invite page's
  header is sent, so the bar would have changed colour after the first paint. No header markup changes on any page.
- **The header keeps its height and width** (56 px, as on every other page), so nothing jumps between the sign-in pages and the rest. The card starts under the wordmark.
- What has text and no fill in the header (Sign in, the menu group, the account pill, the menu button) gets the bar's colour over the photo: the
  lanes reach 1.4:1 with white text.
- **The photo fades out at the bottom on desktop too,** since a tall card makes the page longer than the photo. It is left out in forced colours and on paper.
- `CenteredCard`'s footer is inside the card everywhere, as pictured. The title is 56 px when it is short ("Sign in"), else 40 px, so it stays on one line on desktop.
- "Forgot password?" stands beside the label but follows the field in the page, so Tab still goes from the email to the password.

### PR 3

- The sentence about a refund on the receipt page ("$12.50 of $30.00 was refunded") counts as the receipt and keeps the cents too.
- Amounts in form errors, dialogs and results ("Enter at most $30") follow the pages. The amount fields themselves still hold `30.00`.

### PR 4

(Since `tighter-pages.md` PR 5 the page is tighter: one side panel in place of the two cards and the tiles, no added days on the bar, and lanes that end higher. Since PR 6 there the lanes move, with a button that stops them. That plan has the details.)

- **"Manage" is two cards now:** the freeze card ("Need a break?", "On a break" while frozen, else "Freezes") and the partner card
  ("Partner", or "Shared membership" for a partner). One card titled "Need a break?" couldn't also hold the partner. Each action keeps its
  place, text and dialog.
- **Frozen follows `freezeNote`** from `periodProgress`, which now has the days added, the freeze's dates and the day the membership starts
  again. Only one freeze can be open at a time, so no other freeze can start on that day. The running freeze has no panel any more: the card and
  "On a break" say the same, also that it can't be cancelled.
- "Day X of Y" stays while frozen, below the "Paused" line. The dates keep their year.
- **Whole ticks:** the first day fills one, and only the last day fills all 40.
- **The card shows the viewer's own name,** a partner's too, not the owner's. The status label moved from the page title into the card.
- **Lanes on phones are at 55 %.** At the pictures' strength "days left" fell to 3.1:1. Now the lowest text is 6.7:1, measured on the lightest
  pixel under each line at eight widths from 320 to 1366 px. In forced colours and on paper the card has no lanes and no fill.
- **The page keeps its width** (1024 px, as the header); the pictures have 1152 px.
- The freeze and payment tiles are side by side on phones as pictured, stacked only below 352 px, where a long amount wouldn't fit.
- The "large" card (sign-in, account, receipt, freeze and partner cards) has rounder corners. The printed receipt is unchanged.

### PR 5

- **A partner who left** counts as Ended even while the membership goes on, and shows "Left" with the day they left.
- **Counts follow the search** (or the plan and source), so a chip always says how many rows it shows. The page descriptions carry no total: "All" has it.
- **The members list still shows everyone,** trainers and admins too, as today.
- **"Karim Nassar's partner" stands under the plan,** not under the end date, where it would replace the days left. Dates keep their year.
- **The search keeps a "Search" button** inside the field: the plan and source selects need "Apply" for the same reason, without JavaScript nothing else sends them.
  (Since `tighter-pages.md` PR 1 the search has no button: it searches while typing, and Enter sends the form.)
- **Memberships rows keep the email, the source and the seats** as second lines, since the old list had them and names repeat.
- **Trainers show "Joined",** the day the account was made: when someone became a trainer isn't stored on the user. The buttons keep today's
  words, "Resend" and "Withdraw", which the results and emails use, and each invite still says who sent it and when.
- **The arrow at the end of a row is for the mouse only;** the name is the link for the keyboard and screen readers, and covers the row on phones.
- **The phone menu stays one flat list:** the front desk's links are in the bottom bar, so groups would repeat them.
- **"Change role" and "Invite a trainer" need JavaScript now,** like the freeze form. Both forms worked without it before. Accepted for the admin area.
- **After a saved role** the dialog closes and focus goes to the message above the list, because a role filter can remove the row. A refused change
  ("At least one admin must remain") stays in the dialog. While a change is being saved the dialog can't be closed.
- The header keeps its height (56 px; 72 px in the pictures) and only its width follows the admin area.

### PR 6

- **The outline button says "Change or add plan",** not "Change plan": the same form also sells class packs and passes, which end nothing.
- **Void and Refund stay two quiet buttons.** A menu that opens a dialog would have to hand the focus from the menu to the dialog and back to a
  button that may be gone.
- **An error in a panel is told to the page as well.** The refresh after an error can take the button and its panel away; then the message is on the
  page and focus goes there. While a payment is being recorded the panel can't be closed.
- **No payment method is chosen at first,** though the picture shows Cash: a wrong default would be recorded without anyone noticing. The button says what
  it records once one is chosen ("Record $81 in cash").
- **"Sami gets a receipt by email" shows only when our emails reach the person** (confirmed address, account not deleted).
- **The history says what happened in words;** "As stored" opens the same rows with their stored action and details, so nothing the old table had is lost.
  An action without words shows as it is stored.
- **What runs comes first on a member's page,** the gym membership before class packs. A former partner sees "Left" there as in the list.
- **Payments keep the reference and who recorded them** as muted lines, and voided payments keep their receipt, as today.
- **Payments start with the last 7 days,** not with everything. Pending and failed payments have no paid date, so they show only under All. An address
  with `from` or `to` alone still works; typed dates win over a named range. Method and status stay selects with "Apply", which works without JavaScript.
  (Since `tighter-pages.md` PR 3 the method is chosen in the panel, and the status select has no "Apply".)
- **The range stands in the totals' last line** ("24 to 30 Dec 2026: 6 payments, …"), not under the page title, which is sent before the dates are known.
  (Since `tighter-pages.md` PR 3 it is the panel's title, "25 to 31 December".)
- **Without JavaScript** neither payment form can be opened now; both worked without it before. Accepted for the admin area (point 3).
- A confirmation opened from a panel dims the panel too (`forceRender` on its backdrop).

### PR 7

- **"See all freeze requests" stays on Today** (`?freezes=all`): the queue left the Memberships page, and no other page lists the requests.
- **A request keeps its plan, the membership's end and the day it was asked** as muted lines, since the old queue had them. The dates keep their year,
  and "Friday 1 January" is written out, as everywhere.
- **"Ending" leaves out passes, trials, class packs and online memberships,** which can't be extended, so its number can be lower than "Ending in 7 days"
  on the Memberships page. The link says where it leads instead of repeating a number.
- **"New" is 14 local days, today included,** and only people with the member role. Any membership, a trial or a partner's seat takes them off the list.
- **"Taken today" is one card, not five rows and a table:** the latest five payments, then "See all payments". It counts
  what was paid today, less what of that was refunded; a refund today of an older payment lowers that older day, as on the payments page.
  (Since `tighter-pages.md` PR 3 it is a section with the payments panel, whose boxes and "See all" lead to today's payments.)
- **The search says "Member's name or email"** and keeps its button; the longer text of the picture is the field's name, and was cut off on phones.
  (Since `tighter-pages.md` PR 1 every search says "Name or email" and has no button.)
- **A part that can't be loaded says so** and logs only the error's name (`loadOrNull`, which the menu's count uses too).
- **On the Memberships page the line shows only while requests wait.** If the count can't be loaded it stays away; the menu works the same way.
- **Page titles no longer shrink beside their buttons:** at 768 px a member's name from PR 6 stood one letter per line. The buttons go below when both don't fit.

## After all PRs

The accessibility checks deferred in `docs/spec.md` (Going live, step 9), once, on the final look. Then production.
