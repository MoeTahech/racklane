import { describe, expect, it } from "vitest";
import type { PlanGroup, PlanOption } from "@/lib/memberships-ui/plan-builder";
import { byAttr, byTag, classesOf, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { PlanGroups } from "./plan-groups";

const option = (overrides: Partial<PlanOption>): PlanOption => ({
  id: "monthly",
  label: "1 month",
  description: null,
  priceCents: 5000,
  currency: "USD",
  monthlyCents: null,
  yours: false,
  ...overrides,
});

const GROUPS: PlanGroup[] = [
  {
    kind: "premium",
    title: "Premium",
    detail: "Gym and all classes",
    options: [option({}), option({ id: "quarterly", label: "3 months", priceCents: 13500, monthlyCents: 4500, yours: true })],
  },
  { kind: "other", title: "Passes and packs", detail: null, options: [option({ id: "pass", label: "Day Pass", description: "One day", priceCents: 1000 })] },
];

describe("PlanGroups", () => {
  const root = renderMarkup(<PlanGroups groups={GROUPS} />);

  it("has a level 3 heading per group", () => {
    const headings = findAll(root, byAttr("role", "heading"));
    expect(headings.map((el) => [textOf(el), el.attrs["aria-level"]])).toEqual([
      ["Premium", "3"],
      ["Passes and packs", "3"],
    ]);
  });

  it("lists each plan with its price, and what a longer one is a month", () => {
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(["1 month$50", "3 monthsYour plan$135$45 a month", "Day PassOne day$10"]);
  });

  it("outlines only the member's own plan, and says so in words", () => {
    const outlined = findAll(root, byTag("li")).filter((item) => classesOf(item).includes("border-primary"));
    expect(outlined.map(textOf)).toEqual(["3 monthsYour plan$135$45 a month"]);
  });
});
