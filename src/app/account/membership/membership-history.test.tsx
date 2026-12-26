import { describe, expect, it, vi } from "vitest";
import type { MyPayment, PastMembership } from "@/lib/services/memberships/queries";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { PastMemberships, PaymentHistory } from "./membership-history";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const TZ = "Asia/Beirut";
const PAID = new Date("2026-11-02T08:00:00.000Z");

function payment(overrides: Partial<MyPayment>): MyPayment {
  return {
    id: "payment",
    membershipId: "membership",
    planName: "Basic",
    method: "CASH",
    status: "SUCCEEDED",
    amountCents: 3000,
    amountRefundedCents: 0,
    currency: "usd",
    periodStart: PAID,
    periodEnd: new Date("2026-12-02T20:00:00.000Z"),
    paidAt: PAID,
    membershipPeriodStart: PAID,
    ...overrides,
  };
}

describe("PaymentHistory receipt links", () => {
  it("links each of the member's payments to its receipt, each with its own name", () => {
    const root = renderMarkup(
      <PaymentHistory
        payments={[
          payment({ id: "first" }),
          payment({ id: "second", amountCents: 4500, paidAt: new Date("2026-12-02T09:15:00.000Z") }),
          payment({ id: "refunded", status: "REFUNDED", amountRefundedCents: 3000, paidAt: new Date("2026-10-02T08:00:00.000Z") }),
        ]}
        timeZone={TZ}
      />,
    );
    const links = findAll(root, byTag("a"));
    expect(links.map((link) => link.attrs.href)).toEqual(["/receipts/first", "/receipts/second", "/receipts/refunded"]);
    expect(links.map(textOf)).toEqual([
      "Receipt for US$30.00, paid 2 Nov 2026, 10:00",
      "Receipt for US$45.00, paid 2 Dec 2026, 11:15",
      "Receipt for US$30.00, paid 2 Oct 2026, 11:00",
    ]);
    expect(classesOf(find(links[0], byTag("span")))).toEqual(["sr-only"]);
  });

  it("gives a pending or failed payment no receipt link", () => {
    const root = renderMarkup(
      <PaymentHistory payments={[payment({ id: "pending", status: "PENDING", paidAt: null }), payment({ id: "failed", status: "FAILED" })]} timeZone={TZ} />,
    );
    expect(findAll(root, byTag("a"))).toEqual([]);
  });
});

describe("PastMemberships", () => {
  it("shows a former partner's stay as Left, and an ended membership with its period", () => {
    const memberships: PastMembership[] = [
      { id: "left", planName: "Couples", status: "LEFT", joinedAt: PAID, endedAt: new Date("2026-11-20T08:00:00.000Z") },
      {
        id: "expired",
        planName: "Basic",
        status: "EXPIRED",
        endedAt: new Date("2026-11-01T20:00:00.000Z"),
        currentPeriodStart: new Date("2026-10-01T08:00:00.000Z"),
        currentPeriodEnd: new Date("2026-11-01T20:00:00.000Z"),
        endsAtClosing: false,
      },
    ];
    const root = renderMarkup(<PastMemberships memberships={memberships} timeZone={TZ} now={new Date("2026-12-02T08:00:00.000Z")} />);
    const rows = findAll(root, byTag("tr")).slice(1);
    // Each cell starts with its column's label, shown when the table stacks into cards.
    expect(rows.map((row) => findAll(row, byTag("td")).map(textOf))).toEqual([
      ["PlanCouples", "StatusLeft", "Ended20 Nov 2026", "Period2 to 20 Nov 2026"],
      ["PlanBasic", "StatusExpired", "Ended1 Nov 2026", "Period1 Oct to 1 Nov 2026, until 22:00"],
    ]);
  });
});
