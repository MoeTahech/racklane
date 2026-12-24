import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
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
  it("shows the wordmark, Sign in and Join on the home page", async () => {
    const links = await headerLinks("/");
    expect(links.map(({ href }) => href)).toEqual(["/", "/sign-in", "/sign-up"]);
  });

  it("draws Join as the filled pill, the same height as Sign in", async () => {
    const links = await headerLinks("/");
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
    state.pathname = "/";
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(find(header, byTag("nav"))).toBeUndefined();
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeUndefined();
    expect(badges.adminNavBadges).not.toHaveBeenCalled();
  });
});

describe("SiteHeader admin badges", () => {
  const user = (role: SessionUser["role"]): SessionUser =>
    sessionUser({ id: "u1", name: "Sami Khan", email: "sami@example.test", role, twoFactorEnabled: false });

  it.each(["MEMBER", "TRAINER"] as const)("never builds the freeze count for a %s", async (role) => {
    state.user = user(role);
    const header = find(await renderServerMarkup(<SiteHeader />), byTag("header"))!;
    expect(find(header, byAttr("aria-label", "Open menu"))).toBeDefined();
    expect(badges.adminNavBadges).not.toHaveBeenCalled();
    expect(find(header, byAttr("data-slot", "count-badge"))).toBeUndefined();
  });

  it("builds it for the phone menu of an admin", async () => {
    state.user = user("ADMIN");
    await renderServerMarkup(<SiteHeader />);
    expect(badges.adminNavBadges).toHaveBeenCalledTimes(1);
  });
});
