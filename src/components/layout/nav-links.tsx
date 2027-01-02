"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, navLinkVariants, type NavBadges, type NavItem, type NavLinkVariant } from "./nav";
import { NavLinkContent, NavLinkItem } from "./nav-links-fallback";

/**
 * Nav links with the current page marked, each followed by its entry in `badges` (by `href`).
 * `usePathname` suspends under dynamic params, so render inside
 * `<Suspense fallback={<NavLinksFallback … />}>`.
 */
export function NavLinks({
  items,
  variant,
  withIcons = false,
  badges,
  asListItems = false,
  onNavigate,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
  badges?: NavBadges;
  /** Each link in an `<li>`, for a caller that renders the list. */
  asListItems?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return items.map((item) => (
    <NavLinkItem key={item.href} asListItem={asListItems}>
      <Link
        href={item.href}
        onNavigate={onNavigate}
        data-slot="nav-link"
        aria-current={isNavItemActive(item, pathname) ? "page" : undefined}
        className={navLinkVariants({ variant })}
      >
        <NavLinkContent item={item} withIcon={withIcons} badge={badges?.[item.href]} />
      </Link>
    </NavLinkItem>
  ));
}
