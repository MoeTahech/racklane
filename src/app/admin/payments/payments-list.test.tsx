import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../../tests/support/database";
import { createManualPayment, createOwnedMembership, createPlan, createUser } from "../../../../tests/support/factories";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf, type MarkupElement } from "../../../../tests/support/markup";
import { sessionUser } from "../../../../tests/support/session-user";
import { loadPaymentsList, PaymentsList } from "./payments-list";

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
  const root = renderMarkup(await PaymentsList({ list: loadPaymentsList(Promise.resolve(params)) }));
  const nav = find(root, byAttr("aria-label", "Filter by days"))!;
  const chips = findAll(nav, byTag("a"));
  const boxes = findAll(find(root, byAttr("aria-label", "Totals"))!, byTag("a"));
  return {
    root,
    form: find(root, byAttr("aria-label", "Choose dates")),
    status: find(root, byAttr("aria-label", "Status"))!,
    chips: Object.fromEntries(chips.map((chip) => [textOf(chip), chip.attrs.href])),
    current: chips.filter((chip) => chip.attrs["aria-current"]).map(textOf),
    boxes: boxes.map((box) => [textOf(box), box.attrs.href]),
  };
}

const chosenIn = (select: MarkupElement) => findAll(select, byTag("option")).filter((option) => "selected" in option.attrs).map(textOf);

describe("PaymentsList", () => {
  it("starts with the last 7 days, and each range keeps the method and the status", async () => {
    const { chips, current, form, status } = await visit({ method: "WHISH", status: "SUCCEEDED" });
    const kept = "method=WHISH&status=SUCCEEDED";
    expect(current).toEqual(["Last 7 days"]);
    expect(chips).toEqual({
      "Last 7 days": `/admin/payments?${kept}`,
      Today: `/admin/payments?range=today&${kept}`,
      "This month": `/admin/payments?range=month&${kept}`,
      All: `/admin/payments?range=all&${kept}`,
      "Choose dates": `/admin/payments?range=dates&from=2026-12-24&to=2026-12-30&${kept}`,
    });
    expect(form).toBeUndefined();
    expect(chosenIn(status)).toEqual(["Paid"]);
    expect(chosenIn((await visit()).status)).toEqual(["All statuses"]);
  });

  it("asks for the dates once they are chosen, in a form that keeps the other filters", async () => {
    const { form, current } = await visit({ q: "gina", range: "dates", from: "2026-12-01", to: "2026-12-30", method: "WHISH", status: "SUCCEEDED" });
    expect(current).toEqual(["Choose dates"]);
    expect(find(form!, byAttr("name", "from"))?.attrs).toMatchObject({ type: "date", value: "2026-12-01" });
    expect(find(form!, byAttr("name", "to"))?.attrs).toMatchObject({ type: "date", value: "2026-12-30" });
    expect(findAll(form!, byAttr("type", "hidden")).map(({ attrs }) => [attrs.name, attrs.value])).toEqual([
      ["q", "gina"],
      ["range", "dates"],
      ["method", "WHISH"],
      ["status", "SUCCEEDED"],
    ]);
    expect(textOf(find(form!, byTag("button"))!)).toBe("Apply");
  });

  it("keeps an address with dates only, as it was before the ranges, working", async () => {
    const { root, current } = await visit({ from: "2026-12-01" });
    expect(current).toEqual(["Choose dates"]);
    expect(textOf(find(root, byAttr("aria-label", "Totals"))!)).toMatch(/^From 1 Dec 2026.*kept from 1 payment/);
  });

  it("changes the list with a method and not the totals, and each method's address keeps the other filters", async () => {
    const membership = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
    await createManualPayment(membership, session.user!.id, { amountCents: 9000 });
    await createManualPayment(membership, session.user!.id, { amountCents: 500, status: "VOIDED" });
    const filters = { q: "gina", range: "month" };
    const list = (root: MarkupElement) => elements(find(root, byTag("tbody"))!);
    const kept = "/admin/payments?q=gina&range=month";

    const all = await visit(filters);
    expect(list(all.root)).toHaveLength(3);
    expect(all.boxes).toEqual([
      ["Cash 1 payment $90 75%", `${kept}&method=CASH`],
      ["Whish 1 payment $30 25%", `${kept}&method=WHISH`],
    ]);
    const totals = (root: MarkupElement) => findAll(find(root, byAttr("aria-label", "Totals"))!, byTag("p")).map(textOf);
    expect(totals(all.root)).toEqual([
      "1 to 30 December",
      "$120",
      "from 2 matching payments",
      "1 voided or unpaid payment doesn't count",
    ]);

    const whish = await visit({ ...filters, method: "WHISH" });
    expect(list(whish.root)).toHaveLength(1);
    expect(totals(whish.root)).toEqual(totals(all.root));
    expect(whish.boxes).toEqual([
      ["Cash 1 payment $90 75%", `${kept}&method=CASH`],
      ["Whish Showing 1 payment, choose again to show every method $30 25%", kept],
    ]);
  });

  it("shows a payment with links to the member and the membership, its notes, and its receipt", async () => {
    const { root } = await visit();
    const [row] = elements(find(root, byTag("tbody"))!);
    const [paid, member, method, status, amount, receipt] = elements(row);
    expect(textOf(paid)).toBe("30 Dec, 10:00");
    expect(textOf(member)).toContain("Reference: TX-42");
    expect(textOf(member)).toContain("by Rana F.");
    expect(textOf(method)).toBe("WhishReference: TX-42");
    expect(textOf(status)).toBe("Paid");
    expect(textOf(amount)).toMatch(/^\$30Receipt for Gina Guarded/);
    expect(findAll(member, byTag("a")).map((link) => link.attrs.href)).toEqual([
      `/admin/members/${memberId}`,
      `/admin/memberships/${membershipId}`,
    ]);
    // In its own column in a table, and under the amount while stacked: one of the two is always hidden.
    const [stacked, column] = [amount, receipt].map((cell) => find(cell, byTag("a"))!);
    expect(stacked.attrs.href).toMatch(/^\/receipts\//);
    expect(column.attrs.href).toBe(stacked.attrs.href);
    expect(elements(elements(elements(amount)[0])[0]).at(-1)?.attrs.class).toBe("@2xl/data-table:hidden");
    expect(classesOf(receipt)).toContain("hidden");
  });

  const emptyList = (root: MarkupElement) => {
    const list = find(root, byAttr("data-slot", "panel-list"))!;
    return {
      title: textOf(find(list, byAttr("data-slot", "empty-title"))!),
      description: find(list, byAttr("data-slot", "empty-description")),
      links: findAll(list, byTag("a")).map((link) => [textOf(link), link.attrs.href]),
    };
  };

  it("keeps the method in the panel when it has no payments, so that it can be let go there too", async () => {
    const { boxes } = await visit({ method: "OMT" });
    expect(boxes.map(([, href]) => href)).toEqual(["/admin/payments?method=WHISH", "/admin/payments"]);
    expect(boxes[1][0]).toBe("OMT Showing 0 payments, choose again to show every method $0 0%");
  });

  it.each([
    ["a method alone", { method: "CASH" }, "No payments in cash", "24 to 30 Dec 2026", "/admin/payments"],
    [
      "a method with a status",
      { range: "all", method: "WHISH", status: "PARTIALLY_REFUNDED" },
      "No partly refunded payments by Whish",
      "All days",
      "/admin/payments?range=all&status=PARTIALLY_REFUNDED",
    ],
    [
      "a method with a search",
      { q: "gina", range: "month", method: "OMT" },
      "No payments by OMT match “gina”",
      "1 to 30 Dec 2026",
      "/admin/payments?q=gina&range=month",
    ],
    [
      "a method with typed dates, a status and a search",
      { q: "gina", range: "dates", from: "2026-12-01", to: "2026-12-10", method: "WHISH", status: "SUCCEEDED" },
      "No paid payments by Whish match “gina”",
      "1 to 10 Dec 2026",
      "/admin/payments?q=gina&range=dates&from=2026-12-01&to=2026-12-10&status=SUCCEEDED",
    ],
  ])("%s without payments: names the filters and lets only the method go", async (_, params, title, days, href) => {
    const empty = emptyList((await visit(params)).root);
    expect(empty.title).toBe(title);
    expect(textOf(empty.description!)).toBe(days);
    expect(empty.links).toEqual([["Show all methods", href]]);
  });

  it("explains an empty list beside a panel with money: the status is there, but by another method", async () => {
    const membership = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
    const adminId = session.user!.id;
    const { id } = await createManualPayment(membership, adminId, { amountCents: 9000 });
    const refund = { refundedAt: NOW, refundedById: adminId, refundReason: "Goodwill" };
    await db.payment.update({ where: { id }, data: { status: "PARTIALLY_REFUNDED", amountRefundedCents: 2000, ...refund } });
    const { root, boxes } = await visit({ method: "WHISH", status: "PARTIALLY_REFUNDED" });
    expect(emptyList(root).title).toBe("No partly refunded payments by Whish");
    expect(boxes.map(([text]) => text)).toEqual([
      "Cash 1 payment $70 100%",
      "Whish Showing 0 payments, choose again to show every method $0 0%",
    ]);
  });

  it("without a method, and past the last page of one, says what it always did", async () => {
    const usual = { title: "No payments found", links: [] };
    const voided = emptyList((await visit({ status: "VOIDED" })).root);
    expect(voided).toMatchObject(usual);
    expect(textOf(voided.description!)).toBe("24 to 30 Dec 2026. Try other days, or another method or status.");
    expect(emptyList((await visit({ method: "WHISH", page: "9" })).root)).toMatchObject({ title: usual.title });
  });
});
