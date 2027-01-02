import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatLocalDateInWords, localDateOf, startOfZonedDay } from "@/lib/time";
import { resetDatabase } from "../../../tests/support/database";
import {
  createClassPackPlan,
  createFreeze,
  createManualPayment,
  createMembershipInvite,
  createOwnedMembership,
  createPlan,
  createUser,
} from "../../../tests/support/factories";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { extendFromCurrentEnd } from "../../../tests/support/memberships";
import { accessOf, sessionUser } from "../../../tests/support/session-user";
import { MemberDetailView } from "./members/[userId]/member-detail";
import * as members from "./members/members-list";
import { MembershipDetailView } from "./memberships/[id]/membership-detail";
import * as memberships from "./memberships/memberships-list";
import { FreezesWaiting } from "./memberships/freezes-waiting";
import * as payments from "./payments/payments-list";
import { EndingSoon } from "./today/ending-soon";
import { FindMember } from "./today/find-member";
import { FreezeRequests } from "./today/freeze-requests";
import { NewMembers } from "./today/new-members";
import AdminTodayPage from "./today/page";
import { TakenToday } from "./today/taken-today";
import { TodayDate } from "./today/today-date";
import { TrainersOverview } from "./trainers/trainers-overview";
import AdminUsersPage from "./users/page";
import * as users from "./users/users-list";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

type Visit = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Each list as its page renders it, from the page's one load.
const MembersList = ({ searchParams }: Visit) => members.MembersList({ list: members.loadMembersList(searchParams) });
const MembershipsList = ({ searchParams }: Visit) => memberships.MembershipsList({ list: memberships.loadMembershipsList(searchParams) });
const PaymentsList = ({ searchParams }: Visit) => payments.PaymentsList({ list: payments.loadPaymentsList(searchParams) });
const UsersList = ({ searchParams }: Visit) => users.UsersList({ list: users.loadUsersList(searchParams) });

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

function freezeRequests(searchParams: Record<string, string | string[]> = {}): Promise<ReactElement> {
  return FreezeRequests({ searchParams: Promise.resolve(searchParams) });
}

function trainers(searchParams: Record<string, string | string[]> = {}): Promise<ReactElement> {
  return TrainersOverview({ searchParams: Promise.resolve(searchParams) });
}

function findMember(searchParams: Record<string, string | string[]> = {}): Promise<ReactElement> {
  return FindMember({ searchParams: Promise.resolve(searchParams) });
}

/** The parts of Today, each of which checks the admin on its own. */
const TODAY_PARTS: PageCase[] = [
  { name: "today, search", path: () => "/admin/today", render: () => findMember(), marker: (root) => Boolean(find(root, byAttr("role", "search"))) },
  {
    name: "today, search results",
    path: () => "/admin/today?q=gina",
    render: () => findMember({ q: "gina" }),
    marker: (root) => textOf(root).includes("Gina Guarded"),
  },
  { name: "today, freeze requests", path: () => "/admin/today", render: () => freezeRequests(), marker: (root) => textOf(root).includes("No freeze requests") },
  { name: "today, ending soon", path: () => "/admin/today", render: () => EndingSoon(), marker: (root) => textOf(root).includes("No memberships to extend") },
  { name: "today, new members", path: () => "/admin/today", render: () => NewMembers(), marker: (root) => textOf(root).includes("Nobody new in the last 14 days") },
  { name: "today, payments", path: () => "/admin/today", render: () => TakenToday(), marker: (root) => textOf(root).includes("Taken today") },
];

const PAGES: PageCase[] = [
  ...TODAY_PARTS,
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
    marker: (root) => Boolean(find(root, byAttr("aria-label", "Filter by status"))),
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
    marker: (root) => Boolean(find(root, byAttr("aria-label", "Filter by days"))),
  },
  {
    name: "trainers",
    path: () => "/admin/trainers",
    render: () => trainers(),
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
    render: () => MembershipsList({ searchParams: Promise.resolve({ q: "gina", status: "ended", source: "MANUAL", page: "3" }) }),
    next: "/admin/memberships?q=gina&status=ended&source=MANUAL&page=3",
  },
  { name: "trainers", render: () => trainers({ q: "gina", invites: "2" }), next: "/admin/trainers?q=gina&invites=2" },
  { name: "today, search", render: () => findMember({ q: "gina", freezes: "all" }), next: "/admin/today?q=gina&freezes=all" },
  {
    name: "users",
    render: () => UsersList({ searchParams: Promise.resolve({ q: "gina", role: "TRAINER", page: "3" }) }),
    next: "/admin/users?q=gina&role=TRAINER&page=3",
  },
  {
    name: "payments",
    render: () => PaymentsList({ searchParams: Promise.resolve({ q: "gina", range: "month", method: "CASH", page: "3" }) }),
    next: "/admin/payments?q=gina&range=month&method=CASH&page=3",
  },
  {
    name: "payments of chosen dates",
    render: () => PaymentsList({ searchParams: Promise.resolve({ range: "dates", from: "2026-12-01", to: "2026-12-24", status: "VOIDED" }) }),
    next: "/admin/payments?range=dates&from=2026-12-01&to=2026-12-24&status=VOIDED",
  },
  {
    name: "membership detail",
    render: () => membershipDetail("0190f2a0-0000-7000-8000-000000000000", { auditPage: "3" }),
    next: "/admin/memberships/0190f2a0-0000-7000-8000-000000000000?auditPage=3",
  },
  { name: "all freeze requests", render: () => freezeRequests({ freezes: "all" }), next: "/admin/today?freezes=all" },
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

describe("a class pack on the admin's pages", () => {
  async function packWith(credits: number, overrides: Parameters<typeof createClassPackPlan>[0] = {}) {
    const plan = await createClassPackPlan({ name: "Class Pack", ...overrides });
    const member = await createUser({ name: "Paula Pack" });
    const pack = await createOwnedMembership(member, plan);
    if (credits > 0) {
      await db.creditLedger.create({ data: { membershipId: pack.id, userId: member.id, delta: credits, reason: "GRANT" } });
    }
    session.user = userWithRole("ADMIN");
    const memberPage = renderMarkup(await MemberDetailView({ params: Promise.resolve({ userId: member.id }) }));
    return { memberPage, membershipPage: renderMarkup(await membershipDetail(pack.id)) };
  }

  it("says it is used up without credits, though it is still active", async () => {
    const { memberPage, membershipPage } = await packWith(0);
    const bar = find(memberPage, byAttr("role", "progressbar"))!;
    expect(bar.attrs).toMatchObject({ "aria-label": "Class Pack credits", "aria-valuetext": "All 10 credits used", "aria-valuenow": "1", "aria-valuemax": "1" });
    expect(textOf(memberPage)).toContain("All 10 credits used");
    for (const page of [memberPage, membershipPage]) {
      expect(textOf(page)).toContain("Used up");
      expect(textOf(page)).not.toContain("Active");
    }
  });

  it("is active with its days and its credits while some are left", async () => {
    const { memberPage, membershipPage } = await packWith(4);
    expect(find(memberPage, byAttr("role", "progressbar"))?.attrs["aria-label"]).toBe("Class Pack period");
    expect(textOf(memberPage)).toContain("4 of 10 credits left");
    for (const page of [memberPage, membershipPage]) {
      expect(textOf(page)).toContain("Active");
      expect(textOf(page)).not.toContain("Used up");
    }
  });

  it("says its credits for a single day too, which has no progress", async () => {
    const { memberPage } = await packWith(1, { credits: 1, durationMode: "CALENDAR_DAYS", durationDays: 1 });
    expect(find(memberPage, byAttr("role", "progressbar"))).toBeUndefined();
    expect(textOf(memberPage)).toContain("1 credit left");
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

describe("a membership that ended early", () => {
  it("shows the days it ran, on its own page and among the member's earlier memberships", async () => {
    session.user = userWithRole("ADMIN");
    const member = await createUser({ name: "Early Ender" });
    const membership = await createOwnedMembership(member, await createPlan({ name: "Basic" }), {
      status: "CANCELLED",
      startsAt: new Date("2026-01-03T08:00:00.000Z"),
      currentPeriodEnd: new Date("2026-02-03T20:00:00.000Z"),
      endedAt: new Date("2026-01-20T10:00:00.000Z"),
    });

    const page = textOf(renderMarkup(await membershipDetail(membership.id)));
    expect(page).toContain("3 to 20 Jan 2026");
    expect(page).not.toContain("3 Feb 2026");

    const root = renderMarkup(await MemberDetailView({ params: Promise.resolve({ userId: member.id }) }));
    const earlier = textOf(find(root, byAttr("aria-label", "Earlier memberships of Early Ender"))!);
    expect(earlier).toContain("3 to 20 Jan 2026");
    expect(earlier).not.toContain("until");
  });
});

describe("what an admin page keeps folded", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const memberPage = async (userId: string) => renderMarkup(await MemberDetailView({ params: Promise.resolve({ userId }) }));
  const membershipPage = async () => renderMarkup(await membershipDetail(target.membershipId));

  /** The section's summary and whether it starts open; undefined when it isn't a fold. */
  function fold(root: ReturnType<typeof renderMarkup>, title: string) {
    const details = findAll(root, byTag("details")).find((element) => textOf(find(element, byTag("summary"))!).startsWith(title));
    return details && { summary: textOf(find(details, byTag("summary"))!), open: "open" in details.attrs };
  }

  beforeEach(() => {
    session.user = userWithRole("ADMIN");
  });

  it("is a member's earlier memberships, closed while something runs", async () => {
    const plan = await createPlan({ name: "Basic" });
    for (let i = 1; i <= 4; i++) {
      const startsAt = new Date(Date.now() - (i + 1) * 40 * DAY);
      await createOwnedMembership({ id: target.memberId }, plan, { status: "EXPIRED", startsAt, endedAt: new Date(startsAt.getTime() + 30 * DAY) });
    }
    expect(fold(await memberPage(target.memberId), "Earlier memberships")).toEqual({ summary: "Earlier memberships4 memberships", open: false });
  });

  it("is nothing of them when nothing runs", async () => {
    const member = await createUser();
    await createOwnedMembership(member, await createPlan(), { status: "CANCELLED", startsAt: new Date(Date.now() - 10 * DAY) });
    expect(fold(await memberPage(member.id), "Earlier memberships")).toEqual({ summary: "Earlier memberships1 membership", open: true });
  });

  it("is never a freeze that waits, is approved and ahead, or runs", async () => {
    const started = new Date(Date.now() - DAY);
    await createFreeze(target.membershipId, target.memberId, { status: "REJECTED" });
    for (const [overrides, summary] of [
      [{ status: "REQUESTED" }, "Freezes1 waiting, 1 past freeze"],
      [{ status: "APPROVED" }, "Freezes1 approved, 1 past freeze"],
      [{ status: "APPROVED", startsAt: started }, "Freezes1 running now, 1 past freeze"],
    ] as const) {
      const freeze = await createFreeze(target.membershipId, target.memberId, overrides);
      expect(fold(await membershipPage(), "Freezes")).toEqual({ summary, open: true });
      await db.membershipFreeze.delete({ where: { id: freeze.id } });
    }
    expect(fold(await membershipPage(), "Freezes")).toEqual({ summary: "Freezes1 past freeze", open: false });
  });

  it("is never an invite that waits", async () => {
    await createMembershipInvite(target.membershipId, target.memberId, { createdAt: new Date(Date.now() - 20 * DAY), expiresAt: new Date(Date.now() - 13 * DAY) });
    expect(fold(await membershipPage(), "Invites")).toEqual({ summary: "Invites1 past invite", open: false });

    await db.membershipInvite.updateMany({ data: { status: "EXPIRED" } });
    await createMembershipInvite(target.membershipId, target.memberId);
    expect(fold(await membershipPage(), "Invites")).toEqual({ summary: "Invites1 waiting, 1 past invite", open: true });
  });

  it("isn't the sentence about a plan without freezes", async () => {
    const root = await membershipPage();
    expect(fold(root, "Freezes")).toBeUndefined();
    expect(textOf(root)).toMatch(/can't be frozen/);
  });

  it("is a long list of payments after the first three, on both pages", async () => {
    const membership = await db.membership.findUniqueOrThrow({ where: { id: target.membershipId } });
    const buttons = async () =>
      [await memberPage(target.memberId), await membershipPage()].map((root) => findAll(root, byTag("button")).map(textOf).filter((text) => text.startsWith("Show")));
    for (let i = 0; i < 3; i++) await createManualPayment(membership, target.memberId, { status: "VOIDED" });
    expect(await buttons()).toEqual([[], []]);
    await createManualPayment(membership, target.memberId, { status: "VOIDED" });
    expect(await buttons()).toEqual([["Show all 5 payments"], ["Show all 5 payments"]]);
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
    const table = find(root, (element) => element.tag === "ul" && element.attrs["aria-label"] === "History");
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

  it("says what happened in words, and keeps every row as it is stored one click away", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Rana Front" });
    session.user = sessionUser(admin);
    await extendFromCurrentEnd({ actorId: admin.id, membershipId: target.membershipId, method: "WHISH" });

    const { root } = await visit();
    const list = find(root, (element) => element.tag === "ul" && element.attrs["aria-label"] === "History")!;
    const words = textOf(list);
    expect(words).toMatch(/Payment recorded, \$\d+ with Whish/);
    expect(words).toMatch(/Extended to \d+ \w+ \d{4}/);
    expect(words).toContain("Rana Front, ");

    const stored = find(root, byTag("details"))!;
    expect(textOf(find(stored, byTag("summary"))!)).toBe("As stored");
    expect(findAll(stored, byTag("li"))).toHaveLength(findAll(list, byTag("li")).length);
    expect(textOf(stored)).toContain("membership.extended");
    expect(textOf(stored)).toContain('"newEnd":');
  });

  it("shows no page links while everything fits on one page", async () => {
    session.user = userWithRole("ADMIN");
    expect((await visit()).links).toEqual([]);
  });
});

describe("admin freeze reasons", () => {
  async function freezeFor(overrides: Parameters<typeof createFreeze>[2]) {
    const membership = await db.membership.findUniqueOrThrow({ where: { id: target.membershipId } });
    return createFreeze(membership.id, target.memberId, overrides);
  }

  it("shows a request on Today with its days, reason, plan and the two decisions", async () => {
    session.user = userWithRole("ADMIN");
    const startsAt = startOfZonedDay({ year: 2099, month: 1, day: 10 }, "Asia/Beirut");
    const endsAt = startOfZonedDay({ year: 2099, month: 1, day: 18 }, "Asia/Beirut");
    await freezeFor({ category: "TRAVEL", startsAt, endsAt });

    const root = renderMarkup(await freezeRequests());
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Freeze requests 1 waiting"]);
    expect(classesOf(find(root, byAttr("data-slot", "count-chip")))).toContain("bg-primary");
    const table = find(root, byAttr("aria-label", "Freeze requests"))!;
    const plan = await db.plan.findFirstOrThrow();
    expect(textOf(table)).toContain("10 to 17 Jan 2099 (8 days), travel");
    expect(textOf(table)).toContain(`${plan.name}, ends `);
    expect(textOf(table)).toContain("Asked on ");
    // One link per row: the row is it on phones, so a second one would lie under it.
    expect(findAll(table, byTag("a")).map((link) => [textOf(link), link.attrs.href])).toEqual([
      [`Gina Guarded, ${plan.name}`, `/admin/members/${target.memberId}`],
    ]);
    expect(findAll(table, byTag("button")).map(textOf)).toEqual([
      "Reject freeze for Gina Guarded, 10 to 17 Jan 2099 (8 days)",
      "Approve freeze for Gina Guarded, 10 to 17 Jan 2099 (8 days)",
    ]);
  });

  it("shows five requests and a link to all of them", async () => {
    session.user = userWithRole("ADMIN");
    const plan = await createPlan();
    for (let i = 0; i < 7; i++) {
      const member = await createUser({ name: `Asks ${i}` });
      await createFreeze((await createOwnedMembership(member, plan)).id, member.id);
    }

    const rows = (root: ReturnType<typeof renderMarkup>) =>
      findAll(find(root, byAttr("aria-label", "Freeze requests"))!, byAttr("role", "row")).length - 1;
    const first = renderMarkup(await freezeRequests());
    expect(rows(first)).toBe(5);
    expect(textOf(find(first, byTag("h2"))!)).toBe("Freeze requests 7 waiting");
    const more = find(first, byAttr("href", "/admin/today?freezes=all"))!;
    expect(textOf(more)).toBe("See all 7 freeze requests");

    const all = renderMarkup(await freezeRequests({ freezes: "all" }));
    expect(rows(all)).toBe(7);
    expect(find(all, byAttr("href", "/admin/today?freezes=all"))).toBeUndefined();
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

/** What a form sends along with its fields: the list's search, or the form with this name. */
function hiddenInputs(root: ReturnType<typeof renderMarkup>, form?: string) {
  const element = find(root, form ? byAttr("aria-label", form) : byAttr("role", "search"))!;
  return findAll(element, byAttr("type", "hidden")).map((input) => [input.attrs.name, input.attrs.value]);
}

const marksOf = (root: ReturnType<typeof renderMarkup>) => findAll(root, byTag("mark")).map(textOf);
/** The sentence in place of a list, and the address of the one way on. */
function noMatchesOf(root: ReturnType<typeof renderMarkup>) {
  return findAll(root, byAttr("data-slot", "no-matches")).map((element) => [textOf(element), find(element, byTag("a"))?.attrs.href]);
}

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
    expect(marksOf(root)).toEqual(["Gina"]);
  });

  it("says what found nothing, with a way back to everyone that keeps the filter", async () => {
    const members = renderMarkup(await MembersList({ searchParams: Promise.resolve({ q: "<b>zed", status: "active" }) }));
    expect(noMatchesOf(members)).toEqual([["No members match “<b>zed”.Show everyone", "/admin/members?status=active"]]);
    const memberships = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ q: "zed", status: "ended", source: "MANUAL" }) }));
    expect(noMatchesOf(memberships)).toEqual([
      ["No memberships match “zed”.Show everyone", "/admin/memberships?status=ended&source=MANUAL"],
    ]);
    const users = renderMarkup(await UsersList({ searchParams: Promise.resolve({ q: "zed", role: "MEMBER" }) }));
    expect(noMatchesOf(users)).toEqual([["No users match “zed”.Show everyone", "/admin/users?role=MEMBER"]]);
    for (const root of [members, memberships, users]) expect(find(root, byTag("table"))).toBeUndefined();
  });

  it("memberships: the search and the filters keep each other, and a partner found is named", async () => {
    const partner = await createUser({ name: "Paul Partner" });
    await db.membershipMember.create({
      data: { membershipId: target.membershipId, userId: partner.id, role: "PARTNER", planType: "BASE", joinedAt: new Date() },
    });
    const root = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ q: "paul", source: "MANUAL" }) }));
    expect(chipsOf(root, "Filter by status").hrefs[0]).toBe("/admin/memberships?q=paul&source=MANUAL");
    expect(chipsOf(root, "Filter by status").names[0]).toBe("Running 1");
    expect(hiddenInputs(root)).toEqual([["source", "MANUAL"]]);
    expect(textOf(root)).toContain("With Paul Partner");
    expect(marksOf(root)).toEqual(["Paul"]);
    expect(textOf(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({}) })))).not.toContain("With Paul");
  });

  it("payments: the search, the days and the method keep each other", async () => {
    const root = renderMarkup(await PaymentsList({ searchParams: Promise.resolve({ q: "gina", range: "all", method: "CASH" }) }));
    expect(chipsOf(root, "Filter by days").hrefs[0]).toMatch(/^\/admin\/payments\?q=gina&/);
    expect(chipsOf(root, "Filter by days").hrefs.every((href) => href?.includes("q=gina") && href.includes("method=CASH"))).toBe(true);
    expect(hiddenInputs(root)).toEqual([
      ["range", "all"],
      ["method", "CASH"],
    ]);
    const boxes = findAll(find(root, byAttr("aria-label", "Totals"))!, byTag("a"));
    expect(boxes.map((box) => box.attrs.href)).toEqual(["/admin/payments?q=gina&range=all"]);
    expect(marksOf(root)).toEqual(["Gina"]);
  });

  it("prints the filters chosen in the forms as text, and nothing for those that aren't", async () => {
    const printed = (root: ReturnType<typeof renderMarkup>) =>
      findAll(root, (element) => element.tag === "p" && classesOf(element).includes("print:block")).map(textOf);
    const payments = async (params: Record<string, string>) =>
      printed(renderMarkup(await PaymentsList({ searchParams: Promise.resolve(params) })));
    const memberships = async (params: Record<string, string>) =>
      printed(renderMarkup(await MembershipsList({ searchParams: Promise.resolve(params) })));
    const plan = await db.plan.findFirstOrThrow();

    expect(await payments({ q: "gina", method: "CASH", status: "SUCCEEDED" })).toEqual(["Search: gina", "Method: Cash, Status: Paid"]);
    expect(await payments({ range: "dates", from: "2026-12-01", to: "2026-12-24" })).toEqual([expect.stringContaining("24 Dec 2026")]);
    expect(await payments({})).toEqual([]);
    expect(await memberships({ planId: plan.id, source: "TRIAL" })).toEqual([`Plan: ${plan.name}, Source: Trial`]);
    expect(await memberships({})).toEqual([]);
  });

  it("payments: a search without payments in the days leads to all of them, and there back to everyone", async () => {
    const inDays = renderMarkup(await PaymentsList({ searchParams: Promise.resolve({ q: "zed", status: "SUCCEEDED" }) }));
    expect(noMatchesOf(inDays)).toEqual([
      ["No payments by “zed” in these dates.Look in all dates", "/admin/payments?q=zed&range=all&status=SUCCEEDED"],
    ]);
    const everywhere = renderMarkup(await PaymentsList({ searchParams: Promise.resolve({ q: "zed", range: "all" }) }));
    expect(noMatchesOf(everywhere)).toEqual([["No payments by “zed”.Show everyone", "/admin/payments?range=all"]]);
  });

  it("shows Past due at 0 only while it is the chosen filter", async () => {
    const members = renderMarkup(await MembersList({ searchParams: Promise.resolve({ status: "past_due" }) }));
    expect(chipsOf(members, "Filter by membership").current).toEqual(["Past due 0"]);
    const memberships = async (status?: string) =>
      chipsOf(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status }) })), "Filter by status");
    expect((await memberships("past_due")).current).toEqual(["Past due 0"]);
    expect((await memberships()).names).toEqual(["Running 1", "Frozen 0", "Ended 0"]);
    // The old address of "Ending in 7 days", which is the first group of the running ones now.
    expect((await memberships("ending")).current).toEqual(["Running 1"]);
  });

  it("memberships: the filters and the search keep the chosen source", async () => {
    const root = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status: "ended", source: "MANUAL" }) }));
    expect(chipsOf(root, "Filter by status").hrefs).toEqual([
      "/admin/memberships?source=MANUAL",
      "/admin/memberships?status=frozen&source=MANUAL",
      "/admin/memberships?status=ended&source=MANUAL",
    ]);
    expect(hiddenInputs(root)).toEqual([
      ["status", "ended"],
      ["source", "MANUAL"],
    ]);
  });

  it("memberships: a row opens the membership, named with its plan", async () => {
    const root = renderMarkup(await MembershipsList({ searchParams: Promise.resolve({}) }));
    const plan = await db.plan.findFirstOrThrow();
    const links = findAll(root, (element) => element.tag === "a" && element.attrs.href === `/admin/memberships/${target.membershipId}`);
    expect(links.filter((link) => link.attrs["aria-hidden"] !== "true").map(textOf)).toEqual([`Gina Guarded, ${plan.name}`]);
  });

  it("memberships: an ended one names no seats", async () => {
    const ended = { status: "EXPIRED", endedAt: new Date() } as const;
    await db.membershipMember.updateMany({ where: { membershipId: target.membershipId }, data: { endedAt: ended.endedAt } });
    await db.membership.update({ where: { id: target.membershipId }, data: ended });
    const table = find(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ status: "ended" }) })), byAttr("aria-label", "Memberships"));
    expect(textOf(find(table!, byTag("h2"))!)).toBe("Ended 1 membership");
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
    expect(findAll(table, byTag("button")).map((button) => button.attrs["aria-label"]).sort()).toEqual([
      "Actions for Ada Admin",
      "Actions for Gina Guarded",
    ]);
  });
});

describe("a click anywhere in a row", () => {
  /** For each row of the table whether the whole row is for the mouse, and where its one link for it leads. */
  const rowsOf = (root: ReturnType<typeof renderMarkup>, label: string) => {
    const table = find(root, byAttr("aria-label", label));
    const rows = findAll(table!, (element) => element.tag === "tr" && findAll(element, byTag("td")).length > 0);
    return rows.map((row) => [classesOf(row).includes("cursor-pointer"), findAll(row, byAttr("data-row-link")).map((link) => link.attrs.href)]);
  };

  beforeEach(() => {
    session.user = userWithRole("ADMIN");
  });

  it("opens the page its name leads to, on Members, Memberships, Seats and in Today's lists and search", async () => {
    const soon = await createUser({ name: "Sami Soon" });
    await createOwnedMembership(soon, await createPlan(), { currentPeriodEnd: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) });
    await createFreeze(target.membershipId, target.memberId);
    const newcomer = await createUser({ name: "Nina New" });
    const member = (id: string) => [true, [`/admin/members/${id}`]];

    const none = Promise.resolve({});
    expect(rowsOf(renderMarkup(await MembersList({ searchParams: Promise.resolve({ q: "gina" }) })), "Members")).toEqual([member(target.memberId)]);
    expect(rowsOf(renderMarkup(await MembershipsList({ searchParams: Promise.resolve({ q: "gina" }) })), "Memberships")).toEqual([
      [true, [`/admin/memberships/${target.membershipId}`]],
    ]);
    expect(rowsOf(renderMarkup(await membershipDetail(target.membershipId)), "Seats")).toEqual([member(target.memberId)]);
    expect(rowsOf(renderMarkup(await findMember({ q: "gina" })), "Search results")).toEqual([member(target.memberId)]);
    expect(rowsOf(renderMarkup(await FreezeRequests({ searchParams: none })), "Freeze requests")).toEqual([member(target.memberId)]);
    expect(rowsOf(renderMarkup(await EndingSoon()), "Memberships ending in the next 7 days")).toEqual([member(soon.id)]);
    expect(rowsOf(renderMarkup(await NewMembers()), "New members without a membership")).toEqual([member(newcomer.id)]);
  });

  it("does nothing on Payments, where a payment leads to two pages, and on Users, which has its menu", async () => {
    const payments = rowsOf(renderMarkup(await PaymentsList({ searchParams: Promise.resolve({}) })), "Payments");
    const users = rowsOf(renderMarkup(await UsersList({ searchParams: Promise.resolve({}) })), "Users");
    for (const rows of [payments, users]) {
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every(([forTheMouse]) => forTheMouse === false)).toBe(true);
    }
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

    const root = renderMarkup(await trainers());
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

    const root = renderMarkup(await trainers());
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
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Team 2 people", "Invites"]);
  });

  it("shows an empty state when there are no trainers", async () => {
    session.user = userWithRole("ADMIN");

    const root = renderMarkup(await trainers());
    expect(find(root, byAttr("aria-label", "Team"))).toBeUndefined();
    expect(textOf(root)).toContain("No trainers yet");
  });

  it("searches the team and the invites together, and says for each when it found nothing", async () => {
    const admin = await createUser({ role: "ADMIN" });
    session.user = sessionUser(admin);
    await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });
    await createUser({ role: "TRAINER", name: "Theo Trainer", email: "theo@example.test" });
    await db.trainerInvite.create({
      data: { email: "tamer@example.test", tokenHash: "tamer", invitedById: admin.id, expiresAt: new Date(Date.now() + 60_000) },
    });

    const both = renderMarkup(await trainers({ q: "ta" }));
    expect(marksOf(both)).toEqual(["Ta", "ta", "ta"]);
    expect(textOf(both)).not.toContain("Theo");
    expect(noMatchesOf(both)).toEqual([]);
    const team = renderMarkup(await trainers({ q: "theo" }));
    expect(noMatchesOf(team)).toEqual([["No invites match “theo”.Show everyone", "/admin/trainers"]]);
    const invites = renderMarkup(await trainers({ q: "tamer" }));
    expect(noMatchesOf(invites)).toEqual([["No trainers match “tamer”.Show everyone", "/admin/trainers"]]);
  });

  it("has pages of 10 invites, whose links keep the search and lead back to the invites", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Ada Admin" });
    session.user = sessionUser(admin);
    await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });
    const send = (from: number, to: number) =>
      db.trainerInvite.createMany({
        data: Array.from({ length: to - from }, (_, i) => ({
          email: `coach${from + i}@example.test`,
          tokenHash: `hash-${from + i}`,
          invitedById: admin.id,
          createdAt: new Date(Date.now() - 60_000 + (from + i) * 1000),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        })),
      });
    const visit = async (searchParams: Record<string, string> = {}) => {
      const root = renderMarkup(await trainers(searchParams));
      const nav = find(root, byAttr("aria-label", "Pagination"));
      const section = find(root, byAttr("id", "trainer-invites"))!;
      const top = find(find(section, byAttr("data-slot", "header-pages"))!, byAttr("aria-label", "Pagination, top of the list"));
      return {
        root,
        rows: findAll(find(root, byAttr("aria-label", "Trainer invites"))!, byAttr("role", "row")).length - 1,
        links: nav && findAll(nav, byTag("a")).map((link) => [textOf(link), link.attrs.href]),
        // The arrows don't scroll, so their addresses don't point at the section.
        arrows: top && [textOf(find(top, byTag("p"))!), ...findAll(top, byTag("a")).map((link) => [link.attrs["aria-label"], link.attrs.href])],
      };
    };

    await send(0, 10);
    expect(await visit()).toMatchObject({ rows: 10, links: undefined, arrows: undefined });
    await send(10, 11);
    const first = await visit();
    expect(first).toMatchObject({
      rows: 10,
      links: [["Next", "/admin/trainers?invites=2#trainer-invites"]],
      arrows: ["1 to 10 of 11", ["Next page", "/admin/trainers?invites=2"]],
    });
    expect(find(first.root, byAttr("id", "trainer-invites"))?.tag).toBe("section");

    const second = await visit({ q: "COACH", invites: "2" });
    expect(second).toMatchObject({
      rows: 1,
      links: [["Previous", "/admin/trainers?q=COACH#trainer-invites"]],
      arrows: ["11 of 11", ["Previous page", "/admin/trainers?q=COACH"]],
    });
    // Counted over all pages, and the search itself doesn't send the page along.
    expect(textOf(second.root)).toContain("Invites 11 waiting");
    expect(hiddenInputs(second.root)).toEqual([]);
    // The team stays one list, whatever page the invites are on.
    expect(textOf(find((await visit({ invites: "2" })).root, byAttr("aria-label", "Team"))!)).toContain("Tara Trainer");
  });

  it("links to the Users page with a plain URL for role changes", async () => {
    session.user = userWithRole("ADMIN");
    await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });

    const root = renderMarkup(await trainers());
    const links = findAll(root, (element) => element.tag === "a" && element.attrs.href?.startsWith("/admin/users"));
    expect(links.map((link) => [link.attrs.href, textOf(link)])).toEqual([["/admin/users", "Change roles on the Users page"]]);
  });
});

describe("admin today", () => {
  const visit = (searchParams = {}) =>
    renderServerMarkup(<AdminTodayPage params={Promise.resolve({})} searchParams={Promise.resolve(searchParams)} />);

  beforeEach(() => {
    session.user = userWithRole("ADMIN");
  });

  it("has the day, a search over the members, and every part under its own heading", async () => {
    const root = await visit();
    const today = formatLocalDateInWords(localDateOf(new Date(), "Asia/Beirut"));
    expect(textOf(find(root, byTag("h1"))!)).toBe("Today");
    expect(textOf(root)).toContain(today);
    const search = find(root, byAttr("role", "search"))!;
    expect(search.attrs.action).toBe("/admin/today");
    expect(find(search, byAttr("name", "q"))).toBeDefined();
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual([
      "Freeze requests",
      "Ending in the next 7 days",
      "Taken today 1 payment",
      "New, no membership",
    ]);
  });

  it("shows the people a search finds in place of the lists, and the lists again without it", async () => {
    const root = await visit({ q: "gina", freezes: "all" });
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Search results 1 person"]);
    expect(find(find(root, byAttr("role", "search"))!, byAttr("name", "q"))?.attrs.value).toBe("gina");
    expect(hiddenInputs(root)).toEqual([["freezes", "all"]]);
    const link = findAll(root, byTag("a")).find((element) => textOf(element) === "Gina Guarded");
    expect(link?.attrs.href).toBe(`/admin/members/${target.memberId}`);
    expect(marksOf(root)).toEqual(["Gina"]);

    for (const q of ["", "  ", ["gina", "omar"]]) {
      expect(findAll(await visit({ q }), byTag("h2")).map(textOf), String(q)).toContain("Taken today 1 payment");
    }
  });

  it("shows eight people at most, with a way to all of them, and says when it found nobody", async () => {
    for (let i = 0; i < 9; i++) await createUser({ name: `Maya ${i}` });
    const many = renderMarkup(await findMember({ q: "maya" }));
    expect(findAll(find(many, byAttr("aria-label", "Search results"))!, byAttr("role", "row")).slice(1)).toHaveLength(8);
    expect(findAll(many, byTag("a")).find((link) => textOf(link).startsWith("See all"))?.attrs.href).toBe("/admin/members?q=maya");
    expect(textOf(many)).toContain("See all 9");
    expect(textOf(renderMarkup(await findMember({ q: "maya 1" })))).not.toContain("See all");
    expect(noMatchesOf(renderMarkup(await findMember({ q: "zed", freezes: "all" })))).toEqual([
      ["No members match “zed”.Back to today", "/admin/today?freezes=all"],
    ]);
  });

  it("keeps the search field when the search fails, and shows nobody anything without admin access", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const count = vi.spyOn(db.user, "count").mockRejectedValue(new Error("database is away"));
    try {
      const root = await visit({ q: "gina" });
      expect(find(root, byAttr("role", "search"))).toBeDefined();
      expect(textOf(root)).toContain("Search results");
      expect(textOf(root)).not.toContain("Gina Guarded");
      expect(noMatchesOf(root)).toEqual([]);
      expect(log).toHaveBeenCalledWith(expect.stringContaining("[today] member search unavailable"), expect.anything());
      // What was searched for is somebody's name.
      expect(JSON.stringify(log.mock.calls)).not.toContain("gina");
    } finally {
      count.mockRestore();
      log.mockRestore();
    }
    for (const role of ["MEMBER", "TRAINER"] as const) {
      session.user = userWithRole(role);
      expect(await digestOf(findMember({ q: "gina" }))).toBe(NOT_FOUND_DIGEST);
    }
  });

  it("offers to extend what ends soon, naming the person and the plan in the button", async () => {
    const plan = await createPlan({ name: "Basic", priceCents: 3000 });
    const ends = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    for (let i = 0; i < 6; i++) await createOwnedMembership(await createUser({ name: `Ends ${i}` }), plan, { currentPeriodEnd: ends });

    const root = renderMarkup(await EndingSoon());
    expect(textOf(find(root, byTag("h2"))!)).toBe("Ending in the next 7 days 6 people");
    const table = find(root, byAttr("aria-label", "Memberships ending in the next 7 days"))!;
    const buttons = findAll(table, byTag("button")).map(textOf);
    expect(buttons).toHaveLength(5);
    expect(buttons[0]).toMatch(/^Extend for \$30, Ends \d, Basic$/);
    expect(textOf(table)).toMatch(/Basic, ends \w+/);
    expect(findAll(table, byAttr("data-slot", "ends-soon")).map(textOf)).toEqual(Array(5).fill("2 days left"));
    expect(find(root, byAttr("href", "/admin/memberships"))).toBeDefined();
  });

  it("leads from each new person to their page", async () => {
    const members = [];
    for (let i = 0; i < 6; i++) members.push(await createUser({ name: `New ${i}`, createdAt: new Date(Date.now() - i * 60_000) }));

    const root = renderMarkup(await NewMembers());
    expect(textOf(find(root, byTag("h2"))!)).toBe("New, no membership 6 people");
    const links = findAll(find(root, byAttr("aria-label", "New members without a membership"))!, byTag("a"));
    expect(links.slice(0, 2).map((link) => [textOf(link), link.attrs.href])).toEqual([
      ["New 0", `/admin/members/${members[0].id}`],
      ["Start a membership for New 0", `/admin/members/${members[0].id}`],
    ]);
    expect(links).toHaveLength(10);
    expect(find(root, byAttr("href", "/admin/members?status=none"))).toBeDefined();
  });

  it("adds up today's payments by method, with a way to all of them", async () => {
    const root = renderMarkup(await TakenToday());
    expect(textOf(find(root, byTag("h2"))!)).toBe("Taken today 1 payment");
    expect(findAll(root, byTag("a")).map((link) => [textOf(link), link.attrs.href])).toEqual([
      ["See all", "/admin/payments?range=today"],
      ["Cash 1 payment $30 100%", "/admin/payments?range=today&method=CASH"],
    ]);
    expect(textOf(root)).not.toContain("Gina Guarded");
  });

  it("says so when nothing was paid today", async () => {
    await db.payment.deleteMany();
    const root = renderMarkup(await TakenToday());
    expect(textOf(find(root, byTag("h2"))!)).toBe("Taken today");
    expect(textOf(root)).toContain("No payments yet");
    expect(find(root, byAttr("data-slot", "currency-totals"))).toBeUndefined();
  });

  it.each([
    { part: "freeze requests", model: () => db.membershipFreeze, log: "[today] freeze requests unavailable" },
    { part: "ending memberships", model: () => db.membership, log: "[today] memberships ending soon unavailable" },
    { part: "new members", model: () => db.user, log: "[today] new members unavailable" },
    { part: "payments", model: () => db.payment, log: "[today] payments unavailable" },
  ])("shows the other parts when the $part can't be loaded, and logs no details", async ({ model, log }) => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost = new Error("connection to db.example.test lost");
    const broken =
      log === "[today] payments unavailable"
        ? vi.spyOn(db.payment as unknown as { groupBy: () => Promise<unknown> }, "groupBy").mockRejectedValue(lost)
        : vi.spyOn(model() as unknown as { findMany: () => Promise<unknown> }, "findMany").mockRejectedValue(lost);
    try {
      const root = await visit();
      expect(findAll(root, byTag("h2"))).toHaveLength(4);
      expect(textOf(root).split("This couldn't be loaded")).toHaveLength(2);
      expect(errors.mock.calls).toEqual([[log, { name: "Error" }]]);
    } finally {
      broken.mockRestore();
      errors.mockRestore();
    }
  });

  it.each(["MEMBER", "TRAINER"] as const)("is a 404 for a %s, the day too", async (role) => {
    session.user = userWithRole(role);
    expect(await digestOf(visit())).toBe(NOT_FOUND_DIGEST);
    expect(await digestOf(TodayDate())).toBe(NOT_FOUND_DIGEST);
  });
});

describe("freeze requests on the memberships page", () => {
  it("is one line that leads to Today while some wait, and nothing otherwise", async () => {
    session.user = userWithRole("ADMIN");
    expect(await FreezesWaiting()).toBeNull();

    await createFreeze(target.membershipId, target.memberId);
    const root = renderMarkup((await FreezesWaiting())!);
    expect(textOf(root)).toBe("1 freeze request waiting. Decide on Today");
    expect(find(root, byTag("a"))?.attrs.href).toBe("/admin/today");
  });

  it.each(["MEMBER", "TRAINER"] as const)("is a 404 for a %s", async (role) => {
    session.user = userWithRole(role);
    expect(await digestOf(FreezesWaiting())).toBe(NOT_FOUND_DIGEST);
  });

  it("sends an admin without two-factor to the setup, returning to the memberships list", async () => {
    session.user = userWithRole("ADMIN", false);
    expect((await digestOf(FreezesWaiting()))?.split(";")[2]).toBe(`/account/two-factor?next=${encodeURIComponent("/admin/memberships")}`);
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
