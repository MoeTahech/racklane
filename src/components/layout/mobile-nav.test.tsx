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

function menu(role: "MEMBER" | "TRAINER" | "ADMIN", pathname: string) {
  state.pathname = pathname;
  const tree = renderMarkup(<MobileNavLinks role={role} />);
  return {
    main: find(tree, byAttr("aria-label", "Main")),
    admin: find(tree, byAttr("aria-labelledby", "mobile-nav-admin")),
  };
}

describe("MobileNavLinks", () => {
  it("lists Membership for members, with no admin section and no Account item", () => {
    const { main, admin } = menu("MEMBER", "/account/membership");
    expect(links(main).map(({ text, current }) => [text, current])).toEqual([["Membership", "page"]]);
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
});

describe("MobileNav", () => {
  it("renders the trigger as the avatar and menu icon, named Open menu", () => {
    const trigger = find(renderMarkup(<MobileNav userName="Sami Khan" role="MEMBER" />), byAttr("aria-label", "Open menu"));
    expect(trigger?.tag).toBe("button");
    expect(textOf(trigger!)).toBe("SK");
    expect(find(trigger!, byTag("svg"))?.attrs["aria-hidden"]).toBe("true");
  });
});
