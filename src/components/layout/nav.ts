import { cva } from "class-variance-authority";
import {
  CircleUserIcon,
  ClipboardListIcon,
  DumbbellIcon,
  IdCardIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/auth/constants";

/** Icons by name: items name their icon, so they stay plain data that server components can pass to client ones. */
export const NAV_ICONS = {
  account: CircleUserIcon,
  admin: ShieldCheckIcon,
  members: UsersIcon,
  membership: IdCardIcon,
  memberships: ClipboardListIcon,
  payments: ReceiptTextIcon,
  trainers: DumbbellIcon,
  users: UserCogIcon,
} as const satisfies Record<string, LucideIcon>;

export type NavIconName = keyof typeof NAV_ICONS;

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  /** `false` keeps the link out of the phone menu, which lists the section's own links instead. */
  inSheet?: false;
  /** Path prefix that marks the link active; defaults to `href`. */
  match?: string;
  /** Active only on the exact path, not on its sub-paths: for a link whose sub-pages have their own links. */
  exact?: boolean;
  /** Roles that see the link; all signed-in users when omitted. */
  roles?: readonly AppRole[];
};

export const MAIN_NAV: readonly NavItem[] = [
  { href: "/account/membership", label: "Membership", icon: "membership" },
  { href: "/admin/users", label: "Admin", icon: "admin", match: "/admin", roles: ["ADMIN"], inSheet: false },
];

/** Where the admin area starts: the first admin section. */
export const ADMIN_HOME = "/admin/members";

export const ADMIN_NAV: readonly NavItem[] = [
  { href: ADMIN_HOME, label: "Members", icon: "members" },
  { href: "/admin/memberships", label: "Memberships", icon: "memberships" },
  { href: "/admin/payments", label: "Payments", icon: "payments" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/trainers", label: "Trainers", icon: "trainers" },
];

export const ACCOUNT_HREF = "/account";

/** The account link. Exact, because `/account/membership` has its own link. */
export function accountNavItem(label: string): NavItem {
  return { href: ACCOUNT_HREF, label, icon: "account", exact: true };
}

export function navItemsFor(items: readonly NavItem[], role: AppRole): NavItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role));
}

/** The phone menu's main links: the role's main links without those whose section it lists itself. */
export function sheetItemsFor(role: AppRole): NavItem[] {
  return navItemsFor(MAIN_NAV, role).filter((item) => item.inSheet !== false);
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const base = item.match ?? item.href;
  if (pathname === base) return true;
  return !item.exact && pathname.startsWith(`${base}/`);
}

/**
 * Nav link styles. Pills carry a transparent border so forced colours (which drop backgrounds)
 * still draw their edge; `globals.css` gives the current page system colours there.
 */
export const navLinkVariants = cva("flex items-center font-medium transition-colors", {
  variants: {
    variant: {
      pill: "h-9 pointer-coarse:h-11 rounded-full border border-transparent px-4 text-sm text-header-muted hover:bg-header-foreground/10 hover:text-header-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary-hover",
      sidebar:
        "h-9 pointer-coarse:h-11 rounded-md border-l-2 border-transparent px-3 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:border-primary aria-[current=page]:bg-accent aria-[current=page]:text-foreground",
      // font-semibold is the non-colour cue: primary on popover is 2.84:1, so not in the contrast test.
      sheet:
        "h-11 gap-3 rounded-full border border-transparent px-4 text-base text-foreground hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary-hover",
    },
  },
});

export type NavLinkVariant = NonNullable<Parameters<typeof navLinkVariants>[0]>["variant"];

/** The header capsule holding the initials avatar: the account link and the phone menu trigger. */
export const accountPillClass =
  "flex h-10 pointer-coarse:h-11 items-center gap-2 rounded-full border border-header-border py-1 pr-3 pl-1 text-sm font-medium text-header-foreground transition-colors hover:bg-header-foreground/10 aria-expanded:bg-header-foreground/10 aria-[current=page]:border-header-active aria-[current=page]:bg-header-foreground/10";
