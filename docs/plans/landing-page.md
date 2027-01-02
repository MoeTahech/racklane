# Plan: Public landing page

Branch: `feat/landing-page`, from `main` at `560a6db` (PR #45 merged). Going-live step 9 in
`docs/spec.md` ("Logo and landing page"). Approved 2026-12-28.

Researched against the Next.js 16.4.6 docs in `node_modules/next/dist/docs/` (`use cache`,
`use cache: remote`, `cacheLife`, `connection`, `io`, Image, `opengraph-image`, "Preserving UI
state"), the Next source, and Vercel's Runtime Cache and Image Optimization limits.

## Context

`/` is a headline, one sentence and two buttons, and it promises phone check-in and class booking, which
don't exist. This PR replaces it with the decided design in `design-kit/landing/` (ignored by Git
through `.git/info/exclude`): opening, "Pick your spot", "Build your plan" with the Day Pass strip,
the membership story, the ending and a small footer. The reference is a picture of the result: we
rebuild it with our components and tokens. No new dependency, no migration.

## Decisions

### Data

| # | Decision |
|---|---|
| 1 | **No database at build time.** Each component that needs plans or hours sits in its own `<Suspense>` and starts with `await connection()`, before the cached read. `connection()`, not `io()`: it waits for a real visit, so a prefetch of `/` doesn't query either. The rest of the page is in the static shell. **Proof:** a build with `DATABASE_URL` at `127.0.0.1:1` (step 5). CI's `check` job has no Postgres, so it repeats the proof on every PR. |
| 2 | **Fallbacks have the final size** because they are the same components with no data: the pass with empty values, the segments as plain text, the hours row with reserved lines (1 from 848 px, 3 below). Not from `md`: the longest status ("Closed now, opens tomorrow at 06:00") doesn't fit beside the hours there. |
| 3 | **Read model:** new `src/lib/services/memberships/public-offer.ts`. A separate file, so "every function in `queries.ts` checks the user first" stays true. `readPublicOffer()` returns only `plans`, `dayPassCents`, `timeZone` and `openingHours: { weekday, opensAtMin, closesAtMin }[]` (through `getGymClock`). One plan is `{ name, classAccess, intervalMonths, priceCents, maxMembers, maxFreezeDaysPerYear }`; its type is defined in `plan-builder.ts` (client-safe) and the read model returns it. **The query does the filtering and the ordering:** active, `BASE`, `RECURRING`, open access, not a trial, in USD, for 1 or 2 people, classes `NONE` or `UNLIMITED`; ordered by `sortOrder`, then name. It selects no id, slug, Stripe field or description, reads no user or session, and takes no arguments, so a visitor can't create new cache entries. |
| 4 | **Cache:** `getPublicOffer()` wraps it with `"use cache: remote"`, `cacheLife("hours")` and `cacheTag("public-offer")`. Plain `use cache` is per instance memory on Vercel, so it could still mean one query per visit; `remote` uses Vercel's Runtime Cache, shared by all instances in `fra1`. Result: about one read of the three tables per hour, however many visits. After an hour the next visitor gets the cached copy while it refreshes; after a day without visits it reloads first. A deploy starts empty. Locally it is in memory. |
| 5 | **Staleness is accepted.** Nothing in the app edits plans or hours yet, so a change made in SQL shows within an hour of traffic, a day at most. A future plan editor calls `updateTag("public-offer")`. The front desk always charges the database price. |
| 6 | **A failed read is never cached, and its details never reach the logs.** Next logs an error thrown inside a `use cache` function in full in production, and Prisma's message can contain the database host. Outside the cache only a generic "Error" arrives, so a wrapper there can't log the class. So `getPublicOffer()` catches inside the cached function and throws a new plain `Error("[landing] offer not loaded: <error class>")`, without `cause`. Next logs that one, also when a background refresh fails. A small wrapper outside (`loadPublicOffer()`) only returns null and logs nothing. If a background refresh fails, the last good copy stays. With no copy, visitors see the fallback for up to 8 s (the connection timeout), then the message in decision 8. |

### Plans and prices

| # | Decision |
|---|---|
| 7 | **Choices come from the plans,** in pure functions in `src/lib/memberships-ui/plan-builder.ts`. They take the read model's list as it is, already filtered and ordered (decision 3), and don't check it again: the first plan that matches a choice wins. Lengths are the intervals that exist (1, 3 and 12 in the seed). Start: one person, gym floor, 3 months. The pass title is the 1-month plan's name ("Basic"), else the plan's own name. |
| 8 | **Missing plans.** An option with no plan for the current choice stays visible but disabled; this is what makes Couples monthly only, with no special case. The wanted length is kept, so going back to "Just me" restores it. No plan at all, or a failed read: "Ask at the front desk for our plans and prices." in the same space, with the account button. Day Pass inactive: no strip. Failed read: the strip without a price. **Price in view on phones:** below `md`, in windows at least 500 px high, the top 148 px of the pass (mark, name, length, price) stay at the bottom of the screen while the visitor chooses. It is the pass itself, sticky (`peeking-pass.tsx`), and settles into its place. Focus inside it puts it back first, so its button is never below the screen. The choices have a scroll margin, and keyboard focus scrolls to them from the script, because Firefox doesn't scroll to a choice that is only partly covered; a tap never scrolls. It starts with the script, and never while a part of the pass smaller than that is on screen, so nothing visible jumps. No peek in the fallback or the front-desk message. |
| 9 | **Integer cents.** Monthly price = total / months, rounded **up** to the cent, so it is never understated. Saving = whole percent against the 1-month plan with the same choices, rounded **down**, shown from 1%. The exact total is always shown. The seed gives 10% and 20%. |
| 10 | **`formatDollars(cents)`** in `money.ts`: `$27`, `$27.50`, `$1,200`. Integer check as in `formatMoney`, which doesn't change. The line under the choices always says "Prices are in US dollars." followed by "You pay at the front desk.", or for two people, as long as every plan for two is for 1 month, "Couples plans are paid month by month." |
| 11 | **The example receipt's $81 also comes from the offer** (one person, gym floor, 3 months), and is left out when that plan is missing. |

### Open or closed

| # | Decision |
|---|---|
| 12 | **Pure rule** `openingStatus(now, { timeZone, openingHours })` in new `src/lib/opening-hours.ts` (client-safe, built on `zonedParts` and `localMinutes`): open when `opens <= minute < closes` on the local weekday. Texts: "Open now, until 23:00", "Closed now, opens at 06:00" (later today), "Closed now, opens tomorrow at 06:00" (the next local day, also after closing time), "Closed now, opens Monday at 06:00" (further away). Closing at 1440 reads "until midnight"; days that join at midnight count as one opening; all week 0 to 1440 is "Open 24 hours". `openingHoursLines` groups equal neighbouring days ("Monday to Saturday 06:00 to 23:00"). No hours: "Ask at the front desk for our opening hours." |
| 13 | **No mismatch, no stale tab.** The server passes its current minute as a prop. The client reads the time through `useSyncExternalStore`: the server snapshot is that prop, so hydration matches, then it switches to the browser's minute. It updates every 30 s and on `visibilitychange`. A hidden `<Activity>` stops the timer and coming back refreshes it. |

### Page and header

| # | Decision |
|---|---|
| 14 | **Route group `src/app/(landing)/`** holds the page, its sections, photos and `opengraph-image.jpg`. The URL stays `/`. In `src/app/` itself, the image would become the preview of every page, member and invite pages included. |
| 15 | **One `SiteHeader`, switched by a marker.** Inside `<header>`, behind `<Suspense fallback={null}>`, a client `HeaderLook` renders `<span hidden data-header-look="top\|filled\|scrolled">` only when `usePathname() === "/"`. A block in `globals.css` styles `header:has(> [data-header-look])`, so the header's classes don't change on any page. This isn't the `body:has(...)` the owner ruled out: the marker belongs to the root layout, which is never hidden, and it goes when the path changes. On other pages nothing is rendered, so their markup stays the same. The marker is in `/`'s static shell, so the look doesn't flash; for that its boundary stays below 500 bytes, above which React sends it after the page. |
| 16 | **Bar behaviour:** `absolute` at first, `fixed` once the script runs, so without JavaScript it scrolls away instead of covering text. An inline script does this while the page is parsed, so a reload halfway down shows the right bar at once. Past 8 px it is filled with `header`, because the photo's shade scrolls away under it and the man's face would be behind its text; past 60 px it shrinks to 740 px. Signed out, from `md`: The gym, Plans, Membership, then Sign in and Join. Signed in: today's nav. Focusable elements and sections get a scroll margin, so the bar never hides focus. |
| 17 | **Signed-in visitors:** `LandingActions` (`getCurrentUser()` behind `<Suspense>`) is used in the opening, pass and ending. Signed in, it is one "Go to your account" link. The fallback stays empty at the same height, so no wrong button flashes. "See plans" is static. |
| 18 | **Without JavaScript,** streamed content never appears: React needs a script to put it in place. So the fallbacks carry `<noscript>`: Create an account and Sign in, the header links (only on `/`, from the page itself: `no-script-links.tsx`), "Turn on JavaScript to see our prices, or ask at the front desk.", and the same for the hours. Real prices can't show without JavaScript unless the whole page became dynamic. |

### Look

| # | Decision |
|---|---|
| 19 | **Tokens,** the same in `:root` and `.dark` (the contrast test needs both; nothing sets `.dark`): `landing` #111113, `-foreground` #ffffff, `-muted` #c4c4cb, `-surface` #1b1b1f, `-border` #3a3a41, `-accent` #ff8a57, `-photo` #737373, `-hover` #ffd2ba, `-open` #4ade80, `-ice` #7dd3fc, `-pass-1..3` #8a2a12 #4b1a1d #1a1517, `-lane-1..5` #ff8c42 #ffb878 #e84018 #ff543c #ffffff, `-glow-1..3` #ff5c1e #c81846 #ffa03c. `primary`, `ring`, `header-*`, `card` and the status tokens are reused. The canvas reads its colours with `getComputedStyle`. |
| 20 | **Text over photos.** `landing-photo` is the lightest grey allowed behind small text; white on it is 4.74:1. Behind large titles, such as the headline, the limit is 3:1: `landing-title-photo` #949494, white on it is 3.03:1. Both are in the contrast test. Shades are gradients of `landing`, the reference's own in the opening. The man stays as bright as in the reference: the photo's brightest highlights are softened (to about 150 of 255) instead of a darker shade behind the headline. Step 11 measures the real pixels behind the text against both. Small text over photos is white: the reference's #ececef is only 4.02:1 there. |
| 21 | **`DisplayTitle`** (`src/components/display-title.tsx`): `as` (`h1`, `h2`, `h3`, `span`) and `size` (`hero`, `ending`, `section`, `item`, `panel`, `panel-open`). It is the one new user of `display-heading`, for the landing page only; CLAUDE.md records it. Every size has `will-change-transform`: its own layer gives the title greyscale edges on Windows instead of ClearType's coloured ones; small text keeps the normal rendering. Figures use `StatValue` with a new `xl` size and `inherit` tone. A step that needs another title or figure size adds a named size to the component, never a text size through `className`. |
| 22 | **Shared pieces:** `Button` gets a `landing-outline` variant and an `xl` size (54 px); new `SegmentedControl` (native radios in a `fieldset`). Badges are `Badge` variants of their own since the app's status labels changed. |
| 23 | **Photos:** `next/image`, static imports, `fill` inside boxes with a fixed size, and `sizes` per photo. Only the opening's man (`loading="eager"`, `fetchPriority="high"`) and the 13 KB wall behind him load first; the rest are lazy. The man has alt text, the others `alt=""`. Everything is same-origin, so the CSP doesn't change. |

### Motion

| # | Decision |
|---|---|
| 24 | **Opening (the owner's answer, 2026-12-28): no text entrance.** Headline, text, buttons and man are visible from the first paint. When the script starts, the lanes fade in and the layers follow scroll and pointer. The lanes fade in over 0.3 s, because they start only after hydration and a longer fade makes the opening build up in steps. The lanes are at half strength behind the header's links and the words (`mask-opening-lanes` in `globals.css`), and the ending's shade is stronger than the reference's: a white lane at full strength is as light as the words. The photo stays as it is. |
| 25 | **Other entrances** are set by the script, only on blocks still below the viewport, so nothing visible disappears (`Entrance` in `landing-motion.tsx`). A block shows for good once the page reaches or passes it, at once when something in it gets focus, and always in print. The orange lines above the ending's steps rise with their block, they aren't drawn one by one as in the reference. |
| 26 | **`LightLanes`:** one client component on `<canvas aria-hidden>`, used twice (`shape="opening"\|"ending"`). One shared `requestAnimationFrame` loop (`frame-loop.ts`) also drives parallax and the plan card's tilt (mouse only; the story's cards don't tilt). It runs only while a subscriber is on screen, the tab is visible and motion is allowed. Pixel ratio at most 1.5. Cleanup, which a hidden `<Activity>` triggers too, cancels the frame, observers and listeners and sets the canvas to 0 x 0. Reduced motion draws one still frame, redrawn on resize. |
| 27 | **Smooth section scrolling** is set on `<html>` by the landing page's client component, with `data-scroll-behavior="smooth"` so Next turns it off for route changes, and removed in cleanup. |
| 28 | **Story:** the server sends a plain `<ol>` of four steps, each with heading, text, photo and example card. The script pins it only when motion is allowed and the window is at least 768 x 500, or at least 620 high when narrower. So 870 x 530 is pinned as in the reference, while phones in landscape and 1440 x 900 at 200% zoom get the list. The height is `100svh`, measured on an element, so a phone's address bar never switches the form. An inline script at the start of the section decides while the page is parsed (`story-pin.ts`), so the page has its final height before the browser restores a scroll position or jumps to `#join`; the component repeats the decision when the size or the motion setting changes. |
| 29 | **Story, accessibility.** Pinning only restyles the same elements; no text gets `visibility: hidden`, so a screen reader always reads all four steps in order. Pinned headings hold a button that scrolls to the step, also on keyboard focus. Every card shows "Example". Its dates have no year, so they don't age. The section's heading, "Your membership", is visible above the list and only for screen readers while pinned, as the reference has none there. |
| 30 | **Panels:** four buttons with `aria-pressed`; hover, focus or click opens one. The script hides the closed panels' text only visually. Phones get the swipe row with all text shown. The photos are no darker than in the reference; two sizes keep the titles over the shade instead: phone panels are always 400 px high (the reference shrinks them below 400 px of width), and the open title also follows the window's height. |

### Text and preview

| # | Decision |
|---|---|
| 31 | **Text** follows the reference, which mentions neither check-in nor booking. "Gym floor and classes" and "Classes: Unlimited" stay: they describe the plan, and nothing says you can book. New layout description: "Memberships with a free first day, freezes on longer plans, and every receipt in your account." The footer keeps "Prototype with sample prices and hours. Photos: Unsplash and Pexels." |
| 32 | **Link preview:** `opengraph-image.jpg` with `opengraph-image.alt.txt` (without the app name: the app-name test doesn't scan `.txt` files), and `openGraph` on the page (title "Train today. First day free.", description, `siteName: APP_NAME`). `metadataBase` in the root layout is `env.BETTER_AUTH_URL`, so the image URL is right on each deployment. The tab title stays the app name. Staging protection and `noindex` don't change, so outside services can't fetch a staging preview; we check the tags and image signed in. |

### Changes after looking at the page

| # | Decision |
|---|---|
| 33 | **The owner's changes of 2026-12-29,** between steps 10 and 11. Where they differ from a decision above (2, 12, 20, 23, 30, 31, 32), they win. |

- **Headline:** "Own your lane." / "Get stronger." instead of "Train today." / "First day free.", also in the
  metadata and the preview image. The first line is now the widest: 14.3vw below `md`, which leaves 16.8 px beside
  the full stop at 320 px. Below it: "**Your first day is free.** Create an account and train until we close. No
  payment needed."
- **Status:** a pill above the headline, "Open now" in green or "Closed now" in white, then the time.
  `openingStatus` returns `label` and `detail` apart, and null without hours: then there is no pill, and the front
  desk sentence is in the hours row. Below 360 px it is under the buttons, because it would cover the man's face.
  Its space is there from the start and stays empty without hours. The longest text, "Closed now opens Wednesday
  at 06:00", fits on one line on a 320 px phone, because the text shrinks from 15 to 13 px there. In a window
  that narrow with a scrollbar it wraps inside the pill.
- **Hours:** days in `landing-muted`, times in semibold white, 16 px; two lines below `md`, one from there.
  `openingHoursLines` returns `days` and `hours` apart.
- **Panels:** a fifth one, "Classes", "Train in a group, led by a coach.". It promises nothing about booking. The
  open panel grows 3.4 times as wide, and closed titles are 16 to 26 px. The texts are 15 to 17 px and as wide as
  the open panel allows, so none is cut off or wraps from 768 px and the closed titles stay at one height.
- **Story:** another photo for "Know where you stand". It is a portrait, so its `sizes` follow the frame's width.
- **Lanes:** also dimmed to half from the headline down, up to 78% of the width, because "LANE." ends beside the
  man's neck. Next to his face they stay bright. Below 360 px the shade over the photo reaches higher, because the
  words do.

Lowest contrast behind the letters, lanes moving, 14 to 20 moments with the mouse in all four corners (Chrome,
signed out; phones without a mouse). Needed: 3:1 for the headline, 4.5:1 for the rest.

| Window | Headline | Small text in the opening | Header |
|---|---|---|---|
| 320 x 640 | 3.98 | 8.59 | 5.32 |
| 320 x 640, with a scrollbar | 3.40 | 6.10 | 5.32 |
| 390 x 664 | 7.37 | 8.90 | 5.45 |
| 870 x 530 | 3.69 | 10.01 | 6.22 |
| 1366 x 717 | 3.50 | 10.74 | 7.19 |
| 1440 x 900 | 5.57 | 10.74 | 8.05 |

New panel: title at least 4.98:1, text at least 7.50:1 (390, 768, 870, 1366 and 1440 px wide).

### Final changes (step 11)

| # | Decision |
|---|---|
| 34 | **Pause button** (`pause-button.tsx`) for the lanes: they start by themselves and don't end, so WCAG 2.2.2 asks for a way to stop them, and reduced motion alone isn't one. One `Button` in the opening and one in the ending share the state in `frame-loop.ts`, which lasts until a reload. The name changes ("Pause background motion", "Play background motion"), so there is no `aria-pressed`. Since PR 6 of `tighter-pages.md` the membership card has the same button and shares that state. |
| 35 | **Forced colours:** `DisplayTitle` has a line height of 1.2 there, because the background Windows draws behind each line of the headline covered the sentence below it. **Print:** the `pinned` variants apply only `@media not print`, so the story prints as the plain list. |

- **Paused,** both canvases show the frame of the moment it was pressed, also after scrolling away, a resize, or leaving
  the page and coming back. Playing goes on from that frame. Parallax and the card's tilt keep following the visitor, and
  the loop rests when they do.
- **Place:** the free space under the section's last line, at the container's right edge, so it moves nothing when it
  arrives. It isn't in the server's HTML and isn't there with reduced motion. 40 px, 44 px on touch.

### Polish round (2026-12-29)

| # | Decision |
|---|---|
| 36 | **The owner's second round.** Reference: `design-kit/landing-round-2/`. It replaces the footer text in 31 and the Day Pass strip's layout, and where it differs from another decision above, it wins. |

- **Glow:** `landing-glow.tsx`, a server component around the panels and the plans: three soft gradients and nine still
  lines, hidden from screen readers, without script or motion. It fades in over 220 px, so the opening has no edge under
  it. The wrapper must never clip with `overflow-hidden`: as a scroll container it would stop the pass from sticking on
  phones (decision 8). The lines are weaker below `md`, and hidden in print and forced colours.
- **Freeze step:** another photo, a portrait like the first step's, with the same `sizes`.
- **Day Pass strip:** "Used your free day? A Day Pass lasts until closing. Pay at the front desk.", and a "How to join"
  link beside the price. The link is also there in the fallback and after a failed read, in the same place. Below `md` the
  words sit low in the photo with the price and the link on one row under them, 300 px high in total. The photo shows its
  middle at every width now, and the shade comes from below on phones.
- **"How to join"** (`HOW_TO_JOIN` in `nav.ts`) goes to the ending's title and steps, not to the section's top: from there
  the mark would push the steps and the button out of a low window.
- **Footer:** the wordmark with "Your first day is free.", "Opening hours", "Visit us" with a sample address, and
  "Explore", a nav with the page's sections and "How to join". Four columns from `md`, two below. The note reads "Prototype
  with sample prices, hours and address. Photos: Unsplash and Pexels." The hours come from the same cached read as the
  opening's (`gym-hours.ts`), in their own `<Suspense>`, with the same two sentences when there are none or no JavaScript.

Lowest contrast (Chrome, `next dev`, text hidden, brightest pixel behind each text; the strip at nine scroll positions, so
the photo drifts). Needed: 4.5:1 for small text, 3:1 for the strip's title and price.

| Window | Small text on the glow | Small text in the strip | Title and price in the strip |
|---|---|---|---|
| 320 x 640 | 5.82 | 8.69 | 5.09 |
| 390 x 760 | 5.91 | 11.87 | 6.78 |
| 600 x 800 | 8.10 | 11.97 | 6.78 |
| 767 x 1024 | 10.30 | 12.41 | 6.58 |
| 768 x 1024 | 6.73 | 9.81 | 4.78 |
| 1024 x 768 | 10.31 | 11.36 | 6.93 |
| 1366 x 717 | 10.31 | 12.23 | 6.97 |
| 1920 x 1080 | 10.54 | 12.19 | 6.97 |

Small text in the footer: at least 8.16:1.

## Files

- New in `src/app/(landing)/`: `page.tsx` and `landing-actions.tsx` (moved from `src/app/`, with the
  test), `opening.tsx`, `opening-status.tsx`, `gym-panels.tsx`, `plans-section.tsx`,
  `plan-builder.tsx`, `plan-pass.tsx`, `membership-story.tsx` (with `story-steps.tsx`,
  `story-pin.ts` and `example-cards.tsx`), `ending.tsx`, `landing-footer.tsx`,
  `landing-motion.tsx`, `photos/` (with `SOURCES.md`), `opengraph-image.*`.
- The lanes (`lanes.ts`, `light-lanes.tsx`, `frame-loop.ts`, `pause-button.tsx`) were written here too and moved to
  `src/components/lanes/` for the membership card (PR 6 of `docs/plans/tighter-pages.md`).
- New shared: `src/components/{display-title,segmented-control}.tsx`,
  `src/components/layout/header-look.tsx`, `src/lib/opening-hours.ts`,
  `src/lib/memberships-ui/plan-builder.ts`, `src/lib/services/memberships/public-offer.ts`.
- Changed: `src/lib/{money,time}.ts`, `src/app/{layout.tsx,globals.css}`,
  `src/components/layout/{site-header,signed-out-links}.tsx`, `src/components/ui/button.tsx`,
  `src/components/stat-tile.tsx`.
- Reused: `Main`, `LogoMark`, `Wordmark`, `StatusBadge`, `getGymClock`, `zonedParts`,
  `localMinutes`, `renderMarkup`, `renderServerMarkup`.

## Steps

One step per conversation. Each step runs `npx tsc --noEmit`, `npm run lint` and only the test files
it touched (in PowerShell), then **stops before committing**. After adding or moving a route, run
`npx next typegen` first. The owner runs the full suite and one build before the push.

### Step 1: docs. **Sonnet**
- Save this plan. `docs/spec.md`: a "Landing page" section (sections, data rules, what it may
  promise) and a link from Going live step 9.
- Tests: none.

### Step 2: pure helpers. **Sonnet** (rules are fixed in decisions 7 to 10 and 12)
- `formatDollars`; a minutes-to-`HH:MM` helper in `time.ts`; `opening-hours.ts`; `plan-builder.ts`,
  which also defines the type of one plan (decision 3).
- `money.test.ts`: whole dollars, cents, thousands, 0, non-integer refused; `formatMoney` unchanged.
- `opening-hours.test.ts`, in Beirut time: Monday 05:59, 06:00, 22:59, 23:00; Saturday 23:30 opens
  tomorrow at 08:00; Sunday 07:59, 20:00, 23:30; Monday 00:00; closing at midnight; joined days; a closed day;
  no hours; both clock changes; a host in another time zone; grouped lines.
- `plan-builder.test.ts`: all 8 seed combinations (name, monthly, total, saving, classes, freeze days);
  Couples 3 and 12 months disabled; the kept length; a missing plan; a 6-month plan; two plans for
  one choice (the first in the list wins); uneven division; no plans.

### Step 3: public read model. **Opus** (public, cached, no auth)
- `public-offer.ts` (decisions 3, 4 and 6).
- `public-offer.test.ts`, on the test database: exact keys at every level; each filter leaves its
  plans out (inactive, add-on, one-time, no open access, trial, non-USD, class credits; a plan for more
  than 2 people can't be stored, `plans_max_members_check`); order by `sortOrder`, then name; a
  missing Day Pass; no settings row; works with no session and never calls the auth guards;
  `cacheLife("hours")` and the tag are set. A failed read: the error thrown by `getPublicOffer` holds
  the error class, none of the original message, and has no `cause`; `loadPublicOffer` returns null
  and logs nothing.

### Step 4: tokens and shared pieces. **Sonnet**
- Tokens (19), `DisplayTitle`, `StatValue`, `Button`, `SegmentedControl`. Copy the photos to
  `src/app/(landing)/photos/`, and save the list in `design-kit/photo-sources.txt` as `SOURCES.md`
  next to them.
- `theme-contrast.test.ts` pairs. Text (4.5): foreground on `landing`, `-surface`, `-photo` and
  `-pass-1`; muted on `landing`, `-surface`, `header` and `-pass-1`; accent on `-surface`; `landing` on
  foreground; `primary-foreground` on `-hover`. Large text and non-text (3): `primary` on `-pass-1`;
  `ring` on `landing` and `-surface`; `-open` on `landing`; `-ice` on `header`.
- Component tests for the new pieces: heading level, legend, disabled radio.

### Step 5: route group and opening. **Opus**
- Move the page and its test; update the paths in `layout.test.tsx` and `page-titles.test.ts`.
- `opening.tsx` (no lanes yet), `opening-status.tsx`, `LandingActions` with `<noscript>`. This is the
  first photo, so check here that Vitest renders `next/image` with `fill`.
- Tests: signed-in and signed-out links; the shell has headline, text and photo but no hours and no
  account link outside `<noscript>`; the first client render equals the server text; the failed read.
- **Proof build,** the one extra build in this plan:
  ```powershell
  $env:DATABASE_URL = "postgresql://nobody:nothing@127.0.0.1:1/none"
  $env:DIRECT_URL = $env:DATABASE_URL
  npm run build
  ```
  It must exit 0, list `/` as partially prerendered, and give a shell with the headline and no hours.
  `npm run start` with this URL, visited signed out, shows the front-desk message, and the server
  output has the `[landing] offer not loaded: …` line but never `127.0.0.1`. With the real URL it
  shows the hours. Use a new terminal afterwards, so the fake URL is gone.

### Step 6: panels, ending, footer, preview. **Sonnet**
- `gym-panels.tsx`, `ending.tsx`, `landing-footer.tsx`, the preview files, `openGraph`,
  `metadataBase` and the new description.
- Tests: four panels with text in the server markup; one `aria-pressed="true"`; three steps; one
  account link; the footer; metadata without "check-in" or "booking"; the tab title unchanged.

### Step 7: plan builder and Day Pass. **Opus**
- `plans-section.tsx`, `plan-builder.tsx`, `plan-pass.tsx`, the "See plans" link, and a polite live
  region that reads the result ("Basic, 3 months: $27 a month, $81 in total").
- Tests: markup for the start choice, two people and classes; disabled radios; no plans; failed read;
  no Day Pass; fallback and result share the same layout classes and the fallback holds no price;
  signed-in pass.

### Step 8: membership story. **Opus**
- `membership-story.tsx` as the plain list, then the pinned mode, the example cards and the $81.
- Tests: server markup is a list of four with headings, text, photos and "Example"; no button before
  pinning; the pure functions for "can pin" and scroll position to step; no $ when the plan is missing.

### Step 9: header. **Opus** (touches every page)
- `header-look.tsx`, the landing classes, section links, `<noscript>` links, scroll margins.
- Tests: on `/` the marker and section links when signed out, today's nav when signed in; on
  `/sign-in`, `/account` and an admin path no marker and the same links and classes as before.
- By hand: go from `/` to `/sign-in` and back with links and with Back, scrolled and not; compare
  `/sign-in`, `/account` and an admin page with screenshots taken before the step.

### Step 10: lanes and motion. **Opus**
- `frame-loop.ts`, `light-lanes.tsx`, `landing-motion.tsx`: parallax, tilt, entrances, count-up,
  button hover fill, smooth scrolling.
- `SegmentedControl`: the highlight slides to the selected option, as in the reference.
- Tests: the loop with a fake `requestAnimationFrame` (starts with the first subscriber, stops with
  the last, on a hidden tab and with reduced motion; cleanup leaves nothing); lane geometry stays
  finite; the canvas is `aria-hidden`.

### Step 11: checks, measurements, final docs. **Opus**
- **By hand** (Playwright MCP, then the owner's phone): 320, 390, 870 x 530, 1440 x 900, 200% zoom,
  keyboard only, forced colours, reduced motion, JavaScript off, `scripts/axe-audit.js` at 390 and
  1440 (story pinned and as a list). Compare with `design-kit/landing/screens/`.
- **Layout shift:** no layout-shift entry when the hours, prices and buttons arrive.
- **Text over photos:** screenshot with the text hidden, brightest pixel behind each text, compared
  with `landing-photo`, or `landing-title-photo` for large titles.
- **Lanes with a 4x CPU slowdown:** `next start` in the installed Chrome, CDP
  `Emulation.setCPUThrottlingRate` at 4, 10 s each on the opening and the ending, at 1440 x 900 and
  390 x 844 (pixel ratio 3), still and while scrolling. Target: 95% of draws within 12 ms and 95% of
  frame gaps within 34 ms, and no draws with the canvas off screen, the tab hidden or another route
  open. If it misses, cut in this order: segments per streak, lanes, pixel ratio 1, 30 fps. Record the
  numbers here.
- **Docs:** as listed below.

**Results on 722b235** (production build, 2026-12-29):

- Text over photos: headline at least 3.16:1, small text at least 7.9:1, header at least 4.9:1, also signed in as an
  admin.
- Axe: no violations at 1440 x 900, 390 x 844 and 390 x 600.
- Checked by hand: keyboard at 720 x 450 (200% zoom), reduced motion, JavaScript off, and Firefox 162, where a reload
  and Back keep the place.
- Layout shift: only the header changing its own width on scroll.

**Results of the final changes** (Chrome, production build; in `next dev`: forced colours, print, and the paused frame
count and scrolling):

- Pause button at 320 x 640, 390 x 664, 870 x 530 and 1366 x 717, in the opening and the ending: at least 6 px from any
  text or button, icon at least 17.6:1, focus ring at least 3.7:1, no layout shift.
- Paused: no frame and no stroke while still. The same frame after scrolling, and after `/sign-in` and Back. A reload
  starts the lanes again.
- The CSS for screens is the same as before the `pinned` change, compared rule by rule.
- The build with the fake `DATABASE_URL` passes, without the "CJS module can't be async" warning.

**Speed of the lanes** (production build, 2026-12-29). The target is met in the ending and still missed in the opening.
Nothing was cut. Chrome 159 in a visible window over CDP, 4x CPU slowdown, 4 seconds per case instead of the 10 above,
one run each. The 95th percentile, with the median in brackets:

| Size | Section | Page | Draw before | Draw after (target 12 ms) | Gap before | Gap after (target 34 ms) |
| --- | --- | --- | --- | --- | --- | --- |
| 1440 x 900, pixel ratio 1 | Opening | Still | 63.8 ms (35.4) | **14.0 ms** (10.8) | 66.9 ms (49.4) | 17.5 ms (16.7) |
| 1440 x 900, pixel ratio 1 | Opening | Scrolling | 68.3 ms (42.4) | **24.9 ms** (16.5) | 133.5 ms (79.7) | **66.8 ms** (49.9) |
| 1440 x 900, pixel ratio 1 | Ending | Still | 50.7 ms (31.6) | 10.3 ms (7.9) | 50.1 ms (33.3) | 16.9 ms (16.7) |
| 1440 x 900, pixel ratio 1 | Ending | Scrolling | 49.0 ms (30.7) | 9.5 ms (8.0) | 66.6 ms (49.9) | 33.2 ms (16.7) |
| 390 x 844, pixel ratio 3 | Opening | Still | 42.8 ms (33.6) | **12.6 ms** (10.1) | 50.1 ms (33.3) | 17.3 ms (16.7) |
| 390 x 844, pixel ratio 3 | Opening | Scrolling | 73.6 ms (42.1) | **21.9 ms** (14.6) | 116.6 ms (66.7) | **66.6 ms** (33.3) |
| 390 x 844, pixel ratio 3 | Ending | Still | 61.3 ms (35.3) | 9.3 ms (8.0) | 66.7 ms (33.4) | 16.9 ms (16.7) |
| 390 x 844, pixel ratio 3 | Ending | Scrolling | 45.3 ms (31.0) | 9.7 ms (8.3) | 66.5 ms (49.7) | 17.6 ms (16.7) |

Bold misses the target.

- **Cause:** a frame has about 3,000 strokes, and each set a new `rgba()` text as its colour, which the browser parses.
- **Fix:** the colour is set as `rgb()` once per line and per streak, and the strokes fade with `globalAlpha`. The
  picture is the same: on a dark background, no pixel differs by more than 4 of 255.
- **A harsh test:** the target was measured on a slow laptop (Intel Core i5-6300U, HD Graphics 520) with a 4x slowdown on
  top. A real phone is checked on staging.
- "Draw" is the script's part of a frame. While the opening scrolls, the gap is much longer than that, so part of the
  time goes to something other than drawing the lanes. Not looked into.
- Nothing is drawn while paused, off screen, with a hidden tab or on `/sign-in` (checked before the fix).
- Left as it is: where the canvas only touches the window's edge, it still draws; one pixel further, it stops.

## Verification before the push (owner)

1. `npm test`, then one build. Run it with the fake `DATABASE_URL` from step 5, so it proves the final
   page too.
2. `npm run start` with the real database: change every builder option; sign in and check that every
   account button changed.
3. Open each link in `src/app/(landing)/photos/SOURCES.md` and confirm its licence (see Photo rights
   under Risks).

After the merge, on staging, signed in to Vercel: `/` still sends `X-Robots-Tag: noindex, nofollow`,
`og:image` points at the staging host and opens, and a second visit runs no new plan query in Neon. On a
real phone, the lanes run smoothly in the opening and the ending, still and while scrolling.

## Docs

- `CLAUDE.md`: the route group, the public offer and its cache tag, `formatDollars`,
  `opening-hours.ts`, `DisplayTitle` as the recorded `display-heading` exception, landing tokens,
  `HeaderLook`, `frame-loop`, "nothing on `/` reads the database while prerendering", and one line in
  the app name rule: a rename also needs a new `opengraph-image.jpg`, which has the wordmark drawn in.
- `docs/security.md`: the public read model (fields, no user data, cached) and unchanged CSP.
- `docs/deploy.md`: landing smoke test, and that SQL changes to plans or hours take up to a day.
- `docs/spec.md`: mark the landing page done.

## Out of scope

Stripe, check-in, class booking, a CMS, analytics, the production deployment, any change to member or
admin pages, a plan or hours editor, new dependencies, and checking previews with outside services
(possible only once a public deployment exists).

## Known gaps

- **Back after a section link.** In Chrome, when the visitor follows a section link, scrolls on, opens another page
  and comes back with Back, the page can return to the section instead of the place they had scrolled to.
- **A plan the builder can't reach.** If plans are switched off so that the only plan for two people differs from the
  start choice (one person, gym floor) in both people and classes, both ways to it are disabled and its price never
  shows. The seeded plans don't have this. A future plan editor has to handle it.
- **Printed pages repeat the header.** The fixed bar is on every printed page, over the text there. The "Skip to
  content" link isn't printed.

## Risks

- **Lanes on slow phones.** The lanes draw about 3,000 strokes a frame. With a 4x CPU slowdown the opening still
  misses step 11's target, most of all while scrolling. A real phone is checked on staging; the cuts are in step 11.
- **Vercel Hobby limits.** The Runtime Cache is paused for up to 30 days past 1M reads a month; visits
  would then query Neon again, behind the same page. Image Optimization includes 5,000 transformations
  a month; past that, new sizes fail. Twelve photos are far below it.
- **Fixed sentences.** "Your first day is free" and "Longer plans cost less each month" are text. Turning off
  the Gym Trial or changing the discounts means editing them.
- **Light edges on overscroll.** Solved: every page is dark now ([`app-look.md`](app-look.md), PR 1).
- **Steps 5 to 9 are unfinished looks.** The page works after each, but only the whole branch is merged.
- **Photo rights.** The repository is public, so pushing the 12 photos publishes them, and the
  preview image too, which shows the man from the opening (`man-row.webp`).
  `design-kit/photo-sources.txt` lists a Pexels or Unsplash source for each of the 12; step 4 saves the
  list as `SOURCES.md` next to the photos. Before the push, the owner opens each link and confirms the
  licence. The four Unsplash entries (`wall`, `dumbbells`, `day`, `s4`) link to the image file, which
  shows no licence, so those need the photo's page on unsplash.com. A photo that can't be confirmed is
  replaced before the push, because a pushed file stays in the Git history. The people in the photos
  are never named, quoted, or presented as members or as recommending the gym.
