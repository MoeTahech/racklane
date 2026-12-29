import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderServerMarkup, textOf, type MarkupElement } from "../../../tests/support/markup";
import { accessOf, sessionUser } from "../../../tests/support/session-user";
import { SiteHeader } from "./site-header";

const state = vi.hoisted(() => ({ pathname: "/", user: null as SessionUser | null }));
const badges = vi.hoisted(() => ({ adminNavBadges: vi.fn(() => ({})) }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => state.pathname,
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => state.user }));

vi.mock("./pending-freeze-count", () => badges);

afterEach(() => {
  state.pathname = "/";
  state.user = null;
  badges.adminNavBadges.mockClear();
});

async function headerLinks(pathname: string) {
  state.pathname = pathname;
  const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
  return findAll(header, byTag("a")).map((link) => ({ text: textOf(link), href: link.attrs.href, link }));
}

describe("SiteHeader signed out", () => {
  it("shows the page's sections, then Sign in and Join on the landing page", async () => {
    const links = await headerLinks("/");
    expect(links.slice(1).map(({ href, text }) => [href, text])).toEqual([
      ["#gym", "The gym"],
      ["#plans", "Plans"],
      ["#membership", "Membership"],
      ["/sign-in", "Sign in"],
      ["/sign-up", "Join"],
    ]);
    expect(links[0].href).toBe("/");
  });

  it("keeps the sections off phones, in a labelled nav without Sign in and Join", async () => {
    const [, section, , , signIn] = await headerLinks("/");
    const nav = section.link.parent!;
    expect([nav.tag, nav.attrs["aria-label"]]).toEqual(["nav", "Main"]);
    expect(classesOf(nav)).toEqual(expect.arrayContaining(["hidden", "md:flex"]));
    expect(signIn.link.parent).not.toBe(nav);
  });

  it("draws Join as the filled pill, the same height as Sign in, also on the landing page", async () => {
    for (const [pathname, height] of [["/", "h-11"], ["/invite/trainer/abc", "h-9"]]) {
      const links = await headerLinks(pathname);
      for (const href of ["/sign-in", "/sign-up"]) {
        expect(classesOf(links.find((link) => link.href === href)?.link)).toContain(height);
      }
    }
  });

  it("has the same Sign in and Join on every page without its own", async () => {
    const links = await headerLinks("/invite/trainer/abc");
    expect(links.map(({ href }) => href)).toEqual(["/", "/sign-in", "/sign-up"]);
    const signIn = classesOf(links.find(({ href }) => href === "/sign-in")?.link);
    const join = classesOf(links.find(({ href }) => href === "/sign-up")?.link);
    expect(join).toEqual(expect.arrayContaining(["bg-primary", "text-primary-foreground", "rounded-full", "h-9"]));
    expect(join).not.toContain("h-10");
    expect(signIn).toEqual(expect.arrayContaining(["rounded-full", "h-9"]));
  });

  it("leaves out Sign in on the sign-in page", async () => {
    expect((await headerLinks("/sign-in")).map(({ text }) => text)).toEqual([expect.any(String), "Join"]);
  });

  it("leaves out Join on the sign-up page", async () => {
    expect((await headerLinks("/sign-up")).map(({ text }) => text)).toEqual([expect.any(String), "Sign in"]);
  });

  it("has no main nav, account pill or menu", async () => {
    state.pathname = "/sign-in";
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(find(header, byTag("nav"))).toBeUndefined();
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeUndefined();
    expect(badges.adminNavBadges).not.toHaveBeenCalled();
  });
});

describe("SiteHeader signed in on the landing page", () => {
  it("has today's nav, account pill and phone menu, and no sections", async () => {
    state.user = sessionUser({ id: "u1", name: "Sami Khan", email: "sami@example.test", ...accessOf("MEMBER") });
    const links = await headerLinks("/");
    expect(links.map(({ href }) => href)).toEqual(["/", "/account/membership", "/account"]);
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeDefined();
    expect(find(header, byAttr("data-header-look"))).toBeDefined();
  });
});

describe("SiteHeader admin badges", () => {
  const user = (role: SessionUser["role"], twoFactorEnabled?: boolean): SessionUser =>
    sessionUser({ id: "u1", name: "Sami Khan", email: "sami@example.test", ...accessOf(role, twoFactorEnabled) });
  const hrefs = (header: MarkupElement) => findAll(header, byTag("a")).map((link) => link.attrs.href);

  it.each(["MEMBER", "TRAINER"] as const)("never builds the freeze count for a %s", async (role) => {
    state.user = user(role);
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeDefined();
    expect(badges.adminNavBadges).not.toHaveBeenCalled();
    expect(find(header, byAttr("data-slot", "count-badge"))).toBeUndefined();
  });

  it("builds it for the phone menu of an admin", async () => {
    state.user = user("ADMIN");
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(hrefs(header)).toContain("/admin/users");
    expect(badges.adminNavBadges).toHaveBeenCalledTimes(1);
  });

  it("shows an admin without two-factor a member's header: no Admin link, no freeze count", async () => {
    state.user = user("MEMBER");
    const member = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    state.user = user("ADMIN", false);
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(hrefs(header)).toEqual(hrefs(member));
    expect(hrefs(header).filter((href) => href.startsWith("/admin"))).toEqual([]);
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeDefined();
    expect(badges.adminNavBadges).not.toHaveBeenCalled();
  });
});
