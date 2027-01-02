import { describe, expect, it, vi } from "vitest";
import type { MyPayment, PastMembership } from "@/lib/services/memberships/queries";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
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
      "Receipt for $30, paid 2 Nov 2026, 10:00",
      "Receipt for $45, paid 2 Dec 2026, 11:15",
      "Receipt for $30, paid 2 Oct 2026, 11:00",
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

describe("PaymentHistory rows", () => {
  const cells = (overrides: Partial<MyPayment>) => {
    const root = renderMarkup(<PaymentHistory payments={[payment(overrides)]} timeZone={TZ} />);
    return findAll(findAll(root, byTag("tr"))[1], byTag("td"));
  };

  it("says what was paid for, how and when, the days it covers, its status and the amount", () => {
    expect(cells({}).map((cell) => findAll(cell, byTag("p")).map(textOf))).toEqual([
      ["Basic", "Cash, 2 Nov 2026", "Covers 2 Nov to 2 Dec 2026"],
      [],
      [],
      ["$30"],
    ]);
    expect(textOf(cells({})[1])).toContain("Covers 2 Nov to 2 Dec 2026");
    expect(textOf(cells({})[2])).toContain("Paid");
  });

  it("says what was given back, and keeps the status where the row is stacked", () => {
    const [first] = cells({ status: "PARTIALLY_REFUNDED", amountRefundedCents: 1000 });
    expect(textOf(first)).toContain("Cash, 2 Nov 2026, $10 refunded");
    expect(textOf(first)).toContain("Partly refunded");
    expect(classesOf(find(cells({})[0], (el) => el.tag === "span" && textOf(el) === "Paid"))).toEqual(["sr-only"]);
  });

  it("are all shown up to 4, and from 5 on the newest 3 with a button for the others", () => {
    const list = (count: number) =>
      renderMarkup(<PaymentHistory payments={Array.from({ length: count }, (_, i) => payment({ id: `p${i}` }))} timeZone={TZ} />);
    expect(findAll(list(4), byTag("button"))).toEqual([]);
    for (const [count, label] of [[5, "Show all 5 payments"], [200, "Show more payments"]] as const) {
      const root = list(count);
      expect(findAll(root, byTag("button")).map(textOf)).toEqual([label]);
      expect(findAll(root, byTag("tr")).slice(1).findIndex((row) => "data-first-more" in row.attrs)).toBe(3);
    }
  });

  it("is the place the receipts and the account page link to", () => {
    const root = renderMarkup(<PaymentHistory payments={[payment({})]} timeZone={TZ} />);
    expect(find(root, byAttr("id", "payments"))).toBeDefined();
  });
});

describe("PastMemberships", () => {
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
  const render = (rows: PastMembership[], startsOpen = false) =>
    renderMarkup(<PastMemberships memberships={rows} startsOpen={startsOpen} timeZone={TZ} now={new Date("2026-12-02T08:00:00.000Z")} />);

  it("is folded, with its title and how many there are in the summary", () => {
    const root = render(memberships);
    expect(find(root, byTag("details"))!.attrs).not.toHaveProperty("open");
    expect(textOf(find(root, byTag("summary"))!)).toBe("Past memberships2 memberships");
    expect(textOf(find(render(memberships.slice(1)), byTag("summary"))!)).toBe("Past memberships1 membership");
    expect(find(render(memberships, true), byTag("details"))!.attrs).toHaveProperty("open");
  });

  it("isn't there without any", () => {
    expect(textOf(render([]))).toBe("");
  });

  it("shows a former partner's stay as Left, and an ended membership with its period", () => {
    const root = render(memberships);
    const rows = findAll(root, byTag("tr")).slice(1);
    expect(rows.map((row) => findAll(row, byTag("p")).map(textOf))).toEqual([
      ["Couples", "2 to 20 Nov 2026"],
      ["Basic", "1 Oct to 1 Nov 2026, until 22:00"],
    ]);
    expect(rows.map((row) => textOf(findAll(row, byTag("td"))[1]))).toEqual(["Left", "Expired"]);
  });
});
