import type { ClassAccess, Plan } from "@/generated/prisma/client";
import { formatDollars } from "@/lib/money";

/** One plan of the public offer. */
export type PublicPlan = {
  name: string;
  classAccess: Extract<ClassAccess, "NONE" | "UNLIMITED">;
  intervalMonths: number;
  priceCents: number;
  maxMembers: number;
  maxFreezeDaysPerYear: number;
};

export type PlanChoice = { people: number; classAccess: PublicPlan["classAccess"]; months: number };

export const START_CHOICE: Readonly<PlanChoice> = { people: 1, classAccess: "NONE", months: 3 };

type Option<T> = { value: T; disabled: boolean };

export type PlanView = {
  /** What is shown, which differs from the wanted choice when that has no plan. */
  choice: PlanChoice;
  title: string;
  monthlyCents: number;
  totalCents: number;
  savingPercent: number | null;
  freezeDaysPerYear: number;
  /** The line under the choices. */
  note: string;
  people: Option<number>[];
  classes: Option<PublicPlan["classAccess"]>[];
  lengths: { months: number; disabled: boolean; savingPercent: number | null }[];
};

const PEOPLE = [1, 2];
const CLASS_ACCESS = ["NONE", "UNLIMITED"] as const;

/** What a plan costs per month, in cents, rounded up. */
function monthlyPrice(priceCents: number, months: number): number {
  return Math.ceil(priceCents / months);
}

/** The whole percent saved against paying monthly, rounded down; null below 1%. */
function savingAgainst(plan: PublicPlan, monthly: PublicPlan | undefined): number | null {
  if (!monthly) return null;
  const full = monthly.priceCents * plan.intervalMonths;
  if (full <= 0) return null;
  const percent = Math.floor(((full - plan.priceCents) * 100) / full);
  return percent >= 1 ? percent : null;
}

/** Says that couples pay month by month only while no plan for two people is longer than a month. */
function priceNote(plans: readonly PublicPlan[], people: number): string {
  const monthByMonth = people === 2 && plans.every((p) => p.maxMembers !== 2 || p.intervalMonths === 1);
  const payment = monthByMonth ? "Couples plans are paid month by month." : "You pay at the front desk.";
  return `Prices are in US dollars. ${payment}`;
}

/**
 * What the plan builder shows for the wanted choice; null without plans. `plans` is already
 * filtered and ordered, so the first match wins. A wanted length without a plan shows the
 * shortest one instead; the caller keeps the wanted length for the next choice.
 */
export function buildPlanView(plans: readonly PublicPlan[], wanted: Readonly<PlanChoice>): PlanView | null {
  const first =
    plans.find((p) => p.maxMembers === wanted.people && p.classAccess === wanted.classAccess) ?? plans.at(0);
  if (!first) return null;
  const { maxMembers: people, classAccess } = first;
  const matching = plans.filter((p) => p.maxMembers === people && p.classAccess === classAccess);
  const shown =
    matching.find((p) => p.intervalMonths === wanted.months) ??
    matching.reduce((shortest, p) => (p.intervalMonths < shortest.intervalMonths ? p : shortest), first);
  const monthly = matching.find((p) => p.intervalMonths === 1);

  return {
    choice: { people, classAccess, months: shown.intervalMonths },
    title: monthly?.name ?? shown.name,
    monthlyCents: monthlyPrice(shown.priceCents, shown.intervalMonths),
    totalCents: shown.priceCents,
    savingPercent: savingAgainst(shown, monthly),
    freezeDaysPerYear: shown.maxFreezeDaysPerYear,
    note: priceNote(plans, people),
    people: PEOPLE.map((value) => ({
      value,
      disabled: !plans.some((p) => p.maxMembers === value && p.classAccess === classAccess),
    })),
    classes: CLASS_ACCESS.map((value) => ({
      value,
      disabled: !plans.some((p) => p.maxMembers === people && p.classAccess === value),
    })),
    lengths: [...new Set(plans.map((p) => p.intervalMonths))]
      .sort((a, b) => a - b)
      .map((months) => {
        const plan = matching.find((p) => p.intervalMonths === months);
        return { months, disabled: !plan, savingPercent: plan ? savingAgainst(plan, monthly) : null };
      }),
  };
}

/** "1 month", "3 months". */
export function lengthText(months: number): string {
  return months === 1 ? "1 month" : `${months} months`;
}

// ─── The member page's groups ────────────────────────────────────────────────

/** What the groups need of a plan sold at the front desk. */
export type GroupedPlan = Pick<
  Plan,
  "id" | "name" | "description" | "type" | "billing" | "openAccess" | "classAccess" | "intervalMonths" | "maxMembers" | "priceCents" | "currency"
>;

export type PlanOption = {
  id: string;
  /** The length ("3 months"), or the plan's name where a length wouldn't tell it from the others. */
  label: string;
  description: string | null;
  priceCents: number;
  currency: string;
  /** The price per month, for plans of two months and longer. */
  monthlyCents: number | null;
  /** The member has this plan now. */
  yours: boolean;
};

export type PlanGroupKind = "basic" | "premium" | "couples" | "other";
export type PlanGroup = { kind: PlanGroupKind; title: string; detail: string | null; options: PlanOption[] };

const GROUP_KINDS: readonly PlanGroupKind[] = ["basic", "premium", "couples", "other"];
const CLASS_TITLES = { NONE: "Basic", UNLIMITED: "Premium" } as const;
const GROUP_TEXT: Readonly<Record<Exclude<PlanGroupKind, "other">, { title: string; detail: string }>> = {
  basic: { title: CLASS_TITLES.NONE, detail: "Gym" },
  premium: { title: CLASS_TITLES.UNLIMITED, detail: "Gym and all classes" },
  couples: { title: "Couples", detail: "Two people, one plan" },
};

type GymPlan = GroupedPlan & { intervalMonths: number; classAccess: keyof typeof CLASS_TITLES };

/** A gym membership paid for a number of months, with all classes or none. */
function isGymPlan(plan: GroupedPlan): plan is GymPlan {
  return plan.type === "BASE" && plan.billing === "RECURRING" && plan.openAccess && plan.intervalMonths !== null && plan.classAccess !== "CREDITS";
}

function groupOf(plan: GroupedPlan): PlanGroupKind {
  if (!isGymPlan(plan)) return "other";
  if (plan.maxMembers > 1) return "couples";
  return plan.classAccess === "UNLIMITED" ? "premium" : "basic";
}

/** "1 month", "3 months", "1 year". */
function planLengthText(months: number): string {
  if (months % 12 !== 0) return lengthText(months);
  return months === 12 ? "1 year" : `${months / 12} years`;
}

function optionLabel(plan: GroupedPlan, kind: PlanGroupKind): string {
  if (kind === "other" || !isGymPlan(plan)) return plan.name;
  const length = planLengthText(plan.intervalMonths);
  return kind === "couples" ? `${CLASS_TITLES[plan.classAccess]}, ${length}` : length;
}

/**
 * Plans in groups by what they give, not by their names: the gym, the gym and all classes, two people. What is none of
 * these (a Day Pass, a Class Pack) goes last, under its own name. The shortest comes first in a group; `plans` is in display order.
 */
export function planGroups(plans: readonly GroupedPlan[], yourPlanId: string | null): PlanGroup[] {
  return GROUP_KINDS.flatMap((kind): PlanGroup[] => {
    const members = plans.filter((plan) => groupOf(plan) === kind);
    if (members.length === 0) return [];
    // Couples has both kinds: the ones without classes first.
    const withClasses = (plan: GroupedPlan) => (plan.classAccess === "UNLIMITED" ? 1 : 0);
    const sorted =
      kind === "other"
        ? members
        : [...members].sort((a, b) => withClasses(a) - withClasses(b) || (a.intervalMonths ?? 0) - (b.intervalMonths ?? 0));
    const labels = sorted.map((plan) => optionLabel(plan, kind));
    const options = sorted.map((plan, index): PlanOption => ({
      id: plan.id,
      label: labels.indexOf(labels[index]) === labels.lastIndexOf(labels[index]) ? labels[index] : plan.name,
      description: plan.description,
      priceCents: plan.priceCents,
      currency: plan.currency,
      monthlyCents:
        plan.billing === "RECURRING" && plan.intervalMonths !== null && plan.intervalMonths > 1
          ? monthlyPrice(plan.priceCents, plan.intervalMonths)
          : null,
      yours: plan.id === yourPlanId,
    }));
    if (kind !== "other") return [{ kind, ...GROUP_TEXT[kind], options }];
    return [{ kind, title: members.every((plan) => plan.billing === "ONE_TIME") ? "Passes and packs" : "More plans", detail: null, options }];
  });
}

/**
 * The least somebody can pay for one month: the cheapest plan of one month, or without one the cheapest price per month. Null
 * without a recurring plan, or when the plans are in different currencies.
 */
export function lowestMonthPrice(plans: readonly GroupedPlan[]): { cents: number; currency: string } | null {
  const recurring = plans.flatMap(({ billing, intervalMonths, priceCents, currency }) =>
    billing === "RECURRING" && intervalMonths !== null ? [{ months: intervalMonths, cents: monthlyPrice(priceCents, intervalMonths), currency }] : [],
  );
  const currency = recurring.at(0)?.currency;
  if (currency === undefined || recurring.some((plan) => plan.currency !== currency)) return null;
  const monthly = recurring.filter(({ months }) => months === 1);
  return { cents: Math.min(...(monthly.length > 0 ? monthly : recurring).map(({ cents }) => cents)), currency };
}

/** The result in one sentence, for screen readers. One month has no total: it is the price itself. */
export function resultText(view: PlanView): string {
  const { title, choice, monthlyCents, totalCents } = view;
  const total = choice.months === 1 ? "" : `, ${formatDollars(totalCents)} in total`;
  return `${title}, ${lengthText(choice.months)}: ${formatDollars(monthlyCents)} a month${total}`;
}
