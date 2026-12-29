"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SectionLink } from "@/components/section-link";
import { buttonVariants } from "@/components/ui/button";
import { HOME_HREF, LANDING_SECTIONS, navLinkVariants } from "./nav";

const SIGN_IN_HREF = "/sign-in";
const SIGN_UP_HREF = "/sign-up";

/**
 * On the landing page: its sections from `md`, then Sign in and Join, as high as the bar allows. Below
 * 360 px both are smaller, so the row fits next to the wordmark at 320 px, also beside a scrollbar. The page
 * itself holds a copy for visitors without JavaScript (`no-script-links.tsx`).
 */
export function LandingLinks() {
  return (
    <div className="flex items-center gap-1">
      <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
        {LANDING_SECTIONS.map(({ section, label }) => (
          <SectionLink key={section} section={section} className={navLinkVariants({ variant: "bar" })}>
            {label}
          </SectionLink>
        ))}
      </nav>
      <Link
        href={SIGN_IN_HREF}
        className={navLinkVariants({ variant: "bar", className: "max-[22.5rem]:px-1.5 max-[22.5rem]:text-sm" })}
      >
        Sign in
      </Link>
      <Link
        href={SIGN_UP_HREF}
        className={buttonVariants({ className: "h-11 px-5 text-[15px] max-[22.5rem]:px-3.5 max-[22.5rem]:text-sm" })}
      >
        Join
      </Link>
    </div>
  );
}

/**
 * Sign in and Join, each left out on its own page so the page keeps a single filled action. Below
 * 360 px Sign in has less side padding, so the row fits next to the wordmark at 320 px.
 */
function Links({ pathname }: { pathname: string | null }) {
  if (pathname === HOME_HREF) return <LandingLinks />;
  return (
    <>
      {pathname === SIGN_IN_HREF ? null : (
        <Link href={SIGN_IN_HREF} className={navLinkVariants({ variant: "pill", className: "max-[22.5rem]:px-2.5" })}>
          Sign in
        </Link>
      )}
      {pathname === SIGN_UP_HREF ? null : (
        <Link href={SIGN_UP_HREF} className={buttonVariants({ className: "h-9" })}>
          Join
        </Link>
      )}
    </>
  );
}

/**
 * The signed-out header links. `usePathname` suspends under dynamic params, so render inside
 * `<Suspense fallback={<SignedOutLinksFallback />}>`.
 */
export function SignedOutLinks() {
  return <Links pathname={usePathname()} />;
}

/** Both links, for the Suspense fallback. */
export function SignedOutLinksFallback() {
  return <Links pathname={null} />;
}
