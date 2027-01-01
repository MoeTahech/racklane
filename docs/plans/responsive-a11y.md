# Plan: Visual direction, membership page refresh, responsive and accessibility pass

> **Superseded in part.** The light colours below, their contrast numbers, the status labels and the
> rule against `link` on `accent` (decision 3) were replaced by [`app-look.md`](app-look.md): one dark
> look in `:root`. Fonts, radii, buttons, focus, forced colours and the navigation rules still hold.

Going live, step 6 in `docs/spec.md` ("Responsive and accessibility pass"; the brief calls it step 5,
milestone 6). Branch `feat/visual-direction`, from `main` at `a46221b`. This file covers three PRs,
merged in this order:

1. `feat/visual-direction`: tokens, fonts, radii, button shape, header and wordmark. No page layout
   changes.
2. `feat/membership-page-refresh`: the member `/account/membership` page.
3. `fix/responsive-a11y`: the audit and its fixes. It runs last, so it covers the new UI.

Each step below fits in one conversation. It names the model (Sonnet for mechanical steps, Opus for
design and audit work), the files, the tests and the manual check. Every step ends with `/verify`
(tsc, lint, tests) before its commit; steps that touch layout, fonts or Suspense also run
`npm run build`.

## Context

The UI foundation (`docs/plans/ui-foundation.md`) shipped black, orange and white tokens on a white
page, Geist everywhere, `rounded-lg` buttons and a header with underlined links. The approved mockup
(desktop and phone screenshots attached to the brief) changes the look:
- a light grey page with white cards;
- uppercase condensed headings;
- larger card radii and pill buttons;
- a dark header with a two-tone wordmark and a centered pill nav.

It also redesigns the member membership page around a period progress card. The spec asks for a
responsive and accessibility pass, tested on real phones against staging, before the notifications
milestone.

## Decisions

| # | Decision |
|---|---|
| 1 | **Tokens keep their names.** The mockup colours map onto the existing `:root` tokens (table below). No parallel tokens. `.dark` stays as it is: its values are not shipped, and the contrast test passes for it with the one new pair (decision 3). |
| 2 | **New surface roles.** The page background is no longer white, so `muted`/`secondary` (`#f4f4f5`) now match the page. Hover surfaces and skeletons move to `accent` (`#e4e4e7`), which shows on both the page and on cards. Primitives that paint `bg-background` and expect white (the outline button, the field separator label) switch to `bg-card`. |
| 3 | **One new contrast pair:** `primary` on `header` (the wordmark's second word and the active nav pill's surroundings): 6.36:1. `link` is never placed on `accent` (4.08:1). That is a rule, not a test pair. |
| 4 | **Display font:** Barlow Condensed 800 through `next/font/google`, like Geist. CSS variable `--font-barlow-condensed`, exposed as the single token `--font-display` (`@theme inline`). One `@utility display-heading` in `globals.css` (`font-display font-extrabold uppercase leading-none`, slight tracking) is applied only by `PageHeader`, `SectionHeader`, `CardTitle`, `CardTitleHeading` and the new `StatTile` value. Pages never use it directly. Source text stays in sentence case; `uppercase` is CSS only, so screen readers don't spell words out. Only at 18 px and up: condensed 800 is hard to read when small. So `CardTitle` at `size="sm"` (16 px) stays in Geist semibold sentence case: small cards are the dense ones (admin payment totals, compact rows), where Geist reads better than a bigger condensed title. `CardTitle` always carries `display-heading`; inside a `size="sm"` card the `group-data-[size=sm]/card:` classes (`font-sans`, `text-base`, `leading-snug`, `font-semibold`, `tracking-normal`, `normal-case`) override it, and `card.test.tsx` checks both. Headings carry `wrap-anywhere`, so a long unbroken name wraps instead of overflowing. |
| 5 | **Licence and CSP.** Barlow Condensed is under the SIL Open Font License 1.1 ("Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)"; designer Jeremy Tribby; checked in `google/fonts` `ofl/barlowcondensed` on 2026-12-05). OFL allows bundling and self-hosting. `next/font` downloads the files at build time and serves them from `/_next/static/media`, so `font-src 'self'` already covers them. No CSP change. The build needs to reach Google Fonts, as it already does for Geist (CI `check` job and Vercel). |
| 6 | **Radius:** `--radius` goes from `0.5rem` to `0.75rem`. Cards, DataTable cards and dialogs (`rounded-xl` = 1.4 × radius) become 16.8 px, inputs and alerts (`rounded-lg`) 12 px. No class changes in pages; skeletons that copy `rounded-xl` follow automatically. |
| 7 | **Buttons are pills:** `rounded-full` in the `buttonVariants` base class, `font-semibold`. Icon buttons become circles. Sizes stay (`sm` h-8, `default` h-10, `lg` h-11) until the audit's target-size step (PR 3) decides. The outline variant's edge is `border-strong` and its fill `bg-card` (token table); `buttonVariants()` merges classes like `Button`, so links styled as buttons keep that edge. The focus indicator is decision 15. |
| 8 | **Wordmark from `brand.ts`:** `APP_NAME_PARTS = ["Rack", "Lane"] as const` and `APP_NAME = APP_NAME_PARTS.join("")`, so `app-name.test.ts` still finds the name only in `brand.ts`. A rename stays a one-line edit (the parts line). A `Wordmark` component renders the parts as two adjacent spans, the second in `text-primary`, uppercased by CSS. The link text is the name itself, read as one word. The wordmark sets `font-display` directly (it is not a heading, so it doesn't use `display-heading`). |
| 9 | **Header:** near-black bar (`header` `#161618`). Wordmark on the left. From `md` up, the main nav is a centered pill group: `MAIN_NAV` items (Membership; Admin for admins), the active item a filled `primary` pill with `aria-current="page"`. On the right is the account pill: initials avatar (decorative, `aria-hidden`) and short name ("Sami K."), linking to `/account`. The `Account` link leaves the center group, so it isn't shown twice. Signed out: "Sign in" (a nav pill) and "Join" (the filled `primary` pill, `h-9` like Sign in; an outline Join on dark was too easy to miss, checkpoint 2026-12-07). Each is left out on its own page (Sign in on `/sign-in`, Join on `/sign-up`), since it would point to the current page; `SignedOutLinks` reads `usePathname` inside `<Suspense>`. Phone Sheet: a top row with the initials avatar, short name and a "View account" link (`aria-current` on `/account`) replaces the Account list item; the main list leaves out Admin (`inSheet: false`), because the admin section below a divider covers it; every Sheet link starts with a decorative lucide icon named in `nav.ts` (`NAV_ICONS`), so desktop and Sheet share one config. |
| 10 | **Phone navigation: the Sheet stays** (decided 2026-12-05), restyled to the new tokens. A bottom tab bar comes with milestone 3 (see below). |
| 11 | **Period progress counts local calendar days** from the local day of `currentPeriodStart` to `periodLastDay(currentPeriodEnd)`, both inclusive. Manual extensions only move `currentPeriodEnd` (`manual.ts`), so this span is the whole paid coverage. Approved freezes move the end, so they lengthen the span. "Days left" is `Y − X` (whole days after today), matching the mockup ("Day 31 of 92", "61 days left"). After renewals `Y` covers all of them (a monthly plan started 5 Nov and extended twice runs to 5 Feb: "Day 40 of 93"; a yearly plan started 6 Dec 2026 and extended once runs to 6 Dec 2028: "Day 400 of 732"). That still reads sensibly, because "days left" and the end date carry the meaning; step 2.1 tests it. |
| 12 | **One filled action per screen** on the member page, chosen by a pure, tested function; all other actions are outline. Dialog confirm buttons are their own screen and may stay filled. |
| 13 | **The membership page's `<h1>` is the base plan's name**, with the eyebrow inside it: `<h1><span>Your membership</span> 3-Month Plan</h1>`, read as "Your membership, 3-Month Plan". It needs data, so the header moves inside the `<Suspense>`. Without a current base membership it reads "Membership". The metadata title stays "Membership". |
| 14 | **Forced colours (Windows High Contrast):** with `forced-colors: active`, backgrounds are replaced by system colours, so anything shown only by its fill disappears. Pill buttons keep their `border border-transparent` (forced colours draw it in `ButtonText`). The active nav pill and the progress bar fill also get a transparent border. A `@media (forced-colors: active)` block in `globals.css` gives `[aria-current=page]` nav pills (`[data-slot="nav-link"]`) and the bar fill system colours (`Highlight` / `HighlightText`). Both need `forced-color-adjust: none`: without it Chrome draws a Canvas text backplate that hides `HighlightText` (seen in emulation at step 1.5). The initials avatar gets `Canvas` / `CanvasText` there, so it stays visible inside a current pill. The system colours live in that block, so no arbitrary colour classes land in files `no-raw-styles.test.ts` scans. Check with DevTools > Rendering > "Emulate CSS media feature forced-colors: active". |
| 15 | **Button focus indicator: an outline with an offset, not a box-shadow ring** (commit `cbf4249`, a fix made in review). Symptom: a focused filled button looked unfocused (ring 1.25:1 on the fill, 1.00:1 on hover), and box-shadow rings vanish in forced colours. The first version used `focus-visible:ring-3 ring-ring` plus `border-ring`. A ring hugs the button's edge, so on the filled button it sits against the fill: `ring` (`#ea580c`) on `primary` (`#ff6b2c`) is 1.25:1, and on `primary-hover` (the same `#ea580c`) 1.00:1, so a focused primary button showed no indicator. A box-shadow is also dropped in forced colours. Now: `focus-visible:outline-2 outline-solid outline-offset-2 outline-ring` on every variant. The 2 px gap puts the outline against the surface behind the button (`ring` vs page 3.24, vs card 3.56, vs header 5.08, all above the 3.0 non-text threshold), and forced colours keep outlines. Tailwind v4: the base `outline-none` sets `outline-style: none`, so `outline-solid` is required after it, or the width and colour apply to nothing. `button.test.tsx` checks every variant, links styled with `buttonVariants`, and that no `focus-visible:ring*` or `border-ring` class returns. The outline reaches 4 px beyond the button (2 px offset plus 2 px), so any container that clips or scrolls its buttons needs room (decision 16). |
| 16 | **The phone menu scrolls on short screens** (commit `2aca773`, a fix made in review). Symptom: at 375×498 the menu content was 527 px tall, so Sign out sat 29 px below the screen and nothing scrolled. Structure now: the `SheetHeader` holds the account row and is pinned; one scroll area (`data-slot="mobile-nav-scroll"`: `min-h-0 flex-1 overflow-y-auto overscroll-contain`) holds the main `<nav aria-label="Main">` and, for admins, the admin `<nav aria-labelledby>` below a divider; the `SheetFooter` with Sign out is pinned. The scroll area has `py-1 scroll-py-1`: it clips, and the 4 px focus outline of decision 15 would be cut off at its edges; `scroll-py-1` makes focus scrolling leave the same room. `mobile-nav.test.tsx` checks the structure. |

## Token mapping (`:root`) and contrast

Ratios by the WCAG 2.x formula used in `tests/ui/theme-contrast.test.ts` (computed 2026-12-05). Every
pair passes. Values marked *proposed* are not in the brief; they keep the zinc family consistent or
replace a role the new background breaks.

| Token | Old | New | Checked pairs |
|---|---|---|---|
| `background` | `#ffffff` | `#f4f4f5` | foreground 17.16, muted-foreground 7.03, link 4.71, link-hover (`#9a3412`) 6.65, destructive 5.89 |
| `foreground`, `card-foreground`, `popover-foreground`, `secondary-foreground` | `#0a0a0a` | `#111113` | on card/popover 18.86, on secondary 17.16 |
| `card`, `popover` | `#ffffff` | `#ffffff` | muted-foreground 7.73, link 5.18 |
| `secondary`, `muted` | `#f5f5f5` | `#f4f4f5` | muted-foreground on muted 7.03, link on muted 4.71 |
| `accent` *(proposed)* | `#f5f5f5` | `#e4e4e7` | accent-foreground (`#111113`) 14.86 |
| `accent-foreground` | `#0a0a0a` | `#111113` | (above) |
| `muted-foreground` | `#525252` | `#52525b` | (above) |
| `primary` | `#f97316` | `#ff6b2c` | primary-foreground 6.92; **primary on header 6.36 (new pair)** |
| `primary-foreground` | `#0a0a0a` | `#0b0b0c` | on primary-hover 5.53 |
| `primary-hover` | `#ea580c` | `#ea580c` (kept) | (above) |
| `link` / `link-hover` | `#c2410c` / `#9a3412` | kept | (above) |
| `border` | `#e5e5e5` | `#e4e4e7` | decorative only |
| `border-strong` *(new)* | none | `#d4d4d8` (dark `#3f3f46`) | decorative only. Edge of the outline button: `border` (`#e4e4e7`) is 1.15:1 against the page and `muted` footers (`#f4f4f5`), so outline buttons read as floating white chips. `#d4d4d8` is the mockup's value (1.34:1 on the page, 1.48:1 on a card); still decorative, since the label identifies the control. `input` (`#71717a`) is too dark for a button edge and is the form-control border; `accent` equals `border`. Used only by the outline button; panels and rows keep `border` |
| `input` *(proposed)* | `#737373` | `#71717a` | vs background 4.40, vs card 4.83 (3.0 needed) |
| `ring` | `#ea580c` | kept | vs background 3.24, card 3.56, header 5.08 (3.0 needed) |
| `header` | `#0a0a0a` | `#161618` | header-foreground (`#ffffff`) 18.07 |
| `header-border` | `#262626` | `#26272b` | decorative |
| `header-muted` *(proposed)* | `#a3a3a3` | `#a1a1aa` | 7.05 |
| `header-active` *(proposed)* | `#fb923c` | `#ff6b2c` | 6.36 (orange text on dark, e.g. a bottom tab later) |
| `success` / `success-subtle` | `#166534` / `#f0fdf4` | `#166534` / `#dcfce7` | 6.49 |
| `warning` / `warning-subtle` | `#854d0e` / `#fefce8` | `#92400e` / `#fef3c7` | 6.37 |
| `status-pending` / `-foreground` *(proposed)* | `#fef9c3` / `#854d0e` | `#fef3c7` / `#92400e` | 6.37 (the mockup's "Pending" pill) |
| `status-expired` *(proposed)* | `#f5f5f5` | `#f4f4f5` | status-expired-foreground (`#404040`) 9.43 |
| `status-active` | `#dcfce7` / `#166534` | unchanged (already the mockup's) | 6.49 |

`destructive*`, `info*` and the other status tones stay. Not text, so not tested: the progress bar
fill (`primary`) against its track (`border`) is 2.24:1. WCAG 1.4.11 doesn't apply, because the same
information is always shown as text next to the bar (PR 2). `viewport.themeColor` becomes `#161618`.

## Phone navigation: bottom tab bar or Sheet (decided: Sheet)

| | Bottom tab bar (members, below `md`) | Sheet (today, restyled) |
|---|---|---|
| Reach | One tap, thumb zone, current section always visible | Two taps; sections hidden until opened |
| Destinations today | Only two real member sections: Membership and Account. "Home" would be the marketing page; Classes and check-in don't exist yet | Fits any number |
| Admins and trainers | Still need the Sheet (or a "More" tab) for admin sections, so two patterns | One pattern for every role |
| WCAG | Fixed bar covers content: needs bottom padding, `scroll-padding-bottom` (2.4.11 focus not obscured), safe-area insets (`viewport-fit=cover`); takes ~64 px of a 320 px-wide landscape or 200%-zoom viewport; the Android keyboard can push it over form fields | Modal: focus trap, Escape, focus return, already tested and Activity-safe |
| Cost | New component, nav config, layout padding, tests | Restyle only |

**Decided: keep the Sheet in this milestone**, restyled to the new tokens (pill links, avatar plus menu
icon as the trigger, `aria-label="Open menu"`). The bottom tab bar comes with milestone 3, when
members have four sections (Check in, Membership, Classes, Account). The Sheet then stays as "More"
for admin sections.

## PR 1: `feat/visual-direction`

### Step 1.1 (Sonnet): plan. Done, `f3b0a95`
- Commit this file: `docs: plan visual direction, membership refresh and a11y pass`.

### Step 1.2 (Sonnet): tokens and surfaces. Done, `d1e1233`
- `src/app/globals.css`: the token table above; `--radius: 0.75rem`.
- `src/components/ui/button.tsx`:
  - `outline` to `bg-card hover:bg-accent`;
  - `ghost` and `secondary` hovers to `accent`.
- `src/components/ui/skeleton.tsx`: `bg-accent`.
- `src/components/ui/field.tsx`: separator label to `bg-card`.
- `src/components/ui/card.tsx`: `ring-1 ring-border`.
- `src/components/data-table.tsx`: cards and table frame to `ring-border`, so they match the card
  border.
- The grep also moved `ui/alert-dialog.tsx` to `ring-border`, and the footers (`CardFooter`,
  `AlertDialogFooter`, `TableFooter`) from `bg-muted/50` to `bg-muted`. `TableRow` hover and
  selected go to `accent/50` and `accent`.
- Grep `bg-background`, `bg-muted` and `ring-foreground/10` in `src/components` and check each spot
  by hand.
- `src/app/layout.tsx`: `themeColor: "#161618"`.
- Tests: `tests/ui/theme-contrast.test.ts` adds `["primary", "header", TEXT]` (it also passes for
  `.dark`: `#fb923c` on `#000000`). Never lower a threshold. If a value fails, pick the nearest
  passing one and update the table here.
- Manual: `npm run dev`, then at 375 and 1280 px:
  - cards are visible on the grey page;
  - outline buttons are white on cards;
  - skeletons are visible;
  - focus rings show on the page, on cards and in the header.

### Step 1.3 (Sonnet): display font. Done, `7b048cc`
- Before coding, read `node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`
  (variable fonts, `weight` required for static fonts, Tailwind v4 `@theme inline`) and
  `01-getting-started/13-fonts.md`.
- `src/app/layout.tsx`: `Barlow_Condensed({ weight: "800", subsets: ["latin"], variable:
  "--font-barlow-condensed" })`. Defaults: `display: "swap"`, preload, `adjustFontFallback`.
- `globals.css`: `--font-display: var(--font-barlow-condensed)` in `@theme inline`, and the
  `display-heading` utility (decision 4).
- Apply the utility in these places only:
  - `PageHeader` h1: `text-4xl sm:text-5xl`;
  - `SectionHeader` h2: `text-2xl`;
  - `CardTitle`: `text-lg`; in a `size="sm"` card, `group-data-[size=sm]/card:` classes put it
    back to Geist `text-base font-semibold` sentence case (decision 4);
  - `CardTitleHeading`: `text-3xl`;
  - all four get `wrap-anywhere`; the admin payment totals card is `size="sm"`.
- Tests: `src/components/page-header.test.tsx` checks that h1/h2 carry `display-heading` and that
  their text is not uppercased in the markup. `src/components/ui/card.test.tsx` checks that the
  default `CardTitle` has `display-heading` and `text-lg`, and that inside a `size="sm"` card the
  override classes are present.
- Manual: `npm run build`. Then check headings on auth, account and an admin list at 320 px: long
  plan or member names wrap and are never cut off.

### Step 1.4 (Sonnet): pill buttons. Done, `d8cb2df`
- `button.tsx`: `rounded-full`, `font-semibold`.
- `globals.css`: `--border-strong` (token table); the `outline` variant's edge is
  `border-border-strong`, because `border` made outline buttons read as floating white chips.
- Check that `buttonVariants` links (`Pagination`, auth footers, landing) and `ConfirmDialog`
  triggers still align in rows. Row actions in DataTable cards wrap with `flex-wrap`.
- Tests: existing suites only (no class assertions on `rounded-lg` today; grep the tests to
  confirm).
- Manual: admin memberships list and member detail at 768 px. Row actions fit or wrap; nothing
  overflows.

### Step 1.5 (Opus): header and wordmark. Done, `d7f7e3b`; review fixes `cbf4249`, `2aca773`
- `src/lib/brand.ts`: `APP_NAME_PARTS` (decision 8).
- `src/components/layout/wordmark.tsx`.
- `src/lib/display-name.ts`:
  - `initials(name)`: first grapheme of the first and last word, `Intl.Segmenter`, so Arabic and
    accented names work;
  - `shortName(name)`: first name plus last initial, or the single word.
- `nav.ts`: a `pill` variant replaces the `header` variant's underline (h-9, `rounded-full`,
  `aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground`).
- `site-header.tsx`:
  - a three-column grid from `md` up: wordmark, centered `<nav aria-label="Main">` pill group (in a
    `bg-header-foreground/5` capsule), and the account pill (`AccountPill` link with
    `aria-current` on `/account`);
  - signed out: `SignedOutLinks` (Sign in pill, filled Join pill, each hidden on its own page).
- `mobile-nav.tsx`:
  - trigger shows avatar plus `MenuIcon`, `aria-label="Open menu"`;
  - Sheet links get the pill style with a leading icon (`NAV_ICONS`);
  - an account row (avatar, short name, "View account") replaces the Account list item; Admin
    is left out of the main list; the admin section sits below a divider.
- `button.tsx`: `buttonVariants` merges conflicting classes (as `Button` does), so outline links
  keep their edge.
- Forced colours (decision 14):
  - the `pill` nav variant gets `border border-transparent`;
  - `globals.css` gets the `@media (forced-colors: active)` block for `[aria-current=page]` pills;
  - pill buttons keep the base `border border-transparent`, and the `header` button variant keeps it
    too.
- Tests:
  - `src/lib/brand.test.ts`: the parts join to `APP_NAME` and each is non-empty;
  - `wordmark.test.tsx`: link text equals `APP_NAME`, second span has `text-primary`;
  - `display-name.test.ts`: one word, three words, Arabic, emoji or combining marks, extra spaces;
  - `nav.test.ts` updated for the variant, including the transparent border on the `pill` variant,
    the Sheet's main links and the icon map;
  - a button markup test: every variant keeps a `border` class;
  - `site-header.test.tsx`: the signed-out header on `/`, `/sign-in` and `/sign-up`;
  - `mobile-nav.test.tsx`: Sheet lists, admin divider, icons, account row and trigger.
- Manual: Chrome DevTools > Rendering > "Emulate CSS media feature forced-colors: active". The active
  nav pill, pill buttons (filled and outline) and the Sheet trigger stay visible and distinct.
  Emulation showed that `forced-color-adjust: none` is needed on the current pill (decision 14).
- **Checkpoint:** you review the header signed out, as a member and as an admin at 375 and 1280 px,
  plus the mobile Sheet. Wait for your OK or token changes.
- **Changes from the review** (2026-12-07):
  - Join is the filled `primary` pill, not outline (decision 9), in `d7f7e3b`.
  - The button focus indicator became an offset outline (decision 15), `cbf4249`.
  - The phone menu scrolls, with the account row and Sign out pinned (decision 16), `2aca773`.
    Its tests are in `mobile-nav.test.tsx`; `button.test.tsx` gained the focus-outline tests.

### Step 1.6 (Sonnet): docs. Done, commit `docs: record the visual direction`
- `CLAUDE.md` UI and Layout sections:
  - the light theme (grey page, white cards, near-black header; decision 2, the header tokens, `border-strong`, the primary-on-header
    pair, the `link`-not-on-`accent` rule);
  - `--font-display`, `display-heading` and Barlow Condensed through `next/font`;
  - `--radius`, pill buttons, the focus outline (decision 15);
  - `APP_NAME_PARTS` and `Wordmark`, the header layout, the phone menu structure (decision 16);
  - the forced-colours rules (decision 14).
- `docs/plans/ui-foundation.md`: a note at the top that its visual tokens and header are superseded
  by this plan.
- `docs/spec.md`: no statement about the look was wrong, so no change.

## PR 2: `feat/membership-page-refresh`

Scope: `/account/membership` only. No business rules change. One read model gains a field (step 2.1).
No check-in UI (milestone 3): the mockup's orange Check in card and "Show check-in code" button are
left out, and the Manage card takes the full width.

### What the page shows (top to bottom)
Points 1 to 4 were rebuilt by PR 4 of `app-look.md`; what each part may show and to whom is unchanged.
1. **Header** (decision 13) with the `MembershipStatusBadge` on the right.
2. **Period card** (`PeriodCard`) for the current base membership:
   - top row: the big number (`StatTile` value style, `text-link`) "61" with "days left", and
     "Day 31 of 92" on the right;
   - the bar;
   - "Started 5 Nov 2026" on the left;
   - "Ends **4 Feb 2027** end of day" on the right. The day and the time are split through a new
     `periodEndParts(end, tz)` → `{ day, time }` (`time` is "end of day" or "until 23:00").
     `formatPeriodEnd` is rebuilt on it, so its output doesn't change.
   - Under the bar, when relevant: "Frozen until 17 Jan 2027" (inside a freeze), or "Includes a
     freeze, 10 to 17 Jan 2027 (8 days)" (an approved future freeze).
3. **Stat tiles** (`StatTile`, two tiles side by side from `sm`, stacked below it; a lone tile takes
   the full width. The plan first said two columns at every width, but a 4-digit amount was clipped
   at 320 px: step 2.3 review). There is no Member since tile (decided 2026-12-05).
   - Freeze days left: "30 of 30", sub "per 12 months", plus "8 days waiting for approval" while a
     request is pending. Owner of a plan with freezes only.
   - Last payment: amount, sub "Cash, 5 Nov 2026". The latest paid or partly refunded payment on
     this membership from the viewer's own payments, so partners never see it.
4. **Manage card**:
   - intro "Travelling or injured? Pause your membership and the days are added back to the end."
     (owner, freezes on plan);
   - open freezes as status panels (below);
   - the not-on-plan or no-days-left line;
   - the partner subsection (unchanged behaviour);
   - actions: "Request a freeze" (disclosure), "Payment history" (outline link to `#payments`, when
     there are payments), Leave membership for a partner.
   - There is no Manage card when the Payment history link would be its only content: the history
     is further down the same page, so a card holding only a link to it is noise (step 2.3 review).
5. Add-ons (Class Pack, Class Trial): one compact `PeriodCard` each, with credits left.
6. Free trials, Change plan or Join at the front desk, Payments (`id="payments"`), Past memberships:
   as today, restyled by PR 1.

`PageContainer` becomes `default` width (`max-w-5xl`) for the tile grid. That supersedes decision 7
of `memberships-ui.md`: payments and past memberships show as tables from `@2xl`, cards below.

### Period card states
| Membership | Shows |
|---|---|
| Recurring or rolling, running | Days left, Day X of Y, bar, start and end as above. Last day: "Last day" instead of "0 days left". `X` is clamped to `1..Y`. |
| Approved future freeze | As above; `Y` already includes the freeze days; the "Includes a freeze" line. |
| Frozen now (`FROZEN` display status) | Frozen badge; the bar keeps counting calendar days; "Frozen until {last day}. Your end date already includes these days." |
| Day Pass, Gym Trial (`endsAtClosing`) | No bar (1 of 1 says nothing). Big text "Today", then "Valid until closing (21:00)" or "until the end of the day" (`closingText`). |
| Class Trial, Class Pack (add-ons, rolling) | Compact card: bar as for rolling plans (Class Trial: 8 local days), plus "Credits left: N". |
| Base plan with class credits | As for its billing, plus "Credits left: N" under it. |
| Past due (Stripe, later) | Past due badge; bar as for running; no extra logic now. Late renewals: see Follow-ups. |
| Ended | Not a period card: it is in Past memberships as today. With no current membership, the existing empty state, and the h1 reads "Membership". |

The bar is a shared `ProgressBar` (`src/components/progress-bar.tsx`): a `div` with
`role="progressbar"`, `aria-label="Membership period"`, `aria-valuemin=1`, `aria-valuemax=Y`,
`aria-valuenow=X` and `aria-valuetext="Day 31 of 92, 61 days left, ends 4 Feb 2027"`. The visible
text stays. The width has no transition (nothing animates on load). The track and the fill have a
transparent border, and the fill uses the forced-colours rule (decision 14), so the bar stays visible
in Windows High Contrast.

### Freeze status panels
- An open freeze (requested or approved, not started) is a `StatusPanel` (new shared component: a
  muted inset panel inside a card).
- **Requested:**
  - the badge;
  - "Freeze 10 to 17 Jan 2027 (8 days)";
  - "Waiting for front desk approval. Your end date moves when it is approved.";
  - "Cancel request" (outline sm; existing `CancelFreezeButton`, label per status).
- **Approved:** the same panel with "Your end date has moved to 4 Feb 2027." and "Cancel freeze".
  The badge already says "Approved", so the text doesn't repeat it (step 2.3 review).
- **In progress** (approved and started): the same panel with "In progress. A freeze can't be
  cancelled once it has started." for the owner, "In progress." for a partner, and no cancel button
  (`canCancelFreeze` is false from the start). Added in the step 2.3 review.
- Completed, rejected and lapsed freezes go in a "Freeze history" list under the panels, with the
  rejection reason as today.
- Freeze label: `FREEZE_STATUS.REQUESTED` becomes "Pending" (the mockup; admins already see a
  "Pending freezes" queue), app-wide.
- Date text: `freezeDaysText` becomes "10 to 17 Jan 2027 (8 days)", "28 Jan to 3 Feb 2027" and "28 Dec
  2026 to 3 Jan 2027", built from `formatLocal` parts. It applies app-wide, admin included: "to"
  reads better than a dash in screen readers.

### Request a freeze (disclosure)
- A shared client `Disclosure` (`src/components/disclosure.tsx`): a `Button` with `aria-expanded`
  and `aria-controls`. Opening moves focus to the first field; "Cancel" collapses the panel and
  returns focus to the trigger.
- It reveals the existing `FreezeRequestForm` in place. The form gained only an `onCancel` prop (step
  2.3 review, below).
- `Disclosure` props beyond the trigger's `variant`/`size`:
  - `children` can be a function that gets `{ close }` and places its own Cancel; the Disclosure then
    leaves out the Cancel it would add below the panel. `close` collapses the panel and returns focus
    to the trigger, as the default Cancel does;
  - `openVariant`: the trigger's variant while the panel is open (`variant` when not given);
  - `actions`: other buttons beside the trigger (Payment history), so the opened panel starts on its
    own line below them.
- `FreezeRequestDisclosure` (in `membership-actions.tsx`) wires it for the freeze form: trigger
  "Request a freeze", `openVariant="outline"`, the form's Cancel from `close`.
- **Known gap:** without JavaScript the freeze form can't be opened. The trigger is a script-driven
  button and the panel renders only while open. Accepted for now. The same goes for the admin area's
  forms in a dialog or a side panel (`FormDialog`, `FormPanel`): Extend, Change or add plan, Start a
  membership, Change role, Invite a trainer (`docs/plans/app-look.md`, PR 5 and PR 6).
- After a successful request the form unmounts, because `freezeRequest` turns null while a freeze is
  open, and the result shows in `ActionResults` as today.
- Open state survives Activity hiding. That matches the guide's "panels the user set up" case and
  CLAUDE.md's rule that forms keep state.
- Changed in `tighter-pages.md` (PR 5, after the owner's review): the trigger is hidden while the
  panel is open, so `openVariant` is gone, and a panel with nothing filled in closes when the member
  leaves the page.

### Primary action
`primaryMemberAction(view)` in `display.ts` returns one of:
- `request_freeze`;
- `start_trial:GYM`;
- `start_trial:CLASS`;
- `send_invite`;
- `null`.

That is the priority order, among the actions present. That one button gets `variant="default"`;
every other action, including the second trial and the invite submit, is outline.

While the freeze form is open the fill moves from the "Request a freeze" trigger to the form's
submit, so the page still has one filled button (step 2.3 review).

### Steps
**Step 2.1 (Opus): read model and helpers. Done, `8ccd554`**
- `queries.ts`: `MyMembership.freezeDays: { left, cap, pendingDays } | null`, for the owner of a
  running recurring base on a plan with a cap above 0. It is computed with `freezeDaysLeft` for a
  freeze ending on the earliest start day (the same lower bound as the form), whether or not a
  freeze is open. It is null for partners.
- `display.ts`: `periodProgress(m, tz, now)` (a discriminated union for the table's states),
  `periodEndParts`, the `freezeDaysText` format, `lastPaymentFor`, `primaryMemberAction`.
- `status-badge.tsx`: the label.
- Tests:
  - `display.test.ts`:
    - Day X of Y on the first, a middle and the last day;
    - Day X of Y after two manual extensions (`extendPeriod` twice on a monthly plan): `Y` spans the
      start day to the last extended day, `X` keeps counting from the original start, and days left
      equals the days to the new end;
    - `Y` spanning several renewals (a yearly plan renewed once, over a 29 Feb): the value text
      still reads "Day N of Y, M days left, ends {date}", with no month or year arithmetic leaking
      into it;
    - a midnight end;
    - across both Beirut DST changes;
    - an approved freeze lengthening Y;
    - inside a freeze;
    - Day Pass;
    - Class Trial 8 days;
    - clamping;
    - the freeze text across a month and a year;
    - every primary-action branch.
  - `queries.test.ts`: `freezeDays` with a pending freeze, after an approved one, for a partner
    (null), on a no-freeze plan (null).
  - Status badge and admin tests updated for "Pending".

**Step 2.2 (Sonnet): shared components. Done, `fb54248`; unit text fix `9eb20b0`**
- `ProgressBar`, `StatTile`, `StatusPanel`, `Disclosure`.
- `PageHeader` gains `eyebrow?` (rendered inside the h1, decision 13) and `actions` placement on
  phones.
- Markup tests for each, including the progress bar's ARIA attributes and the transparent borders on
  its track and fill. Behaviour checked by hand: Disclosure focus (Escape not needed), and the bar in
  emulated forced colours.

**Step 2.3 (Opus): the page. Done, `052a37c`**
- `membership-view.tsx`, `membership-card.tsx` (split into `period-card.tsx`, `stat-tiles.tsx`,
  `manage-card.tsx` as needed), `membership-actions.tsx` (variants from `primaryMemberAction`, cancel
  labels), `page.tsx` (header into the view, skeleton matching the new layout).
- Tests: update `membership-card.test.tsx` and `membership-view.test.tsx`:
  - the progressbar attributes;
  - the two tiles for an owner, and both hidden for a partner;
  - the pending panel with its cancel button;
  - exactly one `variant=default` button for an owner with a freeze available and a Class Trial
    offer;
  - the h1 text with and without a base membership.
- **Checkpoint:** you review at 320, 375, 768 and 1280 px, with the throwaway `.local/` fixture script
  (as in `memberships-ui.md`) for owner, partner, pending and approved freeze, Day Pass, and Class
  Trial.
- **Changes from the review** (2026-12-12), all in `052a37c`:
  - The stat tiles stack below `sm` instead of two columns at every width: a 4-digit amount was
    clipped at 320 px.
  - "Cancel" sits beside the form's submit button, not below the panel. `Disclosure` takes a render
    function that gets `close`, and `FreezeRequestForm` gets `onCancel`.
  - The filled button moves to the submit while the form is open: the trigger turns outline
    (`openVariant`), so the page still has one filled action.
  - An approved freeze that has started shows an in-progress panel ("In progress. A freeze can't be
    cancelled once it has started.", no cancel button).
  - No Manage card when "Payment history" would be its only content.
  - The approved panel drops "Approved." from its text; the badge says it.
  - Known gap, not fixed: without JavaScript the freeze form can't be opened.
  - Tests: `membership-card.test.tsx`, `membership-view.test.tsx`, `disclosure.test.tsx`.
- **Changes from the code review** (2026-12-13):
  - The freeze panel stays open while a request is being sent: the form's Cancel is disabled and
    the panel's `setBusy` (from `Disclosure`) disables the trigger and `close`. Closing never stopped
    the request, so a member could think it was dropped while it was still created. Checked by hand
    with a delayed and an aborted server action; static markup can't reach the pending state.
  - The "Travelling or injured?" intro shows only when the owner can request a freeze
    (`freezeRequest.state === "available"`), not whenever the plan has freeze days: with a freeze
    already open there is no request button to introduce.
  - The base period card shows "Credits left: N" when `creditBalance` is not null, as the old card
    did; the refresh had kept it only on add-on cards.
  - `StatValue` and the `StatTile` unit use a new `display-figure` utility (the display font without
    the uppercase) instead of `display-heading`, which is for headings only; the unit's
    `normal-case` override is gone. Figures such as "Last day" now keep their case.

### Follow-ups (not in this PR)
- **Stripe milestone:** an auto-renewing membership stays current past `currentPeriodEnd`
  (`isRunning`) while a renewal is late, and the period card then clamps to "Last day", "Day Y of Y"
  and "Ends {past date}". Such memberships need their own state: a renewal label ("Renews …") rather
  than "Ends", and no silent clamp (code review, 2026-12-13).

**Step 2.4 (Sonnet): docs. Done, commit `docs: record the membership page refresh`**
- `CLAUDE.md`: the new components, `periodProgress`, the primary action rule, `formatLocalDateParts`.
- `docs/spec.md` Membership pages (member): period card, tiles, freeze status panels.
- `memberships-ui.md`: decision 7 superseded note.
- This plan: the step 2.3 review changes above, and the corrections in "What the page shows", "Freeze
  status panels", "Request a freeze" and "Primary action".

## PR 3: `fix/responsive-a11y`

### Status of PR 3 (updated 2026-12-17)
| Step | State | Commits |
|---|---|---|
| 3.1 Audit | Done | `c7a18d8` (3.1a), `67d06ac` (3.1b), `4e846ca` (decisions) |
| 3.2 Known fixes | Done | `c7d403a` skip link, `c3aec71` reduced motion, `e0ece69` control focus outline, `76dce54` SubmitButton and 44 px targets, `948b575` dialogs and forced-colours edges, `484c5fa` tests, `76ead70` notes |
| 3.3 Carried items | Done | `f5b03ea` password hint |
| 3.4 Per-page fixes | Done | 3.4a: `f59174e`, `9c3cb48`, `2bd4987`, `08d0972`, `729ebf7`, `233d42c`; 3.4b: `449987c`, `c212406`, `a4c8222`, `c953baf`, `b8b2e06` |
| 3.5 Automated checks | Done | `7875f50`, `910bd84`, `19cde4f`, `7b55293`, `f08c9dc` |
| 3.6 Manual checks | Done for the staging checks (all passed 2026-12-21): skip link with hidden routes, 404, password hint, admin row button names, Extend sentence, date ranges, member page heading and progressbar. The rest is deferred until before the production launch (see "Deferred until before the production launch" below) | n/a |
| 3.7 Docs | Done in `docs: record the accessibility pass`; Going live step 6 closed in `docs: close the accessibility pass` | n/a |

### Audit method (step 3.1, Opus)
- `docker compose up -d`, `npm run dev`. The Playwright MCP (`.mcp.json`) drives the installed
  Chrome.
- **You sign in** in the MCP browser for each role. I never type passwords.
- Fixture data from the `.local/` script: you create the accounts through sign-up, and the script
  takes their emails.
- Every page at 320, 375, 768 and 1280 px (`browser_resize`). 200% zoom is checked as 640 px CSS
  width at 1280, plus browser zoom by hand once.
- Keyboard only through `browser_press_key`.
- Snapshots (accessibility tree) for names, roles, headings and landmarks.
- Results go in a **Findings** section appended to this file: one table per page (viewport,
  criterion, finding, severity, fix step). Nothing is fixed in this step; you review the list first.
- `.playwright-mcp/` (MCP screenshots and snapshots, untracked today) goes into `.gitignore` in this
  step.

Pages and states:
- Auth:
  - `/sign-in`, `/sign-up`, `/forgot-password`, `/verify-email`;
  - `/reset-password` (valid and invalid token);
  - error states and success views (`focusTitle`).
- Account:
  - `/account`;
  - `/account/membership` in every PR 2 state, plus the empty state and the trial dialogs.
- Invite, `/invite/membership/[token]` and `/invite/trainer/[token]`:
  - signed out;
  - wrong account;
  - matching account;
  - accepted;
  - expired or withdrawn.
- Admin:
  - `/admin/members` and `/admin/members/[userId]` (record payment, switch dialog, extend);
  - `/admin/memberships` and `/admin/memberships/[id]` (void, refund and reject dialogs);
  - `/admin/payments`, `/admin/users`, `/admin/trainers`.
- Other: `/`, the not-found UI, the mobile Sheet, every `ConfirmDialog`.

### WCAG 2.2 AA checklist (what is checked, how)
| Criterion | Check |
|---|---|
| 1.4.10 Reflow | 320 px: `document.documentElement.scrollWidth <= innerWidth` on every page (`browser_evaluate`); tables become cards; long emails and names wrap |
| 1.4.4 Resize text / 200% zoom | 1280 px at 200%: no clipped text, no overlapping header |
| 2.1.1 / 2.1.2 Keyboard, no trap | Tab through each page and dialog; Sheet and dialogs trap only while open; Escape closes |
| 2.4.3 Focus order, 2.4.7 Focus visible | Order follows layout; ring visible on grey, white and dark surfaces |
| Dialogs return focus | Trigger, or `finalFocus` (results region) when the trigger is gone |
| 2.5.8 Target size | Every target at least 24 px with spacing; aim for 44 px on touch: proposal `pointer-coarse:` sizes (`sm` → h-10, default → h-11) in `buttonVariants`, nav links h-11 |
| 3.3.1 / 3.3.2 / 4.1.3 Labels, errors, status | Every control labelled; errors linked by `aria-describedby` and focused (`showFieldErrors`); results in live regions |
| 1.3.1 / 2.4.6 Headings, landmarks | One h1 per page, no skipped levels, one `<main>`, named `<nav>`s |
| 2.4.1 Bypass blocks | Skip link (missing today) |
| 2.4.2 Page titled | Every route has a title; detail pages ("Member", "Membership") checked for usefulness |
| 2.3.3 / prefers-reduced-motion | Sheet and dialog animations, skeleton pulse |
| 1.4.1 Use of colour | Status badges carry text; progress has text; links distinguishable (underline) |
| 1.4.3 / 1.4.11 Contrast | Covered by the token test; spot-check anything off-token |
| Forced colours (Windows High Contrast; supports 1.4.11) | With `forced-colors: active` emulated: the active nav pill, pill buttons (filled, outline, header), the progress bar fill, status badges and focus rings stay visible and distinct (decision 14) |
| 2.4.11 Focus not obscured | The admin sidebar is `sticky` but beside the content. The admin bar at the bottom of a phone lies over the page while scrolling: `scroll-padding-bottom` in `globals.css` keeps a focused control above it, and it isn't there in windows below 500 px high |

### Fixes already known (step 3.2, Sonnet)
- **Skip link:** "Skip to content" as the first element in `<body>`, visible on focus. It targets
  `id="main-content"` with `tabIndex={-1}` on `PageContainer`, `CenteredPage`, the landing `<main>`
  and the admin pages' `<main>`. Best done as a shared `Main` component so the id lives in one place.
- **Reduced motion:** a `@media (prefers-reduced-motion: reduce)` block in `globals.css` that
  removes animations and transitions (tw-animate-css enter/exit, `animate-pulse`).
- **Target sizes:** the `pointer-coarse:` proposal above, if the audit confirms it.
- Tests:
  - `src/app/layout.test.tsx` (skip link first, target exists in each main wrapper);
  - `tests/ui/page-titles.test.ts`: every `page.tsx` under `src/app` exports `metadata` with a
    `title` (scan, like `no-raw-styles`).
- **Accepted:** at 667x375 the focus outline is clipped by 1 px; no fix.

### Carried items (step 3.3, Sonnet)
- Password hint on sign-up and reset: "At least 10 characters. Don't reuse a password from another
  site." Built from `PASSWORD_MIN_LENGTH` as one shared constant in `src/lib/auth/schemas.ts`. No
  strength meter, no dependency.
- Test: `auth-forms.test.tsx` asserts the hint and its `aria-describedby` link on both forms.

### Known items from earlier reviews (added in step 3.1a)
| Item | Fix | Step |
|---|---|---|
| The phone menu's "View account" has only a hidden `aria-current`, no visible current-page cue | Give the account row the same visible current state as the active `sheet` nav link (and a forced-colours rule) | 3.4 |
| The header shifts about 8 px between pages with and without a vertical scrollbar | `scrollbar-gutter: stable` on `html` in `globals.css` | 3.2 |
| After a successful freeze request the form unmounts and focus drops to `<body>` | Move focus to the results message (`ActionResults`' `resultsRef`) after success | 3.4 |
| Auth forms: an email typed just as the page loads is sometimes cleared (suspected hydration reset) | Reproduced in 3.1a: dev only (React Strict Mode remounts `ResetWhenHidden`'s children once); production keeps the value. No fix; a note in `CLAUDE.md` (Findings, `/sign-in`) | 3.7 |
| Payments "Covers" uses an en dash while freezes use "to" | One range format: "10 to 17 Jan 2027" in `paymentCoversText` too | 3.4 |
| The Change plan list shows monthly prices without "/month" | Add the billing period to the price in `changePlanOptions` output | 3.4 |
| After token or class changes `next dev` can serve a stale `.next` cache | A short note in `CLAUDE.md` (stop the dev server, delete `.next`), or a `dev:clean` script | 3.7 |

### Per-page fixes (step 3.4, Opus; may split into 3.4a/b by area)
- From the approved findings list. Each fix gets a markup test where it is structural (headings,
  labels, attributes); visual fixes are rechecked in the MCP at the failing width.
- Follow-ups from 3.2:
  - `SubmitButton` no longer disables itself while pending (it stays focusable). The three other
    disable-while-pending buttons get the same treatment: resend verification, `SignOutButton`
    and the `ConfirmDialog` trigger.
  - Check the browser tab title on the admin URLs (the layout gates the area, so the `metadata`
    title may not reach the tab; decision 10 in `docs/plans/memberships-ui.md` accepts the gap in
    the prerendered shell only).

### Step 3.4b: admin side (done 2026-12-17)
- "Withdraw" replaces "Revoke" in buttons, dialogs, results, pending labels and the invite badge
  ("Withdrawn"), on the admin pages and the member invite row. Enums, audit actions and the
  `revoke*` function names stay.
- Void and Refund (payment amount and date), Cancel freeze (freeze dates) and Remove (partner
  name) get sr-only context after the visible word through `ConfirmDialog`'s `triggerContext`.
  Approve, Reject and Withdraw are not given context: the first two sit in rows that already name
  the member and plan, and a membership has one pending invite at a time.
- Pending freezes: the member and plan links sit in a `gap-1.5` stack. axe (wcag2a/aa, 21aa, 22aa,
  best-practice) on `/admin/memberships` with a pending request: no violations.
- `ExtendCard` takes `headingLevel`; membership detail passes 2. axe on eight memberships (Premium,
  Couples, Class Pack, Day Pass, Class Trial, with freezes and invites): no violations, and the
  headings run h1, then h2s.
- The admin Record payment plan list uses `planPriceText` ("Basic · US$30.00/month").
- Tab title for a signed-in non-admin on an admin URL: the body is the not-found UI (status 200),
  but the tab keeps the page's static `metadata` title ("Memberships · RackLane", "Members",
  "Membership", "Payments"), while an unknown URL gets "Page not found · RackLane" (404). It leaks
  only that the route exists and its section name: the titles are fixed strings, the same for every
  id, so no record, name or existence of an id is exposed. Accepted, under decision 10 of
  `docs/plans/memberships-ui.md`. Removing the titles would give admins an untitled tab (2.4.2),
  and a title set inside the gate needs the request-time data the shell avoids.

### Automated checks (step 3.5, Sonnet; A and B approved 2026-12-05)
- Pin both as exact devDependencies: `axe-core` (the version already in the lockfile) and
  `eslint-plugin-jsx-a11y@6.10.2`.
- A: a small script under `scripts/` (or a snippet in this plan) that the audit injects through
  `browser_run_code_unsafe`. Its results are added to the Findings tables.
- B: turn on the plugin's recommended rules in `eslint.config.mjs` after the Next configs. If it
  reports more than about 20 existing issues, list them here and ask before fixing. Otherwise fix
  them in this step, with a test where the fix is structural.
- Also in this step: add `.playwright-mcp/` to the ESLint ignores in `eslint.config.mjs` (its
  scratch scripts currently raise 12 `no-unused-expressions` warnings in `npm run lint`).

The options as compared when choosing:
| Option | What it catches | Cost and dependencies |
|---|---|---|
| A. `axe-core` run through the Playwright MCP during the audit (`browser_run_code_unsafe` injects it) | Rendered DOM: contrast, names, ARIA, landmarks, on real pages and states | `axe-core` as an explicit devDependency (it is already in `node_modules` only as a transitive dependency of `eslint-plugin-jsx-a11y`; MPL-2.0, no deps). Manual runs only, nothing in CI |
| B. `eslint-plugin-jsx-a11y` recommended rules in `eslint.config.mjs` | Static JSX: missing alt or labels, bad ARIA, interactive divs | Already used through `eslint-config-next` (a subset); turning on the full set means importing it directly, so pin it (6.10.2) as a devDependency. Runs in CI lint for free |
| C. `@axe-core/playwright` + Playwright Test in CI | Regressions on every PR | Playwright Test, browser download in CI (minutes), a running app with seeded DB in the `test` job. This is the E2E suite CLAUDE.md says doesn't exist yet |
| D. `jest-axe`/`vitest-axe` on `renderMarkup` output | Static markup only, no CSS | jsdom plus the axe wrapper; low value |

Chosen: A and B now; C comes with the first E2E work.

### Your manual checks (step 3.6, you; moved to after the merge, on staging)
Passed on staging on 2026-12-21: the skip link with hidden routes, the 404 page, the password hint,
the admin row button names, the Extend sentence, the date ranges, and the member page heading and
progressbar.

#### Deferred until before the production launch
These stay open and are listed in Going live, step 9 in `docs/spec.md`:
- NVDA and TalkBack runs (the lists below);
- Windows High Contrast, by hand;
- invite accept with JavaScript off;
- submitting an invalid reset link;
- Android keyboard and dialog height.

The full lists:
- **NVDA + Chrome on Windows:**
  - sign-up and sign-in errors;
  - the membership page (progressbar value text, status panels, disclosure);
  - a confirm dialog;
  - the admin record-payment switch.
- **TalkBack (Android) or VoiceOver (iOS):** the same member flows.
- **Windows High Contrast** (Settings > Accessibility > Contrast themes, e.g. "Night sky" and
  "Desert"):
  - the header with the active nav pill;
  - filled and outline pill buttons;
  - the membership page's progress bar and status badges;
  - focus rings;
  - a confirm dialog.
- **Invite accept flow:**
  - with JavaScript and without (DevTools "Disable JavaScript": the accept form posts as a plain
    form);
  - after accepting, the hard navigation lands on the "Invite accepted" card, and focus and reading
    start at the page top or the heading.
- **Real phones on staging after merge:** member membership page, auth forms with the on-screen
  keyboard, Sheet. Report anything back as a follow-up fix.
  - On Android, check the dialog height with the on-screen keyboard open: the dialog must stay
    within the visible viewport and its buttons reachable.

### Step 3.7 (Sonnet): docs (done)
- `CLAUDE.md`: skip link and `Main`, reduced motion, target sizes, the pending-button pattern, the
  dev-only early-typed email note and the stale `.next` note (the a11y tooling and the
  `.playwright-mcp/` ignore were added in 3.5).
- `docs/spec.md`: Non-functional requirements gain "WCAG 2.2 AA". Going live step 6 is marked done
  only after the manual checks (3.6) pass on staging, after the merge. Done on 2026-12-21; the
  deferred checks moved to the production launch step.

## Docs to update (summary)
- `CLAUDE.md` UI section: steps 1.6, 2.4, 3.7 (including the forced-colours rule: state shown by a
  fill also gets a transparent border or a system colour).
- `docs/spec.md`: member page wording (2.4), WCAG target and milestone status (3.7).
- `docs/plans/ui-foundation.md` and `docs/plans/memberships-ui.md`: superseded notes.
- `docs/security.md`: no row changes expected. Fonts are self-hosted and the CSP is unchanged
  (A02/A05 stay). Re-check at the end of PR 1.

## Risks
- **Grey page background:** anything that assumed `bg-background` is white looks wrong. Decision 2
  and the grep in step 1.2 cover the known spots; the PR 1 checkpoint catches the rest.
- **Condensed uppercase headings:** with long user-provided text (plan and member names) they are
  harder to read and wrap more. Kept to headings 18 px and up; checked at 320 px.
- **Build-time font download:** needs Google Fonts reachable from CI and Vercel. Geist already does
  this; a network failure fails the build loudly, not the site.
- **The h1 moves inside Suspense** on the membership page: the prerendered shell has no h1 until data
  streams in (the skeleton holds its place).
- **Read model change** (`freezeDays`): must stay owner-only. The partner test covers it.
- **"Requested" → "Pending" and the freeze date format** change admin pages too; their tests move
  with them.
- **Pill buttons** are wider: crowded admin rows may wrap. Checked at 768 px in step 1.4.
- **Forced colours:** fills vanish under Windows High Contrast. Decision 14, the emulation checks in
  steps 1.5 and 2.2, and your check in 3.6 cover it.
- **`eslint-plugin-jsx-a11y` recommended set** may flag many existing spots; more than about 20 means
  stop and ask (step 3.5).

## Out of scope
- Logo, landing page redesign (only its shared components restyle), dark mode.
- Check-in UI (QR, occupancy, the orange card), Classes, a "Home" tab, and the bottom tab bar
  (milestone 3).
- An E2E test suite.
- Redesigning admin pages beyond what tokens, fonts and shapes change.
- Email template styling.

## Decisions taken on review (2026-12-05)
1. Phone navigation: keep the Sheet; no bottom tab bar in this milestone.
2. The proposed token values (accent, input, header-muted, header-active, status-pending,
   status-expired) are accepted.
3. Freeze label "Pending" and the "10 to 17 Jan 2027" date format apply app-wide, admin included.
4. No "Member since" tile: two tiles (Freeze days left, Last payment). Two columns on phones was
   revised in the step 2.3 review: they stack below `sm`.
5. Automated checks A (`axe-core` through the MCP) and B (`eslint-plugin-jsx-a11y` recommended
   rules), both pinned as devDependencies in step 3.5.
6. `CardTitle` at `size="sm"` stays in Geist semibold (decision 4).
7. Forced colours added: decision 14, steps 1.5 and 2.2, the checklist, and your checks in 3.6.
8. Step 2.1 tests Day X of Y after two manual extensions and across several renewals.

## Findings (3.1a)

Scope: auth pages, `/account`, `/account/membership`, the invite pages. Admin pages, `/`, the
not-found UI, the Sheet and the admin dialogs follow in 3.1b. Nothing in `src/` was changed.

How it was run (2026-12-14): `next dev` (Next 16.4.6) and the Playwright MCP on the installed Chrome.
Four throwaway local accounts were created through sign-up and verified through Mailpit. Their
password lived only in the MCP tab's `sessionStorage`. PR 2 states came from
`.local/checkpoint-membership-page.ts` and `.local/checkpoint-couples.ts`. Invite states came from the
real UI (send, withdraw, accept) plus a throwaway `.local/audit-invites.ts` (trainer invites, expiry).
Per page and state:
- reflow: `scrollWidth` against `clientWidth` at 320, 640 (200% zoom of 1280), 768 and 1280 px, and
  375 only when 320 failed;
- targets under 24 px;
- headings and landmarks;
- `axe-core` 4.14.1 (from `node_modules`, injected with `addScriptTag`; tags wcag2a/aa, wcag21a/aa,
  wcag22aa, best-practice) at 320 and 1280;
- keyboard walks and dialog checks with Playwright key presses;
- forced colours (emulated, light and dark) on `/sign-in` and `/account/membership`;
- reduced motion (emulated).

Severity: **High** blocks a task or fails Level A with no workaround; **Medium** fails a WCAG A/AA
criterion with a workaround; **Low** polish or best practice; **Info** checked, no fix proposed.
Source: **axe** = reported by axe-core, **own** = found by the manual checks.

What passed everywhere in scope:
- no horizontal overflow at any width, long names and emails included (a 61-character name and a
  70-character email wrap on `/account`, the sign-up success view and the invite pages);
- one `h1` per view, no skipped heading levels, one `<main>`, named `<nav>`;
- every control labelled;
- errors linked through `aria-describedby`, with the first invalid field focused;
- results in live regions;
- every `ConfirmDialog` seen traps Tab, closes on Escape and returns focus to its trigger, or to the
  results message when the trigger is gone (Class Trial, withdraw invite);
- `focusTitle` success views focus their heading;
- the button focus outline is visible on grey, white and dark surfaces.

### Shared (header and primitives; seen on every page below, listed once)
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| < 768 (Sheet trigger) | 2.5.3 Label in name | The menu button shows only the decorative initials ("AO") and a menu icon, but its name is "Open menu". axe: `label-content-name-mismatch` (serious) on every signed-in page. Borderline, since the initials identify the user rather than label the button | Low | axe | 3.4: decide. Either drop the initials from the trigger (the Sheet's account row repeats them) or add a visible "Menu" label; or record it as accepted |
| all | 2.4.1 Bypass blocks | No skip link: the first Tab stop is the wordmark (known) | Medium | own | 3.2 (planned) |
| all, forced colours | 1.4.11 / 2.4.7 | Inputs, selects and textareas (`outline-none` plus a box-shadow `ring`) lose their focus ring in forced colours. Focus then shows only as a 1 px border colour change | Medium | own | 3.4: give `Input`, `NativeSelect` and `Textarea` the buttons' outline focus (decision 15 pattern), or a forced-colours rule |
| all, forced colours | 1.4.11 | `Card` draws its edge with `ring-1` (box-shadow), which forced colours removes. Cards, stat tiles and the auth/invite `CenteredCard` lose their outline and run into the page | Low | own | 3.4: transparent border on `Card` (decision 14 rule) |
| all | 2.3.3 / reduced motion | No `prefers-reduced-motion` rule exists. Buttons keep `transition: all 0.15s` (the focus outline animates in), and dialog zoom/fade still run (known) | Low | own | 3.2 (planned) |
| 320–1280 | 2.5.8 Target size | All buttons and inputs are 40 px high (the small "Cancel request"/"Cancel freeze" buttons 32 px): above 24 px, below the 44 px touch aim. Text links under 24 px ("Forgot password?", "Back to sign in", "Create an account", "Request a new link", "Back to RackLane") pass through the inline or spacing exception | Info | own | 3.2: confirms the `pointer-coarse:` size proposal |
| < 640 (dialogs) | Reflow, layout | The alert dialog is as wide as the viewport at 320 px (`max-w-xs`), with no side margin | Low | own | 3.4: `w-[calc(100%-2rem)]` or similar on `AlertDialogContent` |
| < 640 (dialogs) | 2.4.3 Focus order | The footer is reversed on phones: the confirm button sits above Cancel, but Tab reaches Cancel first. The order is still logical | Low | own | 3.4: decide; accept, or keep DOM and visual order the same |

### `/sign-in`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 3.3.1 / 4.1.3 | Passed: empty submit focuses the email field, both errors are linked; wrong credentials give a live `alert` and focus stays in the form | Info | own | none |
| all (dev only) | Known item: early-typed email cleared | **Real, but only in `next dev`.** With 6× CPU throttling, an email typed as soon as the input is visible was lost on every load of `/sign-in`, `/sign-up` and `/forgot-password`. The input element is replaced once after hydration. Cause: React Strict Mode (on by default with the App Router) runs `ResetWhenHidden`'s layout-effect cleanup once on mount, and that bumps the key and remounts the form. The same test against `next build` + `next start` kept the typed value and the same element on 6 of 6 loads. No hydration mismatch is involved | Info | own | No fix in `src/`. 3.7: one line in `CLAUDE.md` (dev only, Strict Mode) |

### `/sign-up`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 3.3.1 / 3.3.3 | Passed: empty and short-password errors are linked and focused. The missing password hint is the carried item | Info | own | 3.3 (planned) |
| all | 2.4.2 Page titled | The success view ("Check your email") keeps the tab title "Create account" | Low | own | 3.4: decide; accept, or a client `document.title` change on success views |

### `/forgot-password`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.4.2 Page titled | Its title "Reset password" is close to `/reset-password`'s "Choose a new password", but distinct enough. Passed: errors, success view focus | Info | own | none |

### `/verify-email`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | — | Passed in every state: resend form, expired link (`?error=`), and verified and signed in. The resend status is a live `status` | Info | own | none |

### `/reset-password`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.4.6 Headings and labels | Without a token, or with `?error=INVALID_TOKEN`, the `h1` still reads "Choose a new password" while the page only says the link is invalid. `/verify-email` uses "This link has expired" for the same case | Low | own | 3.4: an error heading for the invalid view |
| all | 2.4.3 Focus order | Submitting with an invalid or expired token swaps the form for the invalid view and focus drops to `<body>`. The alert is still announced | Medium | own | 3.4: `focusTitle` on the invalid view |
| all | 4.1.3 | "Password updated": the message sits both in a live region and next to the focused heading, so screen readers may read it twice | Low | own | 3.4: check with NVDA in 3.6 first |

### `/account`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 1.3.1 | The details card (Name, Email, Role) has no heading, while the membership card has one (level 2) | Low | own | 3.4: a visually matching "Details" heading, or accept |
| ≥ 768 | Known item | The account pill's current state is visible (orange border). Only the phone menu's "View account" lacks a cue (known) | Info | own | 3.4 (known item) |

### `/account/membership`
States checked: empty, both trial dialogs, Class Trial started, owner (Premium 3 months), freeze
form open, freeze pending, freeze approved, Day Pass, large payment (US$1,250.00), couples owner
(invite form, invite pending, withdraw dialog), partner (leave dialog).
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.4.3 Focus order | Known item confirmed: after "Request freeze" succeeds, focus drops to `<body>`; the status is announced | Medium | own | 3.4 (known item) |
| all | 2.4.3 Focus order | **New, same pattern:** after "Send invite" succeeds on a Couples membership, the form unmounts and focus drops to `<body>` ("Invite sent." is announced) | Medium | own | 3.4: same fix as the freeze form (focus the results message) |
| all | 3.2.4 Consistent identification | The invite row's button reads "Revoke", but its dialog says "Withdraw this invite?" / "Withdraw invite", and the result says "Invite withdrawn." | Low | own | 3.4: label the button "Withdraw" |
| all | 1.3.1 | Freeze tile: "per 12 months" and "5 days waiting for approval" are one `<p>`, with the second line a `block` span, so they are read as one run-on sentence | Low | own | 3.4: two elements, or punctuation |
| all | Content | Period end formats differ: the base card says "Ends 14 Mar 2027 until 20:00", the add-on card "21 Dec 2026, 23:00" | Low | own | 3.4: one format through `formatPeriodEnd` |
| all | Content | Class Trial: the dialog says "valid 7 days (until 21 Dec 2026)", but the card shows "Day 1 of 8" and "7 days left". Both may be correct (today plus 7), but they read as a contradiction | Low | own | 3.4: decide the wording |
| all | Content | Known item, wider than thought: "Join at the front desk" on the empty state shows monthly prices without "/month" too ("Basic US$30.00"), as does Change plan | Low | own | 3.4 (known item; both lists) |
| all | 1.3.1 | Empty state: "No membership yet" looks like a card title but isn't a heading. "Free trials" (h2) follows it | Low | own | 3.4: decide; heading or accept |
| all | Known items | Payments "Covers" still uses an en dash ("14 Dec 2026 – 14 Mar 2027") | Low | own | 3.4 (known item) |
| all | — | Passed: progressbars have `aria-valuetext` ("Day 1 of 8, 7 days left, ends 21 Dec 2026"); the freeze disclosure (`aria-expanded`, focus to "First day", date hints linked); "Payment history" moves the focus start to `#payments`; at 320 px the payments render as cards; the 1,250.00 tile fits at 320 and 640 | Info | own | none |
| 375, forced colours | 1.4.11 | Passed except the shared card edge: progress fill (`Highlight`), status badges, buttons and the focus outline stay visible. Filled and outline buttons look alike, which is acceptable | Info | own | (see Shared) |

### `/invite/membership/[token]`
States checked: signed out (pending), wrong account, matching account, accepted (hard navigation),
expired, withdrawn.
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.4.3 | Passed: after accepting, the hard navigation starts focus and reading at the page top with the "Invite accepted" card, as the plan expects. "Sign out" on the wrong-account view goes to `/sign-in?next=<invite>` | Info | own | none |
| all | 2.4.2 Page titled | Every state has the title "Membership invite", including "This invite has expired" and "Wrong account" | Low | own | 3.4: decide; accept (the `h1` names the state) |

### `/invite/trainer/[token]`
States checked: signed out (pending), wrong account, matching account, accepted, used (opened by
another account), expired, withdrawn.
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | — | Passed in every state. The only axe result is the shared menu-trigger one. The title "Trainer invite" stays the same in every state (as for membership invites) | Info | own | (see membership invite) |

### Summary for review
- axe found 1 rule, on every signed-in page: `label-content-name-mismatch` on the Sheet trigger.
  Nothing else at 320 or 1280, error and dialog states included.
- Medium, from own checks:
  - inputs lose their focus indicator in forced colours;
  - focus drops to `<body>` after a successful freeze request (known) and after sending an invite
    (new);
  - focus drops to `<body>` after submitting with an invalid reset token;
  - no skip link (known, 3.2).
- The suspected hydration reset is a dev-only Strict Mode effect; production keeps the typed email.
- The rest is Low or Info: wording, page titles, card edges in forced colours, dialog margin on
  phones.

## Findings review (2026-12-14)

Decisions on the 3.1a findings:
1. **Phone menu button** (Shared, 2.5.3): add a visible menu icon beside the initials, keep the
   accessible name "Open menu", and make the initials `aria-hidden`. Rerun axe afterwards. Step 3.4.
2. **Input focus in forced colours** (Shared, 1.4.11 / 2.4.7): inputs, selects and textareas get
   the buttons' offset outline (decision 15). This is a shared fix, moved from 3.4 to 3.2.
3. **Focus after a result:** after a freeze request, after sending a partner invite, and on the
   invalid reset link, focus moves to the result or error message. One pattern for all three, in
   step 3.4. On `/reset-password` this replaces the `focusTitle` proposal.
4. **Low items to fix in 3.4:**
   - "Withdraw" everywhere instead of "Revoke";
   - one period-end format;
   - "/month" in both price lists (empty state and Change plan);
   - a transparent border on `Card` for forced colours;
   - a side margin for dialogs on phones.
5. **Class Trial:** the card shows "Valid until {date}" instead of a day count. The trial rule stays
   as it is. Step 3.4.
6. **Accepted:**
   - page titles that don't change with the view (sign-up success, invite states);
   - the early-typed email that is cleared in `next dev` only. It gets a `CLAUDE.md` note in 3.7.

Still open from 3.1a (not covered above):
- the reversed dialog footer on phones;
- the heading of the invalid `/reset-password` view;
- "Password updated" possibly read twice (check with NVDA in 3.6 first);
- the `/account` details card without a heading;
- the freeze tile's run-on sentence;
- the empty state's "No membership yet" that isn't a heading.

Decisions on the 3.1b findings:
1. **Repeated row button names** ("Void", "Refund", "Cancel freeze", "Remove"): keep the visible
   word and add visually hidden context after it (for example the payment's amount and date), so
   the name still starts with the visible label (2.5.3). Step 3.4.
2. **Detail page titles** ("Member", "Membership"): accepted, for the reason given in the finding.
3. **Not-found page:** a custom `src/app/not-found.tsx` that uses the shared `Main`, in step 3.2
   with the skip link.
4. **Shared fixes moved to 3.2:**
   - `SubmitButton` stays focusable while pending;
   - dialogs get a maximum height with inner scrolling;
   - transparent border on `Card` and on dialogs for forced colours (moved from 3.4);
   - the dialog footer's visual order on phones matches DOM and Tab order (this settles the
     3.1a open item; moved from 3.4).
5. **Step 3.4:**
   - space the stacked links in the pending freezes;
   - a heading level prop on `ExtendCard` (level 2 on membership detail);
   - "Withdraw" instead of "Revoke" everywhere, admin pages and the invite status badge included
     (audit action names and enums stay);
   - "/month" on the admin Record payment plan list as well.

## Findings (3.1b)

Scope:
- `/admin/members` and `/admin/members/[userId]` (record payment, switch dialog, extend);
- `/admin/memberships` and `/admin/memberships/[id]` (void, refund and reject dialogs);
- `/admin/payments`, `/admin/users`, `/admin/trainers`;
- `/`, the not-found UI, the mobile Sheet (admin) and every admin `ConfirmDialog`.

Nothing in `src/` was changed. Rows already in the 3.1a Shared table are not repeated, for
example the menu-trigger axe result, which shows on every signed-in page here too.

How it was run (2026-12-14): the same setup and checks as 3.1a. The only change is to the reflow
widths: every page was measured at 320, 640, 768 and 1280 px.

Accounts and data:
- The 3.1a password was gone with the old MCP tab. One of the four 3.1a accounts had its password
  reset through `/forgot-password` and Mailpit. The new random password lived only in the tab's
  `sessionStorage`.
- That account was promoted to ADMIN through `changeUserRole`, from a throwaway
  `.local/audit-users.ts`.
- Extra states:
  - a pending freeze (`.local/checkpoint-membership-page.ts request-freeze`) on the account with
    the 61-character name;
  - a pending trainer invite (`.local/audit-invites.ts`).
- Changes made to the throwaway data while checking:
  - one extension recorded;
  - one Class Pack recorded;
  - that freeze rejected through the dialog (its reason is optional).

Not opened:
- the admin "Revoke" dialog for a membership invite. It needs a pending invite on a Couples
  membership with a free seat, and it is the same component and copy as the trainer one;
- the switch dialog's confirm. Confirming would end the member's membership; the dialog was opened
  and closed.

What passed everywhere in scope:
- No horizontal overflow at any width. The 61-character name and the 70-character email wrap on
  the member detail page, in the members list and in the pending freezes. `DataTable` switches to
  cards below `@2xl`.
- One `h1` per page and one `<main>`, except the not-found UI. Every `<nav>` is named: Main,
  Admin, Pagination. In the Sheet, the admin nav is named through `aria-labelledby`.
- Every control is labelled. The filters, search, plan, method, amount and reason fields have
  their errors linked and the first invalid field focused. Record payment validates before its
  switch dialog opens, and its plan notice is a live region.
- Every admin `ConfirmDialog` passed. They are: switch, void, refund, reject, cancel freeze,
  remove partner, revoke trainer invite, and removing your own admin role. Each one:
  - is an `alertdialog`, named by its title and described by its text;
  - opens with focus on the safe button ("Cancel", "Keep it") or on its first field;
  - traps Tab, closes on Escape and returns focus to its trigger;
  - after reject, which removes the row, focus goes to the results message.
- Void and refund stay open on an empty confirm, focus the reason and link its error.
- The keyboard order on admin pages is header, sidebar, filters, then list. Every stop shows the
  outline (inputs show their ring).
- Admin Sheet at 375 px:
  - focus starts on "View account", Tab is trapped, and Escape returns focus to "Open menu";
  - in forced colours the current item stays visible (`Highlight`) and the panel keeps its 1 px
    edge.
- The admin sidebar's current link stays visible in forced colours.
- `/`, signed in and signed out: no axe results, outlines everywhere, targets 36–44 px.

### Shared (new in 3.1b)
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.4.3 Focus order | `SubmitButton` sets native `disabled` while pending, so Chrome drops focus to `<body>` as soon as a form submits. Seen after Record payment and after Extend. It applies to every form built on `SubmitButton`: role change, trainer invite, and the member forms (a second cause besides the unmount behind the 3.1a freeze-request and invite findings). The result is announced, but the next Tab starts at the top of the page | Medium | own | 3.4, with decision 3: keep the button focusable while pending (`aria-disabled` and ignore repeat submits, or Base UI's `focusableWhenDisabled`), then focus the result message |
| landscape phones (667×375) | 1.4.10 Reflow | `AlertDialogContent` is fixed and centred, with no max height and no scroll. At 667×375 the Refund dialog runs from −53 to 428 px, so its title and both buttons are cut off. They can't be scrolled into view; Tab still reaches the buttons. At 320×568 it fits with no room to spare, so an on-screen keyboard will cut it off too | Medium | own | 3.4, with the phone margin (decision 4): `max-h-[calc(100dvh-2rem)] overflow-y-auto` on `AlertDialogContent` |
| all, forced colours | 1.4.11 | Dialog edges disappear: the ring is removed and there is no border, so only the footer's top rule shows over the translucent backdrop. Same cause as the Card edge | Low | own | 3.4, with the Card fix (decision 4): transparent border on `AlertDialogContent` |

### `/admin/members`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.5.8 | Passed: the member name links are 18–20 px tall, one per row, and pass through the spacing exception. Search labelled, pagination named | Info | own | none |

### `/admin/members/[userId]`
States checked:
- member with Premium 3 months and a Class Trial;
- the long name and email, with Premium 3 months and a Day Pass;
- a member with only a partner seat.

| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | Content | The Record payment plan list shows "Basic · US$30.00" without the billing period: a third price list for decision 4's "/month" | Low | own | 3.4 (decision 4) |
| all | 2.4.2 Page titled | Every member page is titled "Member". Putting the name in `generateMetadata` would resolve it outside the admin gate and leak names to non-admins (decision 10 in `docs/plans/memberships-ui.md`) | Low | own | 3.4: decide; recommended: accept |
| all | — | Passed: headings go h1, then h2, with "Extend Premium 3 months" as h3 under "Extend". Extend validation focuses the method. The switch dialog reads "Switch Premium 3 months to Basic?" with the days that will be lost | Info | own | none |

### `/admin/memberships`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 2.5.8 Target size | Pending freezes: the member name link and the plan link sit on stacked 18 px lines with no gap between them. axe: `target-size` (serious) | Medium | axe | 3.4: space the two lines (`gap-1`, or a 24 px minimum line height) in the pending-freeze row; rerun axe |
| all | 2.5.8 | The "Ending in the next 7 days" checkbox is 16 px, but its label is part of the target | Info | own | none |

### `/admin/memberships/[id]`
States checked:
- Premium 3 months with two payments and an approved freeze;
- Couples Premium with a partner and past invites;
- Class Trial with credits.

| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 1.3.1 Headings | `ExtendCard` always renders its title as level 3 (`aria-level={3}`). Here it comes right after the `h1`; on the member page it sits under the "Extend" `h2`. axe: `heading-order` (moderate) | Low | axe | 3.4: a `headingLevel` prop on `ExtendCard`, set to 2 here |
| all | 2.4.6 Labels | Each payment row's buttons read only "Void" and "Refund", and the same goes for "Cancel freeze" and "Remove". A screen reader's button list shows several identical names; only the dialog text says which payment | Low | own | 3.4: decide. Either add visually hidden context after the visible text (e.g. the amount and date), which keeps 2.5.3, or accept |
| all | 3.2.4 Consistent identification | Decision 4 ("Withdraw") reaches the admin side too: the "Revoke" buttons, "Revoke this invite?" and "Revoke invite" in `row-actions.tsx` and `trainers/invite-forms.tsx`, the results "Invite revoked.", and the `Revoked` invite badge. Audit action names and enums stay | Low | own | 3.4 (decision 4) |
| all | 2.4.2 | Titled "Membership" on every membership; same reasoning as the member page | Low | own | (see `/admin/members/[userId]`) |

### `/admin/payments`, `/admin/users`, `/admin/trainers`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | — | Passed: no axe results. The text links in payment rows pass through the spacing exception. The self-demotion dialog and the trainer invite dialog pass. The pending-focus loss from Save and Send invite is in the Shared row | Info | own | none |

### `/`
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | — | Passed signed in and signed out: no overflow, no axe results, one `h1`, outline focus. Targets are 29 px (wordmark), 36 px (header) and 44 px (hero) | Info | own | none |

### Not-found UI
Checked on an unknown URL, signed in and signed out, and on an unknown membership id (the UI
non-admins also get on admin URLs).

| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| all | 1.3.1 / 2.4.1 / 2.4.2 | This is Next's built-in 404; there is no `src/app/not-found.tsx`. Problems:<br>• no `<main>` (axe: `landmark-one-main`, `region`), so the 3.2 skip link has no target here;<br>• an `h1` "404" followed by an `h2` "This page could not be found.";<br>• the title "404: This page could not be found." has no app name;<br>• no link back, and no styling from our tokens | Low | axe + own | 3.4, or with the skip link in 3.2: `src/app/not-found.tsx` built from the shared components (`Main`/`PageContainer`, `h1` "Page not found", a link home, `metadata.title`) |

### Mobile Sheet (admin)
| Viewport | Criterion | Finding | Severity | Source | Fix step |
|---|---|---|---|---|---|
| < 768 | 2.4.3 | The Close button is shown top right but comes last in Tab order (after Sign out); focus starts on "View account". The order is still logical | Info | own | none |

### Summary for review (3.1b)
- axe found three new rules:
  - `target-size` on the pending freezes;
  - `heading-order` on membership detail;
  - `landmark-one-main` and `region` on the not-found UI.
- Medium, from own checks and axe:
  - `SubmitButton`'s pending `disabled` drops focus to `<body>` on every form;
  - dialogs are cut off on landscape phones;
  - the pending freezes' stacked links are too close together.
- Decisions needed:
  - identical row button names ("Void", "Refund");
  - detail page titles (recommended: accept);
  - whether the not-found page comes with the skip link (3.2) or in 3.4.
- Decision 4 grows: "Withdraw" on the admin side, and "/month" in the admin plan list.
