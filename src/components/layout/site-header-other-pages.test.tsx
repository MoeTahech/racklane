import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import {
  byAttr,
  byTag,
  classesOf,
  elements,
  find,
  findAll,
  renderMarkup,
  renderServerMarkup,
  type MarkupElement,
} from "../../../tests/support/markup";
import { accessOf, sessionUser } from "../../../tests/support/session-user";
import { SiteHeader } from "./site-header";

const state = vi.hoisted(() => ({ pathname: "/", user: null as SessionUser | null }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => state.pathname,
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => state.user }));

vi.mock("./pending-freeze-count", () => ({ adminNavBadges: () => ({}) }));

afterEach(() => {
  state.pathname = "/";
  state.user = null;
});

const user = (role: SessionUser["role"]) =>
  sessionUser({ id: "u1", name: "Sami Khan", email: "sami@example.test", ...accessOf(role) });

/**
 * Without what matches only inside `[data-compact]` or `[data-admin-area]`, since the header is never in either, and what
 * the landing page and the photo pages don't have.
 */
const withoutCompact = (classes: string) =>
  classes
    .split(" ")
    .filter((name) => !/^(compact(-row)?|in-data-admin-area|plain-page):/.test(name))
    .join(" ");

/**
 * Every tag, attribute and text, one per line. Left out: React's generated ids, which depend on the tree, the admin
 * area's sizes, and what is inside the home link, which `wordmark.test.tsx` covers.
 */
function outline(node: MarkupElement, depth = 0): string {
  const attrs = Object.entries(node.attrs)
    .filter(([name]) => name !== "id")
    .map(([name, value]) => ` ${name}="${name === "class" ? withoutCompact(String(value)) : value}"`)
    .join("");
  const inside = node.attrs.href === "/" ? [] : node.children;
  const children = inside.map((child) =>
    typeof child === "string" ? `${"  ".repeat(depth + 1)}${child}` : outline(child, depth + 1),
  );
  return [`${"  ".repeat(depth)}<${node.tag}${attrs}>`, ...children].join("\n");
}

const headerOf = (page: MarkupElement) => find(page, byTag("header"))!;

/**
 * A change to the header itself changes the snapshots; a change to the landing page's look must not. The classes are those of
 * the bar on paper; `globals.css` has its look on screen.
 */
describe("SiteHeader away from the landing page", () => {
  it("keeps the static shell as it was", () => {
    state.pathname = "/sign-in";
    expect(outline(headerOf(renderMarkup(<SiteHeader />)))).toMatchSnapshot();
  });

  it("keeps /sign-in as it was", async () => {
    state.pathname = "/sign-in";
    expect(outline(headerOf(await renderServerMarkup(<SiteHeader />)))).toMatchSnapshot();
  });

  it("keeps /account as it was", async () => {
    state.pathname = "/account";
    state.user = user("MEMBER");
    expect(outline(headerOf(await renderServerMarkup(<SiteHeader />)))).toMatchSnapshot();
  });

  it("keeps an admin page as it was", async () => {
    state.pathname = "/admin/members";
    state.user = user("ADMIN");
    expect(outline(headerOf(await renderServerMarkup(<SiteHeader />)))).toMatchSnapshot();
  });

  it.each(["/sign-in", "/account", "/admin/members"])("has the marker of the other pages' bar on %s, never the landing page's", async (pathname) => {
    state.pathname = pathname;
    const header = headerOf(await renderServerMarkup(<SiteHeader />));
    expect(find(header, byAttr("data-header-look"))).toBeDefined();
    expect(find(header, byAttr("data-home"))).toBeUndefined();
    expect(elements(header).map(({ tag }) => tag)).toEqual(["span", "script", "div"]);
  });

  it("gives each link its own white fill, which only the current one shows", async () => {
    state.pathname = "/admin/members";
    state.user = user("ADMIN");
    const nav = find(headerOf(await renderServerMarkup(<SiteHeader />)), byAttr("aria-label", "Main"))!;
    const fills = findAll(nav, byAttr("data-sliding-fill"));
    expect(fills).toHaveLength(findAll(nav, byTag("a")).length);
    for (const fill of fills) {
      expect(fill.attrs["aria-hidden"]).toBe("true");
      expect(classesOf(fill)).toEqual(
        expect.arrayContaining(["invisible", "-z-10", "bg-header-foreground", "group-aria-[current=page]/nav-pill:visible", "forced-colors:hidden"]),
      );
    }
    expect(classesOf(nav)).toContain("isolate");
  });
});
