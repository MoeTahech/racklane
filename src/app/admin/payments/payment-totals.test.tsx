import { describe, expect, it } from "vitest";
import type { PaymentListFilters, PaymentTotals } from "@/lib/services/memberships/queries";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { PaymentTotalsSummary } from "./payment-totals";

const USD: PaymentTotals = {
  currency: "usd",
  grossCents: 8000,
  refundedCents: 1250,
  netCents: 6750,
  count: 3,
  methods: [
    { method: "CASH", netCents: 5000, count: 2, share: 74 },
    { method: "BANK_TRANSFER", netCents: 1750, count: 1, share: 26 },
  ],
};
const NOTHING: PaymentTotals = { currency: "usd", grossCents: 0, refundedCents: 0, netCents: 0, count: 0, methods: [] };
const WEEK: PaymentListFilters = { range: "week", from: "2026-12-24", to: "2026-12-30", method: null, status: null, query: "" };

function render(totals: PaymentTotals[], filters: Partial<PaymentListFilters> = {}, notCounted = 0) {
  return renderMarkup(
    <PaymentTotalsSummary
      totals={totals}
      notCounted={notCounted}
      filters={{ ...WEEK, ...filters }}
      timeZone="Asia/Beirut"
      now={new Date("2026-12-30T08:00:00.000Z")}
      hrefFor={(method) => `/list?method=${method}`}
    />,
  );
}

const lines = (root: ReturnType<typeof render>) => findAll(root, byTag("p")).map(textOf);

describe("PaymentTotalsSummary", () => {
  it("says for which days, what was kept, from how many payments, and what went back", () => {
    const root = render([USD]);
    expect(find(root, byTag("section"))?.attrs["aria-label"]).toBe("Totals");
    expect(lines(root)).toEqual(["24 to 30 December", "$67.50", "kept from 3 payments", "After $12.50 went back"]);
  });

  it("speaks of matching payments while searching, also when there are none", () => {
    expect(lines(render([{ ...USD, refundedCents: 0 }], { query: "maya" }))).toContain("from 3 matching payments");
    expect(lines(render([NOTHING], { query: "maya" }))).toEqual(["24 to 30 December", "$0", "no matching payments"]);
  });

  it("says which payments don't count, and shows no bar for a status that keeps nothing", () => {
    expect(lines(render([USD], {}, 2)).at(-1)).toBe("2 voided or unpaid payments don't count");
    const voided = render([NOTHING], { status: "VOIDED" }, 2);
    expect(lines(voided)).toEqual(["24 to 30 December", "$0", "Voided payments don't count"]);
    expect(find(voided, byAttr("data-slot", "method-bar"))).toBeUndefined();
    expect(find(voided, byTag("ul"))).toBeUndefined();
  });

  it("leads from each method to its payments, and from the chosen one back to all", () => {
    const links = findAll(render([USD], { method: "BANK_TRANSFER" }), byTag("a"));
    expect(links.map((link) => [link.attrs.href, link.attrs["aria-current"]])).toEqual([
      ["/list?method=CASH", undefined],
      ["/list?method=null", "true"],
    ]);
  });
});
