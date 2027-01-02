import { describe, expect, it } from "vitest";
import type { MyMembership, MyPayment, PlanSummary } from "@/lib/services/memberships/queries";
import { byAttr, byTag, classesOf, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { MembershipRows } from "./membership-rows";

const TZ = "Asia/Beirut";
const DAY = 86_400_000;
// Thursday 26 November 2026, 21:15 in Beirut (UTC+2).
const NOW = new Date("2026-11-26T19:15:00.000Z");

const BASE_PLAN: PlanSummary = {
  id: "plan-base",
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
  priceCents: 5000,
  currency: "USD",
};

const PACK_PLAN: PlanSummary = {
  ...BASE_PLAN,
  id: "plan-pack",
  name: "Class Pack",
  type: "ADDON",
  openAccess: false,
  classAccess: "CREDITS",
  credits: 10,
  intervalMonths: null,
  durationDays: 7,
  billing: "ONE_TIME",
  durationMode: "ROLLING",
};

function membership(id: string, overrides: Partial<MyMembership> = {}): MyMembership {
  return {
    id,
    plan: BASE_PLAN,
    source: "MANUAL",
    status: "ACTIVE",
    usable: true,
    endedAt: null,
    endsAtClosing: false,
    startsAt: NOW,
    currentPeriodStart: NOW,
    currentPeriodEnd: new Date(NOW.getTime() + 30 * DAY),
    cancelAtPeriodEnd: false,
    creditBalance: null,
    seat: { role: "OWNER", joinedAt: NOW, endedAt: null },
    ownerName: "Sam Owner",
    partners: [],
    pendingInvite: null,
    freezes: [],
    freezeRequest: null,
    freezeDays: null,
    partnerAvailableFrom: null,
    partnerCooldownOutlastsPeriod: false,
    canInvite: false,
    ...overrides,
  };
}

const PAYMENT: MyPayment = {
  id: "payment-1",
  membershipId: "m1",
  planName: "Premium",
  method: "CASH",
  status: "SUCCEEDED",
  amountCents: 5000,
  amountRefundedCents: 0,
  currency: "USD",
  periodStart: NOW,
  periodEnd: new Date(NOW.getTime() + 30 * DAY),
  paidAt: NOW,
  membershipPeriodStart: NOW,
};

const PACK = membership("m2", { plan: PACK_PLAN, creditBalance: 8, currentPeriodEnd: new Date(NOW.getTime() + 7 * DAY) });

function rows(current: MyMembership[], payments: MyPayment[] = []) {
  const root = renderMarkup(<MembershipRows view={{ current, payments, timeZone: TZ }} now={NOW} />);
  return findAll(root, byTag("li")).map((row) => ({ text: textOf(row), links: findAll(row, byTag("a")).map((link) => [textOf(link), link.attrs.href]) }));
}

describe("MembershipRows", () => {
  it("says so when there is no current membership, and still leads to the membership page", () => {
    expect(rows([])).toEqual([
      { text: "No membership right nowSee the plans and how to join", links: [["No membership right now", "/account/membership"]] },
    ]);
  });

  it("has a row for every current membership, the gym membership first, each with its days or credits and its status", () => {
    expect(rows([PACK, membership("m1")])).toEqual([
      { text: "Premium30 days left, ends 26 Dec 2026Active", links: [["Premium", "/account/membership"]] },
      { text: "Class Pack8 of 10 credits left, ends 3 Dec 2026Active", links: [["Class Pack", "/account/membership"]] },
    ]);
  });

  it("shows only the sign of Active on a phone, with the word for screen readers", () => {
    const view = { current: [membership("m1")], payments: [], timeZone: TZ };
    const words = findAll(renderMarkup(<MembershipRows view={view} now={NOW} />), (element) =>
      classesOf(element).includes("not-print:max-md:sr-only"),
    );
    expect(words.map(textOf)).toEqual(["Active"]);
  });

  it("calls a pack without credits used up", () => {
    expect(rows([{ ...PACK, creditBalance: 0 }])[0].text).toBe("Class PackAll 10 credits usedUsed up");
  });

  it("leads to the payments, with the last one that wasn't voided", () => {
    const voided: MyPayment = { ...PAYMENT, id: "payment-2", status: "VOIDED", amountCents: 7000 };
    expect(rows([], [voided, PAYMENT])[1]).toEqual({
      text: "Payments and receiptsLast one: $50, 26 Nov 2026",
      links: [["Payments and receipts", "/account/membership#payments"]],
    });
  });

  it("has no payments row without payments", () => {
    const root = renderMarkup(<MembershipRows view={{ current: [], payments: [], timeZone: TZ }} now={NOW} />);
    expect(findAll(root, byAttr("href", "/account/membership#payments"))).toEqual([]);
  });
});
