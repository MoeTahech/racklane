import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import type { TrialKind } from "@/generated/prisma/client";
import type { JoinablePlan, MyMembership, MyMembershipsView, PlanSummary } from "@/lib/services/memberships/queries";
import type { TrialEligibility } from "@/lib/services/memberships/trials";
import { startOfZonedDay } from "@/lib/time";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { ChangePlanHint, MembershipContent, TrialCards, trialCopy } from "./membership-view";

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

  it("lists the front desk's monthly plans per month", () => {
    const view: MyMembershipsView = { timeZone: TZ, current: [], past: [], payments: [] };
    const root = renderMarkup(<MembershipContent view={view} memberName="Dana Haddad" trials={NO_TRIALS} plans={[BASIC]} now={NOW} />);
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(["Basic$30/month"]);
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
    expect(summary).toBe("Train today, free. Valid today until closing (21:00); it can be used once.");
    expect(dialog?.description).toBe("It's valid today until closing (21:00) and can be used once.");
  });

  it("says until the end of the day when closing is at midnight, not 00:00", () => {
    const { summary, dialog } = trialCopy("GYM", eligible(MIDNIGHT), TZ);
    expect(summary).toBe("Train today, free. Valid today until the end of the day; it can be used once.");
    expect(dialog?.description).toBe("It's valid today until the end of the day and can be used once.");
    expect(`${summary} ${dialog?.description}`).not.toContain("00:00");
  });
});

describe("TrialCards", () => {
  it("shows the end of the day on the Gym Trial card when closing is at midnight", () => {
    const root = renderMarkup(
      <ActionResultsProvider>
        <TrialCards offers={[{ kind: "GYM", eligibility: eligible(MIDNIGHT) }]} timeZone={TZ} primary="start_trial:GYM" />
      </ActionResultsProvider>,
    );
    expect(textOf(root)).toContain("Valid today until the end of the day");
    expect(textOf(root)).not.toContain("00:00");
  });
});

describe("ChangePlanHint", () => {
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

  it("lists the plans with their prices and says to change at the front desk without a refund", () => {
    const root = renderMarkup(
      <ChangePlanHint plans={[plan({}), plan({ id: "couples", name: "Couples Basic", priceCents: 6000, description: "Two people" })]} />,
    );
    expect(textOf(findAll(root, byTag("h2"))[0])).toBe("Change plan");
    expect(textOf(root)).toContain("To change plan, visit the front desk. Days left on your current plan aren't refunded.");

    const items = findAll(root, byTag("li")).map(textOf);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain("Premium");
    expect(items[0]).toContain("$45/month");
    expect(items[1]).toContain("Couples Basic");
    expect(items[1]).toContain("$60/month");
    expect(items[1]).toContain("Two people");
  });

  it("shows a longer plan's bare price, since its name carries the period", () => {
    const items = findAll(renderMarkup(<ChangePlanHint plans={[plan({ name: "Premium 3 months", intervalMonths: 3, priceCents: 13500 })]} />), byTag("li"));
    expect(textOf(items[0])).toContain("$135");
    expect(textOf(items[0])).not.toContain("/month");
  });

  it("renders nothing when there are no plans to change to", () => {
    expect(textOf(renderMarkup(<ChangePlanHint plans={[]} />))).toBe("");
  });
});
