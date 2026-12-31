import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import type { MembershipDetailPayment } from "@/lib/services/memberships/queries";
import { byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../../../../tests/support/markup";
import { PaymentsSection } from "./payments-section";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../../tests/support/navigation")).withTestRouter(importOriginal));

const TZ = "Asia/Beirut";
// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2).
const NOW = new Date("2026-12-02T08:00:00.000Z");
const PERIOD_START = new Date("2026-11-02T08:00:00.000Z");
const PERIOD_END = new Date("2026-12-02T08:00:00.000Z");

function payment(overrides: Partial<MembershipDetailPayment>): MembershipDetailPayment {
  return {
    id: "payment",
    membershipId: "membership",
    planName: "Basic",
    member: { id: "member", name: "Sam Member" },
    method: "CASH",
    status: "SUCCEEDED",
    amountCents: 3000,
    amountRefundedCents: 0,
    currency: "usd",
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    paidAt: PERIOD_START,
    reference: null,
    recordedByName: "Front Desk",
    createdAt: PERIOD_START,
    note: null,
    voidedAt: null,
    voidedByName: null,
    voidReason: null,
    refundedAt: null,
    refundedByName: null,
    refundReason: null,
    corrections: { canVoid: false, canRefund: false, canRefundFull: false },
    ...overrides,
  };
}

const VOIDED = payment({
  id: "voided",
  status: "VOIDED",
  reference: "TX-42",
  note: "Paid at the desk",
  voidedAt: NOW,
  voidedByName: "MoeTahech",
  voidReason: "Recorded By Mistake",
});

const REFUNDED = payment({
  id: "refunded",
  status: "PARTIALLY_REFUNDED",
  amountRefundedCents: 1250,
  refundedAt: NOW,
  refundedByName: "MoeTahech",
  refundReason: "Goodwill",
});

function render(payments: MembershipDetailPayment[]) {
  return renderMarkup(
    <ActionResultsProvider>
      <PaymentsSection payments={payments} membership={{ status: "ACTIVE", currentPeriodStart: PERIOD_START }} timeZone={TZ} now={NOW} />
    </ActionResultsProvider>,
  );
}

/** The cells of each payment row: what it covers with its history, status, amount, actions. */
function cells(root: ReturnType<typeof render>) {
  return elements(find(root, byTag("tbody"))!).map((row) => elements(row));
}

/** What happened to each payment, as the list of lines in its first cell. */
function historyLines(root: ReturnType<typeof render>) {
  return cells(root).map(([covers]) => findAll(covers, byTag("li")).map(textOf));
}

describe("PaymentsSection", () => {
  it("shows who voided and who refunded a payment, when, and why, with its reference and note", () => {
    expect(historyLines(render([VOIDED, REFUNDED]))).toEqual([
      ["Recorded by Front Desk", "Reference: TX-42", "Note: Paid at the desk", "Voided 2 Dec 2026 by MoeTahech: Recorded By Mistake"],
      ["Recorded by Front Desk", "Refunded $12.50 on 2 Dec 2026 by MoeTahech: Goodwill"],
    ]);
  });

  it("wraps the history in table mode, so reasons are never cut off", () => {
    const [[history]] = cells(render([VOIDED]));
    expect(classesOf(history)).not.toContain("@2xl/data-table:*:truncate");
    expect(classesOf(history)).toContain("wrap-anywhere");
  });

  it("shows the covered period, method, paid date, status, and the amount with what went back", () => {
    const [[covers, status, amount]] = cells(render([REFUNDED]));
    expect(findAll(covers, byTag("p")).map(textOf).slice(0, 2)).toEqual(["2 Nov to 2 Dec 2026, $30", "Cash, 2 Nov 2026"]);
    expect(textOf(covers)).toContain("Refunded $12.50");
    expect(textOf(status)).toBe("Partly refunded");
    expect(findAll(amount, byTag("p")).map(textOf)).toEqual(["$30", "$12.50 back"]);
  });

  it("strikes a voided amount through, and says it in words in the status", () => {
    const [[, status, amount]] = cells(render([VOIDED]));
    expect(textOf(find(amount, byTag("s"))!)).toBe("$30");
    expect(textOf(status)).toBe("Voided");
  });

  it("starts an extension's covered period on the day after the previous one ends", () => {
    const extension = payment({ id: "extension", periodStart: PERIOD_END, periodEnd: new Date("2027-01-02T08:00:00.000Z") });
    const [[later], [first]] = cells(render([extension, REFUNDED]));
    expect(textOf(find(later, byTag("p"))!)).toBe("3 Dec 2026 to 2 Jan 2027, $30");
    expect(textOf(find(first, byTag("p"))!)).toBe("2 Nov to 2 Dec 2026, $30");
  });

  it("offers only the corrections a payment accepts", () => {
    const correctable = payment({ id: "open", corrections: { canVoid: true, canRefund: true, canRefundFull: true } });
    const root = render([correctable, VOIDED]);
    const [open, voided] = elements(find(root, byTag("tbody"))!);
    expect(findAll(open, byTag("button")).map(textOf)).toEqual(["Void payment, $30, 2 Nov 2026", "Refund payment, $30, 2 Nov 2026"]);
    expect(findAll(voided, byTag("button"))).toEqual([]);
  });

  it("tells the rows' Void and Refund buttons apart with hidden text after the visible word", () => {
    const first = payment({ id: "first", corrections: { canVoid: true, canRefund: true, canRefundFull: false } });
    const second = payment({ id: "second", amountCents: 4500, paidAt: PERIOD_END, corrections: { canVoid: true, canRefund: true, canRefundFull: false } });
    const rows = elements(find(render([first, second]), byTag("tbody"))!);
    const names = rows.map((row) => findAll(row, byTag("button")).map(textOf));
    expect(names).toEqual([
      ["Void payment, $30, 2 Nov 2026", "Refund payment, $30, 2 Nov 2026"],
      ["Void payment, $45, 2 Dec 2026", "Refund payment, $45, 2 Dec 2026"],
    ]);
    const hidden = findAll(rows[0], byTag("button")).map((button) => find(button, byTag("span")));
    expect(hidden.map((span) => classesOf(span))).toEqual([["sr-only"], ["sr-only"]]);
    expect(hidden.map((span) => span && textOf(span))).toEqual([" payment, $30, 2 Nov 2026", " payment, $30, 2 Nov 2026"]);
  });
});

describe("PaymentsSection receipt links", () => {
  function receiptLinks(root: ReturnType<typeof render>) {
    return findAll(root, (element) => element.tag === "a" && String(element.attrs.href).startsWith("/receipts/"));
  }

  it("links each paid, voided or refunded payment to its receipt, with a distinct name after the visible word", () => {
    const later = payment({ id: "later", paidAt: new Date(PERIOD_START.getTime() + 3_600_000) });
    const root = render([payment({ id: "paid" }), later, VOIDED, REFUNDED]);
    const links = receiptLinks(root);
    expect(links.map((link) => link.attrs.href)).toEqual(["/receipts/paid", "/receipts/later", "/receipts/voided", "/receipts/refunded"]);
    const names = links.map(textOf);
    expect(names.every((name) => name.startsWith("Receipt for $30, paid 2 Nov 2026, "))).toBe(true);
    expect(names[0]).not.toBe(names[1]);
    expect(links.map((link) => classesOf(find(link, byTag("span")))))
      .toEqual(links.map(() => ["sr-only"]));
  });

  it("gives a pending or failed payment no receipt link", () => {
    const root = render([payment({ id: "pending", status: "PENDING" }), payment({ id: "failed", status: "FAILED" })]);
    expect(receiptLinks(root)).toEqual([]);
  });
});
