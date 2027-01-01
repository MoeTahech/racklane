import Link from "next/link";
import type { ReactNode } from "react";
import { NAV_ICONS, navFillClass, navLinkVariants, type NavItem, type NavLinkVariant } from "./nav";

/**
 * A nav link's content: its decorative icon when asked for, its label, then its badge if any. In the admin menu the
 * label stays for screen readers when the menu is shrunk to icons.
 */
export function NavLinkContent({
  item,
  variant,
  withIcon,
  badge,
}: {
  item: NavItem;
  variant: NavLinkVariant;
  withIcon: boolean;
  badge?: ReactNode;
}) {
  const Icon = NAV_ICONS[item.icon];
  return (
    <>
      {variant === "pill" ? <span aria-hidden data-sliding-fill className={navFillClass} /> : null}
      {withIcon ? <Icon aria-hidden className="size-5 shrink-0" /> : null}
      {variant === "sidebar" ? <span className="menu-icons:sr-only">{item.label}</span> : item.label}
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
        <NavLinkContent item={item} variant={variant} withIcon={withIcons} />
      </Link>
    </NavLinkItem>
  ));
}
