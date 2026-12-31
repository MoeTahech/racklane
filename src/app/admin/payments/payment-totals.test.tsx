import { describe, expect, it } from "vitest";
import type { PaymentTotals } from "@/lib/services/memberships/queries";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { PaymentTotalsSummary } from "./payment-totals";

const USD: PaymentTotals = {
  currency: "usd",
  grossCents: 8000,
  refundedCents: 1250,
  netCents: 6750,
  count: 3,
  methods: [
    { method: "CASH", netCents: 5000 },
    { method: "BANK_TRANSFER", netCents: 1750 },
  ],
};

const render = (totals: PaymentTotals[]) =>
  renderMarkup(
    <div>
      <PaymentTotalsSummary totals={totals} rangeText="24 to 30 Dec 2026" />
    </div>,
  );

function figures(root: ReturnType<typeof render>) {
  return findAll(root, byTag("dt")).map((term, index) => [textOf(term), textOf(findAll(root, byTag("dd"))[index])]);
}

describe("PaymentTotalsSummary", () => {
  it("shows what was kept, then what each method kept", () => {
    expect(figures(render([USD]))).toEqual([
      ["Kept, after refunds", "$67.50"],
      ["Cash", "$50"],
      ["Bank transfer", "$17.50"],
    ]);
  });

  it("says for which days, how it adds up, and what doesn't count", () => {
    const note = findAll(render([{ ...USD, count: 1 }]), byTag("p")).map(textOf);
    expect(note).toEqual([
      "24 to 30 Dec 2026: 1 payment, $80 taken, $12.50 refunded. Voided, pending and failed payments don't count.",
    ]);
  });

  it("names the currency only when there are several", () => {
    const root = render([{ ...USD, currency: "eur" }, USD]);
    expect(findAll(root, byTag("dl"))).toHaveLength(2);
    expect(figures(root).map(([term]) => term).filter((term) => term.startsWith("Kept"))).toEqual([
      "Kept, after refunds (EUR)",
      "Kept, after refunds (USD)",
    ]);
  });

  it("shows nothing when nothing counts", () => {
    expect(find(render([]), byAttr("aria-label", "Totals"))).toBeUndefined();
  });
});
