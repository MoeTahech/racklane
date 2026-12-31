import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { accessOf, sessionUser } from "../../../tests/support/session-user";
import AdminLayout from "./layout";
import AdminMemberPage from "./members/[userId]/page";
import AdminMembersPage from "./members/page";
import AdminMembershipPage from "./memberships/[id]/page";
import AdminMembershipsPage from "./memberships/page";
import AdminPaymentsPage from "./payments/page";
import AdminTodayPage from "./today/page";
import AdminTrainersPage from "./trainers/page";
import AdminUsersPage from "./users/page";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/admin/members",
}));

const cookie = vi.hoisted(() => ({ menu: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "fitgate-admin-menu" && cookie.menu !== undefined ? { name, value: cookie.menu } : undefined),
  }),
}));

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
const ID = "00000000-0000-4000-8000-000000000001";
const noParams = Promise.resolve({});
const noSearch = Promise.resolve({});

const PAGES: { name: string; page: ReactElement }[] = [
  { name: "today", page: <AdminTodayPage params={noParams} searchParams={noSearch} /> },
  { name: "members", page: <AdminMembersPage params={noParams} searchParams={noSearch} /> },
  {
    name: "member detail",
    page: <AdminMemberPage params={Promise.resolve({ userId: ID })} searchParams={noSearch} />,
  },
  { name: "memberships", page: <AdminMembershipsPage params={noParams} searchParams={noSearch} /> },
  {
    name: "membership detail",
    page: <AdminMembershipPage params={Promise.resolve({ id: ID })} searchParams={noSearch} />,
  },
  { name: "payments", page: <AdminPaymentsPage params={noParams} searchParams={noSearch} /> },
  { name: "users", page: <AdminUsersPage params={noParams} searchParams={noSearch} /> },
  { name: "trainers", page: <AdminTrainersPage params={noParams} searchParams={noSearch} /> },
];

function userWithRole(role: SessionUser["role"], twoFactorEnabled?: boolean): SessionUser {
  return sessionUser({
    id: "00000000-0000-4000-8000-000000000000",
    name: `Test ${role}`,
    email: `${role}@example.test`,
    ...accessOf(role, twoFactorEnabled),
  });
}

const REFUSED = [
  { who: "MEMBER", user: userWithRole("MEMBER") },
  { who: "TRAINER", user: userWithRole("TRAINER") },
  { who: "ADMIN without two-factor", user: userWithRole("ADMIN", false) },
];

function inLayout(children: ReactElement): ReactElement {
  return <AdminLayout params={noParams}>{children}</AdminLayout>;
}

const marker = <p data-testid="admin-child">Admin child</p>;

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { digest?: string }).digest;
  }
  return undefined;
}

afterEach(() => {
  session.user = null;
  cookie.menu = undefined;
});

describe.each(REFUSED)("admin layout before the check, for a $who", ({ user }) => {
  it.each(PAGES)("keeps the $name page heading and the sidebar out of the pre-check shell", ({ page }) => {
    session.user = user;
    const shell = renderMarkup(inLayout(page));
    expect.soft(findAll(shell, (element) => /^h[1-6]$/.test(element.tag)).map(textOf), "headings").toEqual([]);
    expect.soft(find(shell, byAttr("aria-label", "Admin")), "admin sidebar").toBeUndefined();
    expect.soft(findAll(shell, byTag("a")).map(textOf), "links").toEqual([]);
    expect.soft(find(shell, byTag("main")), "page main").toBeUndefined();
    expect.soft(textOf(shell).trim(), "text").toBe("");
  });
});

describe.each(["MEMBER", "TRAINER"] as const)("admin layout for a %s", (role) => {
  it("is a 404 and renders nothing of the admin area", async () => {
    session.user = userWithRole(role);
    expect(await digestOf(renderServerMarkup(inLayout(marker)))).toBe(NOT_FOUND_DIGEST);
  });
});

describe("admin layout", () => {
  it("redirects a signed-out visitor to sign-in", async () => {
    const digest = await digestOf(renderServerMarkup(inLayout(marker)));
    expect(digest).toMatch(/^NEXT_REDIRECT;/);
    expect(digest).toContain(`/sign-in?next=${encodeURIComponent("/admin/today")}`);
  });

  it("sends an admin without two-factor to the setup and back to Today, whatever the page", async () => {
    session.user = userWithRole("ADMIN", false);
    const digest = await digestOf(renderServerMarkup(inLayout(marker)));
    expect(digest?.split(";")[2]).toBe(`/account/two-factor?next=${encodeURIComponent("/admin/today")}`);
  });

  it("renders the sidebar and the page for an admin", async () => {
    session.user = userWithRole("ADMIN");
    const root = await renderServerMarkup(inLayout(marker));
    expect(find(root, byAttr("aria-label", "Admin"))).toBeDefined();
    expect(find(root, byAttr("data-testid", "admin-child"))).toBeDefined();
  });

  it.each([
    ["full", "full"],
    ["icons", "icons"],
    ["anything else", "auto"],
    [undefined, "auto"],
  ])("draws the menu as the cookie %j left it", async (value, menu) => {
    session.user = userWithRole("ADMIN");
    cookie.menu = value;
    const root = await renderServerMarkup(inLayout(marker));
    expect(find(root, byAttr("aria-label", "Admin"))?.attrs["data-menu"]).toBe(menu);
  });

  it("has its columns on screen only, since the menu isn't printed", async () => {
    session.user = userWithRole("ADMIN");
    const root = await renderServerMarkup(inLayout(marker));
    expect(classesOf(find(root, byAttr("aria-label", "Admin")))).toContain("print:hidden");
    const columns = classesOf(find(root, (element) => "data-admin-area" in element.attrs)).filter((name) => name.includes("grid"));
    expect(columns.length).toBeGreaterThan(0);
    expect(columns.filter((name) => !name.startsWith("not-print:"))).toEqual([]);
  });
});
