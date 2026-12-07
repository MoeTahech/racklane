import { afterEach, describe, expect, it, vi } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { SiteHeader } from "./site-header";

const state = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => state.pathname,
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => null }));

afterEach(() => {
  state.pathname = "/";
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
  });
});
