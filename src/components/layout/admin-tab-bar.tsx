import { Suspense } from "react";
import { FRONT_DESK_NAV, type NavBadges } from "./nav";
import { NavLinks } from "./nav-links";
import { NavLinksFallback } from "./nav-links-fallback";

/**
 * The front desk's links at the bottom of a phone; the other admin links are in the phone menu. It is the last thing in
 * the page and sticks to the window's edge, so it never lies over the page's end, and `globals.css` keeps focused
 * controls clear of it. A low window (a phone held sideways, an open keyboard) needs the room, so it isn't there.
 */
export function AdminTabBar({ badges }: { badges?: NavBadges }) {
  const { label, items } = FRONT_DESK_NAV;
  return (
    <nav
      aria-label={label}
      data-slot="admin-tab-bar"
      className="sticky bottom-0 z-40 flex border-t border-header-border bg-header px-1.5 pt-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:hidden short:hidden print:hidden"
    >
      <Suspense fallback={<NavLinksFallback items={items} variant="tab" withIcons />}>
        <NavLinks items={items} variant="tab" withIcons badges={badges} />
      </Suspense>
    </nav>
  );
}
