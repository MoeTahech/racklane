"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, navLinkVariants, type NavItem, type NavLinkVariant } from "./nav";
import { NavLinkContent } from "./nav-links-fallback";

/**
 * Nav links with the current page marked. `usePathname` suspends under dynamic params, so
 * render inside `<Suspense fallback={<NavLinksFallback … />}>`.
 */
export function NavLinks({
  items,
  variant,
  withIcons = false,
  onNavigate,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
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
      <NavLinkContent item={item} withIcon={withIcons} />
    </Link>
  ));
}
