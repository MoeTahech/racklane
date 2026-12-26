import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthError } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { AdminNav } from "./admin-nav";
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
  it("puts the count in the Memberships link, after its label, and nowhere else", async () => {
    query.countPendingFreezes.mockResolvedValue(4);
    const nav = find(await renderServerMarkup(<AdminNav badges={adminNavBadges()} />), byAttr("aria-label", "Admin"))!;
    const memberships = find(nav, (element) => element.tag === "a" && element.attrs.href === "/admin/memberships")!;
    expect(textOf(memberships)).toBe("Memberships4, 4 freeze requests waiting");
    expect(classesOf(find(memberships, byAttr("data-slot", "count-badge")))).toContain("ms-auto");
    expect(findAll(nav, byAttr("data-slot", "count-badge"))).toHaveLength(1);
  });

  it("shows the links at once, before the count loads", () => {
    query.countPendingFreezes.mockReturnValue(new Promise(() => {}));
    const nav = find(renderMarkup(<AdminNav badges={adminNavBadges()} />), byAttr("aria-label", "Admin"))!;
    const memberships = find(nav, (element) => element.tag === "a" && element.attrs.href === "/admin/memberships")!;
    expect(textOf(memberships)).toBe("Memberships");
    expect(find(nav, byTag("a"))).toBeDefined();
  });
});
