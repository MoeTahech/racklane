import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addDaysToDate, localDateOf, startOfZonedDay, zonedToInstant, type LocalDate } from "@/lib/time";
import { resetDatabase } from "../../../../tests/support/database";
import {
  createClassPackPlan,
  createClassTrialPlan,
  createCouplesPlan,
  createDayPassPlan,
  createFreeze,
  createGymTrialPlan,
  createManualPayment,
  createOwnedMembership,
  createPlan,
  createSeat,
  createThreeMonthPlan,
  createUser,
} from "../../../../tests/support/factories";
import { deleteMessages, findMessages, readMessageText, waitForMessages } from "../../../../tests/support/mailpit";
import { extendFromCurrentEnd } from "../../../../tests/support/memberships";
import { voidPayment } from "./corrections";
import { approveFreeze } from "./freezes";
import {
  claimReminder,
  findReminderCandidates,
  runMembershipReminders,
  type MembershipEndingEvent,
  type RunMembershipRemindersInput,
} from "./reminders";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TZ = "Asia/Beirut";

// Tuesday 22 December 2026, 10:00 in Beirut (UTC+2). The gym is open 06:00-22:00 every day.
const NOW = new Date("2026-12-22T08:00:00.000Z");
const TODAY = localDateOf(NOW, TZ);

/** The gym's closing time `daysAhead` local days after `from`: a period end whose last day is that day. */
function closingOn(daysAhead: number, from: LocalDate = TODAY): Date {
  return zonedToInstant({ ...addDaysToDate(from, daysAhead), minute: 22 * 60 }, TZ);
}

function midnightOf(daysAhead: number): Date {
  return startOfZonedDay(addDaysToDate(TODAY, daysAhead), TZ);
}

let sent: MembershipEndingEvent[] = [];
const recordingSend = vi.fn(async (event: MembershipEndingEvent) => {
  sent.push(event);
  return true;
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  sent = [];
  recordingSend.mockClear();
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: TZ, capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function run(overrides: Partial<RunMembershipRemindersInput> = {}) {
  return runMembershipReminders({ now: new Date(), limit: 100, deadlineMs: 75_000, send: recordingSend, ...overrides });
}

type MembershipOptions = Parameters<typeof createOwnedMembership>[2];

/** A running manual monthly membership whose period ends at `end`, with its owner. */
async function membershipEnding(
  end: Date,
  options: { plan?: Awaited<ReturnType<typeof createPlan>>; owner?: Awaited<ReturnType<typeof createUser>> } & MembershipOptions = {},
) {
  const { plan: givenPlan, owner: givenOwner, ...overrides } = options;
  const owner = givenOwner ?? (await createUser());
  const plan = givenPlan ?? (await createPlan());
  const startsAt = new Date(Math.min(end.getTime(), NOW.getTime()) - 27 * DAY);
  const membership = await createOwnedMembership(owner, plan, { startsAt, currentPeriodEnd: end, ...overrides });
  return { owner, plan, membership };
}

function reminderRows() {
  return db.membershipReminder.findMany({ orderBy: [{ periodEnd: "asc" }, { userId: "asc" }] });
}

function sentEnds() {
  return sent.map((event) => event.periodEnd.toISOString()).sort();
}

describe("which days count", () => {
  it("sends for last days 0 to 3 ahead and not for day 4", async () => {
    for (const days of [0, 1, 2, 3, 4]) await membershipEnding(closingOn(days));

    const counts = await run();

    expect(counts).toEqual({ candidates: 4, sent: 4, failed: 0, skipped: 0, pendingUnknown: 0, remaining: 0 });
    expect(sentEnds()).toEqual([0, 1, 2, 3].map((days) => closingOn(days).toISOString()));
    const rows = await reminderRows();
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row).toMatchObject({ status: "SENT", attempts: 1, claimedAt: NOW, sentAt: NOW, createdAt: NOW });
    }
  });

  it("maps a midnight end to the day before", async () => {
    await membershipEnding(midnightOf(4));
    await membershipEnding(midnightOf(5));

    await run();

    expect(sentEnds()).toEqual([midnightOf(4).toISOString()]);
  });

  it("counts local days across the change to summer time in Beirut", async () => {
    // Friday 26 March 2027, 10:00 in Beirut (UTC+2); clocks go forward at midnight on Sunday 28 March.
    const now = new Date("2027-03-26T08:00:00.000Z");
    vi.setSystemTime(now);
    const today = localDateOf(now, TZ);
    const dayThree = closingOn(3, today);
    expect(dayThree).toEqual(new Date("2027-03-29T19:00:00.000Z"));
    const nightAfterDayThree = new Date("2027-03-29T21:30:00.000Z"); // 00:30 on Tuesday 30 March, day 4

    for (const end of [closingOn(2, today), dayThree, closingOn(4, today), nightAfterDayThree]) await membershipEnding(end);

    await run();

    expect(sentEnds()).toEqual([closingOn(2, today), dayThree].map((end) => end.toISOString()));
  });
});

describe("which memberships count", () => {
  it("skips trials, Day Pass, Class Pack, Stripe, ended, overdue and cancelled memberships", async () => {
    const end = closingOn(2);
    const { membership: included } = await membershipEnding(end);
    await membershipEnding(end, { plan: await createGymTrialPlan(), source: "TRIAL" });
    await membershipEnding(end, { plan: await createClassTrialPlan(), source: "TRIAL" });
    await membershipEnding(end, { plan: await createDayPassPlan() });
    await membershipEnding(end, { plan: await createClassPackPlan() });
    await membershipEnding(end, { source: "STRIPE" });
    await membershipEnding(end, { status: "EXPIRED" });
    await membershipEnding(end, { status: "CANCELLED" });
    await membershipEnding(new Date(NOW.getTime() - HOUR));

    const counts = await run();

    expect(counts).toMatchObject({ candidates: 1, sent: 1 });
    expect(sent).toHaveLength(1);
    expect((await reminderRows()).map((row) => row.membershipId)).toEqual([included.id]);
  });

  it("sends the owner and the open partner seat their own wording, and nothing to a former partner", async () => {
    const owner = await createUser({ name: "Alex Owner" });
    const partner = await createUser({ name: "Jo Partner" });
    const formerPartner = await createUser();
    const end = closingOn(2);
    const { membership } = await membershipEnding(end, { owner, plan: await createCouplesPlan({ name: "Couples" }) });
    await createSeat(membership.id, formerPartner.id, { role: "PARTNER", joinedAt: new Date(NOW.getTime() - 20 * DAY), endedAt: new Date(NOW.getTime() - 10 * DAY) });
    await createSeat(membership.id, partner.id, { role: "PARTNER", joinedAt: new Date(NOW.getTime() - 5 * DAY) });

    try {
      const counts = await runMembershipReminders({ now: new Date(), limit: 100, deadlineMs: 75_000 });

      expect(counts).toMatchObject({ candidates: 2, sent: 2, failed: 0 });
      const [toOwner] = await waitForMessages(owner.email);
      const [toPartner] = await waitForMessages(partner.email);
      expect(toOwner.Subject).toBe("Your membership ends on 24 Dec 2026");
      expect(toPartner.Subject).toBe("Your membership ends on 24 Dec 2026");
      expect(await readMessageText(toOwner.ID)).toContain(
        "The last day of your Couples membership is 24 Dec 2026, until 22:00. To keep access, renew at the front desk before then.",
      );
      expect(await readMessageText(toPartner.ID)).toContain(
        "The last day of the Couples membership you share with Alex Owner is 24 Dec 2026, until 22:00. Alex Owner can renew it at the front desk.",
      );
      expect(await findMessages(formerPartner.email)).toHaveLength(0);
    } finally {
      await deleteMessages(owner.email);
      await deleteMessages(partner.email);
    }
  });

  it("skips unverified and anonymized recipients", async () => {
    await membershipEnding(closingOn(2), { owner: await createUser({ emailVerified: false }) });
    await membershipEnding(closingOn(2), { owner: await createUser({ anonymizedAt: new Date(NOW.getTime() - DAY) }) });

    expect(await run()).toMatchObject({ candidates: 0, sent: 0 });
    expect(await reminderRows()).toHaveLength(0);
  });
});

describe("runs that repeat or overlap", () => {
  it("sends nothing on a second run", async () => {
    await membershipEnding(closingOn(2));

    expect(await run()).toMatchObject({ candidates: 1, sent: 1 });
    expect(await run()).toEqual({ candidates: 0, sent: 0, failed: 0, skipped: 0, pendingUnknown: 0, remaining: 0 });
    expect(recordingSend).toHaveBeenCalledTimes(1);
  });

  it("sends each reminder once when two runs overlap", async () => {
    const partner = await createUser();
    const { owner, membership } = await membershipEnding(closingOn(1), { plan: await createCouplesPlan() });
    await createSeat(membership.id, partner.id, { role: "PARTNER", joinedAt: new Date(NOW.getTime() - 5 * DAY) });
    const { owner: other } = await membershipEnding(closingOn(3));
    const recipients = [owner.email, partner.email, other.email];

    try {
      const input = { now: new Date(), limit: 100, deadlineMs: 75_000 };
      const results = await Promise.all([runMembershipReminders(input), runMembershipReminders(input)]);

      expect(results[0].sent + results[1].sent).toBe(3);
      expect(results.every((counts) => counts.failed === 0)).toBe(true);
      for (const to of recipients) {
        await waitForMessages(to);
        expect(await findMessages(to)).toHaveLength(1);
      }
      expect((await reminderRows()).map((row) => row.status)).toEqual(["SENT", "SENT", "SENT"]);
    } finally {
      for (const to of recipients) await deleteMessages(to);
    }
  });
});

describe("changes to the period end", () => {
  async function paidMembershipEnding(end: Date, plan?: Awaited<ReturnType<typeof createPlan>>) {
    const admin = await createUser({ role: "ADMIN" });
    const created = await membershipEnding(end, { plan });
    const payment = await createManualPayment(created.membership, admin.id);
    return { admin, payment, ...created };
  }

  function extend(adminId: string, membershipId: string) {
    return extendFromCurrentEnd({ actorId: adminId, membershipId, method: "CASH", ipHash: "ip" });
  }

  it("sends nothing for the old end after an extension, and reminds near the new end", async () => {
    const { admin, membership } = await paidMembershipEnding(closingOn(2));
    const { newEnd } = await extend(admin.id, membership.id);
    expect(newEnd).toEqual(new Date("2027-01-24T20:00:00.000Z"));

    expect(await run()).toMatchObject({ candidates: 0, sent: 0 });

    vi.setSystemTime(new Date("2027-01-22T08:00:00.000Z"));
    expect(await run()).toMatchObject({ candidates: 1, sent: 1 });
    expect(sentEnds()).toEqual([newEnd.toISOString()]);
  });

  it("reminds at the shifted end after an approved freeze", async () => {
    const { admin, owner, membership } = await paidMembershipEnding(closingOn(10), await createThreeMonthPlan());
    const freeze = await createFreeze(membership.id, owner.id, { startsAt: midnightOf(3), endsAt: midnightOf(8) });
    const { periodShift } = await approveFreeze({ actorId: admin.id, freezeId: freeze.id, ipHash: "ip" });
    expect(periodShift?.newEnd).toEqual(closingOn(15));

    vi.setSystemTime(new Date(NOW.getTime() + 8 * DAY));
    expect(await run()).toMatchObject({ candidates: 0, sent: 0 });

    vi.setSystemTime(new Date(NOW.getTime() + 12 * DAY));
    await run();
    expect(sentEnds()).toEqual([closingOn(15).toISOString()]);
  });

  it("sends nothing when a void rolls the end back to an end that already had its reminder", async () => {
    const { admin, membership } = await paidMembershipEnding(closingOn(2));
    expect(await run()).toMatchObject({ sent: 1 });
    const { paymentId } = await extend(admin.id, membership.id);
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded by mistake", ipHash: "ip" });
    expect((await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).currentPeriodEnd).toEqual(closingOn(2));

    expect(await run()).toMatchObject({ candidates: 0, sent: 0 });
    expect(recordingSend).toHaveBeenCalledTimes(1);
  });

  it("sends the reminder when a void rolls the end back to an end that never had one", async () => {
    const { admin, membership } = await paidMembershipEnding(closingOn(2));
    const { paymentId } = await extend(admin.id, membership.id);
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded by mistake", ipHash: "ip" });

    expect(await run()).toMatchObject({ candidates: 1, sent: 1 });
    expect(sentEnds()).toEqual([closingOn(2).toISOString()]);
  });
});

describe("claimReminder checks again under the locks", () => {
  async function couplesCandidates() {
    const owner = await createUser({ name: "Alex Owner" });
    const partner = await createUser({ name: "Jo Partner" });
    const { membership } = await membershipEnding(closingOn(2), { owner, plan: await createCouplesPlan({ name: "Couples" }) });
    await createSeat(membership.id, partner.id, { role: "PARTNER", joinedAt: new Date(NOW.getTime() - 5 * DAY) });
    const { candidates } = await findReminderCandidates(NOW);
    const forUser = (userId: string) => {
      const candidate = candidates.find((row) => row.userId === userId);
      if (!candidate) throw new Error("missing candidate");
      return candidate;
    };
    return { owner, partner, membership, ownerCandidate: forUser(owner.id), partnerCandidate: forUser(partner.id) };
  }

  it("skips a partner removed after the candidates were found", async () => {
    const { partner, membership, partnerCandidate } = await couplesCandidates();
    await db.membershipMember.updateMany({ where: { membershipId: membership.id, userId: partner.id }, data: { endedAt: NOW } });

    expect(await claimReminder(partnerCandidate, NOW)).toBeNull();
    expect(await reminderRows()).toHaveLength(0);
  });

  it("skips a recipient anonymized after the candidates were found", async () => {
    const { partner, partnerCandidate } = await couplesCandidates();
    await db.user.update({ where: { id: partner.id }, data: { anonymizedAt: NOW } });

    expect(await claimReminder(partnerCandidate, NOW)).toBeNull();
    expect(await reminderRows()).toHaveLength(0);
  });

  it("skips an end that moved after the candidates were found", async () => {
    const { membership, ownerCandidate } = await couplesCandidates();
    await db.membership.update({ where: { id: membership.id }, data: { currentPeriodEnd: closingOn(3) } });

    expect(await claimReminder(ownerCandidate, NOW)).toBeNull();
    expect(await reminderRows()).toHaveLength(0);
  });

  it("builds the email from the locked rows", async () => {
    const { owner, partner, membership, partnerCandidate } = await couplesCandidates();
    await db.user.update({ where: { id: owner.id }, data: { name: "Alex Renamed" } });
    await db.user.update({ where: { id: partner.id }, data: { name: "Jo Renamed" } });

    const claim = await claimReminder(partnerCandidate, NOW);

    expect(claim?.event).toEqual({
      kind: "membership_ending",
      seat: "partner",
      recipient: { email: partner.email, name: "Jo Renamed" },
      ownerName: "Alex Renamed",
      planName: "Couples",
      periodEnd: closingOn(2),
      timeZone: TZ,
    });
    expect(await reminderRows()).toMatchObject([
      { id: claim?.reminderId, membershipId: membership.id, userId: partner.id, status: "PENDING", attempts: 1, sentAt: null },
    ]);
  });
});

describe("a run in parallel with an extension", () => {
  /** Sessions of this database waiting for a lock. */
  async function lockWaiters(): Promise<number> {
    const [row] = await db.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'
    `;
    return row.count;
  }

  async function untilLockWaiters(count: number): Promise<void> {
    while ((await lockWaiters()) < count) await new Promise((resolve) => setTimeout(resolve, 10));
  }

  /**
   * Holds the membership row lock until released, so both sides queue on it in a known order: the
   * first one started takes the row first when the gate opens. With the claim locking the
   * membership before the user, "reminder first" deadlocks (40P01) every time.
   */
  async function membershipGate(membershipId: string) {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    const done = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM memberships WHERE id = ${membershipId}::uuid FOR UPDATE`;
        locked();
        await released;
      },
      { timeout: 30_000 },
    );
    await isLocked;
    return { open: async () => (release(), await done) };
  }

  it.each(["reminder", "extension"] as const)(
    "completes without a deadlock when the %s queues first, and the reminder matches the end that won",
    async (first) => {
      const admin = await createUser({ role: "ADMIN" });
      const { membership } = await membershipEnding(closingOn(2));
      await createManualPayment(membership, admin.id);
      const log = vi.spyOn(console, "error");
      const extend = () => extendFromCurrentEnd({ actorId: admin.id, membershipId: membership.id, method: "CASH", ipHash: "ip" });

      const gate = await membershipGate(membership.id);
      const firstSide = first === "reminder" ? run() : extend();
      await untilLockWaiters(1);
      const secondSide = first === "reminder" ? extend() : run();
      await untilLockWaiters(2);
      await gate.open();
      const results = await Promise.allSettled([firstSide, secondSide]);

      expect(log).not.toHaveBeenCalled();
      expect(results.flatMap((result) => (result.status === "rejected" ? [String(result.reason)] : []))).toEqual([]);
      const newEnd = new Date("2027-01-24T20:00:00.000Z");
      expect((await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).currentPeriodEnd).toEqual(newEnd);
      const rows = await reminderRows();
      if (first === "reminder") {
        expect(results[0]).toMatchObject({ value: { sent: 1, failed: 0 } });
        expect(rows).toMatchObject([{ periodEnd: closingOn(2), status: "SENT" }]);
        expect(sentEnds()).toEqual([closingOn(2).toISOString()]);
      } else {
        expect(results[1]).toMatchObject({ value: { candidates: 1, sent: 0, failed: 0, skipped: 1 } });
        expect(rows).toHaveLength(0);
      }
    },
  );
});

describe("failures", () => {
  it("marks a failed send FAILED and retries it on later runs, up to 3 attempts", async () => {
    await membershipEnding(closingOn(3));
    const failingSend = vi.fn(async () => false);

    for (const attempts of [1, 2, 3]) {
      expect(await run({ send: failingSend })).toMatchObject({ candidates: 1, failed: 1, sent: 0 });
      expect(await reminderRows()).toMatchObject([{ status: "FAILED", attempts, sentAt: null }]);
    }
    expect(await run({ send: failingSend })).toMatchObject({ candidates: 0, failed: 0 });
    expect(failingSend).toHaveBeenCalledTimes(3);
  });

  it("records SENT when a retry succeeds", async () => {
    await membershipEnding(closingOn(3));

    await run({ send: async () => false });
    vi.setSystemTime(new Date(NOW.getTime() + DAY));
    expect(await run()).toMatchObject({ candidates: 1, sent: 1 });
    expect(await reminderRows()).toMatchObject([{ status: "SENT", attempts: 2, claimedAt: new Date(NOW.getTime() + DAY) }]);
  });

  it("does not retry a PENDING row left by another run, and counts it", async () => {
    const { owner, membership } = await membershipEnding(closingOn(2));
    await db.membershipReminder.create({
      data: { membershipId: membership.id, userId: owner.id, periodEnd: closingOn(2), status: "PENDING", attempts: 1, claimedAt: NOW, createdAt: NOW },
    });

    expect(await run()).toEqual({ candidates: 0, sent: 0, failed: 0, skipped: 0, pendingUnknown: 1, remaining: 0 });
    expect(recordingSend).not.toHaveBeenCalled();
  });

  it("counts and logs an error while claiming one candidate, and goes on with the next", async () => {
    const { owner } = await membershipEnding(closingOn(1));
    await membershipEnding(closingOn(2));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(db, "$transaction").mockRejectedValueOnce(Object.assign(new Error(`lock failed for ${owner.email}`), { code: "P2034" }));

    expect(await run()).toMatchObject({ candidates: 2, sent: 1, failed: 1, skipped: 0 });
    expect(sentEnds()).toEqual([closingOn(2).toISOString()]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("[reminders] claim failed", { name: "Error", code: "P2034" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
  });

  it("keeps the row PENDING and never sends again when the email went out but saving SENT failed", async () => {
    const { owner } = await membershipEnding(closingOn(1));
    await membershipEnding(closingOn(2));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(db.membershipReminder, "updateMany").mockRejectedValueOnce(new Error(`update failed for ${owner.email}`));

    expect(await run()).toMatchObject({ candidates: 2, sent: 1, failed: 1 });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("[reminders] record failed", { name: "Error", code: undefined });
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
    expect((await reminderRows()).map((row) => [row.userId, row.status])).toEqual([
      [owner.id, "PENDING"],
      [expect.any(String), "SENT"],
    ]);

    expect(await run()).toMatchObject({ candidates: 0, sent: 0, pendingUnknown: 1 });
    expect(recordingSend).toHaveBeenCalledTimes(2);
  });

  it("records the outcome only on a row that is still PENDING", async () => {
    await membershipEnding(closingOn(2));
    const send = vi.fn(async () => {
      await db.membershipReminder.updateMany({ data: { status: "SENT", sentAt: NOW } });
      return false;
    });

    await run({ send });

    expect(await reminderRows()).toMatchObject([{ status: "SENT", sentAt: NOW }]);
  });
});

describe("limit and deadline", () => {
  it("stops at the limit, earliest end first, and leaves the rest for the next run", async () => {
    for (const days of [2, 0, 1]) await membershipEnding(closingOn(days));

    expect(await run({ limit: 2 })).toMatchObject({ candidates: 3, sent: 2, remaining: 1 });
    expect(sentEnds()).toEqual([closingOn(0), closingOn(1)].map((end) => end.toISOString()));

    expect(await run({ limit: 2 })).toMatchObject({ candidates: 1, sent: 1, remaining: 0 });
    expect(sentEnds()).toEqual([0, 1, 2].map((days) => closingOn(days).toISOString()));
  });

  it("stops claiming at the deadline and leaves the rest for the next run", async () => {
    for (const days of [0, 1, 2]) await membershipEnding(closingOn(days));
    let elapsed = 0;
    vi.spyOn(performance, "now").mockImplementation(() => elapsed);
    const slowSend = vi.fn(async () => {
      elapsed += 1_000;
      return true;
    });

    expect(await run({ deadlineMs: 1_000, send: slowSend })).toMatchObject({ candidates: 3, sent: 1, remaining: 2 });
    expect(await run({ deadlineMs: 1_000, send: slowSend })).toMatchObject({ candidates: 2, sent: 1, remaining: 1 });
  });
});
