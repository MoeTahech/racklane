import { describe, expect, it } from "vitest";
import {
  buildPlanView,
  lengthText,
  lowestMonthPrice,
  planGroups,
  resultText,
  START_CHOICE,
  type GroupedPlan,
  type PlanChoice,
  type PublicPlan,
} from "./plan-builder";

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

const BASIC = plan("Basic", "NONE", 1, 3000);
const BASIC_3 = plan("Basic 3 months", "NONE", 3, 8100, 30);
const BASIC_12 = plan("Basic Yearly", "NONE", 12, 28800, 60);
const PREMIUM = plan("Premium", "UNLIMITED", 1, 5000);
const PREMIUM_3 = plan("Premium 3 months", "UNLIMITED", 3, 13500, 30);
const PREMIUM_12 = plan("Premium Yearly", "UNLIMITED", 12, 48000, 60);
const COUPLES_BASIC = plan("Couples Basic", "NONE", 1, 5000, 0, 2);
const COUPLES_PREMIUM = plan("Couples Premium", "UNLIMITED", 1, 8500, 0, 2);

const SEED = [BASIC, BASIC_3, BASIC_12, PREMIUM, PREMIUM_3, PREMIUM_12, COUPLES_BASIC, COUPLES_PREMIUM];
const without = (...removed: PublicPlan[]) => SEED.filter((p) => !removed.includes(p));

const choose = (change: Partial<PlanChoice> = {}): PlanChoice => ({ ...START_CHOICE, ...change });

function view(plans: readonly PublicPlan[], change: Partial<PlanChoice> = {}) {
  const result = buildPlanView(plans, choose(change));
  if (!result) throw new Error("expected a plan view");
  return result;
}

const disabledMonths = (plans: readonly PublicPlan[], change: Partial<PlanChoice> = {}) =>
  view(plans, change)
    .lengths.filter((l) => l.disabled)
    .map((l) => l.months);

describe("buildPlanView", () => {
  it("starts with one person on the gym floor for 3 months", () => {
    expect(START_CHOICE).toEqual({ people: 1, classAccess: "NONE", months: 3 });
  });

  it.each([
    [1, "NONE", 1, "Basic", 3000, 3000, null, 0],
    [1, "NONE", 3, "Basic", 2700, 8100, 10, 30],
    [1, "NONE", 12, "Basic", 2400, 28800, 20, 60],
    [1, "UNLIMITED", 1, "Premium", 5000, 5000, null, 0],
    [1, "UNLIMITED", 3, "Premium", 4500, 13500, 10, 30],
    [1, "UNLIMITED", 12, "Premium", 4000, 48000, 20, 60],
    [2, "NONE", 1, "Couples Basic", 5000, 5000, null, 0],
    [2, "UNLIMITED", 1, "Couples Premium", 8500, 8500, null, 0],
  ] as const)(
    "%d, classes %s, %d months: %s",
    (people, classAccess, months, title, monthlyCents, totalCents, savingPercent, freezeDaysPerYear) => {
      expect(view(SEED, { people, classAccess, months })).toMatchObject({
        choice: { people, classAccess, months },
        title,
        monthlyCents,
        totalCents,
        savingPercent,
        freezeDaysPerYear,
      });
    },
  );

  it("offers every length in the plans, each with its saving", () => {
    expect(view(SEED).lengths).toEqual([
      { months: 1, disabled: false, savingPercent: null },
      { months: 3, disabled: false, savingPercent: 10 },
      { months: 12, disabled: false, savingPercent: 20 },
    ]);
  });

  it("enables every option the seed has a plan for", () => {
    expect(view(SEED).people).toEqual([
      { value: 1, disabled: false },
      { value: 2, disabled: false },
    ]);
    expect(view(SEED).classes).toEqual([
      { value: "NONE", disabled: false },
      { value: "UNLIMITED", disabled: false },
    ]);
  });

  it.each(["NONE", "UNLIMITED"] as const)("disables 3 and 12 months for couples, classes %s", (classAccess) => {
    expect(disabledMonths(SEED, { people: 2, classAccess })).toEqual([3, 12]);
    expect(view(SEED, { people: 2, classAccess }).lengths.map((l) => l.savingPercent)).toEqual([null, null, null]);
  });

  it("keeps the wanted length while couples show one month", () => {
    const wanted = choose({ months: 12 });
    const couples = buildPlanView(SEED, { ...wanted, people: 2 });
    expect(couples?.choice).toEqual({ people: 2, classAccess: "NONE", months: 1 });
    expect(couples?.title).toBe("Couples Basic");
    expect(wanted.months).toBe(12);
    expect(buildPlanView(SEED, { ...wanted, people: 1 })?.choice.months).toBe(12);
  });

  it("shows the shortest length when the wanted one is missing", () => {
    const plans = without(PREMIUM_3);
    expect(view(plans, { classAccess: "UNLIMITED" })).toMatchObject({ choice: { months: 1 }, totalCents: 5000 });
    expect(disabledMonths(plans, { classAccess: "UNLIMITED" })).toEqual([3]);
    expect(disabledMonths(plans)).toEqual([]);
  });

  it("uses the plan's own name and claims no saving without a 1-month plan", () => {
    expect(view(without(BASIC))).toMatchObject({ title: "Basic 3 months", savingPercent: null, monthlyCents: 2700 });
    expect(view(without(BASIC)).lengths.map((l) => l.savingPercent)).toEqual([null, null, null]);
    expect(disabledMonths(without(BASIC))).toEqual([1]);
  });

  it("disables two people without a couples plan", () => {
    const plans = without(COUPLES_BASIC, COUPLES_PREMIUM);
    expect(view(plans).people).toEqual([
      { value: 1, disabled: false },
      { value: 2, disabled: true },
    ]);
  });

  it("disables classes the current number of people can't get", () => {
    const plans = without(COUPLES_PREMIUM);
    expect(view(plans, { people: 2 }).classes).toEqual([
      { value: "NONE", disabled: false },
      { value: "UNLIMITED", disabled: true },
    ]);
    expect(view(plans).classes.map((c) => c.disabled)).toEqual([false, false]);
  });

  it("shows the first plan in the list when the wanted people and classes have none", () => {
    const plans = [PREMIUM_3, COUPLES_BASIC];
    expect(view(plans)).toMatchObject({
      choice: { people: 1, classAccess: "UNLIMITED", months: 3 },
      title: "Premium 3 months",
    });
  });

  it("takes a 6-month plan into account", () => {
    const plans = [...SEED, plan("Basic 6 months", "NONE", 6, 15300, 45)];
    expect(view(plans).lengths.map((l) => l.months)).toEqual([1, 3, 6, 12]);
    expect(view(plans, { months: 6 })).toMatchObject({
      title: "Basic",
      monthlyCents: 2550,
      totalCents: 15300,
      savingPercent: 15,
      freezeDaysPerYear: 45,
    });
    expect(disabledMonths(plans, { classAccess: "UNLIMITED" })).toEqual([6]);
  });

  it("takes the first of two plans for one choice", () => {
    const plans = [plan("First", "NONE", 1, 2000), BASIC, plan("First 3", "NONE", 3, 5400, 15), BASIC_3];
    expect(view(plans)).toMatchObject({
      title: "First",
      monthlyCents: 1800,
      totalCents: 5400,
      savingPercent: 10,
      freezeDaysPerYear: 15,
    });
    expect(view(plans).lengths.map((l) => l.months)).toEqual([1, 3]);
  });

  it("rounds the monthly price up and the saving down", () => {
    const plans = [BASIC, plan("Basic 3 months", "NONE", 3, 8000)];
    expect(view(plans)).toMatchObject({ monthlyCents: 2667, totalCents: 8000, savingPercent: 11 });
  });

  it.each([
    [8821, 1],
    [8910, 1],
    [8911, null],
    [9000, null],
    [9300, null],
  ])("a total of %d against three months at 3000 saves %s percent", (priceCents, savingPercent) => {
    const plans = [BASIC, plan("Basic 3 months", "NONE", 3, priceCents)];
    expect(view(plans).savingPercent).toBe(savingPercent);
  });

  it("claims no saving against a free 1-month plan", () => {
    expect(view([plan("Free", "NONE", 1, 0), BASIC_3]).savingPercent).toBeNull();
  });

  it("returns null without plans", () => {
    expect(buildPlanView([], START_CHOICE)).toBeNull();
  });
});

describe("the line under the choices", () => {
  const FRONT_DESK = "Prices are in US dollars. You pay at the front desk.";
  const COUPLES_3 = plan("Couples Basic 3 months", "NONE", 3, 13500, 30, 2);

  it("says where one person pays", () => {
    expect(view(SEED).note).toBe(FRONT_DESK);
  });

  it("says that couples pay month by month while they have only 1-month plans", () => {
    expect(view(SEED, { people: 2 }).note).toBe("Prices are in US dollars. Couples plans are paid month by month.");
  });

  it.each(["NONE", "UNLIMITED"] as const)(
    "says where couples pay as soon as one longer couples plan exists, classes %s",
    (classAccess) => {
      expect(view([...SEED, COUPLES_3], { people: 2, classAccess }).note).toBe(FRONT_DESK);
    },
  );
});

describe("lengthText", () => {
  it("counts months", () => {
    expect([1, 3, 12].map(lengthText)).toEqual(["1 month", "3 months", "12 months"]);
  });
});

describe("planGroups", () => {
  const grouped = (id: string, { name, classAccess, intervalMonths, priceCents, maxMembers }: PublicPlan, more: Partial<GroupedPlan> = {}): GroupedPlan => ({
    id,
    name,
    description: null,
    type: "BASE",
    billing: "RECURRING",
    openAccess: true,
    classAccess,
    intervalMonths,
    maxMembers,
    priceCents,
    currency: "USD",
    ...more,
  });
  const OFFER = SEED.map((p) => grouped(p.name, p));
  const DAY_PASS = grouped("day-pass", plan("Day Pass", "NONE", 1, 800), { billing: "ONE_TIME", intervalMonths: null, description: "One day" });
  const PACK = grouped("pack", plan("Class Pack", "NONE", 1, 7000), {
    type: "ADDON",
    billing: "ONE_TIME",
    openAccess: false,
    classAccess: "CREDITS",
    intervalMonths: null,
  });
  const rows = (plans: readonly GroupedPlan[], yours: string | null = null) =>
    planGroups(plans, yours).map(({ title, detail, options }) => [title, detail, options.map((o) => [o.label, o.priceCents, o.monthlyCents])]);

  it("groups the plans by what they give, each with its lengths and, from two months, its price per month", () => {
    expect(rows(OFFER)).toEqual([
      ["Basic", "Gym", [["1 month", 3000, null], ["3 months", 8100, 2700], ["1 year", 28800, 2400]]],
      ["Premium", "Gym and all classes", [["1 month", 5000, null], ["3 months", 13500, 4500], ["1 year", 48000, 4000]]],
      ["Couples", "Two people, one plan", [["Basic, 1 month", 5000, null], ["Premium, 1 month", 8500, null]]],
    ]);
  });

  it("goes by the plan's fields, not by its name, and sorts by length", () => {
    const renamed = OFFER.map((p) => ({ ...p, name: `Plan ${p.id.length}` })).reverse();
    expect(rows(renamed)).toEqual(rows(OFFER));
  });

  it("marks the member's own plan, and no other", () => {
    const yours = planGroups(OFFER, "Premium 3 months").flatMap(({ options }) => options.filter((o) => o.yours));
    expect(yours.map((o) => o.id)).toEqual(["Premium 3 months"]);
    expect(planGroups(OFFER, null).flatMap(({ options }) => options.filter((o) => o.yours))).toEqual([]);
  });

  it("tells two plans of one kind and length apart by their names", () => {
    const old = { ...OFFER[0], id: "old", name: "Old Basic", priceCents: 2500 };
    expect(rows([OFFER[0], old])).toEqual([["Basic", "Gym", [["Basic", 3000, null], ["Old Basic", 2500, null]]]]);
  });

  it("puts what is none of these last, under its own name and with its description", () => {
    const groups = planGroups([DAY_PASS, PACK, ...OFFER], null);
    expect(groups.map((g) => g.title)).toEqual(["Basic", "Premium", "Couples", "Passes and packs"]);
    expect(groups.at(-1)?.options.map((o) => [o.label, o.description, o.monthlyCents])).toEqual([["Day Pass", "One day", null], ["Class Pack", null, null]]);
    const credits = grouped("credits", plan("Gym and 8 classes", "NONE", 1, 4000), { classAccess: "CREDITS" });
    expect(planGroups([DAY_PASS, credits], null).map((g) => [g.kind, g.title])).toEqual([["other", "More plans"]]);
    expect(planGroups([], null)).toEqual([]);
  });

  it("finds the least a month costs: a plan of one month, else the lowest price per month", () => {
    expect(lowestMonthPrice([DAY_PASS, ...OFFER])).toEqual({ cents: 3000, currency: "USD" });
    expect(lowestMonthPrice(OFFER.filter((p) => p.intervalMonths !== 1))).toEqual({ cents: 2400, currency: "USD" });
    expect(lowestMonthPrice([DAY_PASS, PACK])).toBeNull();
    expect(lowestMonthPrice([OFFER[0], { ...OFFER[1], currency: "EUR" }])).toBeNull();
  });
});

describe("resultText", () => {
  it("reads the plan, the length, the price a month and the total", () => {
    expect(resultText(view(SEED))).toBe("Basic, 3 months: $27 a month, $81 in total");
  });

  it("leaves out a total that would repeat the price", () => {
    expect(resultText(view(SEED, { people: 2, classAccess: "UNLIMITED" }))).toBe(
      "Couples Premium, 1 month: $85 a month",
    );
  });
});
