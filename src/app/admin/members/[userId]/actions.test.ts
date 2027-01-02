import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/memberships-ui/forms";
import { AUTH_ERROR_MESSAGES, membershipErrorResult } from "@/lib/memberships-ui/messages";
import { formatReceiptMoney } from "@/lib/money";
import { resetDatabase } from "../../../../../tests/support/database";
import {
  createCouplesPlan,
  createGymTrialPlan,
  createManualPayment,
  createOwnedMembership,
  createPlan,
  createSeat,
  createUser,
} from "../../../../../tests/support/factories";
import { deleteMessages, findMessages, readMessageHtml, readMessageText, waitForMessages } from "../../../../../tests/support/mailpit";
import { sessionUser, type SessionUserRow } from "../../../../../tests/support/session-user";
import { recordPaymentAction } from "./actions";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));
const request = vi.hoisted(() => ({ ip: null as string | null }));
const cache = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/cache", () => ({ refresh: cache.refresh }));

vi.mock("@/lib/request-ip", () => ({
  getRequestIp: async () => request.ip,
  getRequestIpHash: async () => (request.ip ? `hash:${request.ip}` : null),
}));

/** `failure(to)` returns a rejection to refuse that address, or nothing to let the email through. */
const transport = vi.hoisted(() => ({ failure: undefined as ((to: string) => Promise<void> | undefined) | undefined }));

vi.mock("@/lib/email/transports", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/transports")>();
  return {
    ...actual,
    smtpTransport: (options: Parameters<typeof actual.smtpTransport>[0]) => {
      const real = actual.smtpTransport(options);
      return { send: (email: Parameters<typeof real.send>[0]) => transport.failure?.(email.to) ?? real.send(email) };
    },
  };
});

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2). The gym is open 06:00-22:00 every day.
const NOW = new Date("2026-12-02T08:00:00.000Z");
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
  const admin = await createUser({ role: "ADMIN", name: "Front Desk" });
  signInAs(admin);
  return admin;
}

/** A member holding a running front-desk Basic membership (5 days ago to 25 days ahead). */
async function memberWithBasic() {
  const member = await createUser({ name: "Sam Member" });
  const basic = await createPlan({ name: "Basic", priceCents: 3000 });
  const membership = await createOwnedMembership(member, basic, { startsAt: at(-5 * DAY), currentPeriodEnd: at(25 * DAY) });
  return { member, basic, membership };
}

/** A member owning a running Couples membership with a partner seat; the partner has a fresh Mailpit address. */
async function memberWithCouplesPartner() {
  const member = await createUser({ name: "Sam Member" });
  const couples = await createCouplesPlan({ name: "Couples Basic" });
  const membership = await createOwnedMembership(member, couples, { startsAt: at(-5 * DAY), currentPeriodEnd: at(25 * DAY) });
  const partner = await createUser({ name: "Alex Partner", email: `partner-${randomUUID()}@example.test` });
  const seat = await createSeat(membership.id, partner.id, { role: "PARTNER", joinedAt: at(-DAY) });
  return { member, membership, partner, seat };
}

describe("recordPaymentAction", () => {
  it("records the plan's price, starts the membership, and refreshes the page", async () => {
    const admin = await signedInAdmin();
    const member = await createUser();
    const premium = await createPlan({ name: "Premium", priceCents: 5000 });

    const result = await recordPaymentAction(
      IDLE,
      form({ userId: member.id, planId: premium.id, method: "CASH", reference: " R-100 ", note: "Paid at the desk" }),
    );

    expect(result).toEqual({ status: "success", message: "Payment recorded. The membership has started." });
    const membership = await db.membership.findFirstOrThrow({ where: { ownerId: member.id } });
    expect(membership).toMatchObject({ planId: premium.id, source: "MANUAL", status: "ACTIVE", createdById: admin.id, startsAt: NOW });
    const payment = await db.payment.findFirstOrThrow({ where: { membershipId: membership.id } });
    expect(payment).toMatchObject({
      amountCents: 5000,
      currency: premium.currency,
      method: "CASH",
      reference: "R-100",
      note: "Paid at the desk",
      recordedById: admin.id,
      status: "SUCCEEDED",
    });
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: "payment.recorded" } });
    expect(audit.ipHash).toBe(`hash:${request.ip}`);
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("ignores an amount sent with the form", async () => {
    await signedInAdmin();
    const member = await createUser();
    const basic = await createPlan({ priceCents: 3000 });

    const data = form({ userId: member.id, planId: basic.id, method: "CASH" });
    data.set("amountCents", "1");
    await recordPaymentAction(IDLE, data);

    expect(await db.payment.findFirstOrThrow({ where: { userId: member.id } })).toMatchObject({ amountCents: 3000 });
  });

  it("supersedes a running Gym Trial without asking", async () => {
    await signedInAdmin();
    const member = await createUser();
    const trialPlan = await createGymTrialPlan({ name: "Gym Trial" });
    const trial = await createOwnedMembership(member, trialPlan, { source: "TRIAL", startsAt: at(-HOUR), currentPeriodEnd: at(10 * HOUR) });
    const basic = await createPlan({ name: "Basic" });

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }));

    expect(result).toEqual({ status: "success", message: expect.stringContaining("trial has ended") });
    expect(await db.membership.findUniqueOrThrow({ where: { id: trial.id } })).toMatchObject({ status: "CANCELLED", endedAt: NOW });
  });

  it("refuses an unconfirmed switch with the days it loses, changes nothing, and refreshes the options", async () => {
    await signedInAdmin();
    const { member, membership } = await memberWithBasic();
    const premium = await createPlan({ name: "Premium", priceCents: 5000 });

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH" }));

    expect(result).toEqual(
      membershipErrorResult(
        { code: "HAS_ACTIVE_BASE", details: { reason: "SWITCH_NEEDS_CONFIRMATION", remainingDays: 25, hasPartner: false } },
        "admin",
      ),
    );
    expect(result.message).toContain("25 days left will be lost");
    expect(await db.payment.count()).toBe(0);
    expect(await db.membership.count({ where: { ownerId: member.id } })).toBe(1);
    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({
      status: "ACTIVE",
      currentPeriodEnd: membership.currentPeriodEnd,
      endedAt: null,
    });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("names the partner in the switch copy", async () => {
    await signedInAdmin();
    const member = await createUser();
    const couples = await createCouplesPlan({ name: "Couples Basic" });
    const membership = await createOwnedMembership(member, couples, { startsAt: at(-5 * DAY), currentPeriodEnd: at(25 * DAY) });
    await createSeat(membership.id, (await createUser()).id, { role: "PARTNER", joinedAt: at(-DAY) });
    const premium = await createPlan({ name: "Premium" });

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH" }));

    expect(result.message).toContain("The partner will be removed.");
  });

  it("switches when the dialog's confirm sends confirmSwitch", async () => {
    await signedInAdmin();
    const { member, membership } = await memberWithBasic();
    const premium = await createPlan({ name: "Premium", priceCents: 5000 });

    const result = await recordPaymentAction(
      IDLE,
      form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" }),
    );

    expect(result).toEqual({ status: "success", message: expect.stringContaining("previous membership has ended") });
    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ status: "CANCELLED", endedAt: NOW });
    const next = await db.membership.findFirstOrThrow({ where: { ownerId: member.id, planId: premium.id } });
    expect(await db.payment.findFirstOrThrow({ where: { membershipId: next.id } })).toMatchObject({ amountCents: 5000 });
  });

  it("emails the partner whose seat a confirmed switch ended", async () => {
    await signedInAdmin();
    const { member, partner, seat } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });

    await expect(
      recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" })),
    ).resolves.toEqual({
      status: "success",
      message: "Payment recorded. The membership has started, and their previous membership has ended.",
    });

    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: NOW });
    vi.useRealTimers();
    const messages = await waitForMessages(partner.email);
    expect(messages).toHaveLength(1);
    expect(messages[0].Subject).toBe("Your shared membership has ended");
    const text = await readMessageText(messages[0].ID);
    expect(text).toContain("Hi Alex Partner,");
    expect(text).toContain("Sam Member's membership was changed to another plan at the front desk, so your partner seat ended today.");
    await deleteMessages(partner.email);
  });

  it("sends the member's receipt and the partner's notice for a confirmed switch", async () => {
    await signedInAdmin();
    const { member, partner } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });

    await recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" }));

    vi.useRealTimers();
    const [receipt] = await waitForMessages(member.email);
    const [notice] = await waitForMessages(partner.email);
    expect(receipt.Subject).toBe("Your payment receipt");
    expect(notice.Subject).toBe("Your shared membership has ended");
    expect(await findMessages(member.email)).toHaveLength(1);
    expect(await findMessages(partner.email)).toHaveLength(1);
    await deleteMessages(member.email);
    await deleteMessages(partner.email);
  });

  it("emails the member a receipt with the stored payment, and never the reference, note or recorder", async () => {
    const admin = await signedInAdmin();
    const member = await createUser({ name: "Sam Member" });
    const premium = await createPlan({ name: "Premium", priceCents: 5000 });

    await recordPaymentAction(
      IDLE,
      form({ userId: member.id, planId: premium.id, method: "WHISH", reference: "REF-SECRET-9", note: "Desk note text" }),
    );

    const payment = await db.payment.findFirstOrThrow({ where: { userId: member.id } });
    vi.useRealTimers();
    const messages = await waitForMessages(member.email);
    expect(messages).toHaveLength(1);
    expect(messages[0].Subject).toBe("Your payment receipt");
    const text = await readMessageText(messages[0].ID);
    const html = await readMessageHtml(messages[0].ID);
    expect(text).toContain("Hi Sam Member,");
    expect(text).toContain(payment.id);
    expect(text).toContain("Premium");
    expect(text).toContain(formatReceiptMoney(5000, premium.currency));
    expect(text).toContain("Whish");
    expect(text).toContain("Covers: 2 Dec 2026 to 2 Jan 2027");
    for (const body of [text, html]) {
      for (const secret of ["REF-SECRET-9", "Desk note text", admin.name, admin.email]) expect(body).not.toContain(secret);
    }
    await deleteMessages(member.email);
  });

  it("sends no receipt to a member who never verified their email, and the result is unchanged", async () => {
    await signedInAdmin();
    const member = await createUser({ emailVerified: false });
    const basic = await createPlan();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual({
      status: "success",
      message: "Payment recorded. The membership has started.",
    });

    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("stays a success when the receipt email fails, says so, and logs one line without the address", async () => {
    await signedInAdmin();
    const member = await createUser({ name: "Sam Member" });
    const basic = await createPlan({ name: "Basic" });
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = () => Promise.reject(Object.assign(new Error(`Recipient ${member.email} refused`), { code: "EENVELOPE", responseCode: 550 }));

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual({
      status: "success",
      message: "Payment recorded. The membership has started. The receipt email to the member could not be sent.",
    });

    expect(await db.payment.count({ where: { userId: member.id } })).toBe(1);
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual([
      "[email] delivery failed",
      expect.objectContaining({ kind: "payment_receipt", responseCode: 550 }),
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(member.email);
    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("names only the partner when only the partner's email fails on a switch, and the receipt arrives", async () => {
    await signedInAdmin();
    const { member, membership, partner } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = (to) =>
      to === partner.email
        ? Promise.reject(Object.assign(new Error(`Recipient ${to} refused`), { code: "EENVELOPE", responseCode: 550 }))
        : undefined;

    await expect(
      recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" })),
    ).resolves.toEqual({
      status: "success",
      message:
        "Payment recorded. The membership has started, and their previous membership has ended. The email to the partner could not be sent.",
    });

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ status: "CANCELLED" });
    expect(await db.membership.findFirstOrThrow({ where: { ownerId: member.id, planId: premium.id } })).toMatchObject({ status: "ACTIVE" });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual([
      "[email] delivery failed",
      expect.objectContaining({ kind: "partner_seat_ended", responseCode: 550 }),
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(partner.email);
    expect(await findMessages(partner.email)).toHaveLength(0);
    vi.useRealTimers();
    const receipts = await waitForMessages(member.email);
    expect(receipts.map((message) => message.Subject)).toEqual(["Your payment receipt"]);
    await deleteMessages(member.email);
  });

  it("names only the receipt when only the member's email fails on a switch, and the partner's notice arrives", async () => {
    await signedInAdmin();
    const { member, membership, partner } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = (to) =>
      to === member.email
        ? Promise.reject(Object.assign(new Error(`Recipient ${to} refused`), { code: "EENVELOPE", responseCode: 550 }))
        : undefined;

    await expect(
      recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" })),
    ).resolves.toEqual({
      status: "success",
      message:
        "Payment recorded. The membership has started, and their previous membership has ended. The receipt email to the member could not be sent.",
    });

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ status: "CANCELLED" });
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual([
      "[email] delivery failed",
      expect.objectContaining({ kind: "payment_receipt", responseCode: 550 }),
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(member.email);
    expect(await findMessages(member.email)).toHaveLength(0);
    vi.useRealTimers();
    const notices = await waitForMessages(partner.email);
    expect(notices.map((message) => message.Subject)).toEqual(["Your shared membership has ended"]);
    await deleteMessages(partner.email);
  });

  it("names both emails when both fail on a switch", async () => {
    await signedInAdmin();
    const { member } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    transport.failure = () => Promise.reject(Object.assign(new Error("refused"), { code: "EENVELOPE", responseCode: 550 }));

    await expect(
      recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" })),
    ).resolves.toEqual({
      status: "success",
      message:
        "Payment recorded. The membership has started, and their previous membership has ended. The emails to the member and the partner could not be sent.",
    });
  });

  it("sends no email for an unconfirmed switch, which changes nothing", async () => {
    await signedInAdmin();
    const { member, partner, seat } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH" }));

    expect(result.status).toBe("error");
    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: null });
    expect(await findMessages(partner.email)).toHaveLength(0);
    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("treats any other confirmSwitch value as a stale page", async () => {
    await signedInAdmin();
    const { member } = await memberWithBasic();
    const premium = await createPlan({ name: "Premium" });

    const result = await recordPaymentAction(
      IDLE,
      form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "false" }),
    );

    expect(result).toMatchObject({ status: "error", message: expect.any(String) });
    expect(result.fieldErrors).toBeUndefined();
    expect(await db.membership.count({ where: { ownerId: member.id } })).toBe(1);
  });

  it("points a same-plan payment to Extend", async () => {
    await signedInAdmin();
    const { member, basic } = await memberWithBasic();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual(
      membershipErrorResult({ code: "SAME_PLAN" }, "admin"),
    );
    expect(await db.payment.count()).toBe(0);
  });

  it("reports a note with an email address on the note field", async () => {
    await signedInAdmin();
    const member = await createUser();
    const basic = await createPlan();

    const result = await recordPaymentAction(
      IDLE,
      form({ userId: member.id, planId: basic.id, method: "CASH", note: "Receipt sent to sam@example.com" }),
    );

    expect(result).toEqual({ status: "error", fieldErrors: { note: expect.stringContaining("email addresses") } });
    expect(await db.payment.count()).toBe(0);
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("reports a missing plan and method on their fields", async () => {
    await signedInAdmin();
    const member = await createUser();

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: "", method: "" }));

    expect(result).toEqual({
      status: "error",
      fieldErrors: { planId: "Choose a plan", method: "Choose a payment method" },
    });
  });

  it("reports a reference already recorded for the method on the reference field", async () => {
    const admin = await signedInAdmin();
    const { membership } = await memberWithBasic();
    await createManualPayment(membership, admin.id, { method: "WHISH", reference: "TX-42" });
    const member = await createUser();
    const basic = await createPlan();

    const result = await recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "WHISH", reference: "TX-42" }));

    expect(result).toEqual(membershipErrorResult({ code: "DUPLICATE_REFERENCE" }, "admin"));
    expect(result.fieldErrors?.reference).toBeDefined();
    expect(await db.membership.count({ where: { ownerId: member.id } })).toBe(0);
  });

  it.each<Role>(["MEMBER", "TRAINER"])("refuses a %s and records nothing", async (role) => {
    const actor = await createUser({ role });
    signInAs(actor);
    const member = await createUser();
    const basic = await createPlan();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual({
      status: "error",
      message: AUTH_ERROR_MESSAGES.FORBIDDEN,
    });
    expect(await db.membership.count()).toBe(0);
    expect(await db.payment.count()).toBe(0);
    expect(cache.refresh).not.toHaveBeenCalled();
    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("refuses a member or trainer a confirmed switch; the partner keeps the seat and gets no email", async () => {
    const { member, membership, partner, seat } = await memberWithCouplesPartner();
    const premium = await createPlan({ name: "Premium" });

    for (const role of ["MEMBER", "TRAINER"] as const) {
      signInAs(await createUser({ role }));
      await expect(
        recordPaymentAction(IDLE, form({ userId: member.id, planId: premium.id, method: "CASH", confirmSwitch: "true" })),
      ).resolves.toEqual({ status: "error", message: AUTH_ERROR_MESSAGES.FORBIDDEN });
    }

    expect(await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).toMatchObject({ status: "ACTIVE" });
    expect(await db.membershipMember.findUniqueOrThrow({ where: { id: seat.id } })).toMatchObject({ endedAt: null });
    expect(await findMessages(partner.email)).toHaveLength(0);
    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("refuses a signed-out visitor", async () => {
    await expect(recordPaymentAction(IDLE, form({}))).resolves.toEqual({
      status: "error",
      message: AUTH_ERROR_MESSAGES.UNAUTHENTICATED,
    });
  });

  it("refuses a session whose admin role was removed in the meantime", async () => {
    await createUser({ role: "ADMIN" });
    const admin = await signedInAdmin();
    await db.user.update({ where: { id: admin.id }, data: { role: "MEMBER" } });
    const member = await createUser();
    const basic = await createPlan();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual(
      membershipErrorResult({ code: "ACTOR_NOT_ADMIN" }, "admin"),
    );
    expect(await db.payment.count()).toBe(0);
  });

  it("refuses an admin without two-factor and records nothing", async () => {
    signInAs(await createUser({ role: "ADMIN", twoFactorEnabled: false }));
    const member = await createUser();
    const basic = await createPlan();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual({
      status: "error",
      message: AUTH_ERROR_MESSAGES.TWO_FACTOR_REQUIRED,
    });
    expect(await db.membership.count()).toBe(0);
    expect(await db.payment.count()).toBe(0);
    expect(cache.refresh).not.toHaveBeenCalled();
    expect(await findMessages(member.email)).toHaveLength(0);
  });

  it("refuses an admin whose two-factor was turned off in the meantime", async () => {
    const admin = await signedInAdmin();
    await db.user.update({ where: { id: admin.id }, data: { twoFactorEnabled: false } });
    const member = await createUser();
    const basic = await createPlan();

    await expect(recordPaymentAction(IDLE, form({ userId: member.id, planId: basic.id, method: "CASH" }))).resolves.toEqual(
      membershipErrorResult({ code: "ACTOR_NOT_ADMIN" }, "admin"),
    );
    expect(await db.payment.count()).toBe(0);
  });
});
