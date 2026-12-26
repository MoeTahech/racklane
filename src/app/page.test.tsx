import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import {
  byAttr,
  byTag,
  classesOf,
  find,
  findAll,
  renderMarkup,
  renderServerMarkup,
  textOf,
} from "../../tests/support/markup";
import { sessionUser } from "../../tests/support/session-user";
import Home from "./page";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => session.user }));

const member = sessionUser({
  id: "00000000-0000-4000-8000-000000000000",
  name: "Pat Member",
  email: "pat@example.test",
  role: "MEMBER",
  twoFactorEnabled: false,
});

afterEach(() => {
  session.user = null;
});

async function linksOf() {
  const page = await renderServerMarkup(<Home />);
  const main = find(page, byTag("main"))!;
  return findAll(main, byTag("a")).map((link) => ({ href: link.attrs.href, text: textOf(link), link }));
}

describe("landing page", () => {
  it("offers a signed-out visitor to create an account or sign in", async () => {
    const links = await linksOf();
    expect(links.map(({ href, text }) => ({ href, text }))).toEqual([
      { href: "/sign-up", text: "Create an account" },
      { href: "/sign-in", text: "Sign in" },
    ]);
  });

  it("offers a signed-in visitor one primary link to their account", async () => {
    session.user = member;
    const links = await linksOf();
    expect(links.map(({ href, text }) => ({ href, text }))).toEqual([
      { href: "/account", text: "Go to your account" },
    ]);
    expect(classesOf(links[0].link)).toEqual(expect.arrayContaining(["bg-primary", "h-11"]));
  });

  it("sends the heading, text and a reserved empty row in the shell, with no links", () => {
    const shell = renderMarkup(<Home />);
    expect(textOf(find(shell, byTag("h1"))!)).toBe("Your gym, without the front-desk queue.");
    expect(find(shell, byTag("a"))).toBeUndefined();
    const placeholder = find(shell, byAttr("aria-hidden", "true"))!;
    expect(placeholder).toBeDefined();
    expect(classesOf(placeholder)).toContain("min-h-11");
    expect(textOf(placeholder)).toBe("");
  });

  it("top-aligns the hero so only the last row can change height", () => {
    const main = find(renderMarkup(<Home />), byTag("main"))!;
    expect(classesOf(main)).not.toContain("justify-center");
  });
});
