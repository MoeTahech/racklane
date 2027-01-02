import { randomInt } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FreezeCategory, Prisma } from "@/generated/prisma/client";
import { AuthError, type SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { startOfZonedDay } from "@/lib/time";
import { resetDatabase } from "../../../../tests/support/database";
import {
  createClassPackPlan,
  createCouplesPlan,
  createDayPassPlan,
  createFreeze,
  createGymTrialPlan,
  createManualPayment,
  createMembership,
  createMembershipInvite,
  createOwnedMembership,
  createPlan,
  createSeat,
  createThreeMonthPlan,
  createUser,
  createYearlyPlan,
} from "../../../../tests/support/factories";
import { extendFromCurrentEnd } from "../../../../tests/support/memberships";
import { sessionUser, type SessionUserRow } from "../../../../tests/support/session-user";
import { refundPayment, voidPayment } from "./corrections";
import { approveFreeze, requestFreeze } from "./freezes";
import { leaveMembership, removePartner } from "./invites";
import { createManualMembership } from "./manual";
import {
  MEMBER_FILTERS,
  MEMBERSHIP_FILTERS,
  TODAY_LIST_LIMIT,
  TODAY_SEARCH_LIMIT,
  countPendingFreezes,
  getGymMoment,
  getMemberDetail,
  getMembershipDetail,
  getMyMemberships,
  getMyTrialEligibility,
  getPaymentCurrency,
  getPaymentReceipt,
  getTakenToday,
  listJoinablePlans,
  listMembers,
  listMemberships,
  listMembershipsToExtend,
  listNewWithoutMembership,
  listPayments,
  listPendingFreezes,
  searchMembers,
} from "./queries";
import { effectiveStatus } from "./rules";
import { startTrial } from "./trials";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const { createGuards } = await import("@/lib/auth/guards");
  return createGuards(async () => session.user);
});

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2). The gym is open 06:00-22:00 every day.
const NOW = new Date("2026-12-02T08:00:00.000Z");
// Periods end at closing time (22:00) on their last day.
const ONE_MONTH_LATER = new Date("2027-01-02T20:00:00.000Z");
const TWO_MONTHS_LATER = new Date("2027-02-02T20:00:00.000Z");
const THREE_MONTHS_LATER = new Date("2027-03-02T20:00:00.000Z");
// Local midnight starting Friday 4 December (the earliest freeze start from NOW).
const DEC_4 = new Date("2026-12-03T22:00:00.000Z");
const MISSING_ID = "0190f2a0-0000-7000-8000-000000000000";

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);
const localMidnight = (year: number, month: number, day: number) => startOfZonedDay({ year, month, day }, "Asia/Beirut");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
});

afterEach(() => {
  session.user = null;
  vi.useRealTimers();
});

function signInAs(user: SessionUserRow) {
  session.user = sessionUser(user);
}

async function authErrorCode(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AuthError);
  return (error as AuthError).code;
}

function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

/** An admin, a member, and a manual membership on `plan` (a new Basic plan by default). */
async function manualMembership(
  options: { plan?: { id: string }; admin?: Awaited<ReturnType<typeof createUser>>; note?: string } = {},
) {
  const admin = options.admin ?? (await createUser({ role: "ADMIN" }));
  const member = await createUser({ name: "Member" });
  const plan = options.plan ?? (await createPlan({ name: "Basic" }));
  const created = await createManualMembership({
    actorId: admin.id,
    userId: member.id,
    planId: plan.id,
    method: "CASH",
    note: options.note,
  });
  return { admin, member, plan, ...created };
}

describe("authorization", () => {
  const adminQueries = {
    listMembers: () => listMembers({}),
    searchMembers: () => searchMembers({ q: "maya" }),
    getMemberDetail: () => getMemberDetail(MISSING_ID),
    listMemberships: () => listMemberships({}),
    listPendingFreezes: () => listPendingFreezes(),
    countPendingFreezes: () => countPendingFreezes(),
    getMembershipDetail: () => getMembershipDetail(MISSING_ID),
    listPayments: () => listPayments({}),
    getPaymentCurrency: () => getPaymentCurrency(MISSING_ID),
    getGymMoment: () => getGymMoment(),
    listMembershipsToExtend: () => listMembershipsToExtend(),
    listNewWithoutMembership: () => listNewWithoutMembership(),
    getTakenToday: () => getTakenToday(),
  };
  const memberQueries = {
    getMyMemberships: () => getMyMemberships(),
    getMyTrialEligibility: () => getMyTrialEligibility(),
    listJoinablePlans: () => listJoinablePlans(),
    getPaymentReceipt: () => getPaymentReceipt(MISSING_ID),
  };

  it.each(Object.entries(adminQueries))("%s rejects members and trainers", async (_name, query) => {
    for (const role of ["MEMBER", "TRAINER"] as const) {
      signInAs(await createUser({ role }));
      expect(await authErrorCode(query())).toBe("FORBIDDEN");
    }
  });

  it.each(Object.entries(adminQueries))("%s rejects an admin without two-factor", async (_name, query) => {
    signInAs(await createUser({ role: "ADMIN", twoFactorEnabled: false }));
    expect(await authErrorCode(query())).toBe("TWO_FACTOR_REQUIRED");
  });

  it.each(Object.entries(memberQueries))("%s still answers an admin without two-factor", async (_name, query) => {
    signInAs(await createUser({ role: "ADMIN", twoFactorEnabled: false }));
    await expect(query()).resolves.toBeDefined();
  });

  it.each(Object.entries({ ...adminQueries, ...memberQueries }))("%s rejects signed-out visitors", async (_name, query) => {
    expect(await authErrorCode(query())).toBe("UNAUTHENTICATED");
  });

  it.each(Object.entries(adminQueries))("%s works for an admin", async (_name, query) => {
    signInAs(await createUser({ role: "ADMIN" }));
    await expect(query()).resolves.toBeDefined();
  });
});

describe("getMyMemberships", () => {
  it("returns only the memberships and payments of the signed-in person", async () => {
    const own = await manualMembership();
    const other = await manualMembership({ admin: own.admin });

    signInAs(own.member);
    const view = await getMyMemberships();

    expect(view.timeZone).toBe("Asia/Beirut");
    expect(view.current.map((m) => m.id)).toEqual([own.membershipId]);
    expect(view.past).toEqual([]);
    expect(view.payments.map((p) => p.id)).toEqual([own.paymentId]);
    expect(JSON.stringify(view)).not.toContain(other.membershipId);
  });

  it("shows the owner's payments without notes, references, reasons, or staff names", async () => {
    const { admin, member, paymentId } = await manualMembership({ note: "Paid at the desk" });
    await refundPayment({ actorId: admin.id, paymentId, amountCents: 1000, reason: "Goodwill" });

    signInAs(member);
    const [payment] = (await getMyMemberships()).payments;

    expect(payment).toMatchObject({ id: paymentId, planName: "Basic", status: "PARTIALLY_REFUNDED", amountRefundedCents: 1000, paidAt: NOW });
    for (const field of ["note", "reference", "voidReason", "refundReason", "recordedByName", "voidedByName", "refundedByName"]) {
      expect(payment).not.toHaveProperty(field);
    }
    expect(JSON.stringify(payment)).not.toContain("Goodwill");
    expect(JSON.stringify(payment)).not.toContain("Paid at the desk");
  });

  it("shows the owner the partner, and the partner the owner but none of the owner's payments", async () => {
    const plan = await createCouplesPlan({ name: "Couples" });
    const { member: owner, membershipId } = await manualMembership({ plan });
    const partner = await createUser({ name: "Partner" });
    await createSeat(membershipId, partner.id, { role: "PARTNER" });

    signInAs(owner);
    const [ownerView] = (await getMyMemberships()).current;
    expect(ownerView.seat.role).toBe("OWNER");
    expect(ownerView.partners).toEqual([expect.objectContaining({ name: "Partner" })]);
    expect(ownerView.canInvite).toBe(false);

    signInAs(partner);
    const partnerView = await getMyMemberships();
    expect(partnerView.current).toHaveLength(1);
    expect(partnerView.current[0]).toMatchObject({
      id: membershipId,
      ownerName: "Member",
      seat: { role: "PARTNER" },
      partners: [],
      pendingInvite: null,
      freezeRequest: null,
      canInvite: false,
    });
    expect(partnerView.payments).toEqual([]);
  });

  it("shows a partner the approved freeze but not the owner's requests, and the reason only to the owner", async () => {
    const plan = await createCouplesPlan({ intervalMonths: 3, maxFreezeDaysPerYear: 30 });
    const { admin, member: owner, membershipId } = await manualMembership({ plan });
    const partner = await createUser();
    await createSeat(membershipId, partner.id, { role: "PARTNER" });
    const requested = await requestFreeze({ userId: owner.id, membershipId, firstDay: "2026-12-04", lastDay: "2026-12-10", category: "TRAVEL" });

    signInAs(partner);
    expect((await getMyMemberships()).current[0].freezes).toEqual([]);

    await approveFreeze({ actorId: admin.id, freezeId: requested.freezeId });
    const partnerView = (await getMyMemberships()).current[0];
    expect(partnerView.freezes).toEqual([
      {
        id: requested.freezeId,
        status: "APPROVED",
        startsAt: DEC_4,
        endsAt: requested.endsAt,
        category: null,
        reason: null,
        requestedAt: null,
      },
    ]);
    expect(JSON.stringify(partnerView)).not.toContain("TRAVEL");

    signInAs(owner);
    const { createdAt } = await db.membershipFreeze.findUniqueOrThrow({ where: { id: requested.freezeId } });
    expect((await getMyMemberships()).current[0].freezes).toEqual([
      expect.objectContaining({ id: requested.freezeId, category: "TRAVEL", requestedAt: createdAt }),
    ]);
  });

  it("lists a membership under past once the person's seat on it has ended", async () => {
    const plan = await createCouplesPlan();
    const { membershipId } = await manualMembership({ plan });
    const partner = await createUser();
    await createSeat(membershipId, partner.id, { role: "PARTNER", joinedAt: at(-2 * HOUR), endedAt: at(-HOUR) });

    signInAs(partner);
    const view = await getMyMemberships();

    expect(view.current).toEqual([]);
    expect(view.past).toEqual([
      { id: membershipId, planName: plan.name, status: "LEFT", joinedAt: at(-2 * HOUR), endedAt: at(-HOUR) },
    ]);
  });

  it("shows an overdue membership as expired under past", async () => {
    const member = await createUser();
    const plan = await createPlan();
    const end = at(-DAY);
    const membership = await createOwnedMembership(member, plan, { startsAt: at(-31 * DAY), currentPeriodEnd: end });

    signInAs(member);
    const view = await getMyMemberships();

    expect(view.current).toEqual([]);
    expect(view.past).toEqual([
      {
        id: membership.id,
        planName: plan.name,
        status: "EXPIRED",
        endedAt: end,
        currentPeriodStart: at(-31 * DAY),
        currentPeriodEnd: end,
        endsAtClosing: false,
      },
    ]);
  });

  it("offers the owner an invite on a couples plan with a free seat, and shows the pending invite until it expires", async () => {
    const plan = await createCouplesPlan();
    const { member: owner, membershipId } = await manualMembership({ plan });

    signInAs(owner);
    expect((await getMyMemberships()).current[0]).toMatchObject({ canInvite: true, pendingInvite: null });

    const invite = await createMembershipInvite(membershipId, owner.id, { email: "partner@example.test" });
    expect((await getMyMemberships()).current[0].pendingInvite).toEqual({
      id: invite.id,
      email: "partner@example.test",
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
    });

    vi.setSystemTime(invite.expiresAt);
    expect((await getMyMemberships()).current[0].pendingInvite).toBeNull();
  });

  it("shows the owner when a new partner can join during the cooldown, with no invite offered", async () => {
    const plan = await createCouplesPlan();
    const { member: owner, membershipId } = await manualMembership({ plan });
    const former = await createUser();
    await createSeat(membershipId, former.id, { role: "PARTNER", joinedAt: at(-2 * HOUR), endedAt: at(-HOUR) });

    signInAs(owner);
    expect((await getMyMemberships()).current[0]).toMatchObject({
      partnerAvailableFrom: localMidnight(2026, 12, 17),
      partnerCooldownOutlastsPeriod: false,
      canInvite: false,
    });

    vi.setSystemTime(localMidnight(2026, 12, 17));
    expect((await getMyMemberships()).current[0]).toMatchObject({ partnerAvailableFrom: null, canInvite: true });
  });

  it("reports a partner cooldown that outlasts the membership's period without its date", async () => {
    const owner = await createUser();
    // The cooldown runs to 17 December; the period ends at closing on 10 December.
    const membership = await createOwnedMembership(owner, await createCouplesPlan(), {
      startsAt: at(-20 * DAY),
      currentPeriodEnd: new Date("2026-12-10T20:00:00.000Z"),
    });
    const former = await createUser();
    await createSeat(membership.id, former.id, { role: "PARTNER", joinedAt: at(-2 * HOUR), endedAt: at(-HOUR) });

    signInAs(owner);
    expect((await getMyMemberships()).current[0]).toMatchObject({
      id: membership.id,
      partnerAvailableFrom: null,
      partnerCooldownOutlastsPeriod: true,
      canInvite: false,
    });
  });

  it("reports no partner cooldown on a single plan or without partner history", async () => {
    const single = await manualMembership();
    signInAs(single.member);
    expect((await getMyMemberships()).current[0]).toMatchObject({ partnerAvailableFrom: null, canInvite: false });

    const shared = await manualMembership({ plan: await createCouplesPlan(), admin: single.admin });
    signInAs(shared.member);
    expect((await getMyMemberships()).current[0]).toMatchObject({ partnerAvailableFrom: null, canInvite: true });
  });

  it("offers a freeze request from the day after tomorrow until one is open, and shows a lapsed request as cancelled", async () => {
    const { member, membershipId } = await manualMembership({ plan: await createThreeMonthPlan() });

    signInAs(member);
    expect((await getMyMemberships()).current[0].freezeRequest).toEqual({ state: "available", earliestStart: DEC_4, daysLeft: 30, capDays: 30 });

    const requested = await requestFreeze({ userId: member.id, membershipId, firstDay: "2026-12-04", lastDay: "2026-12-10", category: "OTHER" });
    const pending = (await getMyMemberships()).current[0];
    expect(pending.freezeRequest).toBeNull();
    expect(pending.freezes).toEqual([expect.objectContaining({ id: requested.freezeId, status: "REQUESTED" })]);

    vi.setSystemTime(DEC_4);
    const lapsed = (await getMyMemberships()).current[0];
    expect(lapsed.freezes).toEqual([expect.objectContaining({ id: requested.freezeId, status: "CANCELLED" })]);
    expect(lapsed.freezeRequest).toMatchObject({ state: "available" });
  });

  it("reports the plan's freeze days left for a freeze ending on the earliest start day, over the 30 a single freeze may last", async () => {
    const member = await createUser();
    const threeMonths = await createOwnedMembership(member, await createThreeMonthPlan(), { startsAt: at(-200 * DAY), currentPeriodEnd: at(60 * DAY) });
    // 10 days inside the 12 months ending on 4 December 2026, and 5 before them.
    await createFreeze(threeMonths.id, member.id, { status: "COMPLETED", startsAt: localMidnight(2026, 6, 1), endsAt: localMidnight(2026, 6, 11) });
    await createFreeze(threeMonths.id, member.id, { status: "COMPLETED", startsAt: localMidnight(2025, 11, 30), endsAt: localMidnight(2025, 12, 5) });

    signInAs(member);
    expect((await getMyMemberships()).current[0].freezeRequest).toEqual({ state: "available", earliestStart: DEC_4, daysLeft: 20, capDays: 30 });

    const yearly = await manualMembership({ plan: await createYearlyPlan() });
    signInAs(yearly.member);
    expect((await getMyMemberships()).current[0].freezeRequest).toMatchObject({ state: "available", daysLeft: 60, capDays: 60 });
  });

  it("tells the owner when the plan has no freezes or the cap is used up", async () => {
    const monthly = await manualMembership();
    signInAs(monthly.member);
    expect((await getMyMemberships()).current[0].freezeRequest).toEqual({ state: "not_on_plan" });

    const member = await createUser();
    const membership = await createOwnedMembership(member, await createThreeMonthPlan(), { startsAt: at(-200 * DAY), currentPeriodEnd: at(60 * DAY) });
    await createFreeze(membership.id, member.id, { status: "COMPLETED", startsAt: localMidnight(2026, 9, 1), endsAt: localMidnight(2026, 10, 1) });
    signInAs(member);
    expect((await getMyMemberships()).current[0].freezeRequest).toEqual({ state: "no_days_left", capDays: 30 });

    const couples = await manualMembership({ plan: await createCouplesPlan() });
    const partner = await createUser();
    await createSeat(couples.membershipId, partner.id, { role: "PARTNER" });
    signInAs(partner);
    expect((await getMyMemberships()).current[0].freezeRequest).toBeNull();
  });

  it("reports the owner's freeze days with a pending request, and drops the pending days once it lapses", async () => {
    const { member, membershipId } = await manualMembership({ plan: await createThreeMonthPlan() });

    signInAs(member);
    expect((await getMyMemberships()).current[0].freezeDays).toEqual({ left: 30, cap: 30, pendingDays: 0 });

    await requestFreeze({ userId: member.id, membershipId, firstDay: "2026-12-04", lastDay: "2026-12-10", category: "OTHER" });
    expect((await getMyMemberships()).current[0].freezeDays).toEqual({ left: 30, cap: 30, pendingDays: 7 });

    vi.setSystemTime(DEC_4);
    expect((await getMyMemberships()).current[0].freezeDays).toEqual({ left: 30, cap: 30, pendingDays: 0 });
  });

  it("counts an approved freeze in the owner's freeze days before, during, and after it", async () => {
    const { admin, member, membershipId } = await manualMembership({ plan: await createThreeMonthPlan() });
    const requested = await requestFreeze({ userId: member.id, membershipId, firstDay: "2026-12-17", lastDay: "2026-12-23", category: "TRAVEL" });
    await approveFreeze({ actorId: admin.id, freezeId: requested.freezeId });

    signInAs(member);
    const expected = { left: 23, cap: 30, pendingDays: 0 };
    expect((await getMyMemberships()).current[0].freezeDays).toEqual(expected);

    vi.setSystemTime(localMidnight(2026, 12, 20));
    expect((await getMyMemberships()).current[0]).toMatchObject({ status: "FROZEN", freezeDays: expected });

    vi.setSystemTime(localMidnight(2026, 12, 27));
    expect((await getMyMemberships()).current[0].freezeDays).toEqual(expected);
  });

  it("gives the request form the same days left as the freeze days tile", async () => {
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createThreeMonthPlan(), { startsAt: at(-200 * DAY), currentPeriodEnd: at(60 * DAY) });
    // 10 days inside the 12 months ending on 4 December 2026, and 5 before them.
    await createFreeze(membership.id, member.id, { status: "COMPLETED", startsAt: localMidnight(2026, 6, 1), endsAt: localMidnight(2026, 6, 11) });
    await createFreeze(membership.id, member.id, { status: "COMPLETED", startsAt: localMidnight(2025, 11, 30), endsAt: localMidnight(2025, 12, 5) });

    signInAs(member);
    const before = (await getMyMemberships()).current[0];
    expect(before.freezeRequest).toMatchObject({ state: "available", daysLeft: 20 });
    expect(before.freezeDays).toEqual({ left: 20, cap: 30, pendingDays: 0 });

    // A 7-day freeze approved for 17 to 23 December; once it is over the form is back, and both count it.
    const admin = await createUser({ role: "ADMIN" });
    const requested = await requestFreeze({ userId: member.id, membershipId: membership.id, firstDay: "2026-12-17", lastDay: "2026-12-23", category: "WORK" });
    await approveFreeze({ actorId: admin.id, freezeId: requested.freezeId });
    vi.setSystemTime(localMidnight(2026, 12, 27));
    const after = (await getMyMemberships()).current[0];
    expect(after.freezeRequest).toMatchObject({ state: "available", daysLeft: 13 });
    expect(after.freezeDays).toEqual({ left: 13, cap: 30, pendingDays: 0 });
  });

  it("gives a partner no freeze days, and none on a plan without freezes", async () => {
    const couples = await manualMembership({ plan: await createCouplesPlan({ intervalMonths: 3, maxFreezeDaysPerYear: 30 }) });
    const partner = await createUser();
    await createSeat(couples.membershipId, partner.id, { role: "PARTNER" });

    signInAs(couples.member);
    expect((await getMyMemberships()).current[0].freezeDays).toEqual({ left: 30, cap: 30, pendingDays: 0 });
    signInAs(partner);
    expect((await getMyMemberships()).current[0].freezeDays).toBeNull();

    const monthly = await manualMembership({ admin: couples.admin });
    signInAs(monthly.member);
    expect((await getMyMemberships()).current[0].freezeDays).toBeNull();

    const dayPass = await manualMembership({ admin: couples.admin, plan: await createDayPassPlan() });
    signInAs(dayPass.member);
    expect((await getMyMemberships()).current[0].freezeDays).toBeNull();
  });

  it("shows the credit balance on credit plans and the closing-time end of a Day Pass", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const { member } = await manualMembership({ admin, plan: await createDayPassPlan({ name: "Day Pass" }) });
    const pack = await createClassPackPlan({ name: "Class Pack" });
    await createManualMembership({ actorId: admin.id, userId: member.id, planId: pack.id, method: "CASH" });

    signInAs(member);
    const { current } = await getMyMemberships();
    const dayPass = current.find((m) => m.plan.name === "Day Pass");
    const classPack = current.find((m) => m.plan.name === "Class Pack");

    expect(dayPass).toMatchObject({ endsAtClosing: true, creditBalance: null, freezeRequest: null });
    expect(dayPass?.currentPeriodEnd).toEqual(new Date("2026-12-02T20:00:00.000Z"));
    expect(classPack).toMatchObject({ endsAtClosing: false, creditBalance: 10 });
  });
});

describe("getMyMemberships for a former partner", () => {
  /** A Couples membership from NOW whose partner joined an hour later, seen by the partner. */
  async function sharedMembership(planOverrides: Parameters<typeof createCouplesPlan>[0] = {}) {
    const plan = await createCouplesPlan({ name: "Couples", ...planOverrides });
    const shared = await manualMembership({ plan });
    const partner = await createUser({ name: "Partner" });
    const joinedAt = at(HOUR);
    const seat = await createSeat(shared.membershipId, partner.id, { role: "PARTNER", joinedAt });
    signInAs(partner);
    return { ...shared, partner, seat, joinedAt };
  }

  async function pastList() {
    return (await getMyMemberships()).past;
  }

  function storedMembership(id: string) {
    return db.membership.findUniqueOrThrow({ where: { id }, select: { status: true, endedAt: true } });
  }

  it("keeps a removed partner's entry identical through an extension, a freeze and a cancellation", async () => {
    const { admin, member: owner, membershipId, paymentId, seat, joinedAt } = await sharedMembership({ intervalMonths: 3, maxFreezeDaysPerYear: 30 });
    const removedAt = at(8 * DAY);
    vi.setSystemTime(removedAt);
    await removePartner({ actorId: owner.id, seatId: seat.id });

    const before = await pastList();
    expect(before).toEqual([{ id: membershipId, planName: "Couples", status: "LEFT", joinedAt, endedAt: removedAt }]);

    const extension = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    expect(await pastList()).toEqual(before);

    const { freezeId } = await requestFreeze({ userId: owner.id, membershipId, firstDay: "2026-12-14", lastDay: "2026-12-20", category: "TRAVEL" });
    await approveFreeze({ actorId: admin.id, freezeId });
    expect(await pastList()).toEqual(before);
    vi.setSystemTime(localMidnight(2026, 12, 15));
    expect(await pastList()).toEqual(before);

    await voidPayment({ actorId: admin.id, paymentId: extension.paymentId, reason: "Recorded twice" });
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded twice" });
    expect(await storedMembership(membershipId)).toMatchObject({ status: "CANCELLED" });
    expect(await pastList()).toEqual(before);
  });

  it("keeps the entry of a partner who left by themselves when the period runs out and the membership is ended", async () => {
    const { admin, member: owner, membershipId, partner, joinedAt } = await sharedMembership();
    const leftAt = at(3 * DAY);
    vi.setSystemTime(leftAt);
    await leaveMembership({ userId: partner.id, membershipId });

    const before = await pastList();
    expect(before).toEqual([{ id: membershipId, planName: "Couples", status: "LEFT", joinedAt, endedAt: leftAt }]);

    vi.setSystemTime(ONE_MONTH_LATER);
    expect(await pastList()).toEqual(before);

    // Overdue cleanup marks the old membership ended when the owner buys again.
    await createManualMembership({ actorId: admin.id, userId: owner.id, planId: (await createPlan()).id, method: "CASH" });
    expect(await storedMembership(membershipId)).toEqual({ status: "EXPIRED", endedAt: ONE_MONTH_LATER });
    expect(await pastList()).toEqual(before);
  });

  it("keeps the entry when a voided extension ends the membership before the day the partner left", async () => {
    const { admin, membershipId, partner } = await sharedMembership();
    const extension = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    vi.setSystemTime(localMidnight(2027, 1, 10));
    await leaveMembership({ userId: partner.id, membershipId });
    const before = await pastList();
    expect(before).toEqual([expect.objectContaining({ status: "LEFT", endedAt: localMidnight(2027, 1, 10) })]);

    vi.setSystemTime(localMidnight(2027, 1, 15));
    await voidPayment({ actorId: admin.id, paymentId: extension.paymentId, reason: "Recorded twice" });

    expect(await storedMembership(membershipId)).toEqual({ status: "EXPIRED", endedAt: ONE_MONTH_LATER });
    expect(await pastList()).toEqual(before);
  });

  it("shows only the latest stay of a partner who left and joined again", async () => {
    const { membershipId, partner } = await sharedMembership({ intervalMonths: 3 });
    vi.setSystemTime(at(3 * DAY));
    await leaveMembership({ userId: partner.id, membershipId });

    const joinedAgainAt = at(20 * DAY);
    vi.setSystemTime(joinedAgainAt);
    await createSeat(membershipId, partner.id, { role: "PARTNER", joinedAt: joinedAgainAt });
    const back = await getMyMemberships();
    expect(back.current.map((m) => m.id)).toEqual([membershipId]);
    expect(back.past).toEqual([]);

    const leftAgainAt = at(25 * DAY);
    vi.setSystemTime(leftAgainAt);
    await leaveMembership({ userId: partner.id, membershipId });
    expect(await pastList()).toEqual([
      { id: membershipId, planName: "Couples", status: "LEFT", joinedAt: joinedAgainAt, endedAt: leftAgainAt },
    ]);
  });

  it("shows a partner whose membership was cancelled while they were on it what the owner sees", async () => {
    const { admin, member: owner, membershipId, paymentId } = await sharedMembership();
    const cancelledAt = at(5 * DAY);
    vi.setSystemTime(cancelledAt);
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded twice" });

    const expected = [
      {
        id: membershipId,
        planName: "Couples",
        status: "CANCELLED",
        endedAt: cancelledAt,
        currentPeriodStart: NOW,
        currentPeriodEnd: ONE_MONTH_LATER,
        endsAtClosing: false,
      },
    ];
    expect(await pastList()).toEqual(expected);
    signInAs(owner);
    expect(await pastList()).toEqual(expected);
  });

  it("shows the membership's end to a partner on it when the period ran out, before and after it is marked ended", async () => {
    const { admin, member: owner, membershipId } = await sharedMembership();
    vi.setSystemTime(new Date(ONE_MONTH_LATER.getTime() + DAY));
    const overdue = await pastList();
    expect(overdue).toEqual([expect.objectContaining({ id: membershipId, status: "EXPIRED", endedAt: ONE_MONTH_LATER, currentPeriodEnd: ONE_MONTH_LATER })]);

    await createManualMembership({ actorId: admin.id, userId: owner.id, planId: (await createPlan()).id, method: "CASH" });
    expect(await storedMembership(membershipId)).toMatchObject({ status: "EXPIRED" });
    expect(await pastList()).toEqual(overdue);
  });

  it("counts a seat as ended with the membership when a voided extension ends it before the partner joined", async () => {
    const { admin, member, membershipId } = await manualMembership({ plan: await createCouplesPlan() });
    const extension = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    const partner = await createUser();
    await createSeat(membershipId, partner.id, { role: "PARTNER", joinedAt: localMidnight(2027, 1, 10) });
    vi.setSystemTime(localMidnight(2027, 1, 15));
    await voidPayment({ actorId: admin.id, paymentId: extension.paymentId, reason: "Recorded twice" });

    signInAs(partner);
    const seen = await pastList();
    expect(seen).toEqual([expect.objectContaining({ id: membershipId, status: "EXPIRED", endedAt: ONE_MONTH_LATER })]);
    signInAs(member);
    expect(await pastList()).toEqual(seen);
  });
});

describe("listJoinablePlans and getMyTrialEligibility", () => {
  it("lists active non-trial plans and the person's trial eligibility", async () => {
    const member = await createUser();
    await createPlan({ name: "Basic", sortOrder: 1 });
    await createPlan({ name: "Retired", active: false });
    await createDayPassPlan({ name: "Day Pass", sortOrder: 0 });
    await createGymTrialPlan({ name: "Gym Trial" });

    signInAs(member);
    expect((await listJoinablePlans()).map((p) => p.name)).toEqual(["Day Pass", "Basic"]);
    expect(await getMyTrialEligibility()).toMatchObject({
      GYM: { eligible: true, planName: "Gym Trial" },
      CLASS: { eligible: false, reason: "TRIAL_UNAVAILABLE" },
    });
  });
});

describe("listPendingFreezes", () => {
  it("lists requested freezes that haven't started, soonest first, and hides a request whose start has passed", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createThreeMonthPlan({ name: "Basic 3 months" });
    const soon = await manualMembership({ admin, plan });
    const later = await manualMembership({ admin, plan });
    const approved = await manualMembership({ admin, plan });
    const freeze = (
      owner: { member: { id: string }; membershipId: string },
      firstDay: string,
      lastDay: string,
      category: FreezeCategory = "OTHER",
    ) => requestFreeze({ userId: owner.member.id, membershipId: owner.membershipId, firstDay, lastDay, category });

    const stale = await freeze(soon, "2026-12-04", "2026-12-05", "TRAVEL");
    const open = await freeze(later, "2026-12-17", "2026-12-20");
    const decided = await freeze(approved, "2026-12-10", "2026-12-12");
    await approveFreeze({ actorId: admin.id, freezeId: decided.freezeId });

    signInAs(admin);
    expect((await listPendingFreezes()).freezes.map((f) => f.id)).toEqual([stale.freezeId, open.freezeId]);
    expect((await listPendingFreezes()).freezes[0]).toMatchObject({
      membershipId: soon.membershipId,
      owner: { id: soon.member.id, name: "Member" },
      planName: "Basic 3 months",
      startsAt: DEC_4,
      category: "TRAVEL",
      requestedAt: NOW,
      currentPeriodEnd: THREE_MONTHS_LATER,
    });

    vi.setSystemTime(DEC_4);
    expect((await listPendingFreezes()).freezes.map((f) => f.id)).toEqual([open.freezeId]);
    // Hidden before anything settles it: the stored status is still REQUESTED.
    expect((await db.membershipFreeze.findUniqueOrThrow({ where: { id: stale.freezeId } })).status).toBe("REQUESTED");
  });

  it("hides a request on a membership whose period is over", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const member = await createUser();
    const plan = await createPlan();
    const membership = await createOwnedMembership(member, plan, { startsAt: at(-31 * DAY), currentPeriodEnd: at(-HOUR) });
    await createFreeze(membership.id, member.id, { startsAt: at(2 * DAY) });

    signInAs(admin);
    expect((await listPendingFreezes()).freezes).toEqual([]);
  });
});

describe("countPendingFreezes", () => {
  async function pendingIds() {
    return (await listPendingFreezes()).freezes.map((f) => f.id).sort();
  }

  it("counts requests that haven't started on running memberships, like the list", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createPlan();
    const running = async () => {
      const member = await createUser();
      return { member, membership: await createOwnedMembership(member, plan, { currentPeriodEnd: at(60 * DAY) }) };
    };

    const requested = await running();
    const open = await createFreeze(requested.membership.id, requested.member.id, { startsAt: at(10 * DAY) });
    const lapsing = await running();
    const lapsed = await createFreeze(lapsing.membership.id, lapsing.member.id, { startsAt: at(2 * DAY) });
    const approved = await running();
    await createFreeze(approved.membership.id, approved.member.id, { status: "APPROVED", decidedById: admin.id });
    const rejected = await running();
    await createFreeze(rejected.membership.id, rejected.member.id, { status: "REJECTED", decidedById: admin.id });
    const cancelledOwner = await createUser();
    const cancelled = await createOwnedMembership(cancelledOwner, plan, { status: "CANCELLED", currentPeriodEnd: at(60 * DAY) });
    await createFreeze(cancelled.id, cancelledOwner.id);
    const overOwner = await createUser();
    const over = await createOwnedMembership(overOwner, plan, { startsAt: at(-31 * DAY), currentPeriodEnd: at(-HOUR) });
    await createFreeze(over.id, overOwner.id);

    signInAs(admin);
    expect(await countPendingFreezes()).toBe(2);
    expect(await pendingIds()).toEqual([open.id, lapsed.id].sort());

    vi.setSystemTime(at(2 * DAY));
    expect(await countPendingFreezes()).toBe(1);
    expect(await pendingIds()).toEqual([open.id]);
  });

  it("drops a request once an admin decides it", async () => {
    const { admin, member, membershipId } = await manualMembership({ plan: await createThreeMonthPlan() });
    const { freezeId } = await requestFreeze({ userId: member.id, membershipId, firstDay: "2026-12-10", lastDay: "2026-12-12", category: "OTHER" });

    signInAs(admin);
    expect(await countPendingFreezes()).toBe(1);
    await approveFreeze({ actorId: admin.id, freezeId });
    expect(await countPendingFreezes()).toBe(0);
  });

  it("is not capped by the list's limit", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const owner = await createUser();
    const plan = await createPlan();
    await Promise.all(
      Array.from({ length: 101 }, async () => {
        const membership = await createMembership(owner.id, plan.id, { currentPeriodEnd: at(60 * DAY) });
        await createFreeze(membership.id, owner.id);
      }),
    );

    signInAs(admin);
    const queue = await listPendingFreezes();
    expect(queue.freezes).toHaveLength(100);
    expect(queue.total).toBe(101);
    expect(await countPendingFreezes()).toBe(101);
    const short = await listPendingFreezes({ limit: TODAY_LIST_LIMIT });
    expect(short.freezes.map((f) => f.id)).toEqual(queue.freezes.slice(0, TODAY_LIST_LIMIT).map((f) => f.id));
    expect(short.total).toBe(101);
    expect((await listPendingFreezes({ limit: 1000 })).freezes).toHaveLength(100);
  });

  it("checks the role before it counts anything", async () => {
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createPlan());
    await createFreeze(membership.id, member.id);
    const count = vi.spyOn(db.membershipFreeze, "count");

    signInAs(member);
    expect(await authErrorCode(countPendingFreezes())).toBe("FORBIDDEN");
    expect(count).not.toHaveBeenCalled();
    count.mockRestore();
  });
});

describe("listMembershipsToExtend", () => {
  async function owned(name: string, plan: Awaited<ReturnType<typeof createPlan>>, overrides: Parameters<typeof createOwnedMembership>[2]) {
    const owner = await createUser({ name });
    return { owner, membership: await createOwnedMembership(owner, plan, { startsAt: at(-20 * DAY), ...overrides }) };
  }

  it("lists front-desk memberships of recurring gym plans with 7 days left or fewer, soonest first", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createPlan({ name: "Basic", priceCents: 3000 });
    // 9 December is 7 days away; a period without a closing time ends at the midnight after it.
    const later = await owned("Later", plan, { currentPeriodEnd: localMidnight(2026, 12, 10) });
    const sooner = await owned("Sooner", plan, { currentPeriodEnd: at(HOUR) });
    await owned("Next week", plan, { currentPeriodEnd: new Date(localMidnight(2026, 12, 10).getTime() + 1) });
    await owned("Over", plan, { currentPeriodEnd: at(-HOUR) });
    await owned("Cancelled", plan, { currentPeriodEnd: at(DAY), status: "CANCELLED" });
    await owned("Online", plan, { currentPeriodEnd: at(DAY), source: "STRIPE", status: "PAST_DUE" });
    await owned("Pass", await createDayPassPlan(), { currentPeriodEnd: at(DAY) });
    await owned("Trial", await createGymTrialPlan(), { currentPeriodEnd: at(DAY), source: "TRIAL" });
    await owned("Pack", await createClassPackPlan(), { currentPeriodEnd: at(DAY) });

    signInAs(admin);
    const list = await listMembershipsToExtend();
    expect(list.memberships.map((m) => m.owner.name)).toEqual(["Sooner", "Later"]);
    expect(list).toMatchObject({ total: 2, timeZone: "Asia/Beirut", now: NOW });
    expect(list.memberships[1]).toMatchObject({
      id: later.membership.id,
      planName: "Basic",
      owner: { id: later.owner.id, name: "Later" },
      currentPeriodEnd: localMidnight(2026, 12, 10),
    });
    // The same extension as the membership's own page offers.
    expect(list.memberships[0].extension).toEqual((await getMembershipDetail(sooner.membership.id))!.membership.extension);
    expect(Object.keys(list.memberships[0].owner).sort()).toEqual(["getsEmail", "id", "name"]);
  });

  it("has one paid online once it won't renew, without an extension", async () => {
    const { membership } = await owned("Leaving", await createPlan(), { currentPeriodEnd: at(DAY), source: "STRIPE" });
    await db.membership.update({ where: { id: membership.id }, data: { stripeSubscriptionId: "sub_leaving", cancelAtPeriodEnd: true } });

    signInAs(await createUser({ role: "ADMIN" }));
    expect(await listMembershipsToExtend()).toMatchObject({ total: 1, memberships: [{ id: membership.id, extension: null }] });
  });

  it("shows the first few and counts them all, once per couple", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createCouplesPlan();
    const ends = Array.from({ length: TODAY_LIST_LIMIT + 2 }, (_, i) => at((i + 1) * HOUR));
    for (const currentPeriodEnd of ends) {
      const { membership } = await owned("Owner", plan, { currentPeriodEnd });
      await createSeat(membership.id, (await createUser()).id, { role: "PARTNER" });
    }

    signInAs(admin);
    const list = await listMembershipsToExtend();
    expect(list.memberships.map((m) => m.currentPeriodEnd)).toEqual(ends.slice(0, TODAY_LIST_LIMIT));
    expect(list.total).toBe(TODAY_LIST_LIMIT + 2);
  });
});

describe("listNewWithoutMembership", () => {
  it("lists members of the last 14 local days, today included, newest first", async () => {
    const admin = await createUser({ role: "ADMIN" });
    // From 2 December in Beirut the first day is 19 November, which starts at 22:00 UTC the day before.
    await createUser({ name: "First minute", createdAt: localMidnight(2026, 11, 19) });
    await createUser({ name: "Minute before", createdAt: new Date(localMidnight(2026, 11, 19).getTime() - 1) });
    await createUser({ name: "Today", createdAt: NOW });

    signInAs(admin);
    const list = await listNewWithoutMembership();
    expect(list.members.map((m) => m.name)).toEqual(["Today", "First minute"]);
    expect(list).toMatchObject({ total: 2, timeZone: "Asia/Beirut", now: NOW });
    expect(Object.keys(list.members[0]).sort()).toEqual(["createdAt", "id", "name"]);
  });

  it("leaves out staff, removed accounts, and anyone who ever had a membership, a partner's seat or a trial", async () => {
    const admin = await createUser({ role: "ADMIN", createdAt: NOW });
    const person = (name: string, overrides: Parameters<typeof createUser>[0] = {}) => createUser({ name, createdAt: NOW, ...overrides });
    await person("Trainer", { role: "TRAINER" });
    await person("Removed", { anonymizedAt: NOW });
    await createOwnedMembership(await person("Runs"), await createPlan());
    await createOwnedMembership(await person("Ended"), await createPlan(), { status: "EXPIRED" });
    await createOwnedMembership(await person("Tried"), await createGymTrialPlan(), { source: "TRIAL", status: "EXPIRED" });
    const shared = await createOwnedMembership(await person("Owner"), await createCouplesPlan());
    await createSeat(shared.id, (await person("Partner who left")).id, { role: "PARTNER", endedAt: NOW });
    await person("New");

    signInAs(admin);
    const list = await listNewWithoutMembership();
    expect(list.members.map((m) => m.name)).toEqual(["New"]);
    expect(list.total).toBe(1);
  });

  it("shows the first few and counts them all", async () => {
    const admin = await createUser({ role: "ADMIN" });
    for (let i = 0; i < TODAY_LIST_LIMIT + 1; i++) await createUser({ name: `New ${i}`, createdAt: at(-i * HOUR) });

    signInAs(admin);
    const list = await listNewWithoutMembership();
    expect(list.members.map((m) => m.name)).toEqual(Array.from({ length: TODAY_LIST_LIMIT }, (_, i) => `New ${i}`));
    expect(list.total).toBe(TODAY_LIST_LIMIT + 1);
  });
});

/** The totals when no payment counts. */
const NOTHING_KEPT = { currency: "usd", grossCents: 0, refundedCents: 0, netCents: 0, count: 0, methods: [] };

describe("getTakenToday", () => {
  it("counts the local day only, with the same totals as the payments page for today", async () => {
    const admin = await createUser({ role: "ADMIN" });
    // 23:30 on 1 December, 00:30 on 2 December and 00:00 on 3 December in Beirut.
    vi.setSystemTime(new Date("2026-12-01T21:30:00.000Z"));
    await manualMembership({ admin });
    vi.setSystemTime(new Date("2026-12-01T22:30:00.000Z"));
    const early = await manualMembership({ admin });
    vi.setSystemTime(localMidnight(2026, 12, 3));
    await manualMembership({ admin });
    vi.setSystemTime(NOW);
    const { paymentId: refunded } = await extendFromCurrentEnd({ actorId: admin.id, membershipId: early.membershipId, method: "WHISH" });
    await refundPayment({ actorId: admin.id, paymentId: refunded, amountCents: 500, reason: "Goodwill" });
    const voided = await manualMembership({ admin });
    await voidPayment({ actorId: admin.id, paymentId: voided.paymentId, reason: "Recorded by mistake" });

    signInAs(admin);
    const taken = await getTakenToday();
    expect(taken).toEqual({
      count: 2,
      totals: [
        {
          currency: "usd",
          grossCents: 6000,
          refundedCents: 500,
          netCents: 5500,
          count: 2,
          methods: [
            { method: "CASH", netCents: 3000, count: 1, share: 55 },
            { method: "WHISH", netCents: 2500, count: 1, share: 45 },
          ],
        },
      ],
    });
    expect(taken.totals).toEqual((await listPayments({ range: "today" })).totals);
  });

  it("has nothing on a day without payments, and counts those of every currency together", async () => {
    const admin = await createUser({ role: "ADMIN" });
    signInAs(admin);
    expect(await getTakenToday()).toEqual({ totals: [NOTHING_KEPT], count: 0 });

    await manualMembership({ admin });
    await manualMembership({ admin });
    await manualMembership({ admin, plan: await createPlan({ priceCents: 2500, currency: "eur" }) });
    const taken = await getTakenToday();
    expect(taken.totals.map(({ currency, count }) => [currency, count])).toEqual([["eur", 1], ["usd", 2]]);
    expect(taken.count).toBe(3);
  });
});

describe("listMemberships", () => {
  /** The rows of a page in their order, whatever group they are in. */
  const rowsOf = ({ groups }: Awaited<ReturnType<typeof listMemberships>>) => groups.flatMap(({ memberships }) => memberships);

  /** One membership in each state the display status distinguishes, each with its own owner. */
  async function membershipsInEveryState() {
    const basic = await createPlan({ name: "Basic" });
    const make = async (overrides: Parameters<typeof createMembership>[2]) => {
      const owner = await createUser();
      return createMembership(owner.id, basic.id, overrides);
    };
    const pastStart = at(-31 * DAY);

    const active = await make({});
    const overdue = await make({ startsAt: pastStart, currentPeriodEnd: at(-HOUR) });
    const expired = await make({ status: "EXPIRED", startsAt: pastStart, currentPeriodEnd: at(-DAY) });
    const cancelled = await make({ status: "CANCELLED" });
    const frozen = await make({});
    await createFreeze(frozen.id, frozen.ownerId, { status: "APPROVED", startsAt: at(-DAY), endsAt: at(3 * DAY) });
    const futureFreeze = await make({});
    await createFreeze(futureFreeze.id, futureFreeze.ownerId, { status: "APPROVED", startsAt: at(2 * DAY) });
    const renewing = await make({ source: "STRIPE", startsAt: pastStart, currentPeriodEnd: at(-HOUR) });
    const cancelling = await make({ source: "STRIPE", startsAt: pastStart, currentPeriodEnd: at(-HOUR) });
    await db.membership.update({ where: { id: cancelling.id }, data: { stripeSubscriptionId: "sub_cancelling", cancelAtPeriodEnd: true } });
    const pastDue = await make({ source: "STRIPE", status: "PAST_DUE" });

    return { basic, active, overdue, expired, cancelled, frozen, futureFreeze, renewing, cancelling, pastDue };
  }

  it("filters by the display status the rules work out", async () => {
    const m = await membershipsInEveryState();
    signInAs(await createUser({ role: "ADMIN" }));

    const ids = async (status: string) => rowsOf(await listMemberships({ status })).map((row) => row.id).sort();
    const rows = await db.membership.findMany({
      include: { plan: true, freezes: { select: { status: true, startsAt: true, endsAt: true } } },
    });
    const withStatus = (...statuses: string[]) =>
      rows.filter((row) => statuses.includes(effectiveStatus(row, row.freezes, NOW))).map((row) => row.id).sort();
    expect(await ids("running")).toEqual(withStatus("ACTIVE", "FROZEN", "PAST_DUE"));
    expect(await ids("frozen")).toEqual(withStatus("FROZEN"));
    expect(await ids("past_due")).toEqual(withStatus("PAST_DUE"));
    expect(await ids("ended")).toEqual(withStatus("CANCELLED", "EXPIRED"));

    expect(await ids("running")).toEqual([m.active.id, m.frozen.id, m.futureFreeze.id, m.renewing.id, m.pastDue.id].sort());
    expect(await ids("frozen")).toEqual([m.frozen.id]);
    expect(await ids("past_due")).toEqual([m.pastDue.id]);
    expect(await ids("ended")).toEqual([m.overdue.id, m.expired.id, m.cancelled.id, m.cancelling.id].sort());
  });

  it("counts for each filter exactly what its list shows, for the chosen plan and source too", async () => {
    const m = await membershipsInEveryState();
    const other = await createPlan({ name: "Premium" });
    await createMembership((await createUser()).id, other.id, { currentPeriodEnd: at(2 * DAY) });
    signInAs(await createUser({ role: "ADMIN" }));

    for (const scope of [{}, { planId: m.basic.id }, { source: "STRIPE" }, { planId: other.id, source: "TRIAL" }]) {
      const { counts } = await listMemberships(scope);
      for (const status of MEMBERSHIP_FILTERS) {
        const list = await listMemberships({ ...scope, status });
        expect(rowsOf(list), `${status} ${JSON.stringify(scope)}`).toHaveLength(counts[status]);
        expect(list.groups.reduce((sum, { total }) => sum + total, 0)).toBe(counts[status]);
        expect(list.counts).toEqual(counts);
      }
    }
    expect((await listMemberships({})).counts).toEqual({ running: 6, past_due: 1, frozen: 1, ended: 4 });
  });

  it("starts with the running ones, returns display statuses, and ignores unknown filter values", async () => {
    const m = await membershipsInEveryState();
    signInAs(await createUser({ role: "ADMIN" }));

    const result = await listMemberships({ status: "BOGUS", source: "nope", planId: "not-a-uuid", page: "x" });
    expect(result.filters).toEqual({ query: "", status: "running", planId: null, source: null });
    expect(rowsOf(result)).toHaveLength(5);
    expect(rowsOf(result).find((row) => row.id === m.frozen.id)).toMatchObject({ status: "FROZEN", frozenUntil: at(3 * DAY), accessUntil: null });
    expect(rowsOf(result).find((row) => row.id === m.pastDue.id)).toMatchObject({ status: "PAST_DUE", accessUntil: at(3 * DAY), frozenUntil: null });
    // The address of a filter that is a group now.
    expect((await listMemberships({ status: "ending" })).filters.status).toBe("running");

    const ended = await listMemberships({ status: "ended" });
    expect(rowsOf(ended).find((row) => row.id === m.overdue.id)).toMatchObject({ status: "EXPIRED", endedAt: at(-HOUR) });
  });

  /** The page's groups as "name total: rows", to compare a whole page at once. */
  const shape = ({ groups }: Awaited<ReturnType<typeof listMemberships>>) =>
    groups.map(({ id, total, memberships }) => [id, total, memberships.length]);

  it("groups the running ones by their last local day, each in exactly one group, with the first one equal to Today's list", async () => {
    const basic = await createPlan({ name: "Basic" });
    const make = async (plan: { id: string }, overrides: Parameters<typeof createMembership>[2]) =>
      (await createMembership((await createUser()).id, plan.id, { startsAt: at(-20 * DAY), ...overrides })).id;
    const renewsLate = async (id: string, cancelAtPeriodEnd: boolean) => {
      await db.membership.update({ where: { id }, data: { stripeSubscriptionId: `sub_${id}`, cancelAtPeriodEnd } });
      return id;
    };
    const justAfter = (instant: Date) => new Date(instant.getTime() + 1);
    // From 2 December: 9 December has 7 days left, 1 January 30.
    const weekEnds = localMidnight(2026, 12, 10);
    const monthEnds = localMidnight(2027, 1, 2);

    const today = await make(basic, { currentPeriodEnd: at(HOUR) });
    const frozen = await make(basic, { currentPeriodEnd: at(3 * DAY) });
    await createFreeze(frozen, (await createUser()).id, { status: "APPROVED", startsAt: at(-DAY), endsAt: at(2 * DAY) });
    const leavesOnline = await renewsLate(await make(basic, { source: "STRIPE", currentPeriodEnd: at(4 * DAY) }), true);
    const lastOfWeek = await make(basic, { currentPeriodEnd: weekEnds });
    const firstOfMonth = await make(basic, { currentPeriodEnd: justAfter(weekEnds) });
    const leavesOnlineLater = await renewsLate(await make(basic, { source: "STRIPE", currentPeriodEnd: at(12 * DAY) }), true);
    const lastOfMonth = await make(basic, { currentPeriodEnd: monthEnds });
    // What renews itself goes by its date too, but doesn't end within 7 days, however close that is, or already past.
    const renewalLate = await make(basic, { source: "STRIPE", currentPeriodEnd: at(-HOUR) });
    const renewsTomorrow = await make(basic, { source: "STRIPE", currentPeriodEnd: at(DAY) });
    const pastDue = await make(basic, { source: "STRIPE", status: "PAST_DUE", currentPeriodEnd: at(20 * DAY) });
    const later = await make(basic, { currentPeriodEnd: justAfter(monthEnds) });
    const dayPass = await make(await createDayPassPlan(), { currentPeriodEnd: at(HOUR) });
    const trial = await make(await createGymTrialPlan(), { source: "TRIAL", currentPeriodEnd: at(2 * HOUR) });
    const pack = await make(await createClassPackPlan(), { currentPeriodEnd: at(60 * DAY) });
    await make(basic, { currentPeriodEnd: at(-HOUR) });
    await make(basic, { status: "CANCELLED" });

    signInAs(await createUser({ role: "ADMIN" }));
    const list = await listMemberships({});
    expect(list.groups.map(({ id, total, memberships }) => [id, total, memberships.map((row) => row.id)])).toEqual([
      ["soon", 4, [today, frozen, leavesOnline, lastOfWeek]],
      ["month", 4, [firstOfMonth, leavesOnlineLater, pastDue, lastOfMonth]],
      ["later", 3, [renewalLate, renewsTomorrow, later]],
      ["passes", 3, [dayPass, trial, pack]],
    ]);
    expect(list.counts.running).toBe(14);

    const toExtend = await listMembershipsToExtend();
    expect(toExtend.total).toBe(4);
    expect(toExtend.memberships.map((row) => row.id)).toEqual(list.groups[0].memberships.map((row) => row.id));

    // Yellow is the same rule: every gym membership in the first group and none outside it.
    for (const { id, memberships } of list.groups.filter(({ id }) => id !== "passes")) {
      expect(memberships.every((row) => row.endsSoon === (id === "soon")), id).toBe(true);
    }
    // The members list and a membership's own page say the same.
    const soonNames = async (id: string) => (await getMembershipDetail(id))!.membership.endsSoon;
    expect([await soonNames(lastOfWeek), await soonNames(firstOfMonth)]).toEqual([true, false]);

    // An extension is offered in the first group only, and only for what is paid at the front desk.
    expect(rowsOf(list).filter((row) => row.extension !== null).map((row) => row.id)).toEqual([today, frozen, lastOfWeek]);
    expect(list.groups[0].memberships[0].extension).toEqual((await getMembershipDetail(today))!.membership.extension);
  });

  it("shows every running membership once across pages of 25, and goes on with a group on the next page", async () => {
    const basic = await createPlan({ name: "Basic" });
    const premium = await createPlan({ name: "Premium" });
    const pass = await createDayPassPlan();
    const make = async (plan: { id: string }, count: number, end: (index: number) => Date) => {
      for (let i = 0; i < count; i++) await createMembership((await createUser()).id, plan.id, { startsAt: at(-20 * DAY), currentPeriodEnd: end(i) });
    };
    await make(basic, 7, () => at(3 * DAY));
    await make(basic, 30, (i) => at((8 + (i % 20)) * DAY));
    await make(premium, 13, (i) => at((40 + i) * DAY));
    await make(pass, 6, () => at(HOUR));

    signInAs(await createUser({ role: "ADMIN" }));
    const pages = await Promise.all(["1", "2", "3", "4"].map((page) => listMemberships({ page })));
    expect(pages.map(shape)).toEqual([
      [["soon", 7, 7], ["month", 30, 18]],
      [["month", 30, 12], ["later", 13, 13]],
      [["passes", 6, 6]],
      [],
    ]);
    expect(pages[0]).toMatchObject({ pageCount: 3, counts: { running: 56 } });

    const shown = pages.flatMap(rowsOf).map((row) => row.id);
    const running = await db.membership.findMany({ select: { id: true } });
    expect(shown).toHaveLength(56);
    expect([...shown].sort()).toEqual(running.map((row) => row.id).sort());
    expect((await listMembershipsToExtend()).total).toBe(pages[0].groups[0].total);

    // A plan narrows the groups, their numbers and the pages.
    const onlyBasic = await Promise.all(["1", "2"].map((page) => listMemberships({ page, planId: basic.id })));
    expect(onlyBasic.map(shape)).toEqual([[["soon", 7, 7], ["month", 30, 18]], [["month", 30, 12]]]);
    expect(shape(await listMemberships({ planId: premium.id }))).toEqual([["later", 13, 13]]);
  });

  it("follows the search and the source in the groups' numbers", async () => {
    const basic = await createPlan({ name: "Basic" });
    const make = async (name: string, overrides: Parameters<typeof createMembership>[2]) =>
      createMembership((await createUser({ name })).id, basic.id, { startsAt: at(-20 * DAY), ...overrides });
    await make("Maya Saab", { currentPeriodEnd: at(DAY) });
    await make("Karim Nassar", { currentPeriodEnd: at(DAY) });
    await make("Maya Khoury", { currentPeriodEnd: at(50 * DAY) });
    await make("Omar Aziz", { source: "STRIPE", currentPeriodEnd: at(50 * DAY) });

    signInAs(await createUser({ role: "ADMIN" }));
    expect(shape(await listMemberships({}))).toEqual([["soon", 2, 2], ["later", 2, 2]]);
    expect(shape(await listMemberships({ q: "maya" }))).toEqual([["soon", 1, 1], ["later", 1, 1]]);
    expect(shape(await listMemberships({ source: "STRIPE" }))).toEqual([["later", 1, 1]]);
    expect(shape(await listMemberships({ q: "nobody" }))).toEqual([]);
  });

  it("makes every other filter one group, with the whole number", async () => {
    const basic = await createPlan({ name: "Basic" });
    for (let i = 0; i < 27; i++) {
      await createMembership((await createUser()).id, basic.id, { status: "CANCELLED", startsAt: at(-60 * DAY), endedAt: at(-i * DAY) });
    }
    const frozen = await createMembership((await createUser()).id, basic.id, { currentPeriodEnd: at(2 * DAY) });
    await createFreeze(frozen.id, frozen.ownerId, { status: "APPROVED", startsAt: at(-DAY), endsAt: at(DAY) });

    signInAs(await createUser({ role: "ADMIN" }));
    expect(shape(await listMemberships({ status: "ended" }))).toEqual([["ended", 27, 25]]);
    expect(shape(await listMemberships({ status: "ended", page: "2" }))).toEqual([["ended", 27, 2]]);
    const frozenList = await listMemberships({ status: "frozen" });
    expect(shape(frozenList)).toEqual([["frozen", 1, 1]]);
    expect(rowsOf(frozenList)[0].extension).toBeNull();
  });

  it("knows a class pack without credits, with one query for all of them", async () => {
    const plan = await createClassPackPlan();
    const pack = async (deltas: number[]) => {
      const { id, ownerId } = await createMembership((await createUser()).id, plan.id);
      await db.creditLedger.createMany({
        data: deltas.map((delta) => ({ membershipId: id, userId: ownerId, delta, reason: delta > 0 ? ("GRANT" as const) : ("EXPIRY" as const) })),
      });
      return id;
    };
    const used = await pack([1, -1]);
    const left = await pack([2, -1]);
    const never = await pack([]);
    const basic = await createMembership((await createUser()).id, (await createPlan()).id);

    signInAs(await createUser({ role: "ADMIN" }));
    const groupBy = vi.spyOn(db.creditLedger, "groupBy");
    const rows = rowsOf(await listMemberships({}));
    expect(groupBy).toHaveBeenCalledTimes(1);
    groupBy.mockRestore();
    expect(Object.fromEntries(rows.map((row) => [row.id, row.usedUp]))).toEqual({ [used]: true, [left]: false, [never]: true, [basic.id]: false });
  });

  it("sorts the running ones by soonest end and the ended ones by latest end, marked ended or not, across pages", async () => {
    const plan = await createPlan();
    const make = async (overrides: Parameters<typeof createMembership>[2], endedAt?: Date) => {
      const row = await createMembership((await createUser()).id, plan.id, { startsAt: at(-60 * DAY), ...overrides });
      if (endedAt) await db.membership.update({ where: { id: row.id }, data: { endedAt } });
      return row.id;
    };
    const later = await make({ currentPeriodEnd: at(20 * DAY) });
    const sooner = await make({ currentPeriodEnd: at(10 * DAY) });
    // Cancelled three days ago with a period that would still run, so its period end says nothing.
    const cancelled = await make({ status: "CANCELLED", currentPeriodEnd: at(15 * DAY) }, at(-3 * DAY));
    const overdueLong = await make({ currentPeriodEnd: at(-30 * DAY) });
    const overdueShort = await make({ currentPeriodEnd: at(-2 * DAY) });
    const expired = await make({ status: "EXPIRED", currentPeriodEnd: at(-10 * DAY) }, at(-10 * DAY));
    const older: string[] = [];
    for (let i = 0; i < 24; i++) older.push(await make({ status: "EXPIRED", currentPeriodEnd: at((-40 - i) * DAY - HOUR), startsAt: at(-100 * DAY) }, at((-40 - i) * DAY)));

    signInAs(await createUser({ role: "ADMIN" }));
    const ids = async (params: Record<string, string>) => rowsOf(await listMemberships(params)).map((row) => row.id);
    expect(await ids({})).toEqual([sooner, later]);
    const all = [overdueShort, cancelled, expired, overdueLong, ...older];
    expect(await ids({ status: "ended" })).toEqual(all.slice(0, 25));
    expect(await ids({ status: "ended", page: "2" })).toEqual(all.slice(25));
    expect(await ids({ status: "ended", page: "3" })).toEqual([]);
    expect(await listMemberships({ status: "ended" })).toMatchObject({ pageCount: 2, counts: { ended: 28 } });
  });

  it("starts with the running, non-renewing memberships with 7 days left or fewer, soonest first", async () => {
    const plan = await createPlan();
    const make = async (overrides: Parameters<typeof createMembership>[2]) => {
      const owner = await createUser();
      return createMembership(owner.id, plan.id, { startsAt: at(-20 * DAY), ...overrides });
    };
    const sixDays = await make({ currentPeriodEnd: at(6 * DAY) });
    const sevenDays = await make({ currentPeriodEnd: at(7 * DAY) });
    await make({ currentPeriodEnd: at(8 * DAY) });
    const oneDay = await make({ currentPeriodEnd: at(DAY) });
    await make({ currentPeriodEnd: at(-HOUR) });
    await make({ source: "STRIPE", currentPeriodEnd: at(2 * DAY) });

    signInAs(await createUser({ role: "ADMIN" }));
    const result = await listMemberships({});
    expect(result.groups[0].memberships.map((row) => row.id)).toEqual([oneDay.id, sixDays.id, sevenDays.id]);
    expect(result.groups[0]).toMatchObject({ id: "soon", total: 3 });
    expect(result.counts).toMatchObject({ running: 5 });

    // The rows say so by the same rule, in every list.
    expect(rowsOf(result).filter((row) => row.endsSoon).map((row) => row.id)).toEqual([oneDay.id, sixDays.id, sevenDays.id]);
  });

  it("filters by plan and source, and pages", async () => {
    const basic = await createPlan({ name: "Basic" });
    const premium = await createPlan({ name: "Premium" });
    for (let i = 0; i < 26; i++) await createMembership((await createUser()).id, basic.id);
    const premiumRow = await createMembership((await createUser()).id, premium.id);
    const trial = await createMembership((await createUser()).id, basic.id, { source: "TRIAL" });

    signInAs(await createUser({ role: "ADMIN" }));
    expect(rowsOf(await listMemberships({ planId: premium.id })).map((row) => row.id)).toEqual([premiumRow.id]);
    expect(rowsOf(await listMemberships({ source: "TRIAL" })).map((row) => row.id)).toEqual([trial.id]);

    const first = await listMemberships({ planId: basic.id });
    const second = await listMemberships({ planId: basic.id, page: "2" });
    expect(first).toMatchObject({ counts: { running: 27 }, pageCount: 2, page: 1 });
    expect(rowsOf(first)).toHaveLength(25);
    expect(rowsOf(second)).toHaveLength(2);
    expect(first.plans.map((p) => p.name).sort()).toEqual(["Basic", "Premium"]);
  });

  it("finds memberships by the owner or a partner who is on it now, by name or email, and counts follow", async () => {
    const couples = await createCouplesPlan();
    const basic = await createPlan({ name: "Basic" });
    const person = (name: string, email: string) => createUser({ name, email });
    const shared = await createMembership((await person("Karim Nassar", "karim@example.test")).id, couples.id);
    await createSeat(shared.id, shared.ownerId);
    const left = await person("Lea Haddad", "lea@example.test");
    await createSeat(shared.id, left.id, { role: "PARTNER", joinedAt: at(-DAY), endedAt: at(-HOUR) });
    await createSeat(shared.id, (await person("Maya Saab", "msaab@example.test")).id, { role: "PARTNER" });
    const own = await createMembership((await person("Maya Khoury", "khoury@example.test")).id, basic.id, { currentPeriodEnd: at(2 * DAY) });
    const over = await createMembership((await person("Omar Aziz", "maya.fan@example.test")).id, basic.id, { status: "CANCELLED" });

    signInAs(await createUser({ role: "ADMIN" }));
    const find = async (params: Record<string, unknown>) => rowsOf(await listMemberships(params)).map((row) => row.id);
    expect(await find({ q: " MAYA " })).toEqual([own.id, shared.id]);
    expect(await find({ q: "maya", status: "ended" })).toEqual([over.id]);
    expect(await find({ q: "maya", planId: couples.id })).toEqual([shared.id]);
    expect(await find({ q: "maya", planId: couples.id, status: "ended" })).toEqual([]);
    expect(await find({ q: "msaab@" })).toEqual([shared.id]);
    expect(await find({ q: "karim@" })).toEqual([shared.id]);
    // No longer a partner on it.
    expect(await find({ q: "lea" })).toEqual([]);

    const searched = await listMemberships({ q: "maya" });
    expect(searched).toMatchObject({ counts: { running: 2, frozen: 0, past_due: 0, ended: 1 }, filters: { query: "maya" }, pageCount: 1 });
    expect(rowsOf(searched).map((row) => row.partnerNames)).toEqual([[], ["Maya Saab"]]);
    expect(await listMemberships({ q: "nobody" })).toMatchObject({ groups: [], counts: { running: 0, ended: 0 }, pageCount: 1 });
  });

  it("keeps a removed person's membership in the list and the counts, and only a search leaves it out", async () => {
    const plan = await createPlan();
    const removed = await createUser({ name: "Removed member", anonymizedAt: NOW });
    const membership = await createMembership(removed.id, plan.id);
    signInAs(await createUser({ role: "ADMIN" }));

    for (const q of [undefined, "", "   ", ["removed"], "x".repeat(101)]) {
      const list = await listMemberships({ q });
      expect(rowsOf(list).map((row) => row.id), String(q)).toEqual([membership.id]);
      expect(list).toMatchObject({ counts: { running: 1 }, filters: { query: "" } });
    }
    expect(await listMemberships({ q: "removed" })).toMatchObject({ groups: [], counts: { running: 0 } });
  });
});

describe("getMembershipDetail", () => {
  it("offers void and full refund only on the latest valid payment", async () => {
    const { admin, membershipId, paymentId: first } = await manualMembership();
    const { paymentId: second } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });

    signInAs(admin);
    const corrections = async () =>
      Object.fromEntries((await getMembershipDetail(membershipId))!.payments.map((p) => [p.id, p.corrections]));

    expect(await corrections()).toEqual({
      [second]: { canVoid: true, canRefund: true, canRefundFull: true },
      [first]: { canVoid: false, canRefund: true, canRefundFull: false },
    });

    await voidPayment({ actorId: admin.id, paymentId: second, reason: "Recorded twice" });
    expect(await corrections()).toEqual({
      [second]: { canVoid: false, canRefund: false, canRefundFull: false },
      [first]: { canVoid: true, canRefund: true, canRefundFull: true },
    });

    await refundPayment({ actorId: admin.id, paymentId: first, amountCents: 1000, reason: "Goodwill" });
    expect((await corrections())[first]).toEqual({ canVoid: false, canRefund: false, canRefundFull: false });
  });

  it("shows payments with notes and correction details, the period, and the extension preview", async () => {
    const { admin, member, membershipId, paymentId } = await manualMembership({ note: "Paid at the desk" });
    signInAs(admin);

    const detail = await getMembershipDetail(membershipId);
    expect(detail?.membership).toMatchObject({
      id: membershipId,
      status: "ACTIVE",
      storedStatus: "ACTIVE",
      usable: true,
      owner: { id: member.id, name: "Member", getsEmail: true },
      maxFreezeDaysPerYear: 0,
      currentPeriodEnd: ONE_MONTH_LATER,
      extension: { priceCents: 3000, currency: "usd", currentEnd: ONE_MONTH_LATER, newEnd: TWO_MONTHS_LATER },
    });
    expect(detail?.seats).toEqual([expect.objectContaining({ role: "OWNER", user: expect.objectContaining({ id: member.id }), endedAt: null })]);
    expect(detail?.payments[0]).toMatchObject({ id: paymentId, note: "Paid at the desk", recordedByName: "Test User", voidedAt: null });
    expect(detail?.credits).toBeNull();
  });

  it("shows display statuses of invites and freezes, and the audit trail of the membership and its rows", async () => {
    const plan = await createCouplesPlan({ intervalMonths: 3, maxFreezeDaysPerYear: 30 });
    const { admin, member, membershipId, paymentId } = await manualMembership({ plan });
    const invite = await createMembershipInvite(membershipId, member.id, { createdAt: at(-8 * DAY), expiresAt: at(-DAY) });
    const freeze = await requestFreeze({ userId: member.id, membershipId, firstDay: "2026-12-04", lastDay: "2026-12-05", category: "WORK" });
    await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    vi.setSystemTime(DEC_4);

    signInAs(admin);
    const detail = await getMembershipDetail(membershipId);

    expect(detail?.invites).toEqual([expect.objectContaining({ id: invite.id, status: "EXPIRED", revokedBySystem: false })]);
    expect(detail?.freezes).toEqual([
      expect.objectContaining({ id: freeze.freezeId, status: "CANCELLED", category: "WORK", requestedByName: "Member" }),
    ]);
    const { entries, page, pageCount } = detail!.audit;
    expect({ page, pageCount }).toEqual({ page: 1, pageCount: 1 });
    const trail = entries.map((row) => `${row.action}:${row.targetType}`);
    expect(trail).toEqual(
      expect.arrayContaining([
        "membership.created:membership",
        "payment.recorded:payment",
        "membership_freeze.requested:membership_freeze",
        "membership.extended:membership",
      ]),
    );
    expect(entries.find((row) => row.targetId === paymentId)?.actorName).toBe("Test User");
    expect(entries.map((row) => row.createdAt.getTime())).toEqual([...entries.map((row) => row.createdAt.getTime())].sort((a, b) => b - a));
  });

  it("pages the audit trail by 50 in a stable order, down to the oldest entry", async () => {
    const { admin, membershipId } = await manualMembership();
    // The same instant for every row, so only the id decides the order.
    await db.auditLog.createMany({
      data: Array.from({ length: 118 }, (_, i) => ({
        action: `event.${i}`,
        targetType: "membership",
        targetId: membershipId,
        createdAt: at(HOUR),
      })),
    });
    const oldest = await db.auditLog.create({
      data: { action: "event.oldest", targetType: "membership", targetId: membershipId, createdAt: at(-DAY) },
    });
    const total = await db.auditLog.count();
    signInAs(admin);

    const pages = [];
    for (const auditPage of [undefined, "2", "3"]) pages.push((await getMembershipDetail(membershipId, { auditPage }))!.audit);

    expect(pages.map(({ page, pageCount }) => ({ page, pageCount }))).toEqual([1, 2, 3].map((page) => ({ page, pageCount: 3 })));
    expect(pages.map(({ entries }) => entries.length)).toEqual([50, 50, total - 100]);
    const ids = pages.flatMap(({ entries }) => entries.map((entry) => entry.id));
    expect(new Set(ids).size).toBe(total);
    expect(ids.at(-1)).toBe(oldest.id);
    const tied = pages.flatMap(({ entries }) => entries).filter((entry) => entry.createdAt.getTime() === at(HOUR).getTime());
    expect(tied.map((entry) => entry.id)).toEqual(tied.map((entry) => entry.id).sort().reverse());
  });

  it("shows the credit balance and ledger of a credit plan", async () => {
    const { admin, membershipId } = await manualMembership({ plan: await createClassPackPlan() });
    signInAs(admin);

    const detail = await getMembershipDetail(membershipId);
    expect(detail?.credits).toEqual({ balance: 10, entries: [expect.objectContaining({ delta: 10, reason: "GRANT" })] });
    expect(detail?.membership.extension).toBeNull();
  });

  it("returns null for an unknown or malformed id", async () => {
    signInAs(await createUser({ role: "ADMIN" }));
    expect(await getMembershipDetail(MISSING_ID)).toBeNull();
    expect(await getMembershipDetail("not-a-uuid")).toBeNull();
  });
});

describe("getMemberDetail", () => {
  it("explains what recording each plan would do to the open base", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const member = await createUser({ name: "Member" });
    await createGymTrialPlan({ name: "Gym Trial" });
    const basic = await createPlan({ name: "Basic", sortOrder: 1 });
    await createPlan({ name: "Premium", sortOrder: 2 });
    await createDayPassPlan({ name: "Day Pass", sortOrder: 3 });
    await createClassPackPlan({ name: "Class Pack", sortOrder: 4 });
    await startTrial({ userId: member.id, kind: "GYM", ip: randomIp(), ipHash: null });

    signInAs(admin);
    const outcomes = async () =>
      Object.fromEntries((await getMemberDetail(member.id))!.recordPayment.plans.map((p) => [p.name, p.replacement]));

    const onTrial = await getMemberDetail(member.id);
    expect(onTrial?.recordPayment.openBase).toMatchObject({ planName: "Gym Trial", seatRole: "OWNER" });
    expect(onTrial?.trialsUsed).toEqual([expect.objectContaining({ kind: "GYM", redeemedAt: NOW })]);
    expect(await outcomes()).toEqual({
      Basic: { action: "supersede" },
      Premium: { action: "supersede" },
      "Day Pass": { action: "conflict", reason: "DAY_PASS_OR_TRIAL" },
      "Class Pack": { action: "none" },
    });

    await createManualMembership({ actorId: admin.id, userId: member.id, planId: basic.id, method: "CASH" });
    const onBasic = await getMemberDetail(member.id);
    expect(onBasic?.recordPayment.openBase).toEqual({
      membershipId: expect.any(String),
      planName: "Basic",
      seatRole: "OWNER",
      // 10:00 on 2 December to 22:00 on 2 January: 31.5 days, rounded up.
      remainingDays: 32,
      withoutFreeze: false,
      hasPartner: false,
    });
    expect(await outcomes()).toEqual({
      Basic: { action: "same_plan" },
      Premium: { action: "switch" },
      "Day Pass": { action: "conflict", reason: "SWITCH_TARGET_NOT_RECURRING" },
      "Class Pack": { action: "none" },
    });
    expect(onBasic?.memberships.map((m) => [m.plan.name, m.status])).toEqual([
      ["Basic", "ACTIVE"],
      ["Gym Trial", "CANCELLED"],
    ]);
    expect(onBasic?.memberships[0].extension).toEqual({ priceCents: 3000, currency: "usd", currentEnd: ONE_MONTH_LATER, newEnd: TWO_MONTHS_LATER });
  });

  it("shows a partner's base as a partner seat, and ignores an open base whose period is over", async () => {
    const plan = await createCouplesPlan({ name: "Couples" });
    const { admin, member: owner, membershipId } = await manualMembership({ plan });
    const partner = await createUser();
    await createSeat(membershipId, partner.id, { role: "PARTNER" });
    const lapsed = await createUser();
    await createOwnedMembership(lapsed, await createPlan(), { startsAt: at(-31 * DAY), currentPeriodEnd: at(-HOUR) });

    signInAs(admin);
    const ownerDetail = await getMemberDetail(owner.id);
    expect(ownerDetail?.recordPayment.openBase).toMatchObject({ planName: "Couples", seatRole: "OWNER", hasPartner: true });
    const partnerDetail = await getMemberDetail(partner.id);
    expect(partnerDetail?.recordPayment.openBase).toMatchObject({ planName: "Couples", seatRole: "PARTNER", hasPartner: false });
    expect(partnerDetail?.recordPayment.plans.find((p) => p.name === "Couples")?.replacement).toEqual({
      action: "conflict",
      reason: "PARTNER_SEAT",
    });
    expect(partnerDetail?.payments).toEqual([]);
    expect(ownerDetail?.memberships[0].extension).toEqual({
      priceCents: plan.priceCents,
      currency: plan.currency,
      currentEnd: ownerDetail?.memberships[0].currentPeriodEnd,
      newEnd: expect.any(Date),
    });
    expect(partnerDetail?.memberships[0]).toMatchObject({ id: membershipId, seat: { role: "PARTNER" }, extension: null });

    const lapsedDetail = await getMemberDetail(lapsed.id);
    expect(lapsedDetail?.recordPayment.openBase).toBeNull();
    expect(lapsedDetail?.memberships[0]).toMatchObject({ status: "EXPIRED", extension: null });
  });

  it("gives the owner's freeze days and the freezes that count, and a partner none", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createCouplesPlan({ name: "Couples", maxFreezeDaysPerYear: 30 });
    const { member: owner, membershipId } = await manualMembership({ admin, plan });
    const partner = await createUser();
    await createSeat(membershipId, partner.id, { role: "PARTNER" });
    // 4 to 10 December, seven days.
    await createFreeze(membershipId, owner.id, { status: "APPROVED", startsAt: DEC_4, endsAt: localMidnight(2026, 12, 11) });
    await createFreeze(membershipId, owner.id, { status: "REJECTED", startsAt: DEC_4, endsAt: localMidnight(2026, 12, 11) });

    signInAs(admin);
    const [ofOwner] = (await getMemberDetail(owner.id))!.memberships;
    expect(ofOwner.freezeDays).toEqual({ left: 23, cap: 30 });
    expect(ofOwner.freezes).toEqual([{ status: "APPROVED", startsAt: DEC_4, endsAt: localMidnight(2026, 12, 11) }]);
    expect((await getMemberDetail(partner.id))!.memberships[0].freezeDays).toBeNull();

    const without = await manualMembership({ admin });
    expect((await getMemberDetail(without.member.id))!.memberships[0].freezeDays).toBeNull();
  });

  it("gives what someone had before with their own dates, and nothing for what still runs", async () => {
    const { admin, member: owner, membershipId } = await manualMembership({ plan: await createCouplesPlan({ name: "Couples" }) });
    const partner = await createUser();
    const joinedAt = at(HOUR);
    const seat = await createSeat(membershipId, partner.id, { role: "PARTNER", joinedAt });
    signInAs(admin);
    expect((await getMemberDetail(partner.id))!.memberships[0].past).toBeNull();

    const removedAt = at(DAY);
    vi.setSystemTime(removedAt);
    await removePartner({ actorId: owner.id, seatId: seat.id });

    expect((await getMemberDetail(partner.id))!.memberships[0]).toMatchObject({
      id: membershipId,
      past: { id: membershipId, planName: "Couples", status: "LEFT", joinedAt, endedAt: removedAt },
    });
    expect((await getMemberDetail(owner.id))!.memberships[0].past).toBeNull();
  });

  it("lists the running gym membership first, then a newer class pack, then what is over", async () => {
    const member = await createUser();
    const lapsed = await createOwnedMembership(member, await createPlan(), { startsAt: at(-40 * DAY), currentPeriodEnd: at(-9 * DAY), status: "EXPIRED" });
    const base = await createOwnedMembership(member, await createPlan(), { startsAt: at(-5 * DAY) });
    const pack = await createOwnedMembership(member, await createClassPackPlan(), { startsAt: at(-DAY) });
    signInAs(await createUser({ role: "ADMIN" }));
    expect((await getMemberDetail(member.id))!.memberships.map((m) => m.id)).toEqual([base.id, pack.id, lapsed.id]);
  });

  it("says whether our emails reach the person, like the notices do", async () => {
    signInAs(await createUser({ role: "ADMIN" }));
    const reached = async (overrides: Parameters<typeof createUser>[0]) =>
      (await getMemberDetail((await createUser(overrides)).id))!.member.getsEmail;
    expect(await reached({})).toBe(true);
    expect(await reached({ emailVerified: false })).toBe(false);
    expect(await reached({ anonymizedAt: at(-DAY) })).toBe(false);
  });

  it("marks a Day Pass closed for today after closing time", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const member = await createUser();
    await createDayPassPlan({ name: "Day Pass" });

    signInAs(admin);
    expect((await getMemberDetail(member.id))?.recordPayment.plans[0].closedForToday).toBe(false);
    vi.setSystemTime(new Date("2026-12-02T20:00:00.000Z"));
    expect((await getMemberDetail(member.id))?.recordPayment.plans[0].closedForToday).toBe(true);
  });

  it("returns the profile of an anonymized member without allowing payments, and null for an unknown one", async () => {
    const member = await createUser({ anonymizedAt: at(-DAY) });
    signInAs(await createUser({ role: "ADMIN" }));

    expect((await getMemberDetail(member.id))?.member.anonymized).toBe(true);
    expect((await getMemberDetail(member.id))?.recordPayment.allowed).toBe(false);
    expect(await getMemberDetail("missing-user")).toBeNull();
  });
});

describe("listMembers", () => {
  it("shows each person's open base, searches, and leaves out anonymized users", async () => {
    const plan = await createCouplesPlan({ name: "Couples" });
    const admin = await createUser({ role: "ADMIN", name: "Admin" });
    const { member: owner, membershipId } = await manualMembership({ plan, admin });
    const partner = await createUser({ name: "Partner Person" });
    await createSeat(membershipId, partner.id, { role: "PARTNER" });
    const without = await createUser({ name: "No Membership" });
    await createUser({ name: "Gone", anonymizedAt: at(-DAY) });

    signInAs(admin);
    const { members, counts } = await listMembers({});
    const byId = Object.fromEntries(members.map((m) => [m.id, m.base]));

    expect(counts.all).toBe(4);
    expect(byId[owner.id]).toMatchObject({ membershipId, planName: "Couples", seatRole: "OWNER", status: "ACTIVE" });
    expect(byId[partner.id]).toMatchObject({ membershipId, seatRole: "PARTNER", ownerName: owner.name });
    expect(byId[without.id]).toBeNull();
    expect((await listMembers({ q: "partner" })).members.map((m) => m.id)).toEqual([partner.id]);
  });

  /** One person for every way a base membership can stand, plus add-ons, which count for nothing here. */
  async function peopleInEveryState() {
    const basic = await createPlan({ name: "Basic" });
    const pack = await createClassPackPlan();
    const past = at(-31 * DAY);
    const person = async (name: string, overrides?: Parameters<typeof createMembership>[2], seat: Parameters<typeof createSeat>[2] = {}) => {
      const user = await createUser({ name });
      if (!overrides) return { id: user.id, membershipId: "" };
      const membership = await createMembership(user.id, basic.id, overrides);
      await createSeat(membership.id, user.id, { joinedAt: overrides.startsAt ?? NOW, ...seat });
      return { id: user.id, membershipId: membership.id };
    };

    const active = await person("Active", {});
    const renewing = await person("Renewing", { source: "STRIPE", startsAt: past, currentPeriodEnd: at(-HOUR) });
    const frozen = await person("Frozen", {});
    await createFreeze(frozen.membershipId, frozen.id, { status: "APPROVED", startsAt: at(-DAY), endsAt: at(3 * DAY) });
    const pastDue = await person("Past Due", { source: "STRIPE", status: "PAST_DUE" });
    const overdue = await person("Overdue", { startsAt: past, currentPeriodEnd: at(-HOUR) });
    const expired = await person("Expired", { status: "EXPIRED", startsAt: past, currentPeriodEnd: at(-DAY) }, { endedAt: at(-DAY) });
    const cancelled = await person("Cancelled", { status: "CANCELLED", startsAt: past }, { endedAt: NOW });
    const never = await person("Never");
    const packOnly = await person("Pack Only");
    const packRow = await createMembership(packOnly.id, pack.id);
    await createSeat(packRow.id, packOnly.id, { planType: "ADDON" });

    // Had one before, has one again: only the running one counts.
    const returned = await person("Returned", { status: "EXPIRED", startsAt: past, currentPeriodEnd: at(-5 * DAY) }, { endedAt: at(-5 * DAY) });
    const again = await createMembership(returned.id, basic.id);
    await createSeat(again.id, returned.id);

    // Left a membership that goes on without them.
    const left = await person("Left");
    await createSeat(active.membershipId, left.id, { role: "PARTNER", joinedAt: at(-10 * DAY), endedAt: at(-2 * DAY) });

    const byFilter = {
      active: [active.id, renewing.id, returned.id],
      frozen: [frozen.id],
      past_due: [pastDue.id],
      ended: [overdue.id, expired.id, cancelled.id, left.id],
      none: [never.id, packOnly.id],
    };
    return { byFilter, left, returned: { ...returned, membershipId: again.id }, overdue, activeId: active.membershipId };
  }

  it("puts every person into exactly one filter, by their running base membership, else by having had one", async () => {
    const { byFilter } = await peopleInEveryState();
    const admin = await createUser({ role: "ADMIN" });
    await createUser({ name: "Gone", anonymizedAt: at(-DAY) });
    signInAs(admin);
    const expected = { ...byFilter, none: [...byFilter.none, admin.id] };

    const { counts } = await listMembers({});
    for (const status of MEMBER_FILTERS) {
      const list = await listMembers({ status });
      expect(list.members.map((m) => m.id).sort(), status).toEqual([...expected[status]].sort());
      expect(list).toMatchObject({ filter: status, counts });
      expect(counts[status], status).toBe(expected[status].length);
    }
    expect(MEMBER_FILTERS.reduce((sum, status) => sum + counts[status], 0)).toBe(counts.all);
    expect(counts.all).toBe((await listMembers({})).members.length);
  });

  it("shows the running membership, else the latest one, and a former partner as left", async () => {
    const { left, returned, overdue, activeId } = await peopleInEveryState();
    signInAs(await createUser({ role: "ADMIN" }));

    const byId = Object.fromEntries((await listMembers({})).members.map((m) => [m.id, m.base]));
    expect(byId[returned.id]).toMatchObject({ membershipId: returned.membershipId, status: "ACTIVE", endedAt: null });
    expect(byId[overdue.id]).toMatchObject({ status: "EXPIRED", endedAt: at(-HOUR) });
    expect(byId[left.id]).toMatchObject({ membershipId: activeId, status: "LEFT", endedAt: at(-2 * DAY), seatRole: "PARTNER" });
  });

  it("keeps the search in the counts, combines it with the filter, and ignores an unknown filter", async () => {
    await peopleInEveryState();
    signInAs(await createUser({ role: "ADMIN", name: "Admin" }));

    const search = await listMembers({ q: "past" });
    expect(search.counts).toEqual({ all: 1, active: 0, frozen: 0, past_due: 1, ended: 0, none: 0 });
    expect((await listMembers({ q: "past", status: "active" })).members).toEqual([]);
    expect((await listMembers({ q: "past", status: "past_due" })).members.map((m) => m.name)).toEqual(["Past Due"]);
    for (const status of ["ACTIVE", "bogus", ["active", "ended"]]) {
      expect(await listMembers({ status }), String(status)).toMatchObject({ filter: null, counts: { all: 12 } });
    }
  });

  it("is refused for a member, a trainer and an admin without two-factor", async () => {
    for (const [overrides, code] of [
      [{ role: "MEMBER" }, "FORBIDDEN"],
      [{ role: "TRAINER" }, "FORBIDDEN"],
      [{ role: "ADMIN", twoFactorEnabled: false }, "TWO_FACTOR_REQUIRED"],
    ] as const) {
      signInAs(await createUser(overrides));
      expect(await authErrorCode(listMembers({ status: "active" }))).toBe(code);
      expect(await authErrorCode(listMemberships({ status: "ended" }))).toBe(code);
      expect(await authErrorCode(listMemberships({ q: "maya" }))).toBe(code);
      expect(await authErrorCode(listPayments({ q: "maya" }))).toBe(code);
      expect(await authErrorCode(searchMembers({ q: "maya" }))).toBe(code);
    }
  });
});

describe("searchMembers", () => {
  it("gives the first people the members list finds, as the same rows, and counts them all", async () => {
    for (let i = 0; i < TODAY_SEARCH_LIMIT + 2; i++) await createUser({ name: `Maya ${i}`, createdAt: at(-i * HOUR) });
    const byEmail = await createUser({ name: "Omar", email: "omar.maya@example.test", createdAt: at(-DAY * 9) });
    await createOwnedMembership(byEmail, await createPlan());
    await createUser({ name: "Maya Gone", anonymizedAt: NOW });
    await createUser({ name: "Lea" });
    signInAs(await createUser({ role: "ADMIN" }));

    const found = await searchMembers({ q: " maya " });
    const list = await listMembers({ q: "maya" });
    expect(found.total).toBe(TODAY_SEARCH_LIMIT + 3);
    expect(found.total).toBe(list.counts.all);
    expect(found.members).toEqual(list.members.slice(0, TODAY_SEARCH_LIMIT));
    expect(found).toMatchObject({ timeZone: "Asia/Beirut", now: NOW });

    const one = await searchMembers({ q: "omar.maya@" });
    expect(one).toMatchObject({ total: 1, members: [{ name: "Omar", base: { status: "ACTIVE" } }] });
    expect(await searchMembers({ q: "nobody" })).toMatchObject({ total: 0, members: [] });
  });
});

describe("listPayments", () => {
  it("totals per currency without voided payments", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const usd = await manualMembership({ admin });
    const { paymentId: refunded } = await extendFromCurrentEnd({ actorId: admin.id, membershipId: usd.membershipId, method: "WHISH" });
    const voided = await manualMembership({ admin });
    const eur = await manualMembership({ admin, plan: await createPlan({ priceCents: 2500, currency: "eur" }) });

    await refundPayment({ actorId: admin.id, paymentId: refunded, amountCents: 500, reason: "Goodwill" });
    await voidPayment({ actorId: admin.id, paymentId: voided.paymentId, reason: "Recorded by mistake" });

    signInAs(admin);
    const all = await listPayments({});
    expect(all.total).toBe(4);
    const eurCash = { method: "CASH", netCents: 2500, count: 1, share: 100 };
    const eurTotals = { currency: "eur", grossCents: 2500, refundedCents: 0, netCents: 2500, count: 1, methods: [eurCash] };
    const usdTotals = {
      currency: "usd",
      grossCents: 6000,
      refundedCents: 500,
      netCents: 5500,
      count: 2,
      methods: [
        { method: "CASH", netCents: 3000, count: 1, share: 55 },
        { method: "WHISH", netCents: 2500, count: 1, share: 45 },
      ],
    };
    expect(all.totals).toEqual([eurTotals, usdTotals]);
    expect(all.notCounted).toBe(1);

    // The other currency has nothing by the chosen method, and says so instead of leaving the choice out.
    const whish = await listPayments({ method: "WHISH" });
    expect(whish.payments.map((p) => p.id)).toEqual([refunded]);
    expect(whish.total).toBe(1);
    expect(whish.totals).toEqual([
      { ...eurTotals, methods: [eurCash, { method: "WHISH", netCents: 0, count: 0, share: 0 }] },
      usdTotals,
    ]);
    expect(whish.notCounted).toBe(1);

    const voidedOnly = await listPayments({ status: "VOIDED" });
    expect(voidedOnly.payments.map((p) => p.id)).toEqual([voided.paymentId]);
    expect(voidedOnly.totals).toEqual([NOTHING_KEPT]);
    expect(voidedOnly.notCounted).toBe(1);
    expect(all.payments.find((p) => p.id === eur.paymentId)).toMatchObject({ member: { id: eur.member.id }, planName: "Test Plan" });
  });

  it("changes the list and its pages with the method, never the totals, whatever else is filtered", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createPlan();
    const maya = await createOwnedMembership(await createUser({ name: "Maya Haddad" }), plan);
    const omar = await createOwnedMembership(await createUser({ name: "Omar Aziz" }), plan);
    for (let i = 0; i < 27; i++) await createManualPayment(maya, admin.id, { amountCents: 1000 });
    await createManualPayment(maya, admin.id, { amountCents: 4500, method: "OTHER" });
    await createManualPayment(maya, admin.id, { amountCents: 2000, method: "OMT", paidAt: at(-DAY * 20) });
    await createManualPayment(omar, admin.id, { amountCents: 9000, method: "WHISH" });

    signInAs(admin);
    for (const [others, kept, counts] of [
      [{}, 40500, [27, 1, 1]],
      [{ q: "maya" }, 31500, [27, 1]],
      [{ q: "maya", range: "all" }, 33500, [27, 1, 1]],
      [{ status: "SUCCEEDED", range: "today" }, 40500, [27, 1, 1]],
    ] as const) {
      const everyMethod = await listPayments(others);
      const [totals] = everyMethod.totals;
      expect(totals.netCents).toBe(kept);
      expect(totals.methods.map(({ count }) => count)).toEqual(counts);
      expect(totals.methods.reduce((sum, { share }) => sum + share, 0)).toBe(100);
      for (const { method, count, netCents } of totals.methods) {
        const list = await listPayments({ ...others, method });
        expect(list.totals, `${JSON.stringify(others)} ${method}`).toEqual(everyMethod.totals);
        expect(list.total).toBe(count);
        expect(list.pageCount).toBe(Math.ceil(count / 25));
        expect(list.payments.every((payment) => payment.method === method)).toBe(true);
        if (count <= 25) expect(list.payments.reduce((sum, payment) => sum + payment.amountCents, 0)).toBe(netCents);
      }
    }

    // Chosen without payments: the box is there to let it go again, in its own place, also when nothing else is.
    const none = { netCents: 0, count: 0, share: 0 };
    const [withBank] = (await listPayments({ method: "BANK_TRANSFER" })).totals;
    expect(withBank.methods.map(({ method }) => method)).toEqual(["CASH", "WHISH", "BANK_TRANSFER", "OTHER"]);
    expect(withBank.methods[2]).toEqual({ method: "BANK_TRANSFER", ...none });
    expect(withBank.netCents).toBe(40500);
    expect(await listPayments({ method: "OMT", q: "nobody" })).toMatchObject({
      total: 0,
      notCounted: 0,
      totals: [{ ...NOTHING_KEPT, methods: [{ method: "OMT", ...none }] }],
    });
  });

  it("finds a member's payments by name or email, with the totals and the pages of what it found", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const plan = await createPlan();
    const pay = async (name: string, email: string, payments: Parameters<typeof createManualPayment>[2][]) => {
      const membership = await createOwnedMembership(await createUser({ name, email }), plan);
      const ids: string[] = [];
      for (const payment of payments) ids.push((await createManualPayment(membership, admin.id, payment)).id);
      return ids;
    };
    const maya = await pay("Maya Haddad", "mh@example.test", [{ amountCents: 1000 }, { amountCents: 2000, method: "WHISH" }]);
    const omar = await pay("Omar Aziz", "omar.maya@example.test", [{ amountCents: 400 }]);
    await pay("Lea Khoury", "lea@example.test", Array.from({ length: 26 }, () => ({ amountCents: 100 })));

    signInAs(admin);
    const ids = async (params: Record<string, unknown>) => (await listPayments(params)).payments.map((p) => p.id).sort();
    expect(await ids({ q: " MAYA " })).toEqual([...maya, ...omar].sort());
    expect(await ids({ q: "omar.maya@" })).toEqual(omar);
    expect(await ids({ q: "maya", method: "WHISH" })).toEqual([maya[1]]);
    expect(await ids({ q: "maya", from: "2026-11-01", to: "2026-11-30" })).toEqual([]);
    expect(await listPayments({ q: "maya" })).toMatchObject({
      total: 3,
      pageCount: 1,
      filters: { query: "maya", range: "week" },
      totals: [
        {
          currency: "usd",
          netCents: 3400,
          count: 3,
          methods: [
            { method: "CASH", netCents: 1400, count: 2, share: 41 },
            { method: "WHISH", netCents: 2000, count: 1, share: 59 },
          ],
        },
      ],
    });
    expect(await listPayments({ q: "lea" })).toMatchObject({ total: 26, pageCount: 2, totals: [{ netCents: 2600 }] });
    expect(await listPayments({ q: "nobody" })).toMatchObject({ payments: [], total: 0, pageCount: 1, totals: [NOTHING_KEPT] });
  });

  it("counts what a removed person paid, and only a search leaves it out", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const removed = await createUser({ name: "Removed member", anonymizedAt: NOW });
    const membership = await createMembership(removed.id, (await createPlan()).id);
    const payment = await createManualPayment(membership, admin.id, { amountCents: 5000 });

    signInAs(admin);
    for (const q of [undefined, "", "   ", ["removed"], "x".repeat(101)]) {
      const list = await listPayments({ q });
      expect(list.payments.map((p) => p.id), String(q)).toEqual([payment.id]);
      expect(list).toMatchObject({ total: 1, totals: [{ netCents: 5000 }], filters: { query: "" } });
    }
    expect(await listPayments({ q: "removed" })).toMatchObject({ payments: [], total: 0, totals: [NOTHING_KEPT] });
  });

  it("filters by local paid date in the gym's time zone", async () => {
    const admin = await createUser({ role: "ADMIN" });
    // 23:30 on 1 December and 00:30 on 2 December in Beirut.
    vi.setSystemTime(new Date("2026-12-01T21:30:00.000Z"));
    const lateDec1 = await manualMembership({ admin });
    vi.setSystemTime(new Date("2026-12-01T22:30:00.000Z"));
    const earlyDec2 = await manualMembership({ admin });
    vi.setSystemTime(NOW);

    signInAs(admin);
    const ids = async (params: object) => (await listPayments(params)).payments.map((p) => p.id);

    expect(await ids({ from: "2026-12-02", to: "2026-12-02" })).toEqual([earlyDec2.paymentId]);
    expect(await ids({ to: "2026-12-01" })).toEqual([lateDec1.paymentId]);
    expect(await ids({ from: "2026-12-01" })).toEqual([earlyDec2.paymentId, lateDec1.paymentId]);
    expect((await listPayments({ from: "2026-02-30" })).filters).toMatchObject({ range: "week", from: "2026-11-26", to: "2026-12-02" });
  });

  it("includes the whole last local day when it ends a month or a year", async () => {
    const admin = await createUser({ role: "ADMIN" });
    vi.setSystemTime(new Date("2026-12-31T19:55:00.000Z"));
    const lateDec31 = await manualMembership({ admin });
    vi.setSystemTime(NOW);

    signInAs(admin);
    const result = await listPayments({ from: "2026-12-31", to: "2026-12-31" });
    expect(result.payments.map((p) => p.id)).toEqual([lateDec31.paymentId]);
    expect(result.totals).toMatchObject([{ currency: "usd", grossCents: 3000, refundedCents: 0, netCents: 3000, count: 1 }]);
  });

  it("counts every method once, so the methods add up to the total, and never a pending, failed or voided payment", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createPlan());
    const manual = { method: "CASH", recordedById: admin.id, periodStart: NOW, periodEnd: ONE_MONTH_LATER } as const;
    const pay = (data: Partial<Prisma.PaymentUncheckedCreateInput>) =>
      db.payment.create({
        data: {
          membershipId: membership.id,
          userId: member.id,
          status: "SUCCEEDED",
          amountCents: 1000,
          paidAt: NOW,
          ...(data.method === "STRIPE" ? { method: "STRIPE" as const } : manual),
          ...data,
        },
      });
    await pay({ amountCents: 8100 });
    await pay({ amountCents: 1999 });
    const refund = { refundedAt: NOW, refundedById: admin.id, refundReason: "Goodwill" };
    await pay({ method: "OMT", amountCents: 13500, amountRefundedCents: 4500, status: "PARTIALLY_REFUNDED", ...refund });
    await pay({ method: "WHISH", amountCents: 3000, amountRefundedCents: 3000, status: "REFUNDED", ...refund });
    await pay({ method: "WHISH", amountCents: 700, status: "VOIDED", voidedAt: NOW, voidedById: admin.id, voidReason: "Typed twice" });
    await pay({ method: "STRIPE", amountCents: 900, status: "FAILED" });
    await pay({ method: "STRIPE", amountCents: 800, status: "PENDING", paidAt: null });

    signInAs(admin);
    const { totals: all, notCounted, total } = await listPayments({ range: "all" });
    expect(all).toHaveLength(1);
    const [totals] = all;
    expect(totals).toMatchObject({ grossCents: 26599, refundedCents: 7500, netCents: 19099, count: 4 });
    // In the fixed order, not by what they kept. A method that kept nothing stays, with 0%.
    expect(totals.methods).toEqual([
      { method: "CASH", netCents: 10099, count: 2, share: 53 },
      { method: "WHISH", netCents: 0, count: 1, share: 0 },
      { method: "OMT", netCents: 9000, count: 1, share: 47 },
    ]);
    expect(totals.methods.reduce((sum, m) => sum + m.netCents, 0)).toBe(totals.netCents);
    expect(totals.methods.reduce((sum, m) => sum + m.count, 0)).toBe(totals.count);
    expect([notCounted, total]).toEqual([3, 7]);

    // A fully refunded payment still counts, a pending one doesn't.
    expect(await listPayments({ range: "all", status: "REFUNDED" })).toMatchObject({
      notCounted: 0,
      totals: [{ grossCents: 3000, refundedCents: 3000, netCents: 0, count: 1, methods: [{ method: "WHISH", share: 0 }] }],
    });
    expect(await listPayments({ range: "all", status: "PENDING" })).toMatchObject({ total: 1, notCounted: 1, totals: [NOTHING_KEPT] });
  });

  it("works the ranges out in whole local days, right up to midnight", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createPlan());
    const paid = async (reference: string, paidAt: string) =>
      db.payment.create({
        data: {
          membershipId: membership.id,
          userId: member.id,
          method: "CASH",
          status: "SUCCEEDED",
          amountCents: 1000,
          paidAt: new Date(paidAt),
          periodStart: NOW,
          periodEnd: ONE_MONTH_LATER,
          recordedById: admin.id,
          reference,
        },
      });
    // Beirut is two hours ahead of UTC in December: local midnight is 22:00 UTC the day before.
    await paid("nov 24, 23:59", "2026-11-24T21:59:59.000Z");
    await paid("nov 26, 00:00", "2026-11-25T22:00:00.000Z");
    await paid("nov 30, 23:59", "2026-11-30T21:59:59.000Z");
    await paid("dec 1, 00:00", "2026-11-30T22:00:00.000Z");
    await paid("dec 1, 23:59", "2026-12-01T21:59:59.000Z");
    await paid("dec 2, 00:00", "2026-12-01T22:00:00.000Z");
    signInAs(admin);
    const shown = async (params: object) => {
      const { payments, filters } = await listPayments(params);
      return { days: [filters.range, filters.from, filters.to], paid: payments.map((p) => p.reference) };
    };

    // 23:59 on 2 December.
    vi.setSystemTime(new Date("2026-12-02T21:59:59.000Z"));
    expect(await shown({ range: "today" })).toEqual({ days: ["today", "2026-12-02", "2026-12-02"], paid: ["dec 2, 00:00"] });
    expect(await shown({})).toEqual({
      days: ["week", "2026-11-26", "2026-12-02"],
      paid: ["dec 2, 00:00", "dec 1, 23:59", "dec 1, 00:00", "nov 30, 23:59", "nov 26, 00:00"],
    });
    expect(await shown({ range: "month" })).toEqual({
      days: ["month", "2026-12-01", "2026-12-02"],
      paid: ["dec 2, 00:00", "dec 1, 23:59", "dec 1, 00:00"],
    });
    expect((await shown({ range: "all" })).paid).toHaveLength(6);

    // One second later it is 3 December.
    vi.setSystemTime(new Date("2026-12-02T22:00:00.000Z"));
    expect(await shown({ range: "today" })).toEqual({ days: ["today", "2026-12-03", "2026-12-03"], paid: [] });
    expect((await shown({ range: "week" })).days).toEqual(["week", "2026-11-27", "2026-12-03"]);
  });

  it("lets typed dates win over a named range, and ignores an unknown one", async () => {
    signInAs(await createUser({ role: "ADMIN" }));
    const range = async (params: object) => {
      const { range: name, from, to } = (await listPayments(params)).filters;
      return [name, from, to];
    };
    expect(await range({ range: "today", from: "2026-11-01" })).toEqual(["dates", "2026-11-01", null]);
    expect(await range({ range: "dates" })).toEqual(["dates", null, null]);
    expect(await range({ range: "year" })).toEqual(["week", "2026-11-26", "2026-12-02"]);
  });

  it("ignores invalid filters and returns an empty list when from is after to", async () => {
    const admin = await createUser({ role: "ADMIN" });
    await manualMembership({ admin });

    signInAs(admin);
    const invalid = await listPayments({ status: "FOO", method: "BAR", from: "garbage", to: "2026-13-45", page: "abc" });
    expect(invalid.filters).toEqual({ query: "", range: "week", method: null, status: null, from: "2026-11-26", to: "2026-12-02" });
    expect(invalid.page).toBe(1);
    expect(invalid.total).toBe(1);

    const reversed = await listPayments({ from: "2026-12-10", to: "2026-12-01" });
    expect(reversed.payments).toEqual([]);
    expect(reversed.totals).toEqual([NOTHING_KEPT]);
  });
});

describe("getPaymentReceipt", () => {
  async function paidMembership() {
    const created = await manualMembership({ note: "Paid with a 50 note" });
    await db.payment.update({ where: { id: created.paymentId }, data: { reference: "TX-REF-77" } });
    return created;
  }

  it("gives the payer their receipt with the gym's name and their own name", async () => {
    const { member, paymentId, membershipId, periodStart, periodEnd } = await paidMembership();

    signInAs(member);
    expect(await getPaymentReceipt(paymentId)).toEqual({
      receiptNumber: paymentId,
      planName: "Basic",
      amountCents: 3000,
      currency: "usd",
      method: "CASH",
      paidAt: NOW,
      periodStart,
      periodEnd,
      membershipPeriodStart: periodStart,
      status: "SUCCEEDED",
      amountRefundedCents: 0,
      voidedAt: null,
      refundedAt: null,
      membershipId,
      payerName: "Member",
      gymName: "Gym",
      viewerIsPayer: true,
      timeZone: "Asia/Beirut",
    });
  });

  it("gives an admin any payment's receipt, marked as not their own", async () => {
    const { paymentId } = await paidMembership();

    signInAs(await createUser({ role: "ADMIN" }));
    const receipt = await getPaymentReceipt(paymentId);
    expect(receipt).toMatchObject({ receiptNumber: paymentId, payerName: "Member", viewerIsPayer: false });
  });

  it("never returns the reference, the note, the recorder or a correction reason, to an admin either", async () => {
    const { admin, paymentId } = await paidMembership();
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded twice" });

    signInAs(admin);
    const receipt = await getPaymentReceipt(paymentId);
    expect(receipt).not.toBeNull();
    expect(Object.keys(receipt!)).not.toEqual(expect.arrayContaining([expect.stringMatching(/reference|note|recorded|voidedBy|refundedBy|reason/i)]));
    const values = JSON.stringify(receipt);
    for (const secret of ["TX-REF-77", "Paid with a 50 note", "Recorded twice", admin.id, admin.name]) {
      expect(values).not.toContain(secret);
    }
  });

  it("gives another member, a trainer and the Couples partner nothing", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const owner = await createUser({ name: "Owner" });
    const partner = await createUser({ name: "Partner" });
    const plan = await createCouplesPlan();
    const { membershipId, paymentId } = await createManualMembership({ actorId: admin.id, userId: owner.id, planId: plan.id, method: "CASH" });
    await createSeat(membershipId, partner.id, { role: "PARTNER" });

    for (const viewer of [partner, await createUser({ name: "Stranger" }), await createUser({ role: "TRAINER" })]) {
      signInAs(viewer);
      expect(await getPaymentReceipt(paymentId)).toBeNull();
    }
  });

  it("gives an admin without two-factor their own receipt and nobody else's", async () => {
    const { paymentId, member } = await paidMembership();
    signInAs(await createUser({ role: "ADMIN", twoFactorEnabled: false }));
    expect(await getPaymentReceipt(paymentId)).toBeNull();

    const payer = await db.user.update({ where: { id: member.id }, data: { role: "ADMIN" } });
    signInAs(payer);
    expect(await getPaymentReceipt(paymentId)).toMatchObject({ receiptNumber: paymentId, viewerIsPayer: true });
  });

  it("gives nothing for a malformed or unknown id", async () => {
    signInAs(await createUser({ role: "ADMIN" }));
    expect(await getPaymentReceipt("not-a-uuid")).toBeNull();
    expect(await getPaymentReceipt("")).toBeNull();
    expect(await getPaymentReceipt(MISSING_ID)).toBeNull();
  });

  it.each(["PENDING", "FAILED"] as const)("gives nothing for a %s payment, even to its payer or an admin", async (status) => {
    const { admin, member, membershipId } = await paidMembership();
    const { id: paymentId } = await db.payment.create({
      data: { membershipId, userId: member.id, method: "STRIPE", status, amountCents: 3000, paidAt: NOW, createdAt: NOW },
    });

    for (const viewer of [member, admin]) {
      signInAs(viewer);
      expect(await getPaymentReceipt(paymentId)).toBeNull();
    }
  });

  it("reports a voided payment with the day it was voided", async () => {
    const { admin, member, paymentId } = await paidMembership();
    vi.setSystemTime(at(HOUR));
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded twice" });

    signInAs(member);
    expect(await getPaymentReceipt(paymentId)).toMatchObject({ status: "VOIDED", voidedAt: at(HOUR), refundedAt: null });
  });

  it("reports a partial and a full refund with the amount and the day", async () => {
    const { admin, member, paymentId, membershipId } = await paidMembership();
    const { paymentId: second } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    vi.setSystemTime(at(HOUR));
    await refundPayment({ actorId: admin.id, paymentId, amountCents: 1000, reason: "Goodwill" });
    await refundPayment({ actorId: admin.id, paymentId: second, amountCents: 3000, reason: "Moved away" });

    signInAs(member);
    expect(await getPaymentReceipt(paymentId)).toMatchObject({
      status: "PARTIALLY_REFUNDED",
      amountCents: 3000,
      amountRefundedCents: 1000,
      refundedAt: at(HOUR),
    });
    expect(await getPaymentReceipt(second)).toMatchObject({ status: "REFUNDED", amountRefundedCents: 3000, refundedAt: at(HOUR) });
  });

  it("keeps the membership's period start on an extension, so its covered days start after the previous end", async () => {
    const { admin, member, membershipId, periodStart } = await paidMembership();
    const { paymentId } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "WHISH" });

    signInAs(member);
    expect(await getPaymentReceipt(paymentId)).toMatchObject({
      method: "WHISH",
      periodStart: ONE_MONTH_LATER,
      periodEnd: TWO_MONTHS_LATER,
      membershipPeriodStart: periodStart,
    });
  });
});
