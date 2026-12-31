import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../../tests/support/database";
import { createManualPayment, createOwnedMembership, createPlan, createUser } from "../../../../tests/support/factories";
import { byAttr, byTag, elements, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { sessionUser } from "../../../../tests/support/session-user";
import { PaymentsList } from "./payments-list";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

// Wednesday 30 December 2026, 10:00 in Beirut (UTC+2).
const NOW = new Date("2026-12-30T08:00:00.000Z");

let memberId: string;
let membershipId: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  const admin = await createUser({ role: "ADMIN", name: "Rana Front" });
  session.user = sessionUser(admin);
  const member = await createUser({ name: "Gina Guarded" });
  const membership = await createOwnedMembership(member, await createPlan({ name: "Basic" }), { startsAt: NOW });
  await createManualPayment(membership, admin.id, { method: "WHISH", reference: "TX-42" });
  memberId = member.id;
  membershipId = membership.id;
});

afterEach(() => {
  vi.useRealTimers();
  session.user = null;
});

async function visit(params: Record<string, string> = {}) {
  const root = renderMarkup(await PaymentsList({ searchParams: Promise.resolve(params) }));
  const nav = find(root, byAttr("aria-label", "Filter by days"))!;
  const chips = findAll(nav, byTag("a"));
  const form = find(root, byAttr("aria-label", "Filter payments"))!;
  return {
    root,
    form,
    chips: Object.fromEntries(chips.map((chip) => [textOf(chip), chip.attrs.href])),
    current: chips.filter((chip) => chip.attrs["aria-current"]).map(textOf),
  };
}

describe("PaymentsList", () => {
  it("starts with the last 7 days, and each range keeps the method and the status", async () => {
    const { chips, current, form } = await visit({ method: "WHISH", status: "SUCCEEDED" });
    const kept = "method=WHISH&status=SUCCEEDED";
    expect(current).toEqual(["Last 7 days"]);
    expect(chips).toEqual({
      "Last 7 days": `/admin/payments?${kept}`,
      Today: `/admin/payments?range=today&${kept}`,
      "This month": `/admin/payments?range=month&${kept}`,
      All: `/admin/payments?range=all&${kept}`,
      "Choose dates": `/admin/payments?range=dates&from=2026-12-24&to=2026-12-30&${kept}`,
    });
    expect(find(form, byAttr("name", "range"))).toBeUndefined();
    expect(find(form, byAttr("type", "date"))).toBeUndefined();
  });

  it("keeps the range in the method and status form", async () => {
    const { form, current } = await visit({ range: "month" });
    expect(current).toEqual(["This month"]);
    expect(find(form, byAttr("name", "range"))?.attrs).toMatchObject({ type: "hidden", value: "month" });
  });

  it("asks for the dates once they are chosen, and clears only the method and the status", async () => {
    const { form, current } = await visit({ range: "dates", from: "2026-12-01", to: "2026-12-30", method: "WHISH" });
    expect(current).toEqual(["Choose dates"]);
    expect(find(form, byAttr("name", "from"))?.attrs).toMatchObject({ type: "date", value: "2026-12-01" });
    expect(find(form, byAttr("name", "to"))?.attrs).toMatchObject({ type: "date", value: "2026-12-30" });
    const clear = find(form, byTag("a"))!;
    expect([textOf(clear), clear.attrs.href]).toEqual(["Clear", "/admin/payments?range=dates&from=2026-12-01&to=2026-12-30"]);
  });

  it("keeps an address with dates only, as it was before the ranges, working", async () => {
    const { root, current } = await visit({ from: "2026-12-01" });
    expect(current).toEqual(["Choose dates"]);
    expect(textOf(find(root, byAttr("aria-label", "Totals"))!)).toContain("From 1 Dec 2026: 1 payment");
  });

  it("shows a payment with links to the member and the membership, its notes, and its receipt", async () => {
    const { root } = await visit();
    const [row] = elements(find(root, byTag("tbody"))!);
    const [date, member, method, status, amount] = elements(row).map(textOf);
    expect(date).toBe("30 Dec 202610:00");
    expect(member).toContain("Reference: TX-42");
    expect(member).toContain("Recorded by Rana Front");
    expect([method, status, amount]).toEqual(["Whish", "Paid", "$30"]);
    expect(findAll(row, byTag("a")).map((link) => link.attrs.href)).toEqual([
      `/admin/members/${memberId}`,
      `/admin/memberships/${membershipId}`,
      expect.stringMatching(/^\/receipts\//),
    ]);
  });

  it("says which days it looked at when there is nothing", async () => {
    const { root } = await visit({ method: "OMT" });
    expect(textOf(root)).toContain("24 to 30 Dec 2026. Try other days, or another method or status.");
    expect(find(root, byAttr("aria-label", "Totals"))).toBeUndefined();
  });
});
