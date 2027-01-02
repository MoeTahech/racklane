import { cva } from "class-variance-authority";
import {
  CircleUserIcon,
  ClipboardListIcon,
  HouseIcon,
  IdCardIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UsersIcon,
  UserStarIcon,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { canActAs, type AccessFields } from "@/lib/auth/admin-access";
import type { AppRole } from "@/lib/auth/constants";

/** Icons by name: items name their icon, so they stay plain data that server components can pass to client ones. */
export const NAV_ICONS = {
  account: CircleUserIcon,
  admin: ShieldCheckIcon,
  members: UsersIcon,
  membership: IdCardIcon,
  memberships: ClipboardListIcon,
  payments: ReceiptTextIcon,
  today: HouseIcon,
  trainers: UserStarIcon,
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
  /** Roles that see the link, for ADMIN only with admin access; all signed-in users when omitted. */
  roles?: readonly AppRole[];
};

/** The landing page. */
export const HOME_HREF = "/";

/** The landing page's sections in its header, by the section's id. */
export const LANDING_SECTIONS = [
  { section: "gym", label: "The gym" },
  { section: "plans", label: "Plans" },
  { section: "membership", label: "Membership" },
] as const;

/** The title and steps in the landing page's ending. Linked from the Day Pass and the footer, not from the header. */
export const HOW_TO_JOIN = { section: "how-to-join", label: "How to join" } as const;

/** Where the admin area starts: what the front desk has to do today. */
export const ADMIN_HOME = "/admin/today";

export const MAIN_NAV: readonly NavItem[] = [
  { href: "/account/membership", label: "Membership", icon: "membership" },
  { href: ADMIN_HOME, label: "Admin", icon: "admin", match: "/admin", roles: ["ADMIN"], inSheet: false },
];

/**
 * Content shown after a link's label, by the link's `href`: a server-rendered `CountBadge` behind
 * its own `<Suspense>`, passed down to the client nav links.
 */
export type NavBadges = Readonly<Partial<Record<string, ReactNode>>>;

export type NavGroup = { id: string; label: string; items: readonly NavItem[] };

/** What the front desk needs all day; also the phone's bottom bar. */
export const FRONT_DESK_NAV: NavGroup = {
  id: "front-desk",
  label: "Front desk",
  items: [
    { href: ADMIN_HOME, label: "Today", icon: "today" },
    { href: "/admin/members", label: "Members", icon: "members" },
    { href: "/admin/memberships", label: "Memberships", icon: "memberships" },
    { href: "/admin/payments", label: "Payments", icon: "payments" },
  ],
};

export const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  FRONT_DESK_NAV,
  {
    id: "team",
    label: "Team",
    items: [
      { href: "/admin/users", label: "Users", icon: "users" },
      { href: "/admin/trainers", label: "Trainers", icon: "trainers" },
    ],
  },
];

/** Every admin link in the menu's order, for the phone menu. */
export const ADMIN_NAV: readonly NavItem[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

export const ACCOUNT_HREF = "/account";

/** The account link. Exact, because `/account/membership` has its own link. */
export function accountNavItem(label: string): NavItem {
  return { href: ACCOUNT_HREF, label, icon: "account", exact: true };
}

export function navItemsFor(items: readonly NavItem[], user: AccessFields): NavItem[] {
  return items.filter((item) => !item.roles || item.roles.some((role) => canActAs(user, role)));
}

/** The phone menu's main links: the user's main links without those whose section it lists itself. */
export function sheetItemsFor(user: AccessFields): NavItem[] {
  return navItemsFor(MAIN_NAV, user).filter((item) => item.inSheet !== false);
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
      // White where the page is, so orange stays for what can be done on the page. The fill is its own element (`navFillClass`).
      pill: "group/nav-pill relative h-9 pointer-coarse:h-11 rounded-full border border-transparent px-4 text-sm text-header-muted not-aria-[current=page]:hover:bg-header-foreground/10 not-aria-[current=page]:hover:text-header-foreground aria-[current=page]:text-header aria-[current=page]:duration-300 print:aria-[current=page]:text-header-foreground",
      // The landing page's bar, signed out: white, because it can lie over the photo.
      bar: "h-11 rounded-full border border-transparent px-3 text-[15px] whitespace-nowrap text-header-foreground hover:bg-header-foreground/10",
      // Shrunk to icons (`menu-icons`), the badge sits on the icon.
      sidebar:
        "relative h-9.5 pointer-coarse:h-11 gap-2.5 rounded-[11px] border border-transparent px-2.5 text-[0.90625rem] text-foreground hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary-hover menu-icons:justify-center menu-icons:px-0 menu-icons:**:data-[slot=count-badge]:absolute menu-icons:**:data-[slot=count-badge]:top-0 menu-icons:**:data-[slot=count-badge]:right-0 menu-icons:**:data-[slot=count-badge]:h-4.5 menu-icons:**:data-[slot=count-badge]:min-w-4.5 menu-icons:**:data-[slot=count-badge]:px-1",
      // The phone's bottom bar: the badge sits on the icon, the focus outline inside the bar.
      tab: "relative h-13.5 min-w-0 flex-auto flex-col justify-center gap-1 rounded-xl border border-transparent px-1 text-[0.8125rem] leading-none -outline-offset-2 text-header-muted aria-[current=page]:font-semibold aria-[current=page]:text-header-active **:data-[slot=count-badge]:absolute **:data-[slot=count-badge]:top-0.5 **:data-[slot=count-badge]:left-1/2 **:data-[slot=count-badge]:ms-1.5",
      // font-semibold is the cue besides the colour.
      sheet:
        "h-11 gap-3 rounded-full border border-transparent px-4 text-base text-foreground hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary-hover",
    },
  },
});

/**
 * A header pill's white fill, shown on the current link: under the words of all the links, which it crosses on its way
 * (`useSlidingFill`). Forced colours fill the link itself (`globals.css`). None on paper, where the word is dark like the others.
 */
export const navFillClass =
  "invisible absolute -inset-px -z-10 rounded-full bg-header-foreground group-aria-[current=page]/nav-pill:visible forced-colors:hidden print:hidden";

export type NavLinkVariant = NonNullable<Parameters<typeof navLinkVariants>[0]>["variant"];

/**
 * The phone menu's "View account" text link. On `/account` it takes the current `sheet` link's
 * filled pill and weight, so the current page shows without relying on `aria-current`; the
 * negative margin keeps its text in line with the name above. On a coarse pointer it is 44 px
 * tall like the other Sheet rows. `globals.css` gives the pill system
 * colours in forced colours (`data-slot="sheet-account-link"`).
 */
export const sheetAccountLinkClass =
  "-ml-2 inline-flex items-center rounded-full border border-transparent px-2 py-0.5 pointer-coarse:min-h-11 text-sm aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground aria-[current=page]:no-underline aria-[current=page]:hover:bg-primary-hover aria-[current=page]:hover:text-primary-foreground";

/**
 * The phone menu trigger: the account pill's edge, height and hover as a circle around the menu
 * icon. No initials: the visible text would not match its name "Open menu" (WCAG 2.5.3), and the
 * Sheet's account row shows who is signed in.
 */
export const menuTriggerClass =
  "flex size-10 pointer-coarse:size-11 items-center justify-center rounded-full border border-header-border text-header-foreground transition-colors hover:bg-header-foreground/10 aria-expanded:bg-header-foreground/10";

/**
 * The round button on the admin menu's edge, half over the page's padding: 27 px for a mouse, larger to touch, and never
 * wider than the padding, so it covers nothing of the page.
 */
export const menuFoldClass =
  "mt-3.25 -mr-3.5 flex size-6.75 shrink-0 items-center justify-center rounded-full border border-border-strong bg-accent text-accent-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground pointer-coarse:mt-1.5 pointer-coarse:-mr-4.5 pointer-coarse:size-9";

/** The header capsule holding the initials avatar: the account link (from `md`). */
export const accountPillClass =
  "flex h-10 pointer-coarse:h-11 items-center gap-2 rounded-full border border-header-border py-1 pr-3 pl-1 text-sm font-medium text-header-foreground transition-colors hover:bg-header-foreground/10 aria-expanded:bg-header-foreground/10 aria-[current=page]:border-header-active aria-[current=page]:bg-header-foreground/10";
