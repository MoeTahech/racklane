# Plan: Tighter account and admin pages

Design approved by the owner on 2026-12-31. The design is one clickable page, `design-kit/tighter/index.html` (open it in a browser), with
pictures of every screen in `design-kit/tighter/screens/` (both ignored by Git). They show the result, not the code: build it with our own components and
tokens, and never copy the markup, the sample data or raw colours. No new dependency. No migration.

Follows `docs/plans/app-look.md`. Where the two differ, this plan wins.

## Context

The dark look is right, but the account and admin pages need too much scrolling. The owner's window is about 1280x602 CSS px.

| Page at 1280x602 | Before | Goal |
|---|---|---|
| My membership | 3.0 screens | about 1.3 |
| Account | 1.5 | about 1.3 |
| Today | 2.3 | about 1.2 |
| Members, Users | 3 rows visible | 7 |
| Payments | 0 | 7 |
| Memberships | 3 | 6, with the first group's title |

Other complaints this round answers: search needs a button and doesn't come back after clearing, counts beside titles are unclear, the Trainers icon is
weak, and the lanes on the member's card don't move.

## Pull requests, in this order

| PR | Branch | What |
|---|---|---|
| 1 | `feat/live-search` | Search while typing, on every admin list and on Today. |
| 2 | `feat/admin-compact` | Sizes, foldable menu, icon, count chips, row menu on Users, phone rows. |
| 3 | `feat/payments-panel` | What each payment method kept, beside the list and on Today. |
| 4 | `feat/membership-groups` | Memberships grouped by when they end, with Extend in the row. |
| 5 | `feat/member-compact` | My membership and Account. |
| 6 | `feat/moving-lanes` | Moving lanes on the member's card, with a pause button. |

Stacked: PR 1 starts from the end of `feat/admin-today`, each other one from the end of the one before.

## Decisions for all PRs

1. **Look at every changed page** at 1280x602, 883x560, 390x844 and 320x640. No sideways scrolling, nothing cut off.
2. **Small on a mouse, large on touch.** The new sizes are for a fine pointer. Under `pointer-coarse:` the sizes in CLAUDE.md stay (44 px aim, 24 px minimum).
3. **WCAG 2.2 AA** stays the target. New colour pairs go into `theme-contrast.test.ts`; run `scripts/axe-audit.js` on each changed page.
4. **Everything a page does today stays**, unless this plan says otherwise: access checks, `loadOrNull` parts, live regions, focus after a result, one
   filled button per page, forms and filters without JavaScript, printing.
   **Known gap, accepted:** with JavaScript switched off, admin and account pages show no content, because React needs a script to put streamed parts in place.
   "Works without JavaScript" in this plan means "works before its script has loaded" on those pages.
5. **Numbers, dates and shares come from the read models and pure rules with tests**, never from a component. The pictures use sample numbers.
6. **No description lines** under page titles. Counts say what they count.

## PR 1: live search

Pictures: `members-*`, `today-search-*`, `payments-search-*`.

1. **One component.** `SearchForm` stays a GET form that works without JavaScript (Enter submits it; the Search button goes). A client part inside it
   searches while typing: 250 ms after the last key, `router.replace(address, { scroll: false })` in a transition. `replace`, so Back leaves the list.
2. **The address** is built with `listHref` from the current filters: the search keeps the filter, the filter keeps the search, both start at page 1.
   A trimmed text that equals the current one doesn't navigate. Enter searches at once.
   A word still being composed is searched like any other text after the 250 ms, because Android composes every word. During a composition nothing but the
   keyboard changes the field's text, and Enter only ends the composition.
3. **Clear button** in the field, only when there is text: empties it, shows everyone at once and keeps the focus in the field. Hide the browser's
   own clear button; it empties the field without searching, which is the bug the owner saw. Escape clears too.
4. **Typing is never interrupted.** The field owns its text. It takes the address's text only when that changes for another reason (Back, a link).
   A waiting search is dropped when the address changes, so it can't undo a filter the admin just chose.
   Tried on Next 16.4.6 with `cacheComponents`: focus, caret and typed text survive the navigation with the form inside the list's `<Suspense>`,
   and no fallback shows. So the form can stay where it is.
5. **Results are announced** politely once they arrive ("3 people found", "No people found"), from an always-mounted live region, not on page load.
6. **No result:** a short sentence with the searched text and a "Show everyone" link that clears the search and keeps the filter.
   On Today it says "Back to today", since the day's lists come back.
7. **Matching letters are marked** in the name and the email with `<mark>` in the brand orange (a small `HighlightedText` component, no
   HTML strings; in forced colours the browser's own `Mark` colours).
8. **Position:** the search is on the row under the title. The filter chips sit beside it where both fit, else below.
9. **New searches.** Same rule everywhere, `userSearchWhere` (name or email), after the admin check, `q` parsed with Zod like today:
   - Memberships: the people a row names (the owner and partners with an open seat). Counts follow the search.
   - Payments: the member a row names. List, page count and totals follow the search. With no result in the chosen dates:
     "No payments by "maya" in these dates." and a link "Look in all dates".
   - Trainers: the team and the invites (name or email of the invite).
   - Today: the search now shows its results on Today, in place of the lists: members as on the members list, at most 8, then "See all 12" to
     `/admin/members?q=`. It is its own part with `loadOrNull`. Clearing brings the lists back.
10. **Privacy.** `docs/security.md` accepts `?q=` in the address. Update that entry: three more pages, and request logs now also hold parts of names.

Traps: an empty `q` must not add the user filter to memberships or payments, because `userSearchWhere("")` leaves out anonymized people and their payments
must still be listed and counted. The browser history must not get one entry per letter.

Tests: address building, clear, no navigation for the same text, a waiting search dropped after a filter click; each new `q` (match by
name, by email, nothing, with a filter, totals, wrong roles refused, anonymized payer still counted without a search).

## PR 2: compact admin

Pictures: `today-*`, `members-*`, `users-*`, `users-menu-*`, `trainers-*`, `member-*`, `menu-shrunk-*`.

1. **Sizes** in the admin area (mouse):

   | What | Size |
   |---|---|
   | Page title | 40 px, phones 34 px |
   | Section title | 22 px |
   | Page padding | 18 px top, 28 px sides; 14 px between parts |
   | List row | at least 52 px; column titles 34 px |
   | Filter chips and selects | 34 px |
   | Buttons in rows | 34 px |
   | Search field | 44 px |
   | Status label | 26 px, 13.5 px text |

   They are variants or tokens of the shared components, not classes in pages. Member pages get their sizes in PR 5; the shared components must not
   change `/`, the sign-in pages or the receipt.
2. **Menu:** 190 px wide, with a round 27 px arrow button on its edge that shrinks it to 60 px of icons.
   - Shrunk, each link keeps its name for screen readers and shows it in a tooltip on hover and on keyboard focus (Escape closes it). The group names
     become lines; the waiting count sits on the icon with its spoken text.
   - The button has a fixed name ("Full menu") and `aria-expanded`.
   - Without a choice it is shrunk below 1000 px, in CSS only. A choice is kept in a cookie (`Path=/admin`, `SameSite=Lax`, one year, one of two
     fixed words). `AdminArea` reads it, so the first paint is right and nothing jumps. Layouts don't render again on navigation,
     so the client keeps the state after that. Any other cookie value counts as no choice.
   - Phones keep the bottom bar. Paper has no menu and no empty column.
3. **Trainers icon:** `UserStarIcon`.
4. **Count chips:** the number beside a section title becomes a chip with words: "2 waiting" in orange when somebody has to act, "5 people" in grey otherwise.
   One component. Orange now also means "waiting for you", so `app-look.md` decision 5 gets that word.
5. **Members:** columns Member (email below), Plan, Status, Ends. A running membership in its last 7 days shows "3 days left" in `warning`, semibold with a
   small clock, everywhere a list shows an end (rule: the same 7 days as Today).
6. **Phone rows:** the second line is the plan and the end without the year ("Premium 3 months, ends 31 Mar"); in the last 7 days the yellow text takes its place.
   While searching, a row found by its email shows the email on phones too, with the matching letters marked.
   Active shows only its green sign, with the word for screen readers; every other status keeps its word. Freeze requests on Today: the two buttons
   sit below the text in equal columns.
7. **Users:** one round "…" button per row ("Actions for Maya Haddad") with a menu: "Open member" (only for members) and "Change role". The menu is the shadcn
   `dropdown-menu` on Base UI, already installed. "Change role" opens today's panel; after Cancel or Escape the focus goes back to the "…" button, after
   a saved role to the results message. The name stays a link where it is one today, so the member opens without JavaScript.
8. **Trainers:** Team, and Invites under it with their label, Resend and Revoke.
9. **Member page (admin):** the membership cards with their progress, Payments and Details, as in `member-*`.
10. **Class Pack without credits:** a grey "Used up" label instead of "Active", a grey full bar and "All 10 credits used". Display only: a pure rule on
    the stored credits, no new stored status and no change to access rules. Used on the admin page here and on My membership in PR 5.
11. **On paper** a list row is never split across two pages, and the pagination links aren't printed ("Page 1 of 2" is).
    Admin pages don't print the account button, the search field, buttons, selects or the filters that aren't chosen. The chosen filter and a typed search
    print as dark text. The logo's white dumbbell would disappear on white paper, so the mark gets a version that prints. The printed receipt stays exactly as it is.

Traps: `DataTable` turns into cards below a 42rem container; the narrower menu changes when that happens, so check 883 px with the menu open and shrunk. The
sticky menu and its button must not cover focused controls. `FormDialog` opens from its own button today; opening it from a menu needs a controlled
mode without changing the other panels.

Tests: cookie values, `aria-expanded`, tooltip names, menu items per role, "Used up", the 7-day rule, tests of the shared components that changed.

## PR 3: payments panel

Pictures: `payments-*`, `payments-method-*`, `today-*`.

1. **Layout:** search, date chips (Last 7 days, Today, This month, All, Choose dates) and the status select in one row. "Choose dates" opens the two date
   fields in place. The list is on the left, the panel on the right (244 px, 210 px around 883 px), sticky. The method select goes away. On phones,
   and where the list would get too narrow, the panel is above the list with its boxes in two columns.
   In the HTML the panel comes before the list, as a filter does; CSS places it on the right.
2. **The panel:** the dates in words, the amount kept, "kept from 14 payments", a thin bar with one part per method, then one box per
   method: colour, name, number of payments, amount and share.
3. **A box is a link** (`?method=`), so it works without JavaScript and with Back. The chosen one has the orange outline, the word "Showing" and
   `aria-current="true"`, the other parts of the bar dim, and its link clears the filter.
4. **What the numbers follow:** dates, status and search, never the method, so the boxes don't disappear when one is chosen. The list and its page count follow
   the method too. While searching the line says "from 2 matching payments".
5. **Read model:** `PaymentTotals.methods` gets `count`, a share and a fixed order, and `listPayments` computes the totals without the method filter.
   Shares are whole percents that add up to 100 (largest remainder); a method that kept nothing has 0%. Only methods with payments are shown, plus the chosen one.
   Totals stay per currency: with a second currency each has its own amount, bar and boxes. "After $30 went back" stays where money was refunded.
6. **Colours** belong to the method, never to its rank: Cash `#fa662a`, Whish `#3987e5`, OMT `#d55181`, Bank transfer `#c98500`, Card `#199e70`, Other `#8a8a95`, in this
   order. New `method-*` tokens, checked for colour blindness on `#1b1b1f` and `#26262c`; at least 3:1 against both goes into the contrast test. The colour is never
   the only sign: every box has its name and amount, and the bar is `aria-hidden`.
7. **Today:** "Taken today" uses the same panel with "See all" to `/admin/payments?range=today`; its boxes link there with the method. The list of
   latest payments on Today goes, and its query with it.

Traps: the panel must not be sticky in windows under 500 px high; printing shows the panel above the list, with words, not colour; `status` can be one that kept
nothing (Voided), then the panel says so without a bar.

Tests: totals with and without the method, counts, shares that add up to 100, order, refunds, two currencies, a chosen method without payments, search and status.

## PR 4: memberships by end date

Pictures: `memberships-*`.

### Part A: a page switch at the top of long lists

Added on 2026-12-31, so not in the pictures. Members, Users, Memberships and Payments.

1. **At the right end of the title's row:** "1 to 25 of 42" (the range white, the rest grey) and two round 36 px arrow links, "Previous page" and "Next page".
2. **From `md` up only.** Phones keep just Previous and Next at the end of the list, which stay on every size. Nothing shows when everything fits on one page. Not printed.
3. **An arrow that leads nowhere** is grey, not a link, and has `aria-disabled`. After a click the focus stays on the arrow, or goes to the other one on the first and last page, never to `<body>`.
4. **Every link keeps the search and the filters.** A new search or filter starts at page 1. Next at the end of the list lands at the top of the page.
5. **The title doesn't wait for the list's query,** nothing jumps when the range arrives, and the query runs once. `SearchForm` keeps its place in the tree.
6. **The two page navigations have different names** for screen readers. The membership's history and the freeze requests keep only their own links at the end.

### Part B: the groups

1. **Running** is one list in groups, each with a title and a count chip, no column titles:
   1. "Ends in the next 7 days": recurring gym memberships, exactly the rule and number of Today's list, from one shared `where`.
   2. "Ends in 8 to 30 days".
   3. "Ends later".
   4. "Passes, packs and trials": what nobody extends (Day Pass, Class Pack, Gym and Class Trial), soonest end first.

   Group 4 isn't in the pictures. Without it, day passes would fill the top of the first group and its number would differ from Today's.
   Together the groups hold every running membership once, also one paid online later (group 2 or 3 by its date; decide that rule with a test now, the source
   exists in the schema). Empty groups aren't shown.
2. **Row:** initials, name with the plan below, status, the last day (with the weekday in the first group) with the days left below, "Extend, $81" only in the first
   group and only when `extensionPreview` allows it, and the arrow. The whole row opens the membership; the button works on its own.
3. **Extend** is today's panel and action, with `shownEnd`. After it the row may move to another group, so focus goes to the results message as on Today.
4. **Chips:** Running, Frozen, Past due (hidden at 0), Ended, then the plan and source selects. "Ending in 7 days" goes, because it is the first group; the old
   address shows Running. Frozen, Past due and Ended are one group each.
5. **Pages of 25 across the groups:** in the database, from the groups' counts, never by loading everything. A group that goes on to the next
   page shows its title again there. The counts are always of the whole group.
6. **Semantics:** as a table, each group is a `<tbody>` whose title is a `<th scope="rowgroup">`; as cards, a heading and its own list. This is a new
   option of `DataTable`, not markup in the page.

Traps: the 7 days are a rule on instants today (`expiringWhere`); the text "7 days left" counts local days. One membership must not be in group 2 with a yellow "7 days left",
so decide both by one rule and use it on Members, Memberships and Today. Test around midnight and the closing time. Partners: one row per membership, as today.

Tests: every running membership in exactly one group, equal numbers with Today, page borders inside a group, filters with search, plan and source, a frozen membership,
Extend refused for the wrong roles (exists) and not offered in the other groups.

## PR 5: my membership and account

Pictures: `membership-*`, `membership-open-*`, `membership-frozen-*`, `account-*`.

### My membership

1. **Order:** title (40 px, with "Your membership" above it), the card beside one side panel, Payments, Change plan, Past freezes, earlier memberships.
2. **Side panel,** one card with up to three parts, each only when it has something to say: the freeze ("Need a break?" with "30 of 30 freeze days left" and the button,
   "On a break" while frozen, or the open request), the partner, and below them the add-on or the trials. The separate tiles go away;
   their numbers move here (freeze days) and to Payments (last payment). Several add-ons get one line each.
3. **Payments:** compact rows: what and how, the days it covers, status, amount, receipt.
4. **Change plan and Past freezes are folded** in native `<details>` with the section title inside `<summary>`, so they work without JavaScript. Beside the title:
   "At the front desk, from $30 a month", "2 requests, none used". On phones that text goes under the title.
5. **Change plan open:** three groups (Basic: Gym, Premium: Gym and all classes, Couples: Two people, one plan), one box per length with the price and, from two months,
   the price per month. The member's plan is in the list, outlined, with "Your plan". Groups and monthly prices come from a pure rule shared
   with `plan-builder.ts`, not from plan names. Hidden when a member can't change plan, as today.
6. **Past freezes open:** one box per request: two date tiles, days and reason, "Requested on 28 Dec 2026" or the reason of a rejection, and the status. The read model
   gets the request's date. An open request isn't here; it stays in the side panel. A partner still doesn't see the reason.
7. **What must stay:** passes, credits on a base plan, trials, partner and invites, no membership, past memberships with their narrow type for a partner who left,
   the one filled button from `primaryMemberAction`, and focus and messages after every action.
8. **An earlier pass shows its day** ("31 Dec 2026"), never "Valid today until closing", also on the admin's member page.

### Account

9. **One centred column,** 640 px, no lanes: initials, name and email; then two lists of rows.
   - Membership: the plan with its status and end, the add-on, "Payments and receipts". Rows link to My membership. Without a membership one row says so.
   - Sign-in and security: Email with "Confirmed", Password with "Reset password" (to `/forgot-password`, there is no page to change it yet), and for admins two-factor
     sign-in with what its card shows today.
   - Sign out below. Staff also see their role under the email; members don't.

Tests: the panel's parts in every state (active, frozen, pending request, no freeze on the plan, partner, add-on, used up, trial, nothing), plan groups and monthly prices,
the current plan in the list, the request date, account rows per role.

## PR 6: moving lanes

1. **Move the shared pieces** out of `src/app/(landing)/` into `src/components/lanes/`: `lanes.ts`, `light-lanes.tsx`, `frame-loop.ts`, `pause-button.tsx`, with their tests. `/` must look and
   behave exactly as before. First commit, moves only.
2. **The card:** a new shape for its right part, slower and calmer than the landing page, on the one frame loop with `continuous: true`. Orange on the warm card, ice blue
   on the frozen one (tokens per tone, not a CSS filter over a moving canvas). It stops off screen, in a hidden tab and on a route the member left, as on `/`.
3. **The still picture stays** until the script runs, without JavaScript and with reduced motion.
4. **Pause button** (WCAG 2.2.2) at the card's top right, after the status label: the same button and names as on `/`, made for both places by props. It isn't there with reduced motion.
   44 px to touch, 30 px to see with a mouse.
5. **Contrast:** text on the card keeps 4.5:1 at the brightest frame. Measure over at least 10 seconds of motion at the four sizes, warm and cold; if it fails, change the mask,
   not the text. axe can't check this.
6. **Cost:** with a 4x CPU slowdown the page keeps scrolling smoothly. The admin area, Account and the sign-in pages stay without motion.

## At the end of each PR

- Update the sentences in CLAUDE.md that are no longer true (menu width, title sizes, `SearchForm`, `SectionHeader` note, `StatTile`, filters, `listPayments` totals,
  "the only continuous loop") and `docs/plans/app-look.md` where a decision changed. Write new decisions into this file under "Decided while building".
- Type check, lint, build and the full test suite once, after the last edit.

## Later, not here

Profile photo (`users.image` exists; needs storage, checks and a delete button), a page to change the password, deferred accessibility checks by hand.

## Decided while building

### PR 1

- **A waiting search is dropped when another navigation starts,** not when the address changes: with a slow answer the 250 ms would run out in between and the search would
  undo the filter. Next reports the start through `onRouterTransitionStart`. The field then shows that address's text, and a search typed while the filter's answer
  is on its way keeps the new filter.
- **The other forms of a page win too:** "Apply" drops a waiting search and keeps the one the list shows.
- **Before its script has loaded** (see decision 4) Enter sends the form, there is no dead clear button, and text typed until then is searched for once the script runs.
- **Back or a link during a composition** puts its text into the field only once the word is finished; typing on is newer and wins.
- **Invites are searched by the email they went to.** An invite has no name, and the name of the admin who sent it isn't what the search is for.
- **A membership found by its partner says "With Maya Saab"** under the owner, only while searching. Otherwise nothing on the row would explain the match.
- **Payments with "All" chosen and no result** offer "Show everyone", since there are no more dates to look in.
- **No descriptions under the titles** of the five list pages, as decision 6 says. Today keeps its date, Trainers its line about the Users page.
- **Clearing is announced as well** ("29 people found"); a filter or a link says nothing. On Today clearing is silent, because the lists come back instead of a result.
- **After "Show everyone" from the keyboard the focus goes to the search field,** since the link goes away with the text around it.
- **The field turns off the phone keyboard's suggestions,** which would turn names into other words.
- **On phones the rows show no email yet,** so a person found by email has nothing marked there until PR 2. The field keeps its height until PR 2.

### PR 2

- **The sizes hang on one attribute,** `data-compact` on the admin area: `compact:` classes inside the shared components. Every other page keeps its markup and its look.
- **`dropdown-menu` wasn't in `ui/` yet,** although the plan says so. It and the tooltip are built on Base UI, which is installed.
- **Names on Users stay text.** They aren't links today, so "Open member" is only in the row's menu there and needs the script.
- **"Change role" stays the small dialog it is today,** and an invite keeps the word "Withdraw" instead of "Revoke".
- **The chip on Invites is grey:** the invited trainer has to act, not the admin.
- **Below 56rem Members and Memberships drop the Plan column,** as the picture for 883 px does: the plan takes the email's place under the name. With both, emails broke in the middle
  of a word. A row found by its email still shows it. Paper has that width too.
- **Phone rows name the year when the end is a year or more away,** and show the email only when the name doesn't match the search as well.
- **Yellow isn't used** for a frozen or past due membership or for a pass that ends at closing time. The desktop rows of Today keep the end in words ("ends Saturday 2 January"), as in the picture.
- **Reject stays before Approve,** also on phones, where the picture has them the other way round.
- **"New, without a membership" stays in Today's main column** until PR 3 rebuilds the side.
- **The credits a day pass comes with** are said on its card too; there is no bar for a single day.
- **"Change roles on the Users page"** moved from a line under Team to a link beside it.
- **The payment in the picture's pack card** ("Sold at the front desk, $70") isn't there: Payments lists it right below.
- **Paper:** the chosen dates, method, status, plan and source print as text too, since their selects don't. The header's logo is dark on every page that prints white, so also on My membership and
  Account. Buttons on the member pages print as before.

### PR 3

- **At 883 px the list beside the panel is stacked rows,** not the table of the picture. 530 px are left for it, and as a table the names and plans would wrap in nearly every row. The date
  chips and the status stand below the search there. With the menu open the panel is above the list.
- **The status select goes to the list at once,** without "Apply", as pictured, so it needs the script. A status chosen before the script has loaded is applied once it has. Dates and methods work without it.
- **Payments that don't count are still named:** "2 voided or unpaid payments don't count" below the boxes, only when there are some. A status that never counts shows "$0" and
  "Voided payments don't count", without a bar or boxes, unless a method is chosen: its box stays, so that it can be let go again.
- **The reference and who recorded a payment stay in the list,** though the pictures have no reference: the reference stands under the method, or on its own line where there is no method column.
  The recorder is a short name ("by Rana H."). It is left out on phones and in a table under 50rem (1280 px with the menu open), where it would take a third line.
- **The plan stays a link to its membership,** underlined because it stands inside a line of text. It keeps 24 px between it and the name, so rows are 54 px high instead of 52.
- **The receipt link stays on phones,** below the amount; the picture leaves it out.
- **The panel is sticky only with one currency.** Two are higher than a low window, and the end of the panel would be out of reach.
- **"Card (Stripe)" keeps its name,** as everywhere else. "All" is called "All days" in the panel, and days outside this year keep their year.
- **A chosen method without payments names every filter that is on** ("No partly refunded payments by Whish", "All days"), because the panel can still show money from other methods.
  Its one link, "Show all methods", lets only the method go; the focus moves to the list's place first, since the link goes away.
- **Two boxes side by side leave out their number of payments** for the eye while the panel is under 24rem, so on every phone held upright; screen readers still get it.
- **Today:** the number of payments is a chip beside "Taken today". The title is now "New, no membership", as pictured. The left column is never narrower than 42rem at 1280 px, so the requests
  and the ending memberships stay on one line each. Without payments there is only "No payments yet", without "See all".

### PR 4

- **The page starts the list's one load** and hands its promise to the list and to the switch, each in its own `<Suspense>`. The load checks the admin first, so both are refused together.
- **After an arrow the new range is read out,** since the focus stays where it is. After a search only `SearchForm` speaks.
- **An address past the last page** shows "0 of 42", and its Previous arrow leads to the last page.
- **"In the next 7 days" counts the gym's local days** on Members, Memberships and Today, like the text: from the midnight that leaves 7 days until the period is over, at closing time or
  at midnight. Before, a membership ending later in the day than it is now joined the list hours after it said "7 days left".
- **Online memberships:** one that won't renew ends like any other, so it is in the first group and on Today too, without Extend. One that renews goes by its date, but it doesn't end within
  7 days: when the renewal is that close, or late, it is in "Ends later". Neither exists yet.
- **The number in a title** says people for gym memberships, of which somebody has one at a time, and memberships for passes, packs and trials and for Ended, where one person can be there twice.
- **The row no longer says "Front desk, 1 seat".** The picture has only the plan there, and the source is a filter. A search still names the partner, and the email when it found somebody by that.
- **The groups come from two steps,** the four counts and then only this page's rows. Credits are one more query for the whole page, not one per row.
- **"See everything that ends in 7 days" on Today** leads to the list, where that is the first group.

### PR 5

- **The member's two pages use the admin area's sizes** (`data-compact`, through `PageContainer`). What only the admin area may have, such as no buttons on paper, moved to `in-data-admin-area:`.
- **`primaryMemberAction` still decides the one filled button,** also where the pictures differ: a frozen member who can start the Class Trial gets that button filled. A trial's button says "Start",
  with the trial's name for screen readers. Its line is short; that it can be used once, and until when, is in the question before it starts.
- **The frozen card is all ice blue,** number and bar, as pictured. The bar no longer shows the added days apart: the sentence below says them. "Day X of Y" stays.
- **The link "Payment history" is gone,** since Payments is right below. Its target stays for the receipts and for Account's "Payments and receipts". A link from another page to a section that streams
  in didn't scroll there, so the section does that itself (`LinkedSection`).
- **Change plan** also lists the member's own plan when it is no longer sold. The price beside the title is the cheapest other plan of one month, as pictured, not the yearly plan's price a month.
- **Without a membership** the plans stand open in the same groups, with a fourth for passes and packs. The sentence under the title went away.
- **On phones a paid payment has no label,** as pictured (screen readers get it); every other status does. The receipt link is below the amount.
- **Past freezes name the year** when the freeze is more than a year ago. A rejection says "Front desk:" and the reason in place of the request's date.
- **The lanes end higher on the card.** "Day 118 of 376" stands beside "Paused …" and reached them: 2.9:1 at 768 px. With a shorter `mask-pass-lanes` the lowest small text is 7.5:1 and the lowest
  large text 5.2:1, at eight widths.
- **Account's "Confirmed"** comes from its own small read (`isMyEmailConfirmed`), since the session's user doesn't have it. The two-factor row is also there for anyone who still has it on, as its card was.
- **Account lists the gym membership before packs,** in place of the newest first.

After the owner looked at it:

- **The freeze form is shorter:** it opens in the button's place, and says neither the button nor the days left twice. The dates stand side by side where the panel has the room: from 22.75rem with a mouse, whose
  text is smaller from 768 px up, and from 28rem otherwise, so phones stack them. A full date with its calendar button needs 154 px, which a panel of 362 px gives.
- **At 883 px the dates stay stacked.** The panel is 313 px wide there, and half of it is too narrow for a date with its calendar button. At 1024 px it is 367 px wide, so they stand side by side.
- **A line under the dates says what the freeze does,** in place of "Included. Whole days, up to 30.": "8 days. If the gym approves, your membership ends 24 Feb 2027, not 16 Feb." It is a preview
  (`freezePreview`, tested against `shiftPeriodEnd`); the server still decides. It names no new end for dates the server would refuse, also a first day that is too soon or after the membership's last
  day, nor for more days than the panel says are left. That number is a lower bound, so the server can still accept a later freeze the line calls too long.
- **The line keeps the room of its longest text,** so nothing jumps: two lines, and three where the panel is narrower than 22rem (883 px and small phones), since the sentence wraps twice there.
  At 1280x602 the open panel is 462 px high, 530 with a line for a pack below it.
- **An open form with nothing filled in closes when the member leaves the page.** A date typed halfway counts as filled in, although its value is still empty.
- **Past memberships is folded like the others,** with "2 memberships" beside it. It starts open only for somebody without any membership now. A Class Pack counts as one, so its owner finds it folded.
- **A list inside a fold is a lighter panel without an edge,** like what the other two folds hold.

### PR 6

- **The card's lanes keep their own pace.** On the landing page the lanes run faster while the page scrolls and follow the mouse. On the card they do neither: the loop also counts the seconds
  without the faster part (`calmTime`).
- **They are about as fast as the landing page's at rest,** not slower as point 2 says: the owner found them too slow. By their curves the landing page's streaks do 85 to 115 px a second on average,
  depending on the window, and the card's did 30 to 36. Now they do 95 at every size of the card, from one number (`CARD_PACE`). When the card changes its size only the speed is worked out again, so no streak jumps.
- **One pause for both pages.** Somebody who pauses the lanes on `/` finds them paused on the card, and the other way round, until a reload. The button has the same names.
- **The button's place is kept by CSS** before the script runs, so the status label doesn't move when it arrives. With reduced motion, in forced colours and on paper there is no place
  either, and the label stands at the edge.
- **The button is 30 px on phones too,** as pictured; a finger hits 44 px. On a 320 px phone a name such as "Zeina Haddad" then takes two lines.
- **Its focus ring is white,** not orange, because the lanes around it are as orange as the ring.
- **The mask from PR 5 stays,** also for the moving lanes, so they fade towards the bottom right more than in the pictures. Lowest contrast while they move at their final speed, over 13 seconds: orange 6.9:1, blue 7.3:1
  at the four sizes, and 6.8:1 and 5.7:1 at 768 px. The still picture keeps its numbers from PR 5.

## Landing feel

Branch `feat/landing-feel`, from the end of `feat/moving-lanes`. The landing page's bar, light and small reactions on the member and admin pages. The design is `design-kit/navbar/index.html`.
`/` and the pages with the athlete's photo look as before.

- **The bar** is see-through at the top, filled after 8 px and 740 px wide after 60, and stays on screen. In the admin area it scrolls away with the page, so it never covers a list, and in windows
  under 500 px high too. Without the script it scrolls away as well: a see-through bar would lie over the text.
- **Its links stand in the middle of the window on every page.** The design had them 5 px to the right on member pages and 4 px to the left in admin, so they would have jumped between the two.
- **The marker is on every page,** and `data-home` is the landing page's. The pages with the photo are left out by their `<main data-athlete>`, not by a list of paths that could miss one.
- **On paper** the header is the plain bar as before. The current link is dark text without a fill: its white text would have been lost without the background.
- **The lines are weaker on phones** (40 %, in admin 30 %), where they run behind the text: "Page not found" had 3.3:1 over one. The lowest over the light now: 5.8:1 for an orange link, 5.9:1 for
  grey text, 6.6:1 for white, on 13 pages at six sizes.
- **The receipt and "Page not found"** have 5 px less above their title, since the bar is 5 px higher. Else the receipt would scroll at 883x560.
- **Parts rise in by CSS,** and `Main` ends it after 3 seconds, or when the user searches, filters, turns a page or sends a form. Coming Back to a page counts as opening it. The two-factor page and
  "Page not found" have nothing to rise: there the title is part of the only thing on the page.
- **Today's sections rise with their placeholder,** once, and not again when the rows arrive.
- **The days count up once per page load,** the first time the page is opened by a link, and the bar fills with them.
- **A table inside a fold** keeps a dark edge, since the fold's own lights up.
- **The icons in the admin menu don't grow under the mouse,** as they do in the design's file: the prompt didn't ask for it.
- **Heights at 1280x602:** My membership 974 px (975 before), Today 749 (752), Members 1630 (1633), Account 759 (760).
