import "server-only";
import { db } from "@/lib/db";
import { notify, type NotificationEvent } from "@/lib/notifications";
import { addDaysToDate, localDateOf, localDaysBetween, startOfZonedDay } from "@/lib/time";
import type { Plan } from "@/generated/prisma/client";
import { getGymClock, lockMemberships, lockUsers, notificationRecipient } from "./internal";
import { isOverdue, periodLastDay, type MembershipState } from "./rules";

/** Reminders go out when the period's last local day is at most this many days ahead (decision 6). */
export const REMINDER_WINDOW_DAYS = 3;
/** A reminder is sent at most this many times (decision 7); matches `membership_reminders_attempts_check`. */
export const MAX_REMINDER_ATTEMPTS = 3;

export type ReminderCandidate = { membershipId: string; userId: string; periodEnd: Date };

export type ReminderCandidates = {
  /** Earliest end first, so a run cut short by its limit or deadline sends the most urgent ones. */
  candidates: ReminderCandidate[];
  /** Keys in the window held by a `PENDING` row: a run that died or is still running; not retried. */
  pendingUnknown: number;
};

export type MembershipEndingEvent = Extract<NotificationEvent, { kind: "membership_ending" }>;

export type ReminderClaim = { reminderId: string; event: MembershipEndingEvent };

export type SendReminder = (event: MembershipEndingEvent) => Promise<boolean>;

export type RunMembershipRemindersInput = {
  now: Date;
  /** The most reminders one run claims. */
  limit: number;
  /** Real elapsed time after which the run stops claiming. */
  deadlineMs: number;
  /** Sends the email; resolves to whether it was sent and never throws (`notify`). */
  send?: SendReminder;
};

export type MembershipReminderCounts = {
  candidates: number;
  sent: number;
  failed: number;
  skipped: number;
  pendingUnknown: number;
  /** Candidates left for the next run by the limit or the deadline. */
  remaining: number;
};

/**
 * Whether a membership gets an ending reminder at `now` (decision 6): a running manual membership on
 * a recurring base plan whose period's last local day is today to `REMINDER_WINDOW_DAYS` days ahead.
 */
function isReminderDue(membership: MembershipState & { plan: Pick<Plan, "type" | "billing"> }, now: Date, timeZone: string): boolean {
  if (membership.status !== "ACTIVE" || isOverdue(membership, now)) return false;
  if (membership.source !== "MANUAL" || membership.plan.type !== "BASE" || membership.plan.billing !== "RECURRING") return false;
  const daysAhead = localDaysBetween(localDateOf(now, timeZone), periodLastDay(membership.currentPeriodEnd, timeZone));
  return daysAhead >= 0 && daysAhead <= REMINDER_WINDOW_DAYS;
}

function reminderKey({ membershipId, userId, periodEnd }: ReminderCandidate): string {
  return `${membershipId}|${userId}|${periodEnd.toISOString()}`;
}

/**
 * The open owner and partner seats of memberships due a reminder at `now`, without keys already
 * `SENT`, held by a `PENDING` row, or `FAILED` `MAX_REMINDER_ATTEMPTS` times. Not locked:
 * `claimReminder` checks everything again.
 */
export async function findReminderCandidates(now: Date): Promise<ReminderCandidates> {
  const clock = await getGymClock(db);
  const windowEnd = startOfZonedDay(addDaysToDate(localDateOf(now, clock.timeZone), REMINDER_WINDOW_DAYS + 1), clock.timeZone);

  const memberships = await db.membership.findMany({
    where: {
      status: "ACTIVE",
      source: "MANUAL",
      plan: { type: "BASE", billing: "RECURRING" },
      currentPeriodEnd: { gt: now, lte: windowEnd },
    },
    include: {
      plan: { select: { type: true, billing: true } },
      members: {
        where: { endedAt: null, role: { in: ["OWNER", "PARTNER"] }, user: { emailVerified: true, anonymizedAt: null } },
        select: { userId: true },
      },
    },
  });

  const due = memberships.filter((membership) => isReminderDue(membership, now, clock.timeZone));
  const seats = due.flatMap((membership) =>
    membership.members.map((seat) => ({ membershipId: membership.id, userId: seat.userId, periodEnd: membership.currentPeriodEnd })),
  );
  if (seats.length === 0) return { candidates: [], pendingUnknown: 0 };

  const rows = await db.membershipReminder.findMany({
    where: { membershipId: { in: due.map((membership) => membership.id) } },
    select: { membershipId: true, userId: true, periodEnd: true, status: true, attempts: true },
  });
  const existing = new Map(rows.map((row) => [reminderKey(row), row]));

  let pendingUnknown = 0;
  const candidates = seats.filter((seat) => {
    const row = existing.get(reminderKey(seat));
    if (!row) return true;
    if (row.status === "PENDING") pendingUnknown += 1;
    return row.status === "FAILED" && row.attempts < MAX_REMINDER_ATTEMPTS;
  });

  candidates.sort(
    (a, b) =>
      a.periodEnd.getTime() - b.periodEnd.getTime() ||
      a.membershipId.localeCompare(b.membershipId) ||
      a.userId.localeCompare(b.userId),
  );
  return { candidates, pendingUnknown };
}

/**
 * Claims one reminder in a transaction (decision 7): locks the recipient, then the membership
 * (lock order User -> Membership; the insert's foreign key takes a key-share lock on the user row),
 * checks again that the membership is due, still ends at the candidate's `periodEnd`, that the seat
 * is open and the recipient gets notices, then inserts the `PENDING` row (first attempt) or
 * reclaims a `FAILED` one with attempts left. Returns the claim with its email, built from the
 * locked rows, or null to skip. Send outside any transaction.
 */
export async function claimReminder(candidate: ReminderCandidate, now: Date): Promise<ReminderClaim | null> {
  const { membershipId, userId, periodEnd } = candidate;

  return db.$transaction(async (tx) => {
    const [user] = await lockUsers(tx, [userId]);
    const [membership] = await lockMemberships(tx, [membershipId]);
    if (!user || !membership) return null;

    const clock = await getGymClock(tx);
    if (!isReminderDue(membership, now, clock.timeZone)) return null;
    if (membership.currentPeriodEnd.getTime() !== periodEnd.getTime()) return null;

    const seat = await tx.membershipMember.findFirst({
      where: { membershipId, userId, endedAt: null, role: { in: ["OWNER", "PARTNER"] } },
      select: { role: true },
    });
    if (!seat) return null;
    const recipient = notificationRecipient(user);
    if (!recipient) return null;

    const common = { kind: "membership_ending", recipient, timeZone: clock.timeZone, planName: membership.plan.name, periodEnd } as const;
    let event: MembershipEndingEvent;
    if (seat.role === "OWNER") {
      event = { ...common, seat: "owner" };
    } else {
      const owner = await tx.user.findUniqueOrThrow({ where: { id: membership.ownerId }, select: { name: true } });
      event = { ...common, seat: "partner", ownerName: owner.name };
    }

    const [inserted] = await tx.membershipReminder.createManyAndReturn({
      data: [{ membershipId, userId, periodEnd, status: "PENDING", attempts: 1, claimedAt: now, createdAt: now }],
      skipDuplicates: true,
      select: { id: true },
    });
    if (inserted) return { reminderId: inserted.id, event };

    const [retried] = await tx.membershipReminder.updateManyAndReturn({
      where: { membershipId, userId, periodEnd, status: "FAILED", attempts: { lt: MAX_REMINDER_ATTEMPTS } },
      data: { status: "PENDING", attempts: { increment: 1 }, claimedAt: now },
      select: { id: true },
    });
    return retried ? { reminderId: retried.id, event } : null;
  });
}

/** Records the outcome of a claimed reminder, only while its row is still `PENDING`. */
async function recordOutcome(reminderId: string, sent: boolean, now: Date): Promise<void> {
  await db.membershipReminder.updateMany({
    where: { id: reminderId, status: "PENDING" },
    data: sent ? { status: "SENT", sentAt: now } : { status: "FAILED" },
  });
}

function logCandidateFailure(stage: "claim" | "record", error: unknown): void {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
  console.error(`[reminders] ${stage} failed`, { name: error instanceof Error ? error.name : typeof error, code });
}

/**
 * Sends the membership ending reminders due at `now`, one at a time: claim, send outside the
 * transaction, then record `SENT` or `FAILED`. It stops claiming after `limit` claims or once
 * `deadlineMs` of real time has passed, and leaves the rest for the next run. An unexpected error
 * on one candidate is counted as failed and logged without personal data, and the run goes on. If
 * the send succeeded but recording failed, the row stays `PENDING` and is never sent again.
 */
export async function runMembershipReminders({
  now,
  limit,
  deadlineMs,
  send = notify,
}: RunMembershipRemindersInput): Promise<MembershipReminderCounts> {
  const startedAt = performance.now();
  const { candidates, pendingUnknown } = await findReminderCandidates(now);
  const counts: MembershipReminderCounts = { candidates: candidates.length, sent: 0, failed: 0, skipped: 0, pendingUnknown, remaining: 0 };

  let claims = 0;
  for (const [index, candidate] of candidates.entries()) {
    if (claims >= limit || performance.now() - startedAt >= deadlineMs) {
      counts.remaining = candidates.length - index;
      break;
    }

    let claim: ReminderClaim | null;
    try {
      claim = await claimReminder(candidate, now);
    } catch (error) {
      counts.failed += 1;
      logCandidateFailure("claim", error);
      continue;
    }
    if (!claim) {
      counts.skipped += 1;
      continue;
    }
    claims += 1;

    const sent = await send(claim.event);
    try {
      await recordOutcome(claim.reminderId, sent, now);
    } catch (error) {
      counts.failed += 1;
      logCandidateFailure("record", error);
      continue;
    }
    if (sent) counts.sent += 1;
    else counts.failed += 1;
  }
  return counts;
}
