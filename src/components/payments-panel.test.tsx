import { describe, expect, it } from "vitest";
import type { PaymentMethod } from "@/generated/prisma/client";
import type { PaymentTotals } from "@/lib/services/memberships/queries";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { ListWithPanel } from "./page-parts";
import { PaymentsPanel } from "./payments-panel";

const USD: PaymentTotals = {
  currency: "usd",
  grossCents: 74000,
  refundedCents: 3000,
  netCents: 71000,
  count: 8,
  methods: [
    { method: "CASH", netCents: 63000, count: 5, share: 89 },
    { method: "WHISH", netCents: 8000, count: 2, share: 11 },
    { method: "OMT", netCents: 0, count: 1, share: 0 },
  ],
};
const EUR: PaymentTotals = {
  currency: "eur",
  grossCents: 2550,
  refundedCents: 0,
  netCents: 2550,
  count: 1,
  methods: [{ method: "CASH", netCents: 2550, count: 1, share: 100 }],
};

const render = (totals: PaymentTotals[], chosen: PaymentMethod | null = null) =>
  renderMarkup(<PaymentsPanel totals={totals} chosen={chosen} hrefFor={(method) => `/pay?m=${method}`} more={{ href: "/pay", label: "See all" }} />);
const boxes = (root: ReturnType<typeof render>) => findAll(root, byAttr("data-slot", "method-box"));
const bars = (root: ReturnType<typeof render>) => findAll(root, byAttr("data-slot", "method-bar"));

describe("PaymentsPanel", () => {
  it("has a box per method with its payments, amount and share", () => {
    const root = render([USD]);
    expect(boxes(root).map(textOf)).toEqual(["Cash 5 payments $630 89%", "Whish 2 payments $80 11%", "OMT 1 payment $0 0%"]);
    expect(find(root, byTag("ul"))?.attrs["aria-label"]).toBe("By method");
    expect(textOf(root)).toContain("After $30 went back");
  });

  it("hides the bar from screen readers and gives a part to each method that kept something, as wide as its amount", () => {
    const [bar] = bars(render([USD]));
    expect(bar.attrs["aria-hidden"]).toBe("true");
    const parts = elements(bar);
    expect(parts.map((part) => String(part.attrs.style).replace(/\s/g, ""))).toEqual(["flex-grow:63000", "flex-grow:8000"]);
    expect(parts.map((part) => classesOf(part).filter((name) => name.startsWith("bg-")))).toEqual([["bg-method-cash"], ["bg-method-whish"]]);
  });

  it("has no bar when everything went back", () => {
    const root = render([{ ...USD, netCents: 0, methods: [USD.methods[2]] }]);
    expect(bars(root)).toEqual([]);
    expect(boxes(root)).toHaveLength(1);
  });

  it("marks the chosen method in words and for screen readers, dims the others, and keeps every number", () => {
    const root = render([USD], "WHISH");
    expect(boxes(root).map((box) => box.attrs["aria-current"])).toEqual([undefined, "true", undefined]);
    expect(textOf(boxes(root)[1])).toBe("Whish Showing 2 payments, choose again to show every method $80 11%");
    expect(boxes(root)[1].attrs.href).toBe("/pay?m=null");
    expect(elements(bars(root)[0]).map((part) => classesOf(part).includes("opacity-30"))).toEqual([true, false]);
    expect(textOf(root)).toContain("$710");
  });

  it("gives each currency its own amount, bar and boxes, by name", () => {
    const root = render([EUR, USD]);
    const parts = findAll(root, byAttr("data-slot", "currency-totals"));
    expect(parts.map((part) => textOf(findAll(part, byTag("p"))[0]))).toEqual(["EUR", "USD"]);
    expect(parts.map((part) => boxes(part).length)).toEqual([1, 3]);
    expect(findAll(root, byTag("ul")).map((list) => list.attrs["aria-label"])).toEqual(["By method, EUR", "By method, USD"]);
    expect(findAll(root, byTag("a")).filter((link) => textOf(link) === "See all")).toHaveLength(1);
  });
});

describe("ListWithPanel", () => {
  it("has the panel first in the page, on the right only on the screen, and sticky only where asked", () => {
    const root = renderMarkup(
      <ListWithPanel label="List" sticky panel={<p>Panel</p>}>
        <p>List</p>
      </ListWithPanel>,
    );
    expect(findAll(root, byTag("p")).map(textOf)).toEqual(["Panel", "List"]);
    const panelOf = (list: typeof root) => elements(elements(elements(list)[0])[0])[0];
    const panel = panelOf(root);
    const placed = classesOf(panel).filter((name) => /sticky|col-start|row-start/.test(name));
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.every((name) => name.startsWith("not-print:"))).toBe(true);
    expect(classesOf(panel)).toContain("short:static!");

    const still = renderMarkup(<ListWithPanel label="List" panel={<p>Panel</p>}>List</ListWithPanel>);
    expect(classesOf(panelOf(still)).length).toBeGreaterThan(0);
    expect(classesOf(panelOf(still)).some((name) => name.includes("sticky"))).toBe(false);
  });
});
