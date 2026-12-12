# Plan: Signed-in visitors on guest pages (fix)

Branch: `fix/signed-in-auth-pages`, from `main` at `f1b9ca4` (PR #26 and Dependabot PR #27 merged).

Researched against the Next.js 16.4.6 docs in `node_modules/next/dist/docs/` (`redirect`, streaming
guide "Status codes", "Authentication with Cache Components", `partialPrefetching`, "Adopting
partial prefetching") and `next/dist/server/app-render/make-get-server-inserted-html.js`.

## Context

A signed-in user who opens `/sign-in`, `/sign-up` or `/forgot-password` gets the form, and the
landing page `/` still offers "Create an account" and "Sign in". The three pages never read the
session (only `SiteHeader` does, for display). `src/proxy.ts` only matches `/admin`, `/trainer`,
`/account`, so it never touches them. Goal: `/sign-in` and `/sign-up` send a signed-in visitor on
the server to
where a successful sign-in would go, with no form flash, and `/` shows signed-in visitors one
action to their account.

## How the redirect behaves (from the docs)

- With Cache Components the prerendered shell is sent first, so the response is always `200`
  (streaming guide: "This starts a `200` response even when the shell has no visible UI").
  A `redirect()` inside a `<Suspense>` boundary is therefore a streamed redirect: "this will insert
  a meta tag to emit the redirect on the client side". Next injects
  `<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=…">` (no-JS fallback, 1 s for
  a temporary redirect) and the RSC payload carries the redirect, which the client router follows
  with `replace` (the default outside server actions), so Back does not return to `/sign-in`.
- No form flash: the gate throws before it returns its children, so the form markup is never in
  the stream. The visitor sees the shell (`CenteredPage` + the empty Suspense fallback, as today on
  `/sign-in` and `/sign-up`) and then lands on the target.
- Client navigations (e.g. a "Back to sign in" link) prefetch only the App Shell. `readSessionUser`
  awaits `io()`, so the session read never resolves in a prefetch; the gate suspends there and the
  redirect comes with the navigation's dynamic response.
- Only Proxy could return a real `307`; rejected (decision 5).

## Decisions

| # | Decision |
|---|---|
| 1 | **One helper decides where a signed-in visitor goes.** `afterSignInPath(next)` in `src/lib/auth/redirect.ts` (client-safe): `safeRedirectPath(first(next), "/account")`, taking `string \| string[] \| null \| undefined` (the server gets `searchParams.next` as an array when repeated; `useSearchParams().get` returns the first value, so the helper takes the first too). `SignInForm`, `SignUpForm` and `verificationCallbackURL` switch to it, and the server gate uses it, so both paths agree by construction. |
| 2 | **Hardening: a guest-only `next` falls back to `/account`.** `GUEST_ONLY_PATHS = ["/sign-in", "/sign-up"]` in `redirect.ts` (`/forgot-password` left out after review, see decision 4); `afterSignInPath` returns `/account` when the safe path's pathname, with a trailing slash removed, is one of them (so `/sign-in/` counts too). Without it `/sign-in?next=/sign-up?next=…` bounces once per nesting level (bounded, but pointless). |
| 3 | **`GuestOnly` server component gates each page inside its Suspense.** New `src/app/(auth)/guest-only.tsx`: `async function GuestOnly({ searchParams, children })` awaits `getSessionUser()` (real session read; allowed because signed-out visitors get a normal page) and, when signed in, `redirect(afterSignInPath((await searchParams).next))`; otherwise returns `children`. `searchParams` is awaited only on the signed-in path. Pages become `<Suspense><GuestOnly searchParams={searchParams}><ResetWhenHidden><…Form /></ResetWhenHidden></GuestOnly></Suspense>`. |
| 4 | **`/forgot-password` stays open to signed-in users (reversed after review).** The first version gated it like the other two (`GuestOnly` behind a new `<Suspense>`). Reversed: signed-in users have no change-password form, so forgot password is their only way to change a password, and decision 6 already treats the reset flow as session-free (an expired reset link's "Request a new link" goes there, signed in or not). The page is unchanged from `main`: no gate, no `<Suspense>`, its form in the static shell, and it is not in `GUEST_ONLY_PATHS`, so a `/forgot-password` `next` is kept. Follow-up: a change-password form on `/account`. |
| 5 | **Proxy unchanged.** A cookie-presence redirect there would loop for an expired or revoked session (`/sign-in` → `/account` → `/sign-in`) and lock the user out. `src/proxy.ts` and `docs/security.md` don't change. |
| 6 | **Token pages unchanged.** `/reset-password` (Better Auth resets the token's account, session or not), `/verify-email` and the invite pages act on a specific account's link and already handle a signed-in visitor (invite pages read `getSessionUser()` themselves). No reason found to change one. |
| 7 | **Landing page: an async `LandingActions` behind `<Suspense>`.** New sibling `src/app/landing-actions.tsx` exports `LandingActions` (awaits `getCurrentUser()`, display only: signed in → one primary `lg` link "Go to your account" → `/account`; signed out → today's two buttons) and `LandingActionsFallback`. `page.tsx` keeps `<h1>` and `<p>` in the static shell and wraps the actions. `getCurrentUser()` is `use cache: private` and already called by the header, so it costs no extra session read. |
| 8 | **The hero is top-aligned; the fallback reserves one row and shows nothing.** At 320 px the two signed-out buttons wrap (Create an account ~181 px + gap 12 + Sign in ~110 px ≈ 303 px > 288 px content width), so no fixed-height placeholder matches every state, and with the hero vertically centred (`justify-center`) any height change would move the heading. So `page.tsx` drops `justify-center` and keeps generous top padding: the heading and text sit at a fixed position and only the actions row (last in the hero) can change height. `LandingActionsFallback` is `<div aria-hidden className="mt-8 min-h-11" />` (at least one `lg` button row), the same pattern as the header's `UserNav` fallback. No wrong buttons flash, and nothing above the row moves. |
| 9 | **The CLAUDE.md line.** Conventions: "Guest-only pages (`/sign-in`, `/sign-up`) redirect signed-in users on the server through `GuestOnly` (`afterSignInPath`), inside the page's `<Suspense>`, never in Proxy." |

## Changes

- `src/lib/auth/redirect.ts`: `afterSignInPath`, `GUEST_ONLY_PATHS`; `verificationCallbackURL` uses
  the helper.
- `src/app/(auth)/sign-in/sign-in-form.tsx`, `sign-up/sign-up-form.tsx`,
  `verify-email/verify-email-view.tsx`: `afterSignInPath(params.get("next"))`, so every reader of
  `next` goes through the one helper.
- `src/app/(auth)/guest-only.tsx` (new).
- `src/app/(auth)/{sign-in,sign-up}/page.tsx`: take `searchParams` (`PageProps<"/sign-in">`
  etc.), wrap in `GuestOnly`. `forgot-password/page.tsx` unchanged (decision 4).
- `src/app/page.tsx`, `src/app/landing-actions.tsx` (new).
- `CLAUDE.md` (decision 9).
- `tests/ui/reset-when-hidden-forms.test.ts`: no change. `<ResetWhenHidden>` still directly wraps
  each form in the same `page.tsx`, and `guest-only.tsx` is a server component, so the scan
  doesn't flag it.

## Tests

- `src/lib/auth/redirect.test.ts`: `afterSignInPath`: safe path kept (query/hash too); `null`,
  `undefined`, `""`, `https://evil.example`, `//evil.example`, `/\evil` → `/account`; array → first
  value; each guest-only path (with and without a query, and with a trailing slash, e.g.
  `/sign-in/`) → `/account`; a `/forgot-password` `next` is kept; `verificationCallbackURL`
  unchanged for a normal `next`.
- `src/app/(auth)/guest-pages.test.tsx` (new), `describe.each` over sign-in and sign-up. Session mock
  per CLAUDE.md (`createGuards` spread plus `getSessionUser: async () => session.user`),
  `next/navigation` with the real `redirect` and a mocked `useSearchParams`:
  - signed in, safe `next` (`/invite/membership/abc`): `renderServerMarkup` rejects with a redirect
    digest; the test asserts only the target, by a regex on the digest's URL part
    (`/^NEXT_REDIRECT;[^;]*;\/invite\/membership\/abc;/`-style), not the full internal string, so a
    Next upgrade that changes the digest layout doesn't break it for no reason;
  - signed in, unsafe `next` (`https://evil.example`) and no `next`: the target is `/account`;
  - signed out: renders the form (its `email` input) and no redirect;
  - forgot-password, signed in: its form is in the static shell (`renderMarkup`) and renders
    without a redirect.

  A shell test (`renderMarkup` while signed in: no `<form>`) was dropped after review: `renderMarkup`
  never waits for the async gate, so it showed the empty fallback in every session state and could
  not fail. The redirect-digest tests cover the gate.
- `src/app/page.test.tsx` (new), `getCurrentUser` mocked: signed out → links `/sign-up`,
  `/sign-in`; signed in → exactly one link, `/account`, text "Go to your account", primary
  classes; shell (`renderMarkup`) → `<h1>` present, no links, the `aria-hidden` `min-h-11`
  placeholder; `<main>` has no `justify-center`.
- `src/app/(auth)/auth-forms.test.tsx`: still passes as is (the sign-up page test renders the
  shell; checked in step 3, adjusted only if it relied on the form being in the shell).

## Steps

One per conversation; per step `npx tsc --noEmit`, `npm run lint` and only the touched tests;
stop before committing.

1. `docs: plan signed-in visitors on guest pages` (this file).
2. Helper (decisions 1–2): `redirect.ts`, both forms, `redirect.test.ts`.
3. Gate (decisions 3–4): `guest-only.tsx`, the guest pages, `guest-pages.test.tsx` (written first,
   fails on the current pages), CLAUDE.md line. `npx next typegen` before `tsc`. Browser check below.
4. Landing page (decisions 7–8): `landing-actions.tsx`, `page.tsx`, `page.test.tsx`. Browser check
   below.
5. Full `/verify` before push.

## Verification (Playwright MCP, `npm run dev` + `docker compose up -d`)

- Signed in, direct load of `/sign-in` and `/sign-up` (also `/sign-in?next=/account/membership` and
  `?next=https://evil.example`): an init script with a `MutationObserver` records whether an
  `input[name=email]` or `form` was ever attached; expect never, and the final URL is the target
  (`/account/membership`, `/account`). Also fetch the raw HTML with the session cookie and check it
  holds the `__next-page-redirect` meta and no `name="email"`.
- Signed in, client navigation to `/sign-in` (via a link): lands on `/account`, no form; Back does
  not return to `/sign-in`.
- Signed out: each page shows its form; sign-in with `next` still lands on `next`.
- Expired/revoked session (delete the session row, keep the cookie): `/sign-in` shows the form, no
  loop.
- `/` signed out and signed in at 1280 px and 320 px: correct buttons, no wrong buttons in the
  first paint, the heading's position is the same in the shell and after the actions stream in
  (compare its bounding box before/after, signed out at 320 px where the buttons wrap).
- Signed in, `/forgot-password`: the form shows, no redirect.

## Known gaps

- The gate runs only when the page is rendered. A `/sign-in` the user left stays mounted in a
  hidden `<Activity>`, so after signing in from another tab, Back to it can show its form again.
  Signing in again there is harmless, so there is no client-side session check.

## Follow-ups

- A change-password form on `/account` (decision 4).
