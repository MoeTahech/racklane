import Link from "next/link";
import { NAV_ICONS, navLinkVariants, type NavItem, type NavLinkVariant } from "./nav";

/** A nav link's content: its decorative icon when asked for, then its label. */
export function NavLinkContent({ item, withIcon }: { item: NavItem; withIcon: boolean }) {
  const Icon = NAV_ICONS[item.icon];
  return (
    <>
      {withIcon ? <Icon aria-hidden className="size-5 shrink-0" /> : null}
      {item.label}
    </>
  );
}

/** `NavLinks` without the active marker, for its Suspense fallback. */
export function NavLinksFallback({
  items,
  variant,
  withIcons = false,
}: {
  items: readonly NavItem[];
  variant: NavLinkVariant;
  withIcons?: boolean;
}) {
  return items.map((item) => (
    <Link key={item.href} href={item.href} data-slot="nav-link" className={navLinkVariants({ variant })}>
      <NavLinkContent item={item} withIcon={withIcons} />
    </Link>
  ));
}
