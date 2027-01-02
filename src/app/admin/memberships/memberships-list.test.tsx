import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterOption } from "@/components/filter-select";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../../tests/support/database";
import {
  createClassPackPlan,
  createDayPassPlan,
  createFreeze,
  createOwnedMembership,
  createPlan,
  createUser,
} from "../../../../tests/support/factories";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf, type MarkupElement } from "../../../../tests/support/markup";
import { sessionUser } from "../../../../tests/support/session-user";
import { loadMembershipsList, MembershipsList } from "./memberships-list";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

// The options' addresses are only for the script, so the markup doesn't have them.
vi.mock("@/components/filter-select", () => ({
  FilterSelect: ({ label, value, options }: { label: string; value: string; options: readonly FilterOption[] }) => (
    <ul data-select={label} data-value={value}>
      {options.map((option) => (
        <li key={option.id} data-href={option.href}>
          {option.label}
        </li>
      ))}
    </ul>
  ),
}));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Thursday 31 December 2026, 12:00 in Beirut. Periods end at 23:00.
const NOW = new Date("2026-12-31T10:00:00.000Z");
const closingIn = (days: number) => new Date(new Date("2026-12-31T21:00:00.000Z").getTime() + days * DAY);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({ data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1380 })) });
  session.user = sessionUser(await createUser({ role: "ADMIN" }));
});

afterEach(() => {
  session.user = null;
  vi.useRealTimers();
});

type Params = Record<string, string>;

async function visit(params: Params = {}) {
  return renderMarkup(await MembershipsList({ list: loadMembershipsList(Promise.resolve(params)) }));
}

async function member(name: string, plan: Awaited<ReturnType<typeof createPlan>>, days: number, overrides: Parameters<typeof createOwnedMembership>[2] = {}) {
  const owner = await createUser({ name, email: `${name.toLowerCase().replaceAll(" ", ".")}@example.test` });
  return createOwnedMembership(owner, plan, { startsAt: new Date(NOW.getTime() - 20 * DAY), currentPeriodEnd: closingIn(days), ...overrides });
}

const groupsOf = (root: MarkupElement) =>
  findAll(root, byTag("tbody")).map((body) => ({ title: textOf(find(body, byTag("h2"))!), rows: elements(body).slice(1) }));
const rowOf = (root: MarkupElement, name: string) => groupsOf(root).flatMap(({ rows }) => rows).find((row) => textOf(row).startsWith(name) || textOf(row).includes(name))!;

describe("the memberships by end date", () => {
  it("shows the running ones in groups, with Extend and the weekday only in the first", async () => {
    const basic = await createPlan({ name: "Basic", priceCents: 3000 });
    await member("Fadi Karam", basic, 2);
    await member("Mira Saliba", basic, 8);
    await member("Hala Chami", basic, 60);
    await member("Noor Atallah", await createDayPassPlan({ name: "Day Pass" }), 0);

    const root = await visit();
    const groups = groupsOf(root);
    expect(groups.map(({ title, rows }) => [title, rows.length])).toEqual([
      ["Ends in the next 7 days 1 person", 1],
      ["Ends in 8 to 30 days 1 person", 1],
      ["Ends later 1 person", 1],
      ["Passes, packs and trials 1 membership", 1],
    ]);
    expect(textOf(groups[0].rows[0])).toContain("Sat 2 Jan 2027");
    expect(textOf(groups[1].rows[0])).not.toContain("Fri 8 Jan");
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Extend for $30, Fadi Karam, Basic"]);
    expect(findAll(root, byAttr("data-slot", "ends-soon")).every((element) => textOf(element) === "2 days left")).toBe(true);
  });

  it("leaves out Active's sign beside a button on phones, and nothing else", async () => {
    const basic = await createPlan({ name: "Basic" });
    await member("Fadi Karam", basic, 2);
    const frozen = await member("Samir Hage", basic, 3);
    await createFreeze(frozen.id, frozen.ownerId, { status: "APPROVED", startsAt: new Date(NOW.getTime() - DAY), endsAt: new Date(NOW.getTime() + DAY) });
    await member("Mira Saliba", basic, 8);

    const root = await visit();
    const status = (name: string) => classesOf(elements(rowOf(root, name))[1]);
    expect(status("Fadi Karam")).toContain("hidden");
    expect(status("Samir Hage")).not.toContain("hidden");
    expect(status("Mira Saliba")).not.toContain("hidden");
    expect(textOf(rowOf(root, "Samir Hage"))).toContain("Frozen");
  });

  it("says Used up for a class pack without credits", async () => {
    const plan = await createClassPackPlan({ name: "Class Pack" });
    const used = await member("Rami Used", plan, 40);
    const left = await member("Lea Left", plan, 40);
    for (const { id, ownerId } of [used, left]) await db.creditLedger.create({ data: { membershipId: id, userId: ownerId, delta: 10, reason: "GRANT" } });
    await db.creditLedger.create({ data: { membershipId: used.id, userId: used.ownerId, delta: -10, reason: "EXPIRY" } });

    const root = await visit();
    expect(textOf(rowOf(root, "Rami Used"))).toContain("Used up");
    expect(textOf(rowOf(root, "Lea Left"))).toContain("Active");
    expect(textOf(rowOf(root, "Lea Left"))).not.toContain("Used up");
  });

  it("repeats the title of a group that goes on to the next page, with the whole number", async () => {
    const basic = await createPlan({ name: "Basic" });
    for (let i = 0; i < 27; i++) await member(`Member ${i}`, basic, 10);
    expect(groupsOf(await visit()).map(({ title, rows }) => [title, rows.length])).toEqual([["Ends in 8 to 30 days 27 people", 25]]);
    expect(groupsOf(await visit({ page: "2" })).map(({ title, rows }) => [title, rows.length])).toEqual([["Ends in 8 to 30 days 27 people", 2]]);
  });

  it("makes Frozen and Ended one group each, without Extend", async () => {
    const basic = await createPlan({ name: "Basic" });
    const frozen = await member("Samir Hage", basic, 3);
    await createFreeze(frozen.id, frozen.ownerId, { status: "APPROVED", startsAt: new Date(NOW.getTime() - DAY), endsAt: new Date(NOW.getTime() + DAY) });
    await member("Omar Aziz", basic, 3, { status: "CANCELLED" });

    for (const [status, title] of [["frozen", "Frozen 1 person"], ["ended", "Ended 1 membership"]]) {
      const root = await visit({ status });
      expect(groupsOf(root).map((group) => group.title)).toEqual([title]);
      expect(findAll(root, byTag("button"))).toEqual([]);
    }
  });

  it("shows why a search found somebody by the email, and marks nothing in the plan", async () => {
    const plan = await createPlan({ name: "Example plan" });
    await member("Fadi Karam", plan, 10);
    const root = await visit({ q: "example" });
    expect(findAll(root, byTag("mark")).map((mark) => textOf(mark))).toEqual(["example"]);
    expect(textOf(root)).toContain("fadi.karam@example.test");
    expect(textOf(await visit({ q: "fadi" }))).not.toContain("fadi.karam@");
  });
});

describe("the plan and source selects", () => {
  const optionsOf = (root: MarkupElement, label: string) => {
    const select = find(root, byAttr("data-select", label))!;
    return { value: select.attrs["data-value"], options: elements(select).map((option) => [textOf(option), option.attrs["data-href"]]) };
  };

  it("keep the search, the status and each other, and lead to the first page", async () => {
    const basic = await createPlan({ name: "Basic", sortOrder: 1 });
    const old = await createPlan({ name: "Old", sortOrder: 2, active: false });
    const root = await visit({ q: "maya", status: "ended", planId: basic.id, source: "MANUAL", page: "4" });

    expect(optionsOf(root, "Plan")).toEqual({
      value: basic.id,
      options: [
        ["All plans", "/admin/memberships?q=maya&status=ended&source=MANUAL"],
        ["Basic", `/admin/memberships?q=maya&status=ended&planId=${basic.id}&source=MANUAL`],
        ["Old (no longer offered)", `/admin/memberships?q=maya&status=ended&planId=${old.id}&source=MANUAL`],
      ],
    });
    const source = optionsOf(root, "Source");
    expect(source.value).toBe("MANUAL");
    expect(source.options.slice(0, 2)).toEqual([
      ["All sources", `/admin/memberships?q=maya&status=ended&planId=${basic.id}`],
      ["Front desk", `/admin/memberships?q=maya&status=ended&planId=${basic.id}&source=MANUAL`],
    ]);
  });
});
