"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "@/components/ui/tooltip";
import { useSlidingFill } from "@/components/use-sliding-fill";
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
  tooltips,
  onNavigate,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
  badges?: NavBadges;
  /** Each link in an `<li>`, for a caller that renders the list. */
  asListItems?: boolean;
  /** Shows each link's name in a tooltip, for links that show only their icon. Leave it out where they never do. */
  tooltips?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return items.map((item) => {
    const link = (
      <Link
        href={item.href}
        onNavigate={onNavigate}
        data-slot="nav-link"
        aria-current={isNavItemActive(item, pathname) ? "page" : undefined}
        className={navLinkVariants({ variant })}
      >
        <NavLinkContent item={item} variant={variant} withIcon={withIcons} badge={badges?.[item.href]} />
      </Link>
    );
    return (
      <NavLinkItem key={item.href} asListItem={asListItems}>
        {tooltips === undefined ? (
          link
        ) : (
          <Tooltip label={item.label} disabled={!tooltips}>
            {link}
          </Tooltip>
        )}
      </NavLinkItem>
    );
  });
}

/**
 * The header's links. The white pill slides from the old page's link to the new one's. On a page without its own link here,
 * such as Account, there is none.
 */
export function HeaderNavLinks({ items }: { items: readonly NavItem[] }) {
  const pathname = usePathname();
  const track = useSlidingFill<HTMLDivElement>(items.findIndex((item) => isNavItemActive(item, pathname)));
  return (
    <div ref={track} className="flex items-center gap-1">
      <NavLinks items={items} variant="pill" />
    </div>
  );
}
