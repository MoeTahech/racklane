import { describe, expect, it } from "vitest";
import { buildPlanView, START_CHOICE, type PlanChoice, type PublicPlan } from "@/lib/memberships-ui/plan-builder";
import {
  byAttr,
  byTag,
  classesOf,
  find,
  findAll,
  renderMarkup,
  textOf,
  type MarkupElement,
} from "../../../tests/support/markup";
import { PlanBuilder } from "./plan-builder";
import { PlanPass } from "./plan-pass";

function plan(
  name: string,
  classAccess: PublicPlan["classAccess"],
  intervalMonths: number,
  priceCents: number,
  maxFreezeDaysPerYear = 0,
  maxMembers = 1,
): PublicPlan {
  return { name, classAccess, intervalMonths, priceCents, maxMembers, maxFreezeDaysPerYear };
}

const SEED = [
  plan("Basic", "NONE", 1, 3000),
  plan("Basic 3 months", "NONE", 3, 8100, 30),
  plan("Basic Yearly", "NONE", 12, 28800, 60),
  plan("Premium", "UNLIMITED", 1, 5000),
  plan("Premium 3 months", "UNLIMITED", 3, 13500, 30),
  plan("Premium Yearly", "UNLIMITED", 12, 48000, 60),
  plan("Couples Basic", "NONE", 1, 5000, 0, 2),
  plan("Couples Premium", "UNLIMITED", 1, 8500, 0, 2),
];
const COUPLES = SEED.filter((p) => p.maxMembers === 2);

const action = <a href="/sign-up">Create an account</a>;
const builder = (plans: readonly PublicPlan[]) => renderMarkup(<PlanBuilder plans={plans} action={action} />);

const radios = (page: MarkupElement, attr: string) =>
  findAll(page, byTag("input"))
    .filter(byAttr(attr))
    .map(({ attrs }) => `${attrs.name} ${attrs.value}`);

describe("PlanBuilder", () => {
  it("asks three questions and starts with one person on the gym floor for 3 months", () => {
    const page = builder(SEED);
    expect(findAll(page, byTag("legend")).map(textOf)).toEqual([
      "Who is training?",
      "What do you want to use?",
      "For how long?",
    ]);
    expect(findAll(page, byTag("label")).map(textOf)).toEqual([
      "Just me",
      "Two of us",
      "Gym floor",
      "Gym floor and classes",
      "1 month",
      "3 months save 10%",
      "12 months save 20%",
    ]);
    expect(radios(page, "checked")).toEqual(["people 1", "classes NONE", "months 3"]);
    expect(radios(page, "disabled")).toEqual([]);
  });

  it("keeps options without a plan on the page, disabled", () => {
    const page = builder([...COUPLES, plan("Basic 3 months", "NONE", 3, 8100)]);
    expect(radios(page, "disabled")).toEqual(["classes UNLIMITED", "months 1"]);
  });

  it("checks what the pass shows when the start choice has no plan", () => {
    const page = builder(COUPLES);
    expect(radios(page, "checked")).toEqual(["people 2", "classes NONE", "months 1"]);
    expect(textOf(page)).toContain("Couples Basic");
    expect(textOf(page)).toContain("Couples plans are paid month by month.");
  });

  it("has a live region from the start that says nothing yet", () => {
    const region = find(builder(SEED), byAttr("role", "status"))!;
    expect(textOf(region)).toBe("");
  });

  it("has one pass, sticky only on tall phones and without focus inside, in its place until the script runs", () => {
    const page = builder(SEED);
    expect(findAll(page, byTag("dl"))).toHaveLength(1);
    const peeking = find(page, byAttr("data-slot", "peeking-pass"))!;
    expect(classesOf(peeking).filter((name) => /sticky|fixed/.test(name))).toEqual([
      "max-md:[@media(min-height:500px)]:not-focus-within:sticky",
    ]);
    expect(peeking.attrs.style).toBeUndefined();
  });

  it("passes the account button through to the pass", () => {
    const link = find(builder(SEED), byTag("a"))!;
    expect(textOf(link)).toBe("Create an account");
  });
});

describe("PlanPass", () => {
  const rows = (choice: Partial<PlanChoice>) => {
    const view = buildPlanView(SEED, { ...START_CHOICE, ...choice })!;
    const page = renderMarkup(<PlanPass view={view} action={action} />);
    return {
      title: textOf(find(page, (node) => node.attrs.class?.includes("display-heading"))!),
      badge: textOf(find(page, byAttr("data-slot", "badge"))!),
      price: textOf(find(page, byTag("p"))!),
      rows: findAll(page, byTag("dd")).map(textOf),
    };
  };

  it.each<[Partial<PlanChoice>, string, string, string, string[]]>([
    [{}, "Basic", "3 months", "$27 a month", ["$81 for 3 months", "Not included", "Up to 30 days a year"]],
    [{ months: 1 }, "Basic", "1 month", "$30 a month", ["$30 each month", "Not included", "Not included"]],
    [
      { months: 12, classAccess: "UNLIMITED" },
      "Premium",
      "12 months",
      "$40 a month",
      ["$480 for 12 months", "Unlimited", "Up to 60 days a year"],
    ],
    [
      { people: 2, classAccess: "UNLIMITED" },
      "Couples Premium",
      "1 month",
      "$85 a month",
      ["$85 each month", "Unlimited", "Not included"],
    ],
  ])("shows %o", (choice, title, badge, price, values) => {
    expect(rows(choice)).toEqual({ title, badge, price, rows: values });
  });

  it("keeps its labels and its button without a plan, and has no value", () => {
    const page = renderMarkup(<PlanPass action={action} />);
    expect(findAll(page, byTag("dt")).map(textOf)).toEqual(["You pay", "Classes", "Freeze"]);
    expect(findAll(page, byTag("dd")).map(textOf)).toEqual(["", "", ""]);
    expect(find(page, byAttr("data-slot", "badge"))).toBeUndefined();
    expect(find(page, byTag("a"))).toBeDefined();
  });
});
