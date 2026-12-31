import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthError } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { AdminNav } from "./admin-nav";
import { AdminTabBar } from "./admin-tab-bar";
import { PendingFreezeCount, adminNavBadges } from "./pending-freeze-count";

const query = vi.hoisted(() => ({ countPendingFreezes: vi.fn<() => Promise<number>>() }));

vi.mock("@/lib/services/memberships/queries", () => query);

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/admin/members",
}));

afterEach(() => {
  query.countPendingFreezes.mockReset();
  vi.restoreAllMocks();
});

async function render() {
  return renderServerMarkup(<PendingFreezeCount />);
}

describe("PendingFreezeCount", () => {
  it("shows the count with its screen reader text", async () => {
    query.countPendingFreezes.mockResolvedValue(3);
    const tree = await render();
    expect(textOf(find(tree, byAttr("data-slot", "count-badge"))!)).toBe("3");
    expect(textOf(tree)).toContain(", 3 freeze requests waiting");
  });

  it("shows nothing when no request waits", async () => {
    query.countPendingFreezes.mockResolvedValue(0);
    expect(textOf(await render())).toBe("");
  });

  it.each([
    { who: "someone who is no longer an admin", code: "FORBIDDEN" },
    { who: "an admin without two-factor", code: "TWO_FACTOR_REQUIRED" },
  ] as const)("shows nothing, without logging, for $who", async ({ code }) => {
    query.countPendingFreezes.mockRejectedValue(new AuthError(code));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(textOf(await render())).toBe("");
    expect(log).not.toHaveBeenCalled();
  });

  it("shows nothing when the query fails, and logs the error name only", async () => {
    query.countPendingFreezes.mockRejectedValue(new Error("connection to db.example.test lost"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(textOf(await render())).toBe("");
    expect(log).toHaveBeenCalledWith("[nav] pending freeze count unavailable", { name: "Error" });
  });
});

describe("AdminNav with the admin badges", () => {
  it("puts the count in the Today link, after its label, and nowhere else", async () => {
    query.countPendingFreezes.mockResolvedValue(4);
    const nav = find(await renderServerMarkup(<AdminNav badges={adminNavBadges()} />), byAttr("aria-label", "Admin"))!;
    const today = find(nav, (element) => element.tag === "a" && element.attrs.href === "/admin/today")!;
    expect(textOf(today)).toBe("Today4, 4 freeze requests waiting");
    expect(classesOf(find(today, byAttr("data-slot", "count-badge")))).toContain("ms-auto");
    expect(findAll(nav, byAttr("data-slot", "count-badge"))).toHaveLength(1);
  });

  it("shows the links at once, before the count loads", () => {
    query.countPendingFreezes.mockReturnValue(new Promise(() => {}));
    const nav = find(renderMarkup(<AdminNav badges={adminNavBadges()} />), byAttr("aria-label", "Admin"))!;
    const today = find(nav, (element) => element.tag === "a" && element.attrs.href === "/admin/today")!;
    expect(textOf(today)).toBe("Today");
    expect(find(nav, byTag("a"))).toBeDefined();
  });

  it("is a labelled list for each group, with the page's link marked", () => {
    query.countPendingFreezes.mockResolvedValue(0);
    const nav = find(renderMarkup(<AdminNav />), byAttr("aria-label", "Admin"))!;
    const groups = findAll(nav, byTag("ul")).map((list) => [
      textOf(find(nav, byAttr("id", String(list.attrs["aria-labelledby"])))!),
      findAll(list, byTag("li")).map(textOf),
    ]);
    expect(groups).toEqual([
      ["Front desk", ["Today", "Members", "Memberships", "Payments"]],
      ["Team", ["Users", "Trainers"]],
    ]);
    expect(findAll(nav, byAttr("aria-current", "page")).map(textOf)).toEqual(["Members"]);
  });
});

describe("AdminTabBar", () => {
  it("has the front desk's links with the count, below `md` and only in a window with room for it", async () => {
    query.countPendingFreezes.mockResolvedValue(2);
    const bar = find(await renderServerMarkup(<AdminTabBar badges={adminNavBadges()} />), byAttr("aria-label", "Front desk"))!;
    expect(findAll(bar, byTag("a")).map((link) => link.attrs.href)).toEqual([
      "/admin/today",
      "/admin/members",
      "/admin/memberships",
      "/admin/payments",
    ]);
    expect(findAll(bar, byAttr("aria-current", "page")).map(textOf)).toEqual(["Members"]);
    expect(textOf(bar)).toContain("2 freeze requests waiting");
    expect(classesOf(bar)).toEqual(expect.arrayContaining(["sticky", "bottom-0", "md:hidden", "short:hidden", "print:hidden"]));
  });
});
