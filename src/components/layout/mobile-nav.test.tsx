import { afterEach, describe, expect, it, vi } from "vitest";
import {
  byAttr,
  byTag,
  classesOf,
  elements,
  find,
  findAll,
  renderMarkup,
  textOf,
  type MarkupElement,
} from "../../../tests/support/markup";
import { accessOf } from "../../../tests/support/session-user";
import { CountBadge } from "../count-badge";
import { MobileNav, MobileNavAccount, MobileNavLinks } from "./mobile-nav";

const state = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => state.pathname,
}));

afterEach(() => {
  state.pathname = "/";
});

function links(nav: MarkupElement | undefined) {
  return findAll(nav!, byTag("a")).map((link) => ({
    text: textOf(link),
    current: link.attrs["aria-current"],
    first: elements(link)[0],
  }));
}

function menu(role: "MEMBER" | "TRAINER" | "ADMIN", pathname: string, access = accessOf(role)) {
  state.pathname = pathname;
  const tree = renderMarkup(<MobileNavLinks access={access} />);
  return {
    scroll: find(tree, byAttr("data-slot", "mobile-nav-scroll")),
    main: find(tree, byAttr("aria-label", "Main")),
    admin: find(tree, byAttr("aria-labelledby", "mobile-nav-admin")),
  };
}

describe("MobileNavLinks scroll area", () => {
  it("wraps both navs in one area that takes the free height and scrolls on short screens", () => {
    const { scroll } = menu("ADMIN", "/admin/members");
    expect(classesOf(scroll)).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "overflow-y-auto", "overscroll-contain"]),
    );
    expect(elements(scroll!).map((child) => child.tag)).toEqual(["nav", "nav"]);
  });

  it("leaves room for focus outlines at its edges, also when focus scrolls it", () => {
    expect(classesOf(menu("MEMBER", "/").scroll)).toEqual(expect.arrayContaining(["py-1", "scroll-py-1"]));
  });

  it("keeps the account row and Sign out outside it, so they stay pinned", () => {
    state.pathname = "/";
    const account = renderMarkup(<MobileNavAccount userName="Sami Khan" />);
    expect(find(account, byAttr("data-slot", "mobile-nav-scroll"))).toBeUndefined();
    expect(findAll(menu("ADMIN", "/").scroll!, byTag("button"))).toEqual([]);
  });
});

describe("MobileNavLinks", () => {
  it("lists Membership for members, with no admin section and no Account item", () => {
    const { main, admin } = menu("MEMBER", "/account/membership");
    expect(links(main).map(({ text, current }) => [text, current])).toEqual([["Membership", "page"]]);
    expect(admin).toBeUndefined();
  });

  it("lists only Membership for an admin without two-factor", () => {
    const { main, admin } = menu("ADMIN", "/account/two-factor", accessOf("ADMIN", false));
    expect(links(main).map(({ text }) => text)).toEqual(["Membership"]);
    expect(admin).toBeUndefined();
  });

  it("gives admins the admin section instead of a second Admin link", () => {
    const { main, admin } = menu("ADMIN", "/admin/payments");
    expect(links(main).map(({ text }) => text)).toEqual(["Membership"]);
    expect(links(admin).map(({ text, current }) => [text, current])).toEqual([
      ["Members", undefined],
      ["Memberships", undefined],
      ["Payments", "page"],
      ["Users", undefined],
      ["Trainers", undefined],
    ]);
  });

  it("separates the admin section with a divider and spacing, under an Admin label", () => {
    const { admin } = menu("ADMIN", "/admin/members");
    expect(classesOf(admin)).toEqual(expect.arrayContaining(["border-t", "border-border", "mt-2", "pt-4"]));
    const label = find(admin!, byAttr("id", "mobile-nav-admin"));
    expect(textOf(label!)).toBe("Admin");
  });

  it("starts every link with a decorative icon and keeps the filled current pill", () => {
    const { main, admin } = menu("ADMIN", "/account/membership");
    for (const link of [...links(main), ...links(admin)]) {
      expect(link.first?.tag, link.text).toBe("svg");
      expect(link.first?.attrs["aria-hidden"], link.text).toBe("true");
    }
    const current = find(main!, byAttr("aria-current", "page"));
    expect(current?.attrs["data-slot"]).toBe("nav-link");
    expect(classesOf(current)).toEqual(expect.arrayContaining(["aria-[current=page]:bg-primary", "border-transparent"]));
  });
});

describe("MobileNavLinks badges", () => {
  const badges = { "/admin/memberships": <CountBadge count={2} description="2 freeze requests waiting" className="ms-auto" /> };

  it("puts the admin badge in the Memberships link, after its icon and label", () => {
    state.pathname = "/admin/memberships";
    const tree = renderMarkup(<MobileNavLinks access={accessOf("ADMIN")} adminBadges={badges} />);
    const admin = find(tree, byAttr("aria-labelledby", "mobile-nav-admin"))!;
    const memberships = find(admin, byAttr("href", "/admin/memberships"))!;
    expect(memberships.attrs["aria-current"]).toBe("page");
    expect(elements(memberships).map((child) => child.tag)).toEqual(["svg", "span", "span"]);
    expect(textOf(memberships)).toBe("Memberships2, 2 freeze requests waiting");
    expect(findAll(tree, byAttr("data-slot", "count-badge"))).toHaveLength(1);
  });

  it.each([
    { who: "a member", access: accessOf("MEMBER") },
    { who: "an admin without two-factor", access: accessOf("ADMIN", false) },
  ])("shows no badge to $who, who has no admin section", ({ access }) => {
    const tree = renderMarkup(<MobileNavLinks access={access} adminBadges={badges} />);
    expect(find(tree, byAttr("data-slot", "count-badge"))).toBeUndefined();
    expect(textOf(tree)).not.toContain("freeze");
  });
});

describe("MobileNavAccount", () => {
  function account(pathname: string) {
    state.pathname = pathname;
    const tree = renderMarkup(<MobileNavAccount userName="Sami Ali Khan" />);
    return { tree, link: find(tree, byTag("a")) };
  }

  it("shows the avatar, the short name and the account link", () => {
    const { tree, link } = account("/account/membership");
    expect(textOf(find(tree, byAttr("data-slot", "initials-avatar"))!)).toBe("SK");
    expect(find(tree, byAttr("data-slot", "initials-avatar"))?.attrs["aria-hidden"]).toBe("true");
    expect(textOf(tree)).toContain("Sami K.");
    expect(link?.attrs.href).toBe("/account");
    expect(textOf(link!)).toBe("View account");
    expect(link?.attrs["aria-current"]).toBeUndefined();
  });

  it("marks the account link current on /account only", () => {
    expect(account("/account").link?.attrs["aria-current"]).toBe("page");
  });

  it("shows the current account page as the filled sheet pill, with a forced-colours hook", () => {
    const { link } = account("/account");
    expect(link?.attrs["data-slot"]).toBe("sheet-account-link");
    expect(classesOf(link)).toEqual(
      expect.arrayContaining([
        "border-transparent",
        "aria-[current=page]:bg-primary",
        "aria-[current=page]:text-primary-foreground",
        "aria-[current=page]:font-semibold",
        "aria-[current=page]:no-underline",
      ]),
    );
  });

  it("makes the account link 44 px tall on a coarse pointer, like the other Sheet rows", () => {
    expect(classesOf(account("/").link)).toEqual(expect.arrayContaining(["inline-flex", "items-center", "pointer-coarse:min-h-11"]));
  });
});

describe("MobileNav", () => {
  it("renders the trigger as the menu icon alone, named Open menu, with no visible text to contradict the name", () => {
    const trigger = find(renderMarkup(<MobileNav userName="Sami Khan" access={accessOf("MEMBER")} />), byAttr("aria-label", "Open menu"));
    expect(trigger?.tag).toBe("button");
    const children = elements(trigger!);
    expect(children.map((child) => child.tag)).toEqual(["svg"]);
    expect(children[0].attrs["aria-hidden"]).toBe("true");
    expect(textOf(trigger!)).toBe("");
    expect(find(trigger!, byAttr("data-slot", "initials-avatar"))).toBeUndefined();
  });
});
