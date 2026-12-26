"use client";

import { MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { TextLink } from "@/components/text-link";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { hasAdminAccess, type AccessFields } from "@/lib/auth/admin-access";
import { shortName } from "@/lib/display-name";
import { InitialsAvatar } from "./initials-avatar";
import {
  ACCOUNT_HREF,
  accountNavItem,
  ADMIN_NAV,
  isNavItemActive,
  menuTriggerClass,
  type NavBadges,
  sheetAccountLinkClass,
  sheetItemsFor,
} from "./nav";
import { NavLinks } from "./nav-links";
import { NavLinksFallback } from "./nav-links-fallback";

/**
 * Calls `onChange` when the pathname changes after mount, including navigations the menu's own
 * links don't see (browser back/forward). `usePathname` suspends under dynamic params, so render
 * inside `<Suspense>`.
 */
function OnPathnameChange({ onChange }: { onChange: () => void }) {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const notify = useEffectEvent(onChange);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    notify();
  }, [pathname]);
  return null;
}

function ViewAccountLink({ current, onNavigate }: { current: boolean; onNavigate?: () => void }) {
  return (
    <TextLink
      href={ACCOUNT_HREF}
      onNavigate={onNavigate}
      aria-current={current ? "page" : undefined}
      data-slot="sheet-account-link"
      className={sheetAccountLinkClass}
    >
      View account
    </TextLink>
  );
}

function CurrentViewAccountLink({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <ViewAccountLink current={isNavItemActive(accountNavItem(""), pathname)} onNavigate={onNavigate} />;
}

/** The Sheet's top row: who is signed in, with the link to their account. */
export function MobileNavAccount({ userName, onNavigate }: { userName: string; onNavigate?: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <InitialsAvatar name={userName} tone="surface" />
      <div className="flex min-w-0 flex-col items-start">
        <span className="max-w-full truncate font-semibold text-foreground">{shortName(userName)}</span>
        <Suspense fallback={<ViewAccountLink current={false} onNavigate={onNavigate} />}>
          <CurrentViewAccountLink onNavigate={onNavigate} />
        </Suspense>
      </div>
    </div>
  );
}

/**
 * The Sheet's link lists: main links, then the admin section with admin access. They scroll between the
 * pinned account row and Sign out. Focus outlines reach 4px past a link (2px offset + 2px), so
 * `py-1` keeps them inside the clip and `scroll-py-1` makes focus scrolling leave room for them.
 */
export function MobileNavLinks({
  access,
  adminBadges,
  onNavigate,
}: {
  access: AccessFields;
  adminBadges?: NavBadges;
  onNavigate?: () => void;
}) {
  const items = sheetItemsFor(access);
  return (
    <div data-slot="mobile-nav-scroll" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain py-1 scroll-py-1">
      <nav aria-label="Main" className="flex flex-col gap-1 px-2">
        <Suspense fallback={<NavLinksFallback items={items} variant="sheet" withIcons />}>
          <NavLinks items={items} variant="sheet" withIcons onNavigate={onNavigate} />
        </Suspense>
      </nav>
      {hasAdminAccess(access) ? (
        <nav aria-labelledby="mobile-nav-admin" className="mx-2 mt-2 flex flex-col gap-1 border-t border-border pt-4">
          <p id="mobile-nav-admin" className="px-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Admin
          </p>
          <Suspense fallback={<NavLinksFallback items={ADMIN_NAV} variant="sheet" withIcons />}>
            <NavLinks items={ADMIN_NAV} variant="sheet" withIcons badges={adminBadges} onNavigate={onNavigate} />
          </Suspense>
        </nav>
      ) : null}
    </div>
  );
}

/**
 * Menu for small screens: the account row, main links, admin sections with admin access, and sign out.
 * `adminBadges` (server-rendered, only with admin access) go after the admin links' labels.
 */
export function MobileNav({ userName, access, adminBadges }: { userName: string; access: AccessFields; adminBadges?: NavBadges }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Suspense fallback={null}>
        <OnPathnameChange onChange={close} />
      </Suspense>
      <SheetTrigger aria-label="Open menu" className={menuTriggerClass}>
        <MenuIcon aria-hidden className="size-5" />
      </SheetTrigger>
      <SheetContent side="right" className="data-[side=right]:w-72">
        <SheetHeader className="border-b pr-14">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Signed in as {userName}</SheetDescription>
          <MobileNavAccount userName={userName} onNavigate={close} />
        </SheetHeader>
        <MobileNavLinks access={access} adminBadges={adminBadges} onNavigate={close} />
        <SheetFooter className="border-t">
          <SignOutButton size="lg" fullWidth />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
