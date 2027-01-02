import { describe, expect, it, vi } from "vitest";
import type { TrialKind } from "@/generated/prisma/client";
import type {
  JoinablePlan,
  MyFreeze,
  MyMembership,
  MyMembershipsView,
  MyPayment,
  PastMembership,
  PlanSummary,
} from "@/lib/services/memberships/queries";
import type { TrialEligibility } from "@/lib/services/memberships/trials";
import { startOfZonedDay } from "@/lib/time";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { trialCopy } from "./membership-panel";
import { ChangePlan, MembershipContent } from "./membership-view";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const TZ = "Asia/Beirut";
// Wednesday 2 December 2026 in Beirut (UTC+2): closing at 21:00 local, or at the end of the day.
const CLOSING_21 = new Date("2026-12-02T19:00:00.000Z");
const MIDNIGHT = new Date("2026-12-02T22:00:00.000Z");
const NOW = new Date("2026-12-02T08:00:00.000Z");
const DAY = 86_400_000;

const eligible = (endsAt: Date, planName = "Gym Trial"): TrialEligibility => ({ eligible: true, planId: "plan-1", planName, endsAt });

const PLAN: PlanSummary = {
  id: "plan-3m",
  name: "Premium 3 months",
  type: "BASE",
  billing: "RECURRING",
  openAccess: true,
  classAccess: "UNLIMITED",
  credits: null,
  intervalMonths: 3,
  durationDays: null,
  durationMode: null,
  maxMembers: 1,
  trialKind: null,
  priceCents: 13500,
  currency: "USD",
};

const BASE: MyMembership = {
  id: "0190f2a0-0000-7000-8000-000000000001",
  plan: PLAN,
  source: "MANUAL",
  status: "ACTIVE",
  usable: true,
  endedAt: null,
  endsAtClosing: false,
  startsAt: new Date(NOW.getTime() - 30 * DAY),
  currentPeriodStart: new Date(NOW.getTime() - 30 * DAY),
  currentPeriodEnd: new Date(NOW.getTime() + 61 * DAY),
  cancelAtPeriodEnd: false,
  creditBalance: null,
  seat: { role: "OWNER", joinedAt: new Date(NOW.getTime() - 30 * DAY), endedAt: null },
  ownerName: "Sam Owner",
  partners: [],
  pendingInvite: null,
  freezes: [],
  freezeRequest: { state: "available", earliestStart: startOfZonedDay({ year: 2026, month: 12, day: 4 }, TZ), daysLeft: 30, capDays: 30 },
  freezeDays: { left: 30, cap: 30, pendingDays: 0 },
  partnerAvailableFrom: null,
  partnerCooldownOutlastsPeriod: false,
  canInvite: false,
};

const NO_TRIALS: Record<TrialKind, TrialEligibility> = {
  GYM: { eligible: false, reason: "HAS_ACTIVE_BASE" },
  CLASS: { eligible: false, reason: "TRIAL_ALREADY_USED" },
};

function renderContent(current: MyMembership[], trials: Record<TrialKind, TrialEligibility> = NO_TRIALS) {
  const view: MyMembershipsView = { timeZone: TZ, current, past: [], payments: [] };
  return renderMarkup(<MembershipContent view={view} memberName="Dana Haddad" trials={trials} plans={[]} now={NOW} />);
}

describe("MembershipContent header", () => {
  it("names the base plan in the h1, read after the eyebrow, and the member and the status on the card", () => {
    const root = renderContent([BASE]);
    const h1s = findAll(root, byTag("h1"));
    expect(h1s).toHaveLength(1);
    expect(textOf(h1s[0])).toBe("Your membership, Premium 3 months");
    expect(textOf(find(root, byAttr("data-slot", "pass-card"))!)).toContain("Dana HaddadActive");
    expect(textOf(root)).not.toContain("Sam Owner");
  });

  it("reads Membership without a current base membership", () => {
    const h1s = findAll(renderContent([]), byTag("h1"));
    expect(h1s.map(textOf)).toEqual(["Membership"]);
  });
});

describe("MembershipContent without a membership", () => {
  const BASIC: JoinablePlan = { ...PLAN, id: "basic", name: "Basic", intervalMonths: 1, priceCents: 3000, description: null };

  it("heads the empty state at level 2, beside the page's other sections", () => {
    const root = renderContent([]);
    const title = find(root, byAttr("data-slot", "empty-title"));
    expect(textOf(title!)).toBe("No membership yet");
    expect(title?.attrs).toMatchObject({ role: "heading", "aria-level": "2" });
  });

  it("lists the front desk's plans in groups, open", () => {
    const view: MyMembershipsView = { timeZone: TZ, current: [], past: [], payments: [] };
    const root = renderMarkup(<MembershipContent view={view} memberName="Dana Haddad" trials={NO_TRIALS} plans={[BASIC]} now={NOW} />);
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(["1 month$30"]);
    expect(find(root, byTag("details"))).toBeUndefined();
    expect(textOf(root)).toContain("Visit the front desk to join. They'll set up your membership there.");
  });

  it("says so when no plan is on offer", () => {
    expect(textOf(renderContent([]))).toContain("No plans on offer right nowAsk at the front desk about joining.");
  });
});

describe("MembershipContent primary action", () => {
  const filled = (root: ReturnType<typeof renderContent>) =>
    findAll(root, (el) => (el.tag === "button" || el.tag === "a") && classesOf(el).includes("bg-primary"));

  it("fills only Request a freeze for an owner who can also start the Class Trial", () => {
    const root = renderContent([BASE], { ...NO_TRIALS, CLASS: eligible(MIDNIGHT, "Class Trial") });
    expect(findAll(root, byTag("button")).map(textOf)).toContain("Start Class Trial");
    expect(filled(root).map(textOf)).toEqual(["Request a freeze"]);
  });

  it("fills the Gym Trial over the Class Trial without a membership", () => {
    const root = renderContent([], { GYM: eligible(CLOSING_21), CLASS: eligible(MIDNIGHT, "Class Trial") });
    expect(filled(root).map(textOf)).toEqual(["Start Gym Trial"]);
    expect(find(root, byAttr("role", "progressbar"))).toBeUndefined();
  });
});

describe("trialCopy for the Gym Trial", () => {
  it("names the closing time", () => {
    const { summary, dialog } = trialCopy("GYM", eligible(CLOSING_21), TZ);
    expect(summary).toBe("Train today, free, until closing (21:00)");
    expect(dialog?.description).toBe("It's valid today until closing (21:00) and can be used once.");
  });

  it("says until the end of the day when closing is at midnight, not 00:00", () => {
    const { summary, dialog } = trialCopy("GYM", eligible(MIDNIGHT), TZ);
    expect(summary).toBe("Train today, free, until the end of the day");
    expect(dialog?.description).toBe("It's valid today until the end of the day and can be used once.");
    expect(`${summary} ${dialog?.description}`).not.toContain("00:00");
  });
});

describe("MembershipContent trials", () => {
  const lines = (trials: Record<TrialKind, TrialEligibility>) => findAll(renderContent([], trials), byAttr("data-slot", "side-panel-line"));

  it("shows the end of the day for the Gym Trial when closing is at midnight", () => {
    const [line] = lines({ ...NO_TRIALS, GYM: eligible(MIDNIGHT) });
    expect(textOf(line)).toBe("Gym TrialTrain today, free, until the end of the dayStart Gym Trial");
  });

  it("explains a trial that can't start now, without a button, and hides one that isn't on offer", () => {
    const shown = lines({ GYM: { eligible: false, reason: "CLOSED_FOR_TODAY" }, CLASS: { eligible: false, reason: "EMAIL_NOT_VERIFIED" } });
    expect(shown.map(textOf)).toEqual([
      "Gym TrialThe gym is closed for the rest of today, so your Gym Trial can't start now. Try again on a day it's open.",
      "Class TrialVerify your email address to start your Class Trial. We emailed you a link.",
    ]);
    expect(shown.flatMap((line) => findAll(line, byTag("button")))).toEqual([]);
    expect(lines(NO_TRIALS)).toEqual([]);
  });
});

describe("MembershipContent order", () => {
  const payment: MyPayment = {
    id: "payment-1",
    membershipId: BASE.id,
    planName: PLAN.name,
    method: "CASH",
    status: "SUCCEEDED",
    amountCents: 13500,
    amountRefundedCents: 0,
    currency: "USD",
    periodStart: BASE.currentPeriodStart,
    periodEnd: BASE.currentPeriodEnd,
    paidAt: BASE.currentPeriodStart,
    membershipPeriodStart: BASE.currentPeriodStart,
  };
  const freeze: MyFreeze = {
    id: "freeze-1",
    status: "CANCELLED",
    startsAt: startOfZonedDay({ year: 2026, month: 11, day: 10 }, TZ),
    endsAt: startOfZonedDay({ year: 2026, month: 11, day: 17 }, TZ),
    category: "TRAVEL",
    reason: null,
    requestedAt: BASE.currentPeriodStart,
  };
  const past: PastMembership = { id: "past", planName: "Couples", status: "LEFT", joinedAt: new Date(NOW.getTime() - 90 * DAY), endedAt: new Date(NOW.getTime() - 60 * DAY) };
  const plans: JoinablePlan[] = [
    { ...PLAN, description: null },
    { ...PLAN, id: "basic", name: "Basic", classAccess: "NONE", intervalMonths: 1, priceCents: 3000, description: null },
  ];
  const render = (current: MyMembership[]) =>
    renderMarkup(
      <MembershipContent
        view={{ timeZone: TZ, current, past: [past], payments: [payment] }}
        memberName="Dana Haddad"
        trials={NO_TRIALS}
        plans={plans}
        now={NOW}
      />,
    );
  const headings = (root: ReturnType<typeof render>) =>
    findAll(root, (el) => el.tag === "h2" || el.attrs["aria-level"] === "2").map(textOf);

  it("has what can be done first, then the payments, the folded sections and the earlier memberships", () => {
    const root = render([{ ...BASE, freezes: [freeze] }]);
    expect(headings(root)).toEqual(["Need a break?", "Payments", "Change plan", "Past freezes", "Past memberships"]);
    expect(findAll(root, byTag("details")).map((fold) => "open" in fold.attrs)).toEqual([false, false, false]);
  });

  it("opens the past memberships by itself only for somebody without a membership now", () => {
    const folds = (current: MyMembership[]) =>
      findAll(render(current), byTag("details")).map((fold) => [textOf(find(fold, byTag("h2"))!), "open" in fold.attrs]);
    const pack: MyMembership = { ...BASE, plan: { ...PLAN, name: "Class Pack", type: "ADDON" }, freezeRequest: null, freezeDays: null };
    expect(folds([])).toEqual([["Past memberships", true]]);
    expect(folds([pack])).toEqual([["Past memberships", false]]);
    expect(folds([BASE])).toContainEqual(["Past memberships", false]);
  });

  it("offers joining in place of changing the plan without a membership", () => {
    expect(headings(render([]))).toEqual(["No current membership", "Join at the front desk", "Payments", "Past memberships"]);
  });

  it("offers no change of plan to a partner", () => {
    const partner: MyMembership = { ...BASE, seat: { ...BASE.seat, role: "PARTNER" }, freezeRequest: null, freezeDays: null };
    expect(headings(render([partner]))).not.toContain("Change plan");
  });
});

describe("ChangePlan", () => {
  const plan = (overrides: Partial<JoinablePlan>): JoinablePlan => ({
    id: "premium",
    name: "Premium",
    type: "BASE",
    billing: "RECURRING",
    openAccess: true,
    classAccess: "UNLIMITED",
    credits: null,
    intervalMonths: 1,
    durationDays: null,
    durationMode: null,
    maxMembers: 1,
    trialKind: null,
    priceCents: 4500,
    currency: "USD",
    description: null,
    ...overrides,
  });

  const quarterly = plan({ id: "quarterly", name: "Premium 3 months", intervalMonths: 3, priceCents: 12000 });

  it("is folded, with the lowest price of the other plans beside its title", () => {
    const own = plan({ id: "old", name: "Old Basic", classAccess: "NONE", priceCents: 2000 });
    const root = renderMarkup(<ChangePlan plans={[plan({}), quarterly, own]} yourPlanId="old" />);
    expect(find(root, byTag("details"))?.attrs.open).toBeUndefined();
    expect(textOf(find(root, byTag("summary"))!)).toBe("Change planAt the front desk, from $45 a month");
  });

  it("lists the plans with their prices, the member's own marked, and says to change at the front desk without a refund", () => {
    const root = renderMarkup(<ChangePlan plans={[plan({}), quarterly]} yourPlanId="premium" />);
    expect(textOf(root)).toContain("To change plan, visit the front desk. Days left on your current plan aren't refunded.");
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(["1 monthYour plan$45", "3 months$120$40 a month"]);
  });

  it("renders nothing when there are no plans to change to", () => {
    expect(textOf(renderMarkup(<ChangePlan plans={[]} yourPlanId="premium" />))).toBe("");
  });
});
