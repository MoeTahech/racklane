import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/memberships-ui/forms";
import { AUTH_ERROR_MESSAGES, membershipErrorResult } from "@/lib/memberships-ui/messages";
import { formatMoney, formatReceiptMoney } from "@/lib/money";
import { createManualMembership } from "@/lib/services/memberships/manual";
import { resetDatabase } from "../../../../tests/support/database";
import { deleteMessages, findMessages, readMessageHtml, readMessageText, waitForMessages } from "../../../../tests/support/mailpit";
import {
  createClassPackPlan,
  createCouplesPlan,
  createFreeze,
  createMembershipInvite,
  createOwnedMembership,
  createPlan,
  createSeat,
  createUser,
} from "../../../../tests/support/factories";
import { extendFromCurrentEnd } from "../../../../tests/support/memberships";
import { sessionUser, type SessionUserRow } from "../../../../tests/support/session-user";
import {
  adminRemovePartnerAction,
  adminRevokeInviteAction,
  approveFreezeAction,
  cancelFreezeAction,
  extendMembershipAction,
  refundPaymentAction,
  rejectFreezeAction,
  voidPaymentAction,
} from "./actions";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));
const request = vi.hoisted(() => ({ ip: null as string | null }));
const cache = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/cache", () => ({ refresh: cache.refresh }));

const transport = vi.hoisted(() => ({ failure: undefined as (() => Promise<void>) | undefined }));

vi.mock("@/lib/email/transports", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/transports")>();
  return {
    ...actual,
    smtpTransport: (options: Parameters<typeof actual.smtpTransport>[0]) => {
      const real = actual.smtpTransport(options);
      return { send: (email: Parameters<typeof real.send>[0]) => (transport.failure ? transport.failure() : real.send(email)) };
    },
  };
});

vi.mock("@/lib/request-ip", () => ({
  getRequestIp: async () => request.ip,
  getRequestIpHash: async () => (request.ip ? `hash:${request.ip}` : null),
}));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2). The gym is open 06:00-22:00 every day.
const NOW = new Date("2026-12-02T08:00:00.000Z");
// The current end at closing time on 27 December, and one month later at closing time on 27 January.
const CURRENT_END = new Date("2026-12-27T20:00:00.000Z");
const NEXT_END = new Date("2027-01-27T20:00:00.000Z");
const IDLE: ActionResult = { status: "idle" };

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  request.ip = `test-ip-${randomUUID()}`;
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
});

afterEach(() => {
  session.user = null;
  transport.failure = undefined;
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function signInAs(user: SessionUserRow) {
  session.user = sessionUser(user);
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

async function signedInAdmin() {
  const admin = await createUser({ role: "ADMIN" });
  signInAs(admin);
  return admin;
}

async function basic(overrides: { currentPeriodEnd?: Date } = {}) {
  const owner = await createUser();
  const plan = await createPlan({ name: "Basic", priceCents: 3000 });
  const membership = await createOwnedMembership(owner, plan, {
    startsAt: at(-5 * DAY),
    currentPeriodEnd: overrides.currentPeriodEnd ?? CURRENT_END,
  });
  return { owner, plan, membership };
}

/** The extend form as the page rendered it for `membership`: its hidden end is that row's period end. */
function extendForm(membership: { id: string; currentPeriodEnd: Date }, fields: Record<string, string> = {}): FormData {
  return form({ membershipId: membership.id, shownEnd: membership.currentPeriodEnd.toISOString(), method: "CASH", ...fields });
}

describe("extendMembershipAction", () => {
  it("records the plan's price for the next period and moves the end by one month", async () => {
    const admin = await signedInAdmin();
    const { owner, membership } = await basic();

    const result = await extendMembershipAction(
      IDLE,
      extendForm(membership, { method: "OMT", reference: "OMT-7", note: "" }),
    );

    expect(result).toEqual({ status: "success", message: expect.stringContaining("extended") });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ currentPeriodEnd: NEXT_END });
    expect(await db.payment.findFirstOrThrow({ where: { membershipId: membership.id } })).toMatchObject({
      userId: owner.id,
      amountCents: 3000,
      method: "OMT",
      reference: "OMT-7",
      note: null,
      periodStart: CURRENT_END,
      periodEnd: NEXT_END,
      recordedById: admin.id,
    });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("emails the owner a receipt for the stored payment, covering from the day after the previous end", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Desk Admin Zed" });
    signInAs(admin);
    const { owner, membership } = await basic();

    await extendMembershipAction(
      IDLE,
      extendForm(membership, { method: "OMT", reference: "REF-SECRET-7", note: "Desk note text" }),
    );

    const payment = await db.payment.findFirstOrThrow({ where: { membershipId: membership.id } });
    vi.useRealTimers();
    const messages = await waitForMessages(owner.email);
    expect(messages).toHaveLength(1);
    expect(messages[0].Subject).toBe("Your payment receipt");
    const text = await readMessageText(messages[0].ID);
    const html = await readMessageHtml(messages[0].ID);
    expect(text).toContain("Hi Test User,");
    expect(text).toContain(payment.id);
    expect(text).toContain("Basic");
    expect(text).toContain(formatReceiptMoney(3000, payment.currency));
    expect(text).toContain("OMT");
    expect(text).toContain("Covers: 28 Dec 2026 to 27 Jan 2027");
    for (const body of [text, html]) {
      for (const secret of ["REF-SECRET-7", "Desk note text", admin.name, admin.email]) expect(body).not.toContain(secret);
    }
    await deleteMessages(owner.email);
  });

  it("stays a success when the receipt email fails, says so, and logs one line without the address", async () => {
    await signedInAdmin();
    const { owner, membership } = await basic();
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = () => Promise.reject(Object.assign(new Error(`Recipient ${owner.email} refused`), { code: "EENVELOPE", responseCode: 550 }));

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual({
      status: "success",
      message: "Payment recorded. The membership is extended by one billing period. The receipt email to the member could not be sent.",
    });

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ currentPeriodEnd: NEXT_END });
    expect(await db.payment.count({ where: { membershipId: membership.id } })).toBe(1);
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual([
      "[email] delivery failed",
      expect.objectContaining({ kind: "payment_receipt", responseCode: 550 }),
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(owner.email);
    expect(await findMessages(owner.email)).toHaveLength(0);
  });

  it("sends no receipt to an owner who never verified their email, and the result is unchanged", async () => {
    await signedInAdmin();
    const { owner, membership } = await basic();
    await db.user.update({ where: { id: owner.id }, data: { emailVerified: false } });

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual({
      status: "success",
      message: "Payment recorded. The membership is extended by one billing period.",
    });

    expect(await findMessages(owner.email)).toHaveLength(0);
  });

  it("explains a membership whose period is over and records nothing", async () => {
    await signedInAdmin();
    const { membership } = await basic({ currentPeriodEnd: at(-DAY) });

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual(
      membershipErrorResult({ code: "MEMBERSHIP_ENDED" }, "admin"),
    );
    expect(await db.payment.count()).toBe(0);
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("explains a one-time plan that can't be extended", async () => {
    await signedInAdmin();
    const owner = await createUser();
    const pack = await createClassPackPlan();
    const membership = await createOwnedMembership(owner, pack, { startsAt: at(-DAY), currentPeriodEnd: at(59 * DAY) });

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual(
      membershipErrorResult({ code: "NOT_EXTENDABLE" }, "admin"),
    );
  });

  it("reports a missing method on its field", async () => {
    await signedInAdmin();
    const { membership } = await basic();

    await expect(extendMembershipAction(IDLE, extendForm(membership, { method: "" }))).resolves.toEqual({
      status: "error",
      fieldErrors: { method: "Choose a payment method" },
    });
  });

  it("refuses a retry of the same form: no second payment, audit row or email, and the page is refreshed", async () => {
    await signedInAdmin();
    const { owner, membership } = await basic();
    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toMatchObject({ status: "success" });
    const auditRows = await db.auditLog.count();
    cache.refresh.mockClear();

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual({
      status: "error",
      message:
        "This membership's end date has changed since you opened this page, so nothing was recorded. Check the new date before you try again.",
    });

    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ currentPeriodEnd: NEXT_END });
    expect(await db.payment.count()).toBe(1);
    expect(await db.auditLog.count()).toBe(auditRows);
    vi.useRealTimers();
    expect(await waitForMessages(owner.email)).toHaveLength(1);
    await deleteMessages(owner.email);
  });

  it("records a second extension from the refreshed form", async () => {
    await signedInAdmin();
    const { owner, membership } = await basic();
    await extendMembershipAction(IDLE, extendForm(membership));

    const refreshed = await db.membership.findUniqueOrThrow({ where: { id: membership.id } });
    await expect(extendMembershipAction(IDLE, extendForm(refreshed))).resolves.toMatchObject({ status: "success" });

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({
      currentPeriodEnd: new Date("2027-02-27T20:00:00.000Z"),
    });
    expect(await db.payment.count()).toBe(2);
    vi.useRealTimers();
    await deleteMessages(owner.email);
  });

  it.each([undefined, "", "not-a-date"])("asks to reload when the shown end is %j, and records nothing", async (shownEnd) => {
    await signedInAdmin();
    const { membership } = await basic();
    const data = extendForm(membership);
    if (shownEnd === undefined) data.delete("shownEnd");
    else data.set("shownEnd", shownEnd);

    await expect(extendMembershipAction(IDLE, data)).resolves.toEqual({
      status: "error",
      message: expect.stringContaining("Reload the page"),
    });

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ currentPeriodEnd: CURRENT_END });
    expect(await db.payment.count()).toBe(0);
  });

  it.each<Role>(["MEMBER", "TRAINER"])("refuses a %s and leaves the membership as it is", async (role) => {
    signInAs(await createUser({ role }));
    const { owner, membership } = await basic();

    await expect(extendMembershipAction(IDLE, extendForm(membership))).resolves.toEqual({
      status: "error",
      message: AUTH_ERROR_MESSAGES.FORBIDDEN,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ currentPeriodEnd: CURRENT_END });
    expect(await db.payment.count()).toBe(0);
    expect(cache.refresh).not.toHaveBeenCalled();
    expect(await findMessages(owner.email)).toHaveLength(0);
  });
});

// ─── Corrections, freezes, seats, and invites ───────────────────────────────

// Local midnights of Friday 4 December and Friday 11 December: a 7-day freeze from 4 December.
const DEC_4 = new Date("2026-12-03T22:00:00.000Z");
const DEC_11 = new Date("2026-12-10T22:00:00.000Z");
// The front-desk membership recorded at NOW runs three months, to closing time on 2 March; after
// the 7-day freeze, to closing time on 9 March.
const MAR_2 = new Date("2027-03-02T20:00:00.000Z");
const MAR_9 = new Date("2027-03-09T20:00:00.000Z");
const MISSING_ID = "0190f2a0-0000-7000-8000-000000000000";

const REFERENCE = "REF-SECRET-1";
const NOTE = "Front desk note text";
const INVITE_EMAIL = "partner-invite@example.test";

/**
 * A Couples membership recorded at the front desk now (reference and note on its payment), with a
 * partner seat, a pending invite, and a freeze requested for 4-10 December. The admin is signed in.
 */
async function recorded() {
  const admin = await signedInAdmin();
  const owner = await createUser({ name: "Sam Owner" });
  const plan = await createCouplesPlan({
    name: "Couples Basic 3 months",
    intervalMonths: 3,
    maxFreezeDaysPerYear: 30,
    priceCents: 5000,
  });
  const { membershipId, paymentId } = await createManualMembership({
    actorId: admin.id,
    userId: owner.id,
    planId: plan.id,
    method: "CASH",
    reference: REFERENCE,
    note: NOTE,
  });
  const partner = await createUser({ name: "Alex Partner" });
  const seat = await createSeat(membershipId, partner.id, { role: "PARTNER", joinedAt: NOW });
  const invite = await createMembershipInvite(membershipId, owner.id, { email: INVITE_EMAIL });
  const freeze = await createFreeze(membershipId, owner.id, { startsAt: DEC_4, endsAt: DEC_11 });
  return { admin, owner, plan, membershipId, paymentId, partner, seat, invite, freeze };
}

/** Every audit row's details, as one string to search. */
async function auditDetails(): Promise<string> {
  const rows = await db.auditLog.findMany({ select: { details: true } });
  return JSON.stringify(rows.map((row) => row.details));
}

const adminError = (code: Parameters<typeof membershipErrorResult>[0]["code"]) => membershipErrorResult({ code }, "admin");

describe("voidPaymentAction", () => {
  it("needs a reason, then stores the trimmed reason and cancels the membership it activated", async () => {
    const { admin, membershipId, paymentId } = await recorded();

    await expect(voidPaymentAction(IDLE, form({ paymentId, reason: "   " }))).resolves.toEqual({
      status: "error",
      fieldErrors: { reason: "Enter a reason" },
    });
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "SUCCEEDED" });
    expect(cache.refresh).not.toHaveBeenCalled();

    const result = await voidPaymentAction(IDLE, form({ paymentId, reason: "  Recorded twice  " }));

    expect(result).toEqual({ status: "success", message: "Payment voided. The membership is cancelled." });
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: "VOIDED",
      voidReason: "Recorded twice",
      voidedById: admin.id,
      voidedAt: NOW,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ status: "CANCELLED" });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("rolls the end back when voiding an extension", async () => {
    const { admin, membershipId } = await recorded();
    const { paymentId: extensionId } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });

    const result = await voidPaymentAction(IDLE, form({ paymentId: extensionId, reason: "Wrong member" }));

    expect(result).toEqual({ status: "success", message: "Payment voided. The membership's end moved back." });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({
      status: "ACTIVE",
      currentPeriodEnd: MAR_2,
    });
  });

  it("refuses a payment that isn't the membership's latest, and refreshes the page", async () => {
    const { admin, membershipId, paymentId } = await recorded();
    await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });

    await expect(voidPaymentAction(IDLE, form({ paymentId, reason: "Recorded twice" }))).resolves.toEqual(
      adminError("NOT_LATEST_PAYMENT"),
    );
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "SUCCEEDED", voidReason: null });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("explains a payment that no longer exists", async () => {
    await signedInAdmin();

    await expect(voidPaymentAction(IDLE, form({ paymentId: MISSING_ID, reason: "Recorded twice" }))).resolves.toEqual(
      adminError("PAYMENT_NOT_FOUND"),
    );
  });
});

describe("refundPaymentAction", () => {
  it("records 12.50 as 1250 cents with the reason, and leaves the membership as it is", async () => {
    const { admin, membershipId, paymentId } = await recorded();

    const result = await refundPaymentAction(IDLE, form({ paymentId, amount: "12.50", reason: " Goodwill " }));

    expect(result).toEqual({
      status: "success",
      message: `Refund of ${formatMoney(1250, "usd")} recorded. The membership stays as it is.`,
    });
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: "PARTIALLY_REFUNDED",
      amountRefundedCents: 1250,
      refundReason: "Goodwill",
      refundedById: admin.id,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ status: "ACTIVE", currentPeriodEnd: MAR_2 });
  });

  it("refunds the latest payment in full, which withdraws its period like a void", async () => {
    const { membershipId, paymentId } = await recorded();

    const result = await refundPaymentAction(IDLE, form({ paymentId, amount: "50", reason: "Changed their mind" }));

    expect(result).toEqual({ status: "success", message: expect.stringContaining("The membership is cancelled.") });
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "REFUNDED", amountRefundedCents: 5000 });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ status: "CANCELLED" });
  });

  it.each([
    ["more than the payment", "50.01"],
    ["three decimals", "12.345"],
    ["text", "twelve"],
    ["zero", "0"],
    ["a negative amount", "-5"],
    ["nothing", ""],
  ])("reports %s on the amount field and records nothing", async (_case, amount) => {
    const { paymentId } = await recorded();

    const result = await refundPaymentAction(IDLE, form({ paymentId, amount, reason: "Goodwill" }));

    expect(result.status).toBe("error");
    expect(result.message).toBeUndefined();
    expect(result.fieldErrors?.amount).toEqual(expect.any(String));
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "SUCCEEDED", amountRefundedCents: 0 });
  });

  it("needs a reason", async () => {
    const { paymentId } = await recorded();

    await expect(refundPaymentAction(IDLE, form({ paymentId, amount: "10", reason: "" }))).resolves.toEqual({
      status: "error",
      fieldErrors: { reason: "Enter a reason" },
    });
  });

  it("parses the amount in the payment's currency, never one sent with the form", async () => {
    const { paymentId } = await recorded();
    await db.payment.update({ where: { id: paymentId }, data: { currency: "jpy" } });

    const decimals = await refundPaymentAction(IDLE, form({ paymentId, amount: "12.50", currency: "usd", reason: "Goodwill" }));
    expect(decimals.fieldErrors?.amount).toBe("Enter an amount like 1250");

    await refundPaymentAction(IDLE, form({ paymentId, amount: "1250", currency: "usd", reason: "Goodwill" }));
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ amountRefundedCents: 1250, currency: "jpy" });
  });

  it("explains a payment that no longer exists", async () => {
    await signedInAdmin();

    await expect(refundPaymentAction(IDLE, form({ paymentId: MISSING_ID, amount: "10", reason: "Goodwill" }))).resolves.toEqual(
      adminError("PAYMENT_NOT_FOUND"),
    );
  });
});

describe("freeze decisions", () => {
  it("approves a request, which moves the end later by the freeze length", async () => {
    const { admin, membershipId, freeze } = await recorded();

    const result = await approveFreezeAction(IDLE, form({ freezeId: freeze.id }));

    expect(result).toEqual({ status: "success", message: expect.stringContaining("Freeze approved.") });
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({
      status: "APPROVED",
      decidedById: admin.id,
      decidedAt: NOW,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({
      currentPeriodEnd: MAR_9,
    });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("refuses an approval over the plan's cap, with the days left, and changes nothing", async () => {
    const { membershipId, owner, freeze } = await recorded();
    // 24 completed days in November plus the 7 requested make 31 of the plan's 30.
    await createFreeze(membershipId, owner.id, {
      status: "COMPLETED",
      startsAt: new Date("2026-10-31T22:00:00.000Z"),
      endsAt: new Date("2026-11-24T22:00:00.000Z"),
    });

    const result = await approveFreezeAction(IDLE, form({ freezeId: freeze.id }));

    expect(result).toEqual({
      status: "error",
      message: "Approving would go over the plan's 30 freeze days per 12 months (6 left for these dates).",
    });
    expect(result).toEqual(membershipErrorResult({ code: "FREEZE_LIMIT_REACHED", details: { daysLeft: 6, capDays: 30 } }, "admin"));
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({
      status: "REQUESTED",
      decidedById: null,
      decidedAt: null,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: MAR_2 });
  });

  it("refuses an approval once the plan no longer includes freezes, and changes nothing", async () => {
    const { plan, membershipId, freeze } = await recorded();
    await db.plan.update({ where: { id: plan.id }, data: { maxFreezeDaysPerYear: 0 } });

    await expect(approveFreezeAction(IDLE, form({ freezeId: freeze.id }))).resolves.toEqual(adminError("FREEZE_NOT_ON_PLAN"));
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "REQUESTED" });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: MAR_2 });
  });

  it("explains that a freeze which has started can no longer be approved", async () => {
    const { freeze } = await recorded();
    vi.setSystemTime(new Date(DEC_4.getTime() + HOUR));

    await expect(approveFreezeAction(IDLE, form({ freezeId: freeze.id }))).resolves.toEqual(adminError("FREEZE_STARTED"));
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "REQUESTED" });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("rejects with the trimmed optional reason", async () => {
    const { admin, membershipId, freeze } = await recorded();

    const result = await rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "  Peak season  " }));

    expect(result).toEqual({ status: "success", message: expect.stringContaining("Freeze rejected.") });
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({
      status: "REJECTED",
      reason: "Peak season",
      decidedById: admin.id,
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: MAR_2 });
  });

  it("rejects without a reason, storing none", async () => {
    const { freeze } = await recorded();

    await rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "   " }));

    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "REJECTED", reason: null });
  });

  it("reports a rejection reason with a link on the reason field", async () => {
    const { freeze } = await recorded();

    const result = await rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "See www.example.com" }));

    expect(result).toEqual({ status: "error", fieldErrors: { reason: expect.stringContaining("links") } });
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "REQUESTED" });
  });

  it("cancels an approved freeze, which moves the end back", async () => {
    const { membershipId, freeze } = await recorded();
    await approveFreezeAction(IDLE, form({ freezeId: freeze.id }));

    const result = await cancelFreezeAction(IDLE, form({ freezeId: freeze.id }));

    expect(result).toEqual({ status: "success", message: "Freeze cancelled. The membership's end moved back." });
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "CANCELLED" });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: MAR_2 });
  });
});

describe("freeze decision emails", () => {
  /** The one email the owner got. The action awaited the send, so it is already in Mailpit; real timers let the wait time out. */
  async function ownerEmail(to: string) {
    vi.useRealTimers();
    const messages = await waitForMessages(to);
    expect(messages).toHaveLength(1);
    const [message] = messages;
    return { subject: message.Subject, text: await readMessageText(message.ID) };
  }

  it("emails the owner the approval with the freeze dates and the new end", async () => {
    const { owner, freeze } = await recorded();

    await expect(approveFreezeAction(IDLE, form({ freezeId: freeze.id }))).resolves.toEqual({
      status: "success",
      message: "Freeze approved. The membership's end moved later by the freeze length.",
    });

    const email = await ownerEmail(owner.email);
    expect(email.subject).toBe("Your freeze is approved");
    expect(email.text).toContain("Hi Sam Owner,");
    expect(email.text).toContain("Your Couples Basic 3 months freeze is approved for 4 to 10 Dec 2026 (7 days).");
    expect(email.text).toContain("The last day of your membership is now 9 Mar 2027, until 22:00.");
    await deleteMessages(owner.email);
  });

  it("emails the owner the rejection with the reason when one is given", async () => {
    const { owner, freeze } = await recorded();

    await expect(rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "  Peak season  " }))).resolves.toEqual({
      status: "success",
      message: "Freeze rejected. The member sees it on their membership page.",
    });

    const email = await ownerEmail(owner.email);
    expect(email.subject).toBe("Your freeze request wasn't approved");
    expect(email.text).toContain("Your freeze request for 4 to 10 Dec 2026 (7 days) wasn't approved.");
    expect(email.text).toContain("Reason: Peak season");
    expect(email.text).toContain("The last day of your membership is still 2 Mar 2027, until 22:00.");
    await deleteMessages(owner.email);
  });

  it("leaves the reason line out of the rejection email when none is given", async () => {
    const { owner, freeze } = await recorded();

    await rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "" }));

    const email = await ownerEmail(owner.email);
    expect(email.text).toContain("wasn't approved.");
    expect(email.text).not.toContain("Reason:");
    await deleteMessages(owner.email);
  });

  it.each([
    ["approve", approveFreezeAction, "APPROVED", "Freeze approved. The membership's end moved later by the freeze length.", "freeze_approved", MAR_9],
    ["reject", rejectFreezeAction, "REJECTED", "Freeze rejected. The member sees it on their membership page.", "freeze_rejected", MAR_2],
  ] as const)(
    "%s stays a success when the email fails, says so, and logs one line without the address",
    async (_name, action, status, done, kind, end) => {
      const { owner, membershipId, freeze } = await recorded();
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
      transport.failure = () => Promise.reject(Object.assign(new Error(`Recipient ${owner.email} refused`), { code: "EENVELOPE", responseCode: 550 }));

      const result = await action(IDLE, form({ freezeId: freeze.id, reason: "Peak season" }));

      expect(result).toEqual({ status: "success", message: `${done} The email to the member could not be sent.` });
      expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status });
      expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: end });
      expect(cache.refresh).toHaveBeenCalledTimes(1);
      expect(logged).toHaveBeenCalledTimes(1);
      expect(logged.mock.calls[0]).toEqual(["[email] delivery failed", expect.objectContaining({ kind, responseCode: 550 })]);
      expect(JSON.stringify(logged.mock.calls)).not.toContain(owner.email);
      expect(await findMessages(owner.email)).toHaveLength(0);
    },
  );

  it("sends no email for an unverified owner, and the approval still applies", async () => {
    const { owner, membershipId, freeze } = await recorded();
    await db.user.update({ where: { id: owner.id }, data: { emailVerified: false } });

    await expect(approveFreezeAction(IDLE, form({ freezeId: freeze.id }))).resolves.toEqual({
      status: "success",
      message: "Freeze approved. The membership's end moved later by the freeze length.",
    });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toMatchObject({ currentPeriodEnd: MAR_9 });
    expect(await findMessages(owner.email)).toHaveLength(0);
  });
});

describe("adminRemovePartnerAction and adminRevokeInviteAction", () => {
  it("removes the partner, ending the seat now", async () => {
    const { seat } = await recorded();

    await expect(adminRemovePartnerAction(IDLE, form({ seatId: seat.id }))).resolves.toEqual({
      status: "success",
      message: expect.stringContaining("Partner removed."),
    });
    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: NOW });
  });

  it("emails the partner that the gym removed them", async () => {
    const { owner, partner, seat } = await recorded();

    await expect(adminRemovePartnerAction(IDLE, form({ seatId: seat.id }))).resolves.toEqual({
      status: "success",
      message: "Partner removed. The owner can invite someone else.",
    });

    vi.useRealTimers();
    const messages = await waitForMessages(partner.email);
    expect(messages).toHaveLength(1);
    expect(messages[0].Subject).toBe("Your shared membership has ended");
    const text = await readMessageText(messages[0].ID);
    expect(text).toContain("Hi Alex Partner,");
    expect(text).toContain("The gym removed you from the Couples Basic 3 months membership you shared with Sam Owner.");
    expect(await findMessages(owner.email)).toHaveLength(0);
    await deleteMessages(partner.email);
  });

  it("stays a success when the partner's email fails, says so, and logs one line without the address", async () => {
    const { partner, seat } = await recorded();
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = () => Promise.reject(Object.assign(new Error(`Recipient ${partner.email} refused`), { code: "EENVELOPE", responseCode: 550 }));

    await expect(adminRemovePartnerAction(IDLE, form({ seatId: seat.id }))).resolves.toEqual({
      status: "success",
      message: "Partner removed. The owner can invite someone else. The email to the partner could not be sent.",
    });

    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: NOW });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual([
      "[email] delivery failed",
      expect.objectContaining({ kind: "partner_seat_ended", responseCode: 550 }),
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(partner.email);
    expect(await findMessages(partner.email)).toHaveLength(0);
  });

  it("revokes a pending invite", async () => {
    const { admin, invite } = await recorded();

    await expect(adminRevokeInviteAction(IDLE, form({ inviteId: invite.id }))).resolves.toEqual({
      status: "success",
      message: expect.stringContaining("Invite withdrawn."),
    });
    expect(await db.membershipInvite.findUniqueOrThrow({ where: { id: invite.id } })).toMatchObject({
      status: "REVOKED",
      revokedById: admin.id,
    });
  });

  it("asks to reload when the seat id is stale", async () => {
    await signedInAdmin();

    await expect(adminRemovePartnerAction(IDLE, form({ seatId: "not-an-id" }))).resolves.toEqual({
      status: "error",
      message: expect.stringContaining("Reload the page"),
    });
  });
});

describe("audit details", () => {
  it("never hold reasons, notes, references, or emails", async () => {
    const { admin, membershipId, paymentId, freeze, invite, seat } = await recorded();
    await refundPaymentAction(IDLE, form({ paymentId, amount: "5", reason: "Refund reason text" }));
    const { paymentId: extensionId } = await extendFromCurrentEnd({
      actorId: admin.id,
      membershipId,
      method: "WHISH",
      reference: "REF-SECRET-2",
      note: "Extension note text",
    });
    await voidPaymentAction(IDLE, form({ paymentId: extensionId, reason: "Void reason text" }));
    await rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "Reject reason text" }));
    await adminRevokeInviteAction(IDLE, form({ inviteId: invite.id }));
    await adminRemovePartnerAction(IDLE, form({ seatId: seat.id }));

    const details = await auditDetails();
    expect(await db.auditLog.count()).toBeGreaterThanOrEqual(7);
    for (const text of [REFERENCE, "REF-SECRET-2", NOTE, "Extension note text", "Refund reason text", "Void reason text", "Reject reason text", INVITE_EMAIL, "@"]) {
      expect(details).not.toContain(text);
    }
  });
});

describe("every admin action, for someone without admin access", () => {
  const refused = (code: "FORBIDDEN" | "TWO_FACTOR_REQUIRED"): ActionResult => ({ status: "error", message: AUTH_ERROR_MESSAGES[code] });

  it.each<{ who: string; user: Parameters<typeof createUser>[0]; answer: ActionResult; ownerOrAdmin?: ActionResult; stale?: boolean }>([
    { who: "a member", user: { role: "MEMBER" }, answer: refused("FORBIDDEN") },
    { who: "a trainer", user: { role: "TRAINER" }, answer: refused("FORBIDDEN") },
    { who: "an admin without two-factor", user: { role: "ADMIN", twoFactorEnabled: false }, answer: refused("TWO_FACTOR_REQUIRED") },
    {
      // The session still says it is on, so only the services' own check of the locked row can refuse.
      who: "an admin who has just lost two-factor",
      user: { role: "ADMIN", twoFactorEnabled: false },
      stale: true,
      answer: membershipErrorResult({ code: "ACTOR_NOT_ADMIN" }, "admin"),
      ownerOrAdmin: membershipErrorResult({ code: "NOT_OWNER" }, "admin"),
    },
  ])("is refused for $who, nothing changes, and no email is sent", async ({ user, answer, ownerOrAdmin = answer, stale = false }) => {
    const { owner, membershipId, paymentId, partner, freeze, seat, invite } = await recorded();
    const actor = await createUser(user);
    signInAs(stale ? { ...actor, twoFactorEnabled: true } : actor);
    const before = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
    const auditRows = await db.auditLog.count();

    const attempts: [string, () => Promise<ActionResult>, ActionResult][] = [
      ["extend", () => extendMembershipAction(IDLE, extendForm(before)), answer],
      ["void", () => voidPaymentAction(IDLE, form({ paymentId, reason: "Recorded twice" })), answer],
      ["refund", () => refundPaymentAction(IDLE, form({ paymentId, amount: "10", reason: "Goodwill" })), answer],
      ["approve", () => approveFreezeAction(IDLE, form({ freezeId: freeze.id })), answer],
      ["reject", () => rejectFreezeAction(IDLE, form({ freezeId: freeze.id, reason: "No" })), answer],
      ["cancel", () => cancelFreezeAction(IDLE, form({ freezeId: freeze.id })), ownerOrAdmin],
      ["remove partner", () => adminRemovePartnerAction(IDLE, form({ seatId: seat.id })), ownerOrAdmin],
      ["revoke invite", () => adminRevokeInviteAction(IDLE, form({ inviteId: invite.id })), ownerOrAdmin],
    ];
    for (const [name, attempt, expected] of attempts) {
      expect([name, await attempt()]).toEqual([name, expected]);
    }

    expect(await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).toEqual(before);
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "SUCCEEDED", amountRefundedCents: 0 });
    expect(await db.payment.count()).toBe(1);
    expect(await db.membershipFreeze.findUniqueOrThrow({ where: { id: freeze.id } })).toMatchObject({ status: "REQUESTED" });
    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: null });
    expect(await db.membershipInvite.findUniqueOrThrow({ where: { id: invite.id } })).toMatchObject({ status: "PENDING" });
    expect(await db.auditLog.count()).toBe(auditRows);
    // A stale page is rendered again, which sends the admin to the setup.
    if (!stale) expect(cache.refresh).not.toHaveBeenCalled();
    expect(await findMessages(owner.email)).toHaveLength(0);
    expect(await findMessages(partner.email)).toHaveLength(0);
  });
});
