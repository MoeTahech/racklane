import { describe, expect, it } from "vitest";
import {
  accountNavItem,
  accountPillClass,
  menuTriggerClass,
  ADMIN_HOME,
  ADMIN_NAV,
  ADMIN_NAV_GROUPS,
  FRONT_DESK_NAV,
  isNavItemActive,
  MAIN_NAV,
  NAV_ICONS,
  navFillClass,
  navItemsFor,
  navLinkVariants,
  sheetItemsFor,
  type NavItem,
  type NavLinkVariant,
} from "./nav";
import { accessOf } from "../../../tests/support/session-user";

function active(items: readonly NavItem[], pathname: string): string[] {
  return items.filter((item) => isNavItemActive(item, pathname)).map((item) => item.label);
}

describe("isNavItemActive", () => {
  it("matches the path and its sub-paths, not a path that only shares the prefix", () => {
    const item: NavItem = { href: "/admin/members", label: "Members", icon: "members" };
    expect(isNavItemActive(item, "/admin/members")).toBe(true);
    expect(isNavItemActive(item, "/admin/members/abc")).toBe(true);
    expect(isNavItemActive(item, "/admin/memberships")).toBe(false);
  });

  it("uses `match` instead of `href` when set", () => {
    const item: NavItem = { href: "/admin/users", label: "Admin", icon: "admin", match: "/admin" };
    expect(isNavItemActive(item, "/admin/payments")).toBe(true);
    expect(isNavItemActive(item, "/account")).toBe(false);
  });

  it("matches only the exact path when `exact` is set", () => {
    const item: NavItem = { href: "/account", label: "Account", icon: "account", exact: true };
    expect(isNavItemActive(item, "/account")).toBe(true);
    expect(isNavItemActive(item, "/account/membership")).toBe(false);
  });

  it("`exact` still honours `match`", () => {
    const item: NavItem = { href: "/a/start", label: "A", icon: "account", match: "/a", exact: true };
    expect(isNavItemActive(item, "/a")).toBe(true);
    expect(isNavItemActive(item, "/a/start")).toBe(false);
  });
});

describe("main nav", () => {
  const withAccount = [...MAIN_NAV, accountNavItem("Alex")];

  it("marks only Membership on /account/membership", () => {
    expect(active(withAccount, "/account/membership")).toEqual(["Membership"]);
  });

  it("marks only the account link on /account", () => {
    expect(active(withAccount, "/account")).toEqual(["Alex"]);
  });

  it("shows Membership to every role and Admin only to admins", () => {
    expect(navItemsFor(MAIN_NAV, accessOf("MEMBER")).map((item) => item.label)).toEqual(["Membership"]);
    expect(navItemsFor(MAIN_NAV, accessOf("TRAINER")).map((item) => item.label)).toEqual(["Membership"]);
    expect(navItemsFor(MAIN_NAV, accessOf("ADMIN")).map((item) => item.label)).toEqual(["Membership", "Admin"]);
  });

  it("hides Admin from an admin without two-factor", () => {
    expect(navItemsFor(MAIN_NAV, accessOf("ADMIN", false)).map((item) => item.label)).toEqual(["Membership"]);
  });

  it("keeps the Admin link active across the admin sections", () => {
    for (const path of [ADMIN_HOME, "/admin/members", "/admin/memberships/abc", "/admin/payments", "/admin/trainers"]) {
      expect(active(MAIN_NAV, path)).toEqual(["Admin"]);
    }
  });

  it("builds the account link as exact", () => {
    expect(accountNavItem("Account")).toEqual({ href: "/account", label: "Account", icon: "account", exact: true });
  });
});

describe("phone menu", () => {
  it("lists the main links without Admin, which its admin section replaces", () => {
    for (const access of [accessOf("MEMBER"), accessOf("TRAINER"), accessOf("ADMIN"), accessOf("ADMIN", false)]) {
      expect(sheetItemsFor(access).map((item) => item.label)).toEqual(["Membership"]);
    }
  });

  it("keeps Admin in the desktop main links", () => {
    expect(navItemsFor(MAIN_NAV, accessOf("ADMIN")).map((item) => item.label)).toContain("Admin");
  });
});

describe("nav icons", () => {
  it("maps every item's icon to a component", () => {
    for (const item of [...MAIN_NAV, ...ADMIN_NAV, accountNavItem("Account")]) {
      expect(NAV_ICONS[item.icon], item.label).toBeTypeOf("object");
    }
  });

  it("gives each link in the phone menu its own icon", () => {
    const icons = [...sheetItemsFor(accessOf("ADMIN")), ...ADMIN_NAV].map((item) => item.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
});

describe("navLinkVariants", () => {
  const classes = (variant: NavLinkVariant) => navLinkVariants({ variant }).split(/\s+/);

  it.each(["pill", "sheet"] as const)("%s is a pill with a transparent border for forced colours", (variant) => {
    expect(classes(variant)).toEqual(expect.arrayContaining(["rounded-full", "border", "border-transparent"]));
  });

  it("sheet fills the current page's link with orange, the header leaves orange to what can be done", () => {
    expect(classes("sheet")).toEqual(
      expect.arrayContaining(["aria-[current=page]:bg-primary", "aria-[current=page]:text-primary-foreground"]),
    );
    expect(classes("pill")).toContain("aria-[current=page]:text-header");
    expect(classes("pill").some((name) => name.includes("primary"))).toBe(false);
  });

  it("prints the current page's link as dark text without its fill, which printers leave out", () => {
    expect(classes("pill")).toContain("print:aria-[current=page]:text-header-foreground");
    expect(navFillClass.split(" ")).toContain("print:hidden");
  });

  it("sheet marks the current page by weight as well as fill", () => {
    expect(classes("sheet")).toContain("aria-[current=page]:font-semibold");
  });

  it("pill is the header style: muted text on dark, no underline marker", () => {
    expect(classes("pill")).toEqual(expect.arrayContaining(["h-9", "text-header-muted"]));
    expect(classes("pill").some((name) => name.includes("after:"))).toBe(false);
  });

  it.each(["pill", "bar", "sidebar", "sheet"] as const)("%s is 44 px tall on a coarse pointer", (variant) => {
    expect(classes(variant).some((name) => name === "h-11" || name === "pointer-coarse:h-11")).toBe(true);
  });

  it("a link in the bar at the bottom of a phone is taller still", () => {
    expect(classes("tab").some((name) => /^(min-)?h-1[2-9]/.test(name))).toBe(true);
  });

  it("the account pill is 44 px tall on a coarse pointer", () => {
    expect(accountPillClass.split(/\s+/)).toContain("pointer-coarse:h-11");
  });

  it("the menu trigger is a 40 px circle, 44 px on a coarse pointer, with the pill's edge", () => {
    expect(menuTriggerClass.split(/\s+/)).toEqual(
      expect.arrayContaining(["size-10", "pointer-coarse:size-11", "rounded-full", "border", "border-header-border"]),
    );
  });

  it("the account pill has a visible edge and marks the current page", () => {
    expect(accountPillClass.split(/\s+/)).toEqual(
      expect.arrayContaining(["rounded-full", "border", "border-header-border", "aria-[current=page]:border-header-active"]),
    );
  });
});

describe("admin nav", () => {
  it("lists the sections in order", () => {
    expect(ADMIN_NAV.map((item) => [item.label, item.href])).toEqual([
      ["Today", "/admin/today"],
      ["Members", "/admin/members"],
      ["Memberships", "/admin/memberships"],
      ["Payments", "/admin/payments"],
      ["Users", "/admin/users"],
      ["Trainers", "/admin/trainers"],
    ]);
  });

  it("starts on Today, from the header's Admin link too", () => {
    expect(ADMIN_NAV[0].href).toBe(ADMIN_HOME);
    expect(MAIN_NAV.find((item) => item.label === "Admin")?.href).toBe(ADMIN_HOME);
  });

  it("groups the sections without leaving one out or changing their order", () => {
    expect(ADMIN_NAV_GROUPS.map((group) => [group.label, group.items.map((item) => item.label)])).toEqual([
      ["Front desk", ["Today", "Members", "Memberships", "Payments"]],
      ["Team", ["Users", "Trainers"]],
    ]);
    expect(ADMIN_NAV_GROUPS.flatMap((group) => group.items)).toEqual(ADMIN_NAV);
    expect(ADMIN_NAV_GROUPS).toContain(FRONT_DESK_NAV);
  });

  it("marks one section per page, and Members not on Memberships pages", () => {
    expect(active(ADMIN_NAV, "/admin/today")).toEqual(["Today"]);
    expect(active(ADMIN_NAV, "/admin/members")).toEqual(["Members"]);
    expect(active(ADMIN_NAV, "/admin/members/abc")).toEqual(["Members"]);
    expect(active(ADMIN_NAV, "/admin/memberships")).toEqual(["Memberships"]);
    expect(active(ADMIN_NAV, "/admin/memberships/abc")).toEqual(["Memberships"]);
    expect(active(ADMIN_NAV, "/admin/payments")).toEqual(["Payments"]);
    expect(active(ADMIN_NAV, "/admin/users")).toEqual(["Users"]);
  });
});
