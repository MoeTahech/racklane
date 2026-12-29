import type { ClassAccess } from "@/generated/prisma/client";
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
    monthlyCents: Math.ceil(shown.priceCents / shown.intervalMonths),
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

/** The result in one sentence, for screen readers. One month has no total: it is the price itself. */
export function resultText(view: PlanView): string {
  const { title, choice, monthlyCents, totalCents } = view;
  const total = choice.months === 1 ? "" : `, ${formatDollars(totalCents)} in total`;
  return `${title}, ${lengthText(choice.months)}: ${formatDollars(monthlyCents)} a month${total}`;
}
