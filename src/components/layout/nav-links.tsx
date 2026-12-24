"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, navLinkVariants, type NavBadges, type NavItem, type NavLinkVariant } from "./nav";
import { NavLinkContent } from "./nav-links-fallback";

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
  onNavigate,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
  badges?: NavBadges;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return items.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      onNavigate={onNavigate}
      data-slot="nav-link"
      aria-current={isNavItemActive(item, pathname) ? "page" : undefined}
      className={navLinkVariants({ variant })}
    >
      <NavLinkContent item={item} withIcon={withIcons} badge={badges?.[item.href]} />
    </Link>
  ));
}
