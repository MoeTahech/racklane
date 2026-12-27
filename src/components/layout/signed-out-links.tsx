"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { navLinkVariants } from "./nav";

const SIGN_IN_HREF = "/sign-in";
const SIGN_UP_HREF = "/sign-up";

/**
 * Sign in and Join, each left out on its own page so the page keeps a single filled action. Below
 * 360 px Sign in has less side padding, so the row fits next to the wordmark at 320 px.
 */
function Links({ pathname }: { pathname: string | null }) {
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
