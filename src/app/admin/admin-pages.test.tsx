import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../tests/support/database";
import { createFreeze, createManualPayment, createOwnedMembership, createPlan, createUser } from "../../../tests/support/factories";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { extendFromCurrentEnd } from "../../../tests/support/memberships";
import { accessOf, sessionUser } from "../../../tests/support/session-user";
import { MemberDetailView } from "./members/[userId]/member-detail";
import { MembersList } from "./members/members-list";
import { MembershipDetailView } from "./memberships/[id]/membership-detail";
import { MembershipsList } from "./memberships/memberships-list";
import { PendingFreezes } from "./memberships/pending-freezes";
import { PaymentsList } from "./payments/payments-list";
import { TrainersOverview } from "./trainers/trainers-overview";
import AdminUsersPage from "./users/page";
import { UsersList } from "./users/users-list";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

type Target = { memberId: string; membershipId: string };

type PageCase = {
  name: string;
  path: (target: Target) => string;
  render: (target: Target) => Promise<ReactElement>;
  /** Something only the rendered page contains. */
  marker: (root: ReturnType<typeof renderMarkup>, target: Target) => boolean;
};

function membershipDetail(id: string, searchParams: Record<string, string | string[]> = {}): Promise<ReactElement> {
  return MembershipDetailView({ params: Promise.resolve({ id }), searchParams: Promise.resolve(searchParams) });
}

const PAGES: PageCase[] = [
  {
    name: "members list",
    path: () => "/admin/members",
    render: () => MembersList({ searchParams: Promise.resolve({}) }),
    marker: (root) => Boolean(find(root, byAttr("role", "search"))),
  },
  {
    name: "member detail",
    path: ({ memberId }) => `/admin/members/${memberId}`,
    render: ({ memberId }) => MemberDetailView({ params: Promise.resolve({ userId: memberId }) }),
    marker: (root) => textOf(root).includes("Gina Guarded"),
  },
  {
    name: "memberships list",
    path: () => "/admin/memberships",
    render: () => MembershipsList({ searchParams: Promise.resolve({}) }),
    marker: (root) => Boolean(find(root, byAttr("aria-label", "Filter memberships"))),
  },
  {
    name: "membership detail",
    path: ({ membershipId }) => `/admin/memberships/${membershipId}`,
    render: ({ membershipId }) => membershipDetail(membershipId),
    marker: (root) => textOf(root).includes("Gina Guarded"),
  },
  {
    name: "payments",
    path: () => "/admin/payments",
    render: () => PaymentsList({ searchParams: Promise.resolve({}) }),
    marker: (root) => Boolean(find(root, byAttr("aria-label", "Filter payments"))),
  },
  {
    name: "trainers",
    path: () => "/admin/trainers",
    render: () => TrainersOverview(),
    marker: (root) => findAll(root, byTag("h2")).map(textOf).includes("Invites"),
  },
  {
    name: "users",
    path: () => "/admin/users",
    render: () => UsersList({ searchParams: Promise.resolve({}) }),
    marker: (root) => Boolean(find(root, byAttr("aria-label", "Search users"))),
  },
];

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { digest?: string }).digest;
  }
  return undefined;
}

let target: Target;

function userWithRole(role: SessionUser["role"], twoFactorEnabled?: boolean): SessionUser {
  return sessionUser({
    id: "00000000-0000-4000-8000-000000000000",
    name: `Test ${role}`,
    email: `${role}@example.test`,
    ...accessOf(role, twoFactorEnabled),
  });
}

beforeEach(async () => {
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
  const member = await createUser({ name: "Gina Guarded" });
  const plan = await createPlan();
  const membership = await createOwnedMembership(member, plan);
  await createManualPayment(membership, member.id);
  target = { memberId: member.id, membershipId: membership.id };
});

afterEach(() => {
  session.user = null;
});

describe.each([
  {
    name: "members list",
    render: () => MembersList({ searchParams: Promise.resolve({ q: "gina", status: "active", page: "3" }) }),
    next: "/admin/members?q=gina&status=active&page=3",
  },
  {
    name: "memberships list",
    render: () => MembershipsList({ searchParams: Promise.resolve({ status: "ended", source: "MANUAL", page: "3" }) }),
    next: "/admin/memberships?status=ended&source=MANUAL&page=3",
  },
  {
    name: "users",
    render: () => UsersList({ searchParams: Promise.resolve({ q: "gina", role: "TRAINER", page: "3" }) }),
    next: "/admin/users?q=gina&role=TRAINER&page=3",
  },
  {
    name: "payments",
    render: () => PaymentsList({ searchParams: Promise.resolve({ method: "CASH", page: "3" }) }),
    next: "/admin/payments?method=CASH&page=3",
  },
  {
    name: "membership detail",
    render: () => membershipDetail("0190f2a0-0000-7000-8000-000000000000", { auditPage: "3" }),
    next: "/admin/memberships/0190f2a0-0000-7000-8000-000000000000?auditPage=3",
  },
])("admin $name sign-in return path", ({ render, next }) => {
  it("keeps the filters and the page", async () => {
    session.user = null;
    expect(await digestOf(render())).toContain(`/sign-in?next=${encodeURIComponent(next)}`);
  });
});

describe("admin member detail payments", () => {
  it("shows a long reference and the recorder in the wrapping plan column", async () => {
    session.user = userWithRole("ADMIN");
    const membership = await db.membership.findUniqueOrThrow({ where: { id: target.membershipId } });
    const reference = `BANK-TRANSFER-${"0123456789".repeat(6)}`;
    await createManualPayment(membership, target.memberId, { reference });

    const root = renderMarkup(await MemberDetailView({ params: Promise.resolve({ userId: target.memberId }) }));
    const table = find(root, byAttr("aria-label", "Payments of Gina Guarded"));
    expect(table).toBeDefined();
    const cell = find(table!, (element) => element.tag === "td" && textOf(element).includes(reference));
    expect(classesOf(cell)).toContain("wrap-anywhere");
    expect(textOf(cell!)).toContain("Recorded by Gina Guarded");
    expect(findAll(table!, byTag("th")).map(textOf)).not.toContain("Recorded by");
  });
});

describe("admin extend form", () => {
  it.each([
    { name: "member page", render: () => MemberDetailView({ params: Promise.resolve({ userId: target.memberId }) }) },
    { name: "membership page", render: () => membershipDetail(target.membershipId) },
  ])("carries the stored period end on the $name, and the new one after an extension", async ({ render }) => {
    const admin = await createUser({ role: "ADMIN" });
    session.user = sessionUser(admin);
    const shownEnd = async () => find(renderMarkup(await render()), byAttr("name", "shownEnd"))?.attrs;
    const stored = await db.membership.findUniqueOrThrow({ where: { id: target.membershipId } });
    expect(await shownEnd()).toMatchObject({ type: "hidden", value: stored.currentPeriodEnd.toISOString() });

    const { newEnd } = await extendFromCurrentEnd({ actorId: admin.id, membershipId: target.membershipId, method: "CASH" });

    expect(await shownEnd()).toMatchObject({ type: "hidden", value: newEnd.toISOString() });
  });
});

describe("admin payments receipt links", () => {
  it("links each payment to its receipt, naming the member so links in the list differ", async () => {
    session.user = userWithRole("ADMIN");
    const other = await createUser({ name: "Omar Other" });
    const otherMembership = await createOwnedMembership(other, await createPlan());
    const { id: otherPaymentId } = await createManualPayment(otherMembership, other.id);
    await db.payment.create({
      data: { membershipId: otherMembership.id, userId: other.id, method: "STRIPE", status: "PENDING", amountCents: 3000 },
    });

    const root = renderMarkup(await PaymentsList({ searchParams: Promise.resolve({}) }));
    const links = findAll(root, (element) => element.tag === "a" && String(element.attrs.href).startsWith("/receipts/"));
    const names = new Map(links.map((link) => [link.attrs.href, textOf(link)]));
    const [ginaPayment] = await db.payment.findMany({ where: { userId: target.memberId } });
    expect([...names.keys()].sort()).toEqual([`/receipts/${ginaPayment.id}`, `/receipts/${otherPaymentId}`].sort());
    expect(names.get(`/receipts/${ginaPayment.id}`)).toMatch(/^Receipt for Gina Guarded, \$30, paid /);
    expect(names.get(`/receipts/${otherPaymentId}`)).toMatch(/^Receipt for Omar Other, \$30, paid /);
  });
});

describe("admin membership receipt links", () => {
  it("links the membership's payment to its receipt", async () => {
    session.user = userWithRole("ADMIN");
    const [payment] = await db.payment.findMany({ where: { membershipId: target.membershipId } });

    const root = renderMarkup(await membershipDetail(target.membershipId));
    const table = find(root, byAttr("aria-label", "Payments"));
    const link = find(table!, (element) => element.tag === "a" && element.attrs.href === `/receipts/${payment.id}`);
    expect(textOf(link!)).toMatch(/^Receipt for \$30, paid /);
  });
});

describe("admin membership audit trail", () => {
  const base = () => `/admin/memberships/${target.membershipId}`;
  const hash = () => `#audit-${target.membershipId}`;

  /** 120 rows, `event.0` the oldest: three pages of 50. */
  async function auditRows() {
    const start = Date.parse("2026-12-01T08:00:00.000Z");
    await db.auditLog.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({
        action: `event.${i}`,
        targetType: "membership",
        targetId: target.membershipId,
        createdAt: new Date(start + i * 1000),
      })),
    });
  }

  async function visit(searchParams: Record<string, string | string[]> = {}) {
    const root = renderMarkup(await membershipDetail(target.membershipId, searchParams));
    const table = find(root, byAttr("aria-label", "Audit trail"));
    const nav = find(root, byAttr("aria-label", "Pagination"));
    return {
      root,
      actions: table ? findAll(table, byTag("p")).map(textOf).filter((text) => text.startsWith("event.")) : [],
      links: nav ? findAll(nav, byTag("a")).map((link) => [textOf(link), link.attrs.href]) : [],
      position: nav ? textOf(nav) : "",
    };
  }

  it("reaches the oldest entry on the last page, with links that lead back to the section", async () => {
    session.user = userWithRole("ADMIN");
    await auditRows();

    const first = await visit();
    expect(first.actions).toHaveLength(50);
    expect(first.actions[0]).toBe("event.119");
    expect(first.position).toContain("Page 1 of 3");
    expect(first.links).toEqual([["Next", `${base()}?auditPage=2${hash()}`]]);
    expect(find(first.root, byAttr("id", hash().slice(1)))?.tag).toBe("section");

    const middle = await visit({ auditPage: "2" });
    expect(middle.links).toEqual([
      ["Previous", `${base()}${hash()}`],
      ["Next", `${base()}?auditPage=3${hash()}`],
    ]);

    const last = await visit({ auditPage: "3" });
    expect(last.actions).toHaveLength(20);
    expect(last.actions.at(-1)).toBe("event.0");
    expect(last.links).toEqual([["Previous", `${base()}?auditPage=2${hash()}`]]);
  });

  it("treats a bad page number like the other lists: page 1, or an empty page past the end", async () => {
    session.user = userWithRole("ADMIN");
    await auditRows();

    for (const auditPage of ["x", "0", "-1", "1.5", "10001", ["2", "3"]]) {
      expect((await visit({ auditPage })).position, String(auditPage)).toContain("Page 1 of 3");
    }

    const past = await visit({ auditPage: "9" });
    expect(past.actions).toEqual([]);
    expect(textOf(past.root)).toContain("No audit entries");
    expect(past.position).toContain("Page 9 of 3");
  });

  it("shows no page links while everything fits on one page", async () => {
    session.user = userWithRole("ADMIN");
    expect((await visit()).links).toEqual([]);
  });
});

describe("admin record payment plan list", () => {
  it("shows a monthly plan's price with /month and a longer plan's without", async () => {
    session.user = userWithRole("ADMIN");
    await createPlan({ name: "Quarterly Pass", intervalMonths: 3, priceCents: 8100, sortOrder: 99 });

    const root = renderMarkup(await MemberDetailView({ params: Promise.resolve({ userId: target.memberId }) }));
    const options = findAll(root, byTag("option")).map(textOf);
    expect(options).toEqual(expect.arrayContaining([expect.stringMatching(/ · \$\d+\/month$/), "Quarterly Pass · $81"]));
  });
});

describe("admin freeze reasons", () => {
  async function freezeFor(overrides: Parameters<typeof createFreeze>[2]) {
    const membership = await db.membership.findUniqueOrThrow({ where: { id: target.membershipId } });
    return createFreeze(membership.id, target.memberId, overrides);
  }

  it("shows the reason in the pending freeze queue", async () => {
    session.user = userWithRole("ADMIN");
    await freezeFor({ category: "TRAVEL" });

    const root = renderMarkup(await PendingFreezes());
    const table = find(root, byAttr("aria-label", "Pending freeze requests"));
    expect(table).toBeDefined();
    expect(textOf(table!)).toContain("Reason: Travel");
  });

  it("spaces the member and plan links apart in the pending freeze queue (target size)", async () => {
    session.user = userWithRole("ADMIN");
    await freezeFor({ category: "TRAVEL" });

    const root = renderMarkup(await PendingFreezes());
    const table = find(root, byAttr("aria-label", "Pending freeze requests"));
    const stack = find(table!, (element) => element.tag === "div" && classesOf(element).includes("gap-1.5"));
    expect(stack).toBeDefined();
    expect(classesOf(stack)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(findAll(stack!, byTag("a")).map((link) => link.attrs.href)).toEqual([
      `/admin/members/${target.memberId}`,
      `/admin/memberships/${target.membershipId}`,
    ]);
  });

  it("shows the reason on each freeze of the membership page, apart from a rejection's text", async () => {
    session.user = userWithRole("ADMIN");
    await freezeFor({ category: "INJURY_OR_ILLNESS" });
    const rejected = await freezeFor({ status: "REJECTED", category: "WORK" });
    await db.membershipFreeze.update({ where: { id: rejected.id }, data: { reason: "Peak season" } });

    const root = renderMarkup(await membershipDetail(target.membershipId));
    const table = find(root, byAttr("aria-label", "Freezes"));
    expect(table).toBeDefined();
    const text = textOf(table!);
    expect(text).toContain("Reason: Injury or illness");
    expect(text).toContain("Reason: Work");
    expect(text).toContain("Rejected: Peak season");
    expect(text).not.toContain("Reason: Peak season");
  });
});

/** The filter links of a list: text ("Active 1"), address, and the chosen one. */
function chipsOf(root: ReturnType<typeof renderMarkup>, label: string) {
  const links = findAll(find(root, byAttr("aria-label", label))!, byTag("a"));
  return {
    names: links.map(textOf),
    hrefs: links.map((link) => link.attrs.href),
    current: links.filter((link) => link.attrs["aria-current"] === "true").map(textOf),
  };
}

const hiddenInputs = (root: ReturnType<typeof renderMarkup>) =>
  findAll(find(root, byAttr("role", "search"))!, byAttr("type", "hidden")).map((input) => [input.attrs.name, input.attrs.value]);

describe("admin list filters", () => {
  beforeEach(() => {
    session.user = userWithRole("ADMIN");
  });

  it("members: links with counts that keep the search, and a search that keeps the filter", async () => {
    const root = renderMarkup(await MembersList({ searchParams: Promise.resolve({ q: "gina", status: "active", page: "1" }) }));
    const chips = chipsOf(root, "Filter by membership");
    expect(chips.names).toEqual(["All 1", "Active 1", "Frozen 0", "Ended 0", "No membership 0"]);
    expect(chips.current).toEqual(["Active 1"]);
    expect(chips.hrefs).toEqual([
      "/admin/members?q=gina",
      "/admin/members?q=gina&status=active",
      "/admin/members?q=gina&status=frozen",
      "/admin/members?q=gina&status=ended",
      "/admin/members?q=gina&status=none",
    ]);
    expect(hiddenInputs(root)).toEqual([["status", "active"]]);
  });

  it("shows Past due at 0 only while it is the chosen filter", async () => {
    const members = renderMarkup(await MembersList({ searchParams: Promise.resolve({ status: "past_due" }) }));
    expect(chipsOf(members, "Filter by membership").current).toEqual(["Past due 0"]);
    const memberships = async (status?: string) =>
      chipsOf(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status }) })), "Filter by status");
    expect((await memberships("past_due")).current).toEqual(["Past due 0"]);
    expect((await memberships()).names).toEqual(["Running 1", "Ending in 7 days 0", "Frozen 0", "Ended 0"]);
  });

  it("memberships: filters and the plan and source form keep each other", async () => {
    const root = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status: "ended", source: "MANUAL" }) }));
    expect(chipsOf(root, "Filter by status").hrefs).toEqual([
      "/admin/memberships?source=MANUAL",
      "/admin/memberships?status=ending&source=MANUAL",
      "/admin/memberships?status=frozen&source=MANUAL",
      "/admin/memberships?status=ended&source=MANUAL",
    ]);
    expect(hiddenInputs(root)).toEqual([["status", "ended"]]);
    const clear = findAll(root, byTag("a")).find((link) => textOf(link) === "Clear");
    expect(clear?.attrs.href).toBe("/admin/memberships?status=ended");
  });

  it("memberships: a row opens the membership, named with its plan", async () => {
    const root = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({}) }));
    const plan = await db.plan.findFirstOrThrow();
    const links = findAll(root, (element) => element.tag === "a" && element.attrs.href === `/admin/memberships/${target.membershipId}`);
    expect(links.filter((link) => link.attrs["aria-hidden"] !== "true").map(textOf)).toEqual([`Gina Guarded, ${plan.name}`]);
    expect(textOf(root)).toContain("Front desk, 1 seat");
  });

  it("memberships: an ended one names no seats", async () => {
    const ended = { status: "EXPIRED", endedAt: new Date() } as const;
    await db.membershipMember.updateMany({ where: { membershipId: target.membershipId }, data: { endedAt: ended.endedAt } });
    await db.membership.update({ where: { id: target.membershipId }, data: ended });
    const table = find(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status: "ended" }) })), byAttr("aria-label", "Memberships"));
    expect(textOf(table!)).toContain("Front desk");
    expect(textOf(table!)).not.toContain("seat");
  });

  it("users: roles with counts, the signed-in admin marked, and a named button for each person", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Ada Admin" });
    session.user = sessionUser(admin);
    const root = renderMarkup(await UsersList({ searchParams: Promise.resolve({ q: "a" }) }));
    const chips = chipsOf(root, "Filter by role");
    expect(chips.names).toEqual(["Everyone 2", "Admins 1", "Trainers 0", "Members 1"]);
    expect(chips.current).toEqual(["Everyone 2"]);
    expect(chips.hrefs).toEqual([
      "/admin/users?q=a",
      "/admin/users?q=a&role=ADMIN",
      "/admin/users?q=a&role=TRAINER",
      "/admin/users?q=a&role=MEMBER",
    ]);
    const table = find(root, byAttr("aria-label", "Users"))!;
    expect(textOf(table)).toContain("Ada Admin (you)");
    expect(findAll(table, byTag("button")).map(textOf).sort()).toEqual(["Change role of Ada Admin", "Change role of Gina Guarded"]);
  });
});

describe("admin trainers", () => {
  it("counts the invites that wait, and says what became of each", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Ada Admin" });
    session.user = sessionUser(admin);
    const day = 24 * 60 * 60 * 1000;
    const invite = (email: string, data: object) =>
      db.trainerInvite.create({
        data: { email, tokenHash: email, invitedById: admin.id, expiresAt: new Date(Date.now() + day), ...data },
      });
    await invite("waits@example.test", {});
    await invite("late@example.test", { createdAt: new Date(Date.now() - 2 * day), expiresAt: new Date(Date.now() - day) });
    await invite("joined@example.test", { status: "ACCEPTED", acceptedAt: new Date(), acceptedById: admin.id });
    await invite("gone@example.test", { status: "REVOKED", revokedAt: new Date(), revokedById: admin.id });

    const root = renderMarkup(await TrainersOverview());
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Team", "Invites 1 waiting"]);
    const rows = findAll(find(root, byAttr("aria-label", "Trainer invites"))!, byAttr("role", "row")).slice(1);
    const row = (email: string) => rows.find((element) => textOf(element).includes(email))!;
    expect(textOf(row("waits@example.test"))).toContain("Link works until ");
    expect(textOf(row("late@example.test"))).toContain("Ran out ");
    expect(textOf(row("joined@example.test"))).toContain("Accepted ");
    expect(textOf(row("gone@example.test"))).toContain("Withdrawn ");
    expect(rows.every((element) => textOf(element).includes("by Ada Admin"))).toBe(true);
    const buttons = (email: string) => findAll(row(email), byTag("button")).map(textOf);
    expect(buttons("waits@example.test")).toHaveLength(2);
    expect(buttons("late@example.test")).toHaveLength(1);
    expect(buttons("joined@example.test")).toEqual([]);
    expect(buttons("gone@example.test")).toEqual([]);
  });

  it("lists every active trainer by name with their email, above the invites", async () => {
    session.user = userWithRole("ADMIN");
    await createUser({ role: "TRAINER", name: "Zoe Zed", email: "zoe@example.test" });
    await createUser({ role: "TRAINER", name: "amir Able", email: "amir@example.test" });
    await createUser({ role: "TRAINER", name: "Gone Trainer", anonymizedAt: new Date() });
    await createUser({ role: "ADMIN", name: "Ada Admin" });

    const root = renderMarkup(await TrainersOverview());
    const table = find(root, byAttr("aria-label", "Team"));
    expect(table).toBeDefined();
    expect(findAll(table!, byAttr("role", "columnheader")).map(textOf)).toEqual(["Trainer", "Joined"]);
    const rows = findAll(table!, byAttr("role", "row")).slice(1);
    expect(rows.map((row) => findAll(row, byTag("p")).map(textOf))).toEqual([
      ["amir Able", "amir@example.test"],
      ["Zoe Zed", "zoe@example.test"],
    ]);
    expect(textOf(table!)).not.toContain("Gina Guarded");
    expect(textOf(table!)).not.toContain("Ada Admin");
    expect(textOf(table!)).not.toContain("Gone Trainer");
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Team 2", "Invites"]);
  });

  it("shows an empty state when there are no trainers", async () => {
    session.user = userWithRole("ADMIN");

    const root = renderMarkup(await TrainersOverview());
    expect(find(root, byAttr("aria-label", "Team"))).toBeUndefined();
    expect(textOf(root)).toContain("No trainers yet");
  });

  it("links to the Users page with a plain URL for role changes", async () => {
    session.user = userWithRole("ADMIN");
    await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });

    const root = renderMarkup(await TrainersOverview());
    const links = findAll(root, (element) => element.tag === "a" && element.attrs.href?.startsWith("/admin/users"));
    expect(links.map((link) => [link.attrs.href, textOf(link)])).toEqual([["/admin/users", "Users page"]]);
  });
});

describe("pending freeze queue", () => {
  it("sends an admin without two-factor to the setup, returning to the memberships list", async () => {
    session.user = userWithRole("ADMIN", false);
    expect((await digestOf(PendingFreezes()))?.split(";")[2]).toBe(`/account/two-factor?next=${encodeURIComponent("/admin/memberships")}`);
  });
});

describe("admin users page", () => {
  const visit = () => digestOf(renderServerMarkup(<AdminUsersPage params={Promise.resolve({})} searchParams={Promise.resolve({ q: "ann" })} />));

  it.each(["MEMBER", "TRAINER"] as const)("is a 404 for a %s", async (role) => {
    session.user = userWithRole(role);
    expect(await visit()).toBe(NOT_FOUND_DIGEST);
  });

  it("sends an admin without two-factor to the setup, returning to the search", async () => {
    session.user = userWithRole("ADMIN", false);
    expect((await visit())?.split(";")[2]).toBe(`/account/two-factor?next=${encodeURIComponent("/admin/users?q=ann")}`);
  });
});

describe.each(PAGES)("admin $name", (page) => {
  it.each(["MEMBER", "TRAINER"] as const)("is a 404 for a %s", async (role) => {
    session.user = userWithRole(role);
    expect(await digestOf(page.render(target))).toBe(NOT_FOUND_DIGEST);
  });

  it("redirects a signed-out visitor to sign-in, returning to the page", async () => {
    session.user = null;
    const digest = await digestOf(page.render(target));
    expect(digest).toMatch(/^NEXT_REDIRECT;/);
    expect(digest).toContain(`/sign-in?next=${encodeURIComponent(page.path(target))}`);
  });

  it("sends an admin without two-factor to the setup, returning to the page", async () => {
    session.user = userWithRole("ADMIN", false);
    const digest = await digestOf(page.render(target));
    expect(digest?.split(";")[2]).toBe(`/account/two-factor?next=${encodeURIComponent(page.path(target))}`);
  });

  it("renders for an admin", async () => {
    session.user = userWithRole("ADMIN");
    const root = renderMarkup(await page.render(target));
    expect(page.marker(root, target)).toBe(true);
  });
});
