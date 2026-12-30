import Link from "next/link";
import type { ReactNode } from "react";
import { NAV_ICONS, navLinkVariants, type NavItem, type NavLinkVariant } from "./nav";

/** A nav link's content: its decorative icon when asked for, its label, then its badge if any. */
export function NavLinkContent({ item, withIcon, badge }: { item: NavItem; withIcon: boolean; badge?: ReactNode }) {
  const Icon = NAV_ICONS[item.icon];
  return (
    <>
      {withIcon ? <Icon aria-hidden className="size-5 shrink-0" /> : null}
      {item.label}
      {badge}
    </>
  );
}

export function NavLinkItem({ asListItem, children }: { asListItem: boolean; children: ReactNode }) {
  return asListItem ? <li>{children}</li> : children;
}

/**
 * `NavLinks` without the active marker, for its Suspense fallback. It shows no badges: they would
 * render their data a second time, and they appear once `NavLinks` itself renders.
 */
export function NavLinksFallback({
  items,
  variant,
  withIcons = false,
  asListItems = false,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
  asListItems?: boolean;
}) {
  return items.map((item) => (
    <NavLinkItem key={item.href} asListItem={asListItems}>
      <Link href={item.href} data-slot="nav-link" className={navLinkVariants({ variant })}>
        <NavLinkContent item={item} withIcon={withIcons} />
      </Link>
    </NavLinkItem>
  ));
}
