import { Suspense } from "react";
import { hasAdminAccess } from "@/lib/auth/admin-access";
import { getCurrentUser } from "@/lib/auth/session";
import { AccountPill, AccountPillFallback } from "./account-pill";
import { HeaderLook, PageHeaderLook } from "./header-look";
import { MAIN_NAV, navItemsFor } from "./nav";
import { HeaderNavLinks } from "./nav-links";
import { NavLinksFallback } from "./nav-links-fallback";
import { MobileNav } from "./mobile-nav";
import { adminNavBadges } from "./pending-freeze-count";
import { SignedOutLinks, SignedOutLinksFallback } from "./signed-out-links";
import { Wordmark } from "./wordmark";

const END = "md:col-start-3 md:justify-self-end";

async function UserNav() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className={`flex items-center gap-2 ${END}`}>
        <Suspense fallback={<SignedOutLinksFallback />}>
          <SignedOutLinks />
        </Suspense>
      </div>
    );
  }

  const items = navItemsFor(MAIN_NAV, user);
  const access = { role: user.role, twoFactorEnabled: user.twoFactorEnabled };
  return (
    <>
      <nav aria-label="Main" className="isolate hidden items-center gap-1 rounded-full bg-header-foreground/5 p-1 md:flex md:justify-self-center">
        <Suspense fallback={<NavLinksFallback items={items} variant="pill" />}>
          <HeaderNavLinks items={items} />
        </Suspense>
      </nav>
      <div className={`hidden md:flex ${END}`}>
        <Suspense fallback={<AccountPillFallback name={user.name} />}>
          <AccountPill name={user.name} />
        </Suspense>
      </div>
      <div className="md:hidden">
        <MobileNav userName={user.name} access={access} adminBadges={hasAdminAccess(user) ? adminNavBadges() : undefined} />
      </div>
    </>
  );
}

/**
 * The header of every page. Its classes are the plain bar that prints; on screen `globals.css` makes it the see-through bar
 * that fills and shrinks while the page scrolls, by the page below it and the marker of `HeaderLook`.
 */
export function SiteHeader() {
  return (
    <header className="border-b border-header-border bg-header text-header-foreground">
      <Suspense fallback={<PageHeaderLook />}>
        <HeaderLook />
      </Suspense>
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-4">
        <div className="md:justify-self-start">
          <Wordmark />
        </div>
        <Suspense fallback={<div className={`h-10 w-24 ${END}`} aria-hidden />}>
          <UserNav />
        </Suspense>
      </div>
    </header>
  );
}
