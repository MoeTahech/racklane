import type { ReactElement } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ListPages } from "@/components/list-pages";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listMembers, listMemberships, listPayments } from "@/lib/services/memberships/queries";
import { listUsers } from "@/lib/services/users";
import { resetDatabase } from "../../../tests/support/database";
import { createManualPayment, createOwnedMembership, createPlan, createUser } from "../../../tests/support/factories";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf, type MarkupElement } from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
import AdminMembersPage from "./members/page";
import AdminMembershipsPage from "./memberships/page";
import AdminPaymentsPage from "./payments/page";
import AdminUsersPage from "./users/page";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("@/lib/services/memberships/queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/services/memberships/queries")>();
  const { listMembers, listMemberships, listPayments } = original;
  return { ...original, listMembers: vi.fn(listMembers), listMemberships: vi.fn(listMemberships), listPayments: vi.fn(listPayments) };
});

vi.mock("@/lib/services/users", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/services/users")>();
  return { ...original, listUsers: vi.fn(original.listUsers) };
});

const TOP = "Pagination, top of the list";
const END = "Pagination";

const linksOf = (nav: MarkupElement | undefined) =>
  nav ? findAll(nav, byTag("a")).map((link) => [link.attrs["aria-label"] ?? textOf(link), link.attrs.href]) : [];

beforeAll(async () => {
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  const admin = await createUser({ role: "ADMIN", name: "Rana Front" });
  session.user = sessionUser(admin);
  const plan = await createPlan({ name: "Basic" });
  for (let i = 0; i < 27; i++) {
    const membership = await createOwnedMembership(await createUser({ name: `Gina ${i}` }), plan);
    await createManualPayment(membership, admin.id);
  }
});

beforeEach(() => {
  vi.clearAllMocks();
});

type Params = Record<string, string>;

const LISTS = [
  { path: "/admin/members", load: listMembers, page: AdminMembersPage, kept: { q: "gina", status: "active" } },
  { path: "/admin/users", load: listUsers, page: AdminUsersPage, kept: { q: "gina", role: "MEMBER" } },
  { path: "/admin/memberships", load: listMemberships, page: AdminMembershipsPage, kept: { q: "gina", source: "MANUAL" } },
  { path: "/admin/payments", load: listPayments, page: AdminPaymentsPage, kept: { q: "gina", range: "all", method: "CASH" } },
] as const;

describe.each(LISTS)("the page switch on $path", ({ path, load, page, kept }) => {
  const render = page as (props: { params: Promise<object>; searchParams: Promise<Params> }) => ReactElement;
  const visit = (searchParams: Params) => renderServerMarkup(render({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }));
  const keptParams = new URLSearchParams(kept).toString();

  it("says where the list is, keeps the search and the filters, and shares one load with the list", async () => {
    const root = await visit(kept);
    expect(load).toHaveBeenCalledTimes(1);

    const top = find(root, byAttr("aria-label", TOP))!;
    expect(textOf(find(top, byTag("p"))!)).toBe("1 to 25 of 27");
    expect(linksOf(top)).toEqual([["Next page", `${path}?${keptParams}&page=2`]]);
    expect(linksOf(find(root, byAttr("aria-label", END)))).toEqual([["Next", `${path}?${keptParams}&page=2`]]);
    // Before the list in the page, in the title's row.
    expect(find(find(root, byAttr("data-slot", "header-pages"))!, byAttr("aria-label", TOP))).toBeDefined();
  });

  it("leads back from the last page, where the other arrow is disabled", async () => {
    const top = find(await visit({ ...kept, page: "2" }), byAttr("aria-label", TOP))!;
    expect(textOf(find(top, byTag("p"))!)).toBe("26 to 27 of 27");
    expect(linksOf(top)).toEqual([["Previous page", `${path}?${keptParams}`]]);
    const next = find(top, byAttr("aria-label", "Next page"))!;
    expect(next.tag).not.toBe("a");
    expect(next.attrs).toMatchObject({ role: "link", "aria-disabled": "true" });
  });

  it("starts a search and a filter at page 1", async () => {
    const root = await visit({ ...kept, page: "2" });
    const search = find(root, byAttr("role", "search"))!;
    expect(findAll(search, byAttr("type", "hidden")).map((input) => input.attrs.name)).not.toContain("page");
    const filters = findAll(root, byAttr("data-slot", "filter-chip"));
    expect(filters.length).toBeGreaterThan(0);
    expect(filters.filter((chip) => chip.attrs.href.includes("page="))).toEqual([]);
  });

  it("isn't there while everything fits on one page, and the title never waits for the list", async () => {
    const root = await visit({ q: "gina 1" });
    expect(find(root, byAttr("aria-label", TOP))).toBeUndefined();

    const shell = renderMarkup(render({ params: Promise.resolve({}), searchParams: new Promise(() => {}) }));
    expect(findAll(shell, byTag("h1"))).toHaveLength(1);
    expect(find(shell, byAttr("aria-label", TOP))).toBeUndefined();
  });
});

describe("ListPages", () => {
  const top = (props: Partial<Parameters<typeof ListPages>[0]>) =>
    renderMarkup(<ListPages page={2} pageCount={3} pageSize={25} total={51} hrefFor={(page) => `/list?page=${page}`} {...props} />);

  it("has both arrows in the middle, and one number for a single row", () => {
    expect(linksOf(top({}))).toEqual([
      ["Previous page", "/list?page=1"],
      ["Next page", "/list?page=3"],
    ]);
    expect(textOf(find(top({ page: 3 }), byTag("p"))!)).toBe("51 of 51");
  });

  it("leads back to the last page from an address past the end", () => {
    const past = top({ page: 9 });
    expect(textOf(find(past, byTag("p"))!)).toBe("0 of 51");
    expect(linksOf(past)).toEqual([["Previous page", "/list?page=3"]]);
  });

  it("reads nothing out when the page loads", () => {
    expect(textOf(find(top({}), byAttr("role", "status"))!)).toBe("");
  });

  it("is 36 px for a mouse and 44 px to touch", () => {
    expect(classesOf(find(top({}), byTag("a")))).toEqual(expect.arrayContaining(["size-9", "pointer-coarse:size-11"]));
  });
});
