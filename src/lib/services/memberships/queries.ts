import "server-only";
import { z } from "zod";
import type {
  CreditReason,
  FreezeCategory,
  FreezeStatus,
  InviteStatus,
  MemberRole,
  MembershipSource,
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
  Plan,
  Prisma,
  TrialKind,
} from "@/generated/prisma/client";
import { hasAdminAccess } from "@/lib/auth/admin-access";
import type { AppRole } from "@/lib/auth/constants";
import { requireRole, requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { groupsOnPage } from "@/lib/list-pages";
import type { ReceiptFields } from "@/lib/memberships-ui/display";
import { parseListSearch, userListQuery, userSearchWhere } from "@/lib/services/users";
import { addDaysToDate, addDaysZoned, isoDate, localDateOf, localDaysBetween, startOfZonedDay, zonedParts } from "@/lib/time";
import { correctionOptions, LATEST_VALID_PAYMENT_ORDER, type CorrectionOptions } from "./corrections";
import { FREEZE_LEAD_DAYS } from "./freezes";
import { DEFAULT_TIME_ZONE, getGymClock, notificationRecipient, RECIPIENT_SELECT, VALID_PAYMENT_STATUSES } from "./internal";
import {
  computePeriod,
  cooldownOutlastsPeriod,
  effectiveStatus,
  ENDING_SOON_DAYS,
  extendPeriod,
  freezeDaysLeft,
  freezeDisplayStatus,
  freezeLocalDays,
  isCalendarDayPlan,
  isEnded,
  isEndingSoon,
  isOverdue,
  isUsableAt,
  isUsedUp,
  latestEndWithin,
  openBaseReplacement,
  partnerAvailableFrom,
  pastDueAccessEnd,
  RECEIPT_PAYMENT_STATUSES,
  remainingUsableDays,
  runningFreezeEnd,
  wholePercents,
  type FreezeWindow,
  type GymClock,
  type MembershipState,
  type OpenBaseReplacement,
} from "./rules";
import { userIdSchema } from "./schemas";
import { trialEligibility, type TrialEligibility } from "./trials";

export const LIST_PAGE_SIZE = 25;
/** The most payments `getMyMemberships` and `getMemberDetail` return. With as many there may be more. */
export const MEMBER_PAYMENTS_LIMIT = 200;
const PENDING_FREEZES_LIMIT = 100;
export const AUDIT_PAGE_SIZE = 50;

/** The members list's filters (`?status=`), which together hold everyone once: by the status of a running base membership, else by having had one. */
export const MEMBER_FILTERS = ["active", "frozen", "past_due", "ended", "none"] as const;
export type MemberFilter = (typeof MEMBER_FILTERS)[number];
/** The memberships list's filters (`?status=`). `running`, the default, holds the ones in `frozen` and `past_due` too. */
export const MEMBERSHIP_FILTERS = ["running", "frozen", "past_due", "ended"] as const;
export type MembershipFilter = (typeof MEMBERSHIP_FILTERS)[number];
/** The groups of the running memberships, in the order of the list (`endGroupWhere`). */
export const END_GROUPS = ["soon", "month", "later", "passes"] as const;
export type EndGroup = (typeof END_GROUPS)[number];
/** The most days left in the group `month`. */
const END_GROUP_MONTH_DAYS = 30;
export const MEMBERSHIP_SOURCES = ["MANUAL", "TRIAL", "STRIPE"] as const satisfies readonly MembershipSource[];
/** In the order the totals show them, whatever each one kept, so a method always has the same place. */
export const PAYMENT_METHODS = ["CASH", "WHISH", "OMT", "BANK_TRANSFER", "STRIPE", "OTHER"] as const satisfies readonly PaymentMethod[];
export const PAYMENT_STATUSES = [
  "SUCCEEDED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "VOIDED",
  "PENDING",
  "FAILED",
  "DISPUTED",
] as const satisfies readonly PaymentStatus[];

const ENDED_STATUSES: MembershipStatus[] = ["CANCELLED", "EXPIRED"];
const FREEZES_IN_EFFECT: FreezeStatus[] = ["APPROVED", "COMPLETED"];
/** Payments that never collected money stay out of the totals. */
const UNCOLLECTED_PAYMENT_STATUSES: PaymentStatus[] = ["VOIDED", "PENDING", "FAILED"];

const pageSchema = z.coerce.number().int().min(1).max(10_000).catch(1).default(1);

/** A list's `page` search param as the list queries read it, e.g. for a sign-in return path. */
export function parseListPage(value: unknown): number {
  return pageSchema.parse(value);
}

function pageCount(total: number, pageSize = LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** One count per filter, all at the same time. */
async function countEach<K extends string>(filters: readonly K[], count: (filter: K) => Promise<number>): Promise<Record<K, number>> {
  const counts = await Promise.all(filters.map(async (filter) => [filter, await count(filter)] as const));
  return Object.fromEntries(counts) as Record<K, number>;
}

// ─── Shared shapes ───────────────────────────────────────────────────────────

/** The gym's time zone and the one `now` of a query, for everything that counts local days. */
type GymMoment = { timeZone: string; now: Date };

const planSummarySelect = {
  id: true,
  name: true,
  type: true,
  billing: true,
  openAccess: true,
  classAccess: true,
  credits: true,
  intervalMonths: true,
  durationDays: true,
  durationMode: true,
  maxMembers: true,
  trialKind: true,
  priceCents: true,
  currency: true,
} satisfies Prisma.PlanSelect;

export type PlanSummary = Prisma.PlanGetPayload<{ select: typeof planSummarySelect }>;

const freezeWindowSelect = { status: true, startsAt: true, endsAt: true } satisfies Prisma.MembershipFreezeSelect;

/** The membership fields the rules need, with the freezes that take time out of it. */
const membershipStateSelect = {
  id: true,
  ownerId: true,
  source: true,
  status: true,
  startsAt: true,
  currentPeriodStart: true,
  currentPeriodEnd: true,
  pastDueSince: true,
  cancelAtPeriodEnd: true,
  endedAt: true,
  plan: { select: planSummarySelect },
  freezes: { where: { status: { in: FREEZES_IN_EFFECT } }, select: freezeWindowSelect },
} satisfies Prisma.MembershipSelect;

type StatefulMembership = MembershipState & { endedAt: Date | null; plan: PlanSummary };

/** How a membership stands at `now`, worked out from its stored dates and freezes. */
export type MembershipStanding = {
  /** The display status: overdue memberships show as ended, frozen ones inside a freeze window. */
  status: MembershipStatus;
  usable: boolean;
  /** The stored end, or the period end of an overdue membership that nothing has marked ended yet. */
  endedAt: Date | null;
  /** Ends at the start day's closing time ("valid today until closing"). */
  endsAtClosing: boolean;
};

function standing(m: StatefulMembership, freezes: readonly FreezeWindow[], now: Date): MembershipStanding {
  return {
    status: effectiveStatus(m, freezes, now),
    usable: isUsableAt(m, freezes, now),
    endedAt: m.endedAt ?? (isOverdue(m, now) ? m.currentPeriodEnd : null),
    endsAtClosing: isCalendarDayPlan(m.plan),
  };
}

function isRunning(m: StatefulMembership, now: Date): boolean {
  return !isEnded(m) && !isOverdue(m, now);
}

/** Credit balances (sum of ledger deltas) of the memberships on credit plans; null for the others. */
async function creditBalances(memberships: readonly { id: string; plan: Pick<PlanSummary, "classAccess"> }[]) {
  const ids = memberships.filter((m) => m.plan.classAccess === "CREDITS").map((m) => m.id);
  const sums =
    ids.length === 0
      ? []
      : await db.creditLedger.groupBy({ by: ["membershipId"], where: { membershipId: { in: ids } }, _sum: { delta: true } });
  const byId = new Map(sums.map((row) => [row.membershipId, row._sum.delta ?? 0]));
  return (membershipId: string): number | null => (ids.includes(membershipId) ? (byId.get(membershipId) ?? 0) : null);
}

export type ExtensionPreview = {
  priceCents: number;
  currency: string;
  /** The end `newEnd` starts from; the extend form sends it back as `shownEnd`. */
  currentEnd: Date;
  newEnd: Date;
};

/** What `extendManualMembership` would charge and the end it would set, or null when it can't extend. */
function extensionPreview(m: StatefulMembership, clock: GymClock, now: Date): ExtensionPreview | null {
  if (m.source !== "MANUAL" || m.plan.billing !== "RECURRING" || !isRunning(m, now)) return null;
  return {
    priceCents: m.plan.priceCents,
    currency: m.plan.currency,
    currentEnd: m.currentPeriodEnd,
    newEnd: extendPeriod(m.plan, m.currentPeriodEnd, clock).end,
  };
}

// ─── Effective-status filters (SQL twins of the rules) ───────────────────────

function autoRenewingWhere(): Prisma.MembershipWhereInput {
  return { source: "STRIPE", cancelAtPeriodEnd: false, plan: { billing: "RECURRING" } };
}

/** `isOverdue`: not ended, not auto-renewing, and the period is over. */
function overdueWhere(now: Date): Prisma.MembershipWhereInput {
  return { status: { notIn: ENDED_STATUSES }, currentPeriodEnd: { lte: now }, NOT: autoRenewingWhere() };
}

/** Neither ended nor overdue. */
function runningWhere(now: Date): Prisma.MembershipWhereInput {
  return { status: { notIn: ENDED_STATUSES }, OR: [{ currentPeriodEnd: { gt: now } }, autoRenewingWhere()] };
}

function freezeCoversWhere(now: Date): Prisma.MembershipFreezeWhereInput {
  return { status: { in: FREEZES_IN_EFFECT }, startsAt: { lte: now }, endsAt: { gt: now } };
}

/** Ended or overdue: everything `runningWhere` leaves out. */
function endedWhere(now: Date): Prisma.MembershipWhereInput {
  return { OR: [{ status: { in: ENDED_STATUSES } }, overdueWhere(now)] };
}

/** Matches the running memberships whose `effectiveStatus` at `now` is `status`. */
function runningStatusWhere(status: "ACTIVE" | "PAST_DUE" | "FROZEN", now: Date): Prisma.MembershipWhereInput {
  switch (status) {
    case "FROZEN":
      return { AND: [runningWhere(now), { OR: [{ status: "FROZEN" }, { freezes: { some: freezeCoversWhere(now) } }] }] };
    case "ACTIVE":
    case "PAST_DUE":
      return { AND: [runningWhere(now), { status }, { freezes: { none: freezeCoversWhere(now) } }] };
  }
}

/** `isEndingSoon`. */
function endingSoonWhere({ timeZone, now }: GymMoment): Prisma.MembershipWhereInput {
  return {
    AND: [runningWhere(now), { NOT: autoRenewingWhere() }, { currentPeriodEnd: { lte: latestEndWithin(ENDING_SOON_DAYS, now, timeZone) } }],
  };
}

/** A membership somebody extends when its period is over; the others are passes, packs and trials. */
const GYM_MEMBERSHIP = { type: "BASE", billing: "RECURRING" } as const satisfies Prisma.PlanWhereInput;

/**
 * One group of the running memberships. Together the four hold each of them once: the first three share the gym memberships
 * by the days left, the last holds the rest. `soon` is Today's list too, so the two can't disagree. What renews itself doesn't end
 * within 7 days, however close its date is or already past, so then it is `later`.
 */
function endGroupWhere(group: EndGroup, moment: GymMoment): Prisma.MembershipWhereInput {
  const { timeZone, now } = moment;
  const soon = endingSoonWhere(moment);
  const month: Prisma.MembershipWhereInput = {
    currentPeriodEnd: { gt: latestEndWithin(ENDING_SOON_DAYS, now, timeZone), lte: latestEndWithin(END_GROUP_MONTH_DAYS, now, timeZone) },
  };
  switch (group) {
    case "soon":
      return { AND: [soon, { plan: GYM_MEMBERSHIP }] };
    case "month":
      return { AND: [runningWhere(now), month, { plan: GYM_MEMBERSHIP }] };
    case "later":
      return { AND: [runningWhere(now), { NOT: soon }, { NOT: month }, { plan: GYM_MEMBERSHIP }] };
    case "passes":
      return { AND: [runningWhere(now), { NOT: { plan: GYM_MEMBERSHIP } }] };
  }
}

function membershipFilterWhere(filter: MembershipFilter, now: Date): Prisma.MembershipWhereInput {
  switch (filter) {
    case "running":
      return runningWhere(now);
    case "past_due":
      return runningStatusWhere("PAST_DUE", now);
    case "frozen":
      return runningStatusWhere("FROZEN", now);
    case "ended":
      return endedWhere(now);
  }
}

function memberFilterWhere(filter: MemberFilter, now: Date): Prisma.UserWhereInput {
  const runningBase = (membership: Prisma.MembershipWhereInput): Prisma.MembershipMemberWhereInput => ({
    planType: "BASE",
    endedAt: null,
    membership,
  });
  switch (filter) {
    case "active":
      return { membershipSeats: { some: runningBase(runningStatusWhere("ACTIVE", now)) } };
    case "frozen":
      return { membershipSeats: { some: runningBase(runningStatusWhere("FROZEN", now)) } };
    case "past_due":
      return { membershipSeats: { some: runningBase(runningStatusWhere("PAST_DUE", now)) } };
    case "ended":
      return { membershipSeats: { some: { planType: "BASE" }, none: runningBase(runningWhere(now)) } };
    case "none":
      return { membershipSeats: { none: { planType: "BASE" } } };
  }
}

// ─── Member: own memberships ─────────────────────────────────────────────────

export type MyFreeze = {
  id: string;
  status: FreezeStatus;
  startsAt: Date;
  endsAt: Date;
  /** The owner's reason category; null for a partner. */
  category: FreezeCategory | null;
  /** The admin's rejection text; null for a partner. */
  reason: string | null;
  /** When the owner asked for it; null for a partner. */
  requestedAt: Date | null;
};

/**
 * Whether the owner can request a freeze (owner of a running manual membership on a recurring base
 * plan only):
 * - `available`: from `earliestStart`, with `daysLeft` of the plan's `capDays` for a freeze ending
 *   on that day (decision 8: a lower bound; a later freeze can have more, never fewer). One freeze
 *   still lasts at most `MAX_FREEZE_DAYS`;
 * - `not_on_plan`: the plan's cap is 0;
 * - `no_days_left`: the cap is used up for a freeze ending on the earliest start day.
 * Null when no freeze can be requested now (another one is open, or the period ends too soon).
 */
export type FreezeRequestState =
  | { state: "available"; earliestStart: Date; daysLeft: number; capDays: number }
  | { state: "not_on_plan" }
  | { state: "no_days_left"; capDays: number };

/** The freeze days in the side panel: `left` of the plan's `cap`, and the days a pending request asks for (0 without one). */
export type FreezeDays = { left: number; cap: number; pendingDays: number };

export type MyMembership = MembershipStanding & {
  id: string;
  plan: PlanSummary;
  source: MembershipSource;
  startsAt: Date;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  creditBalance: number | null;
  /** The viewer's seat. */
  seat: { role: MemberRole; joinedAt: Date; endedAt: Date | null };
  ownerName: string;
  /** Owner only: the open partner seats. */
  partners: { seatId: string; name: string; joinedAt: Date }[];
  /** Owner only: the pending invite that hasn't expired. */
  pendingInvite: { id: string; email: string; createdAt: Date; expiresAt: Date } | null;
  /** All freezes for the owner; for a partner only the approved ones, which affect their access. */
  freezes: MyFreeze[];
  /** Owner only: whether a freeze can be requested, and the plan's cap. */
  freezeRequest: FreezeRequestState | null;
  /**
   * Owner of a running manual recurring base whose plan allows freezes (cap above 0) only, whether
   * or not a freeze is open: `left` for a freeze ending on the earliest start day, or on the last
   * day of an approved freeze that isn't over when that is later, so its days count. Like
   * `freezeRequest.daysLeft` it is a lower bound. Null otherwise, and always for a partner.
   */
  freezeDays: FreezeDays | null;
  /**
   * Owner of a running shared membership only: while the partner cooldown runs and ends before the
   * current period does, the start of the local day a new partner can join from; null otherwise.
   */
  partnerAvailableFrom: Date | null;
  /** Owner of a running shared membership only: the partner cooldown runs until the period ends or later. */
  partnerCooldownOutlastsPeriod: boolean;
  /** Owner only: a partner can be invited (running, usable, shared plan, free seat, no cooldown). */
  canInvite: boolean;
};

export type MyPayment = {
  id: string;
  membershipId: string | null;
  planName: string | null;
  method: PaymentMethod;
  status: PaymentStatus;
  amountCents: number;
  amountRefundedCents: number;
  currency: string;
  periodStart: Date | null;
  periodEnd: Date | null;
  paidAt: Date | null;
  /** The membership's current period start, which tells an extension from the first payment. */
  membershipPeriodStart: Date | null;
};

/**
 * A row of the Past list, with only what the list shows. `LEFT` is a partner whose seat ended before
 * the membership did: it holds the days of their own stay and nothing of the membership's dates, so
 * what happens to the membership afterwards can't reach them.
 */
export type PastMembership = { id: string; planName: string } & (
  | { status: "LEFT"; joinedAt: Date; endedAt: Date }
  | { status: MembershipStatus; endedAt: Date | null; currentPeriodStart: Date; currentPeriodEnd: Date; endsAtClosing: boolean }
);

export type MyMembershipsView = {
  timeZone: string;
  /** Running memberships the viewer holds an open seat on. */
  current: MyMembership[];
  /** Ended memberships, and those the viewer's seat on has ended. */
  past: PastMembership[];
  /** Payments the viewer made (never a partner's view of the owner's payments). No notes or references. */
  payments: MyPayment[];
};

/** The earliest freeze start allowed now: the start of the day after tomorrow, local time. */
function earliestFreezeStart(now: Date, timeZone: string): Date {
  return startOfZonedDay(zonedParts(addDaysZoned(now, FREEZE_LEAD_DAYS, timeZone), timeZone), timeZone);
}

function isOpenFreeze(f: FreezeWindow, now: Date): boolean {
  const status = freezeDisplayStatus(f, now);
  return status === "REQUESTED" || status === "APPROVED";
}

type FreezableMembership = StatefulMembership & {
  plan: Pick<Plan, "maxFreezeDaysPerYear">;
  freezes: readonly FreezeWindow[];
};

/** The memberships a freeze can be requested on: a manual recurring base the viewer can act on as owner. */
function isFreezableBase(m: FreezableMembership, canAct: boolean): boolean {
  return canAct && m.source === "MANUAL" && m.status === "ACTIVE" && m.plan.type === "BASE" && m.plan.billing === "RECURRING";
}

/** What the owner can do about a freeze now (`FreezeRequestState`); null for anyone else. */
function freezeRequestState(m: FreezableMembership, canAct: boolean, now: Date, timeZone: string): FreezeRequestState | null {
  if (!isFreezableBase(m, canAct)) return null;
  const capDays = m.plan.maxFreezeDaysPerYear;
  if (capDays === 0) return { state: "not_on_plan" };

  const earliestStart = earliestFreezeStart(now, timeZone);
  if (earliestStart.getTime() >= m.currentPeriodEnd.getTime() || m.freezes.some((f) => isOpenFreeze(f, now))) return null;
  const left = freezeDaysLeftNow(m, now, timeZone);
  if (left === 0) return { state: "no_days_left", capDays };
  return { state: "available", earliestStart, daysLeft: left, capDays };
}

/**
 * The freeze days left of the plan's cap for the next freeze, shared by the request form and the
 * freeze days beside it: for a freeze ending on the earliest start day, or on the last day of an
 * approved freeze that isn't over when that is later, so its days count. A lower bound: the next
 * freeze ends on that day or later, and a later window only drops days.
 */
function freezeDaysLeftNow(m: FreezableMembership, now: Date, timeZone: string): number {
  const lastDay = m.freezes
    .filter((f) => freezeDisplayStatus(f, now) === "APPROVED")
    .map((f) => freezeLocalDays(f, timeZone).lastDay)
    .reduce((latest, day) => (localDaysBetween(latest, day) > 0 ? day : latest), localDateOf(earliestFreezeStart(now, timeZone), timeZone));
  return freezeDaysLeft({ capDays: m.plan.maxFreezeDaysPerYear, freezes: m.freezes, lastDay, timeZone });
}

function freezeLocalDayCount(f: FreezeWindow, timeZone: string): number {
  const { firstDay, lastDay } = freezeLocalDays(f, timeZone);
  return localDaysBetween(firstDay, lastDay) + 1;
}

/** The freeze days left of the plan's cap; null when no freeze can be asked for on it. `canAct`: its owner, while it runs. */
function freezeDaysSummary(m: FreezableMembership, canAct: boolean, now: Date, timeZone: string): Omit<FreezeDays, "pendingDays"> | null {
  const cap = m.plan.maxFreezeDaysPerYear;
  if (!isFreezableBase(m, canAct) || cap === 0) return null;
  return { left: freezeDaysLeftNow(m, now, timeZone), cap };
}

/** The owner's freeze days (`MyMembership.freezeDays`); null for anyone else or a plan without freezes. */
function freezeDaysState(m: FreezableMembership, canAct: boolean, now: Date, timeZone: string): FreezeDays | null {
  const summary = freezeDaysSummary(m, canAct, now, timeZone);
  if (!summary) return null;
  const pendingDays = m.freezes
    .filter((f) => freezeDisplayStatus(f, now) === "REQUESTED")
    .reduce((sum, f) => sum + freezeLocalDayCount(f, timeZone), 0);
  return { ...summary, pendingDays };
}

/** When the last partner seat on each of the memberships ended, for the partner cooldown. */
async function lastPartnerSeatEnds(membershipIds: readonly string[]): Promise<(membershipId: string) => Date | null> {
  const rows =
    membershipIds.length === 0
      ? []
      : await db.membershipMember.groupBy({
          by: ["membershipId"],
          where: { membershipId: { in: [...membershipIds] }, role: "PARTNER", endedAt: { not: null } },
          _max: { endedAt: true },
        });
  const byId = new Map(rows.map((row) => [row.membershipId, row._max.endedAt]));
  return (membershipId) => byId.get(membershipId) ?? null;
}

type SeatDates = { role: MemberRole; joinedAt: Date; endedAt: Date | null };

/**
 * When a partner left or was removed, or null for a seat that is open or ended with the membership.
 * `endMembership` closes seats at exactly the membership's end, or at `joinedAt` when that is later.
 * "Earlier than the end" would be wrong: voiding an extension can end a membership before the day a
 * partner left it.
 */
function partnerLeftAt(seat: SeatDates, membershipEndedAt: Date | null): Date | null {
  if (seat.role !== "PARTNER" || seat.endedAt === null) return null;
  if (membershipEndedAt === null) return seat.endedAt;
  const endedWithMembership = Math.max(seat.joinedAt.getTime(), membershipEndedAt.getTime());
  return seat.endedAt.getTime() === endedWithMembership ? null : seat.endedAt;
}

function pastMembership(seat: SeatDates, m: StatefulMembership & { id: string }, freezes: readonly FreezeWindow[], now: Date): PastMembership {
  const entry = { id: m.id, planName: m.plan.name };
  const leftAt = partnerLeftAt(seat, m.endedAt);
  if (leftAt) return { ...entry, status: "LEFT", joinedAt: seat.joinedAt, endedAt: leftAt };
  const { status, endedAt, endsAtClosing } = standing(m, freezes, now);
  return { ...entry, status, endedAt, currentPeriodStart: m.currentPeriodStart, currentPeriodEnd: m.currentPeriodEnd, endsAtClosing };
}

/**
 * The signed-in person's memberships: only those they hold or held a seat on. Owners see their
 * partner, pending invite, freezes, and payments; partners see the owner's name and the approved
 * freezes, never the owner's payments or invites. A former partner sees only their own stay.
 */
export async function getMyMemberships(): Promise<MyMembershipsView> {
  const user = await requireUser();
  const now = new Date();

  const [seats, payments, clock] = await Promise.all([
    db.membershipMember.findMany({
      where: { userId: user.id },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      select: {
        role: true,
        joinedAt: true,
        endedAt: true,
        membership: {
          select: {
            ...membershipStateSelect,
            plan: { select: { ...planSummarySelect, maxFreezeDaysPerYear: true } },
            owner: { select: { name: true } },
            freezes: {
              orderBy: [{ startsAt: "desc" }, { id: "desc" }],
              select: { id: true, category: true, reason: true, createdAt: true, ...freezeWindowSelect },
            },
            members: {
              where: { role: "PARTNER", endedAt: null },
              orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
              select: { id: true, joinedAt: true, user: { select: { name: true } } },
            },
            invites: {
              where: { status: "PENDING", expiresAt: { gt: now } },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 1,
              select: { id: true, email: true, createdAt: true, expiresAt: true },
            },
            _count: { select: { members: { where: { endedAt: null } } } },
          },
        },
      },
    }),
    db.payment.findMany({
      where: { userId: user.id },
      orderBy: [{ paidAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }],
      take: MEMBER_PAYMENTS_LIMIT,
      select: {
        id: true,
        membershipId: true,
        method: true,
        status: true,
        amountCents: true,
        amountRefundedCents: true,
        currency: true,
        periodStart: true,
        periodEnd: true,
        paidAt: true,
        membership: { select: { currentPeriodStart: true, plan: { select: { name: true } } } },
      },
    }),
    getGymClock(db),
  ]);

  // A partner who left and rejoined has several seats on one membership; the newest one counts.
  const latestSeats = seats.filter((seat, index) => seats.findIndex((s) => s.membership.id === seat.membership.id) === index);
  const isCurrent = (seat: (typeof latestSeats)[number]) => seat.endedAt === null && isRunning(seat.membership, now);
  const currentSeats = latestSeats.filter(isCurrent);
  const past = latestSeats.filter((seat) => !isCurrent(seat)).map((seat) => pastMembership(seat, seat.membership, seat.membership.freezes, now));

  const balanceOf = await creditBalances(currentSeats.map((seat) => seat.membership));
  const ownedShared = currentSeats.filter(({ membership: m }) => m.ownerId === user.id && m.plan.maxMembers >= 2);
  const lastPartnerEnd = await lastPartnerSeatEnds(ownedShared.map((seat) => seat.membership.id));

  const current = currentSeats.map((seat): MyMembership => {
    const m = seat.membership;
    const isOwner = m.ownerId === user.id;
    const state = standing(m, m.freezes, now);
    const partnerEndedAt = lastPartnerEnd(m.id);
    const availableFrom = partnerEndedAt ? partnerAvailableFrom(partnerEndedAt, clock.timeZone) : null;
    const partnerCooldownUntil = availableFrom !== null && now.getTime() < availableFrom.getTime() ? availableFrom : null;
    const cooldownOutlasts = partnerCooldownUntil !== null && cooldownOutlastsPeriod(partnerCooldownUntil, m.currentPeriodEnd);

    return {
      id: m.id,
      plan: m.plan,
      source: m.source,
      ...state,
      startsAt: m.startsAt,
      currentPeriodStart: m.currentPeriodStart,
      currentPeriodEnd: m.currentPeriodEnd,
      cancelAtPeriodEnd: m.cancelAtPeriodEnd,
      creditBalance: balanceOf(m.id),
      seat: { role: seat.role, joinedAt: seat.joinedAt, endedAt: seat.endedAt },
      ownerName: m.owner.name,
      partners: isOwner ? m.members.map((p) => ({ seatId: p.id, name: p.user.name, joinedAt: p.joinedAt })) : [],
      pendingInvite: isOwner ? (m.invites[0] ?? null) : null,
      freezes: m.freezes
        .filter((f) => isOwner || FREEZES_IN_EFFECT.includes(f.status))
        .map((f) => ({
          id: f.id,
          status: freezeDisplayStatus(f, now),
          startsAt: f.startsAt,
          endsAt: f.endsAt,
          category: isOwner ? f.category : null,
          reason: isOwner ? f.reason : null,
          requestedAt: isOwner ? f.createdAt : null,
        })),
      freezeRequest: freezeRequestState(m, isOwner, now, clock.timeZone),
      freezeDays: freezeDaysState(m, isOwner, now, clock.timeZone),
      partnerAvailableFrom: partnerCooldownUntil !== null && !cooldownOutlasts ? partnerCooldownUntil : null,
      partnerCooldownOutlastsPeriod: cooldownOutlasts,
      canInvite:
        isOwner &&
        state.usable &&
        m.plan.maxMembers >= 2 &&
        m._count.members < m.plan.maxMembers &&
        partnerCooldownUntil === null,
    };
  });

  return {
    timeZone: clock.timeZone,
    current,
    past,
    payments: payments.map(({ membership, ...payment }) => ({
      ...payment,
      planName: membership?.plan.name ?? null,
      membershipPeriodStart: membership?.currentPeriodStart ?? null,
    })),
  };
}

/** Whether each trial kind could start for the signed-in person now (see `trialEligibility`). */
export async function getMyTrialEligibility(): Promise<Record<TrialKind, TrialEligibility>> {
  const user = await requireUser();
  return trialEligibility(user.id);
}

export type JoinablePlan = PlanSummary & { description: string | null };

/** Active plans sold at the front desk (no trials), in display order. */
export async function listJoinablePlans(): Promise<JoinablePlan[]> {
  await requireUser();
  return db.plan.findMany({
    where: { active: true, trialKind: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { ...planSummarySelect, description: true },
  });
}

// ─── Receipts (payer or admin) ───────────────────────────────────────────────

export type PaymentReceipt = ReceiptFields & {
  status: PaymentStatus;
  amountRefundedCents: number;
  voidedAt: Date | null;
  refundedAt: Date | null;
  membershipId: string | null;
  payerName: string;
  /** `GymSettings.name`; null only before the settings are seeded. */
  gymName: string | null;
  /** The signed-in user made the payment, as opposed to an admin viewing someone else's. */
  viewerIsPayer: boolean;
  timeZone: string;
};

/**
 * One payment's receipt, for the payer or an admin with admin access. Null for a malformed id, an
 * unknown payment, a pending or failed one, and someone else's payment (a Couples partner's view of the
 * owner's payment too), so a page can't tell them apart. Never selects the reference, the note, who
 * recorded or corrected the payment, or why.
 */
export async function getPaymentReceipt(paymentId: string): Promise<PaymentReceipt | null> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(paymentId);
  if (!parsed.success) return null;

  const [payment, settings] = await Promise.all([
    db.payment.findFirst({
      where: {
        id: parsed.data,
        status: { in: [...RECEIPT_PAYMENT_STATUSES] },
        paidAt: { not: null },
        ...(hasAdminAccess(user) ? {} : { userId: user.id }),
      },
      select: {
        id: true,
        userId: true,
        membershipId: true,
        method: true,
        status: true,
        amountCents: true,
        amountRefundedCents: true,
        currency: true,
        periodStart: true,
        periodEnd: true,
        paidAt: true,
        voidedAt: true,
        refundedAt: true,
        user: { select: { name: true } },
        membership: { select: { currentPeriodStart: true, plan: { select: { name: true } } } },
      },
    }),
    db.gymSettings.findUnique({ where: { id: 1 }, select: { name: true, timeZone: true } }),
  ]);
  if (!payment?.paidAt) return null;

  return {
    receiptNumber: payment.id,
    planName: payment.membership?.plan.name ?? null,
    amountCents: payment.amountCents,
    currency: payment.currency,
    method: payment.method,
    paidAt: payment.paidAt,
    periodStart: payment.periodStart,
    periodEnd: payment.periodEnd,
    membershipPeriodStart: payment.membership?.currentPeriodStart ?? null,
    status: payment.status,
    amountRefundedCents: payment.amountRefundedCents,
    voidedAt: payment.voidedAt,
    refundedAt: payment.refundedAt,
    membershipId: payment.membershipId,
    payerName: payment.user.name,
    gymName: settings?.name ?? null,
    viewerIsPayer: payment.userId === user.id,
    timeZone: settings?.timeZone ?? DEFAULT_TIME_ZONE,
  };
}

// ─── Admin: members ──────────────────────────────────────────────────────────

/** What a list row needs to say how a membership stands and when it ends (`membershipEndText`). */
export type MembershipEnd = Omit<MembershipStanding, "usable"> & {
  currentPeriodEnd: Date;
  /** Until when a past due membership still lets the member in. */
  accessUntil: Date | null;
  /** The end of the freeze that is running, which is when the membership starts again. */
  frozenUntil: Date | null;
  /** With 7 days left or fewer, by the rule of Today's list (`isEndingSoon`). */
  endsSoon: boolean;
};

function membershipEnd(m: StatefulMembership & { freezes: readonly FreezeWindow[] }, { timeZone, now }: GymMoment): MembershipEnd {
  const { status, endedAt, endsAtClosing } = standing(m, m.freezes, now);
  return {
    status,
    endedAt,
    endsAtClosing,
    currentPeriodEnd: m.currentPeriodEnd,
    accessUntil: status === "PAST_DUE" ? pastDueAccessEnd(m) : null,
    frozenUntil: status === "FROZEN" ? runningFreezeEnd(m.freezes, now) : null,
    endsSoon: isEndingSoon(m, now, timeZone),
  };
}

export type BaseSummary = Omit<MembershipEnd, "status"> & {
  /** `LEFT`: a partner whose seat ended while the membership went on; `endedAt` is the day they left. */
  status: MembershipStatus | "LEFT";
  membershipId: string;
  planName: string;
  seatRole: MemberRole;
  /** The person who pays, shown on a partner's row. */
  ownerName: string;
};

export type MemberListItem = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  createdAt: Date;
  /** The open base seat's membership (it may show as ended when its period is over), else the latest one the person had. */
  base: BaseSummary | null;
};

const memberListQuery = userListQuery.extend({ status: z.enum(MEMBER_FILTERS).optional().catch(undefined) });

/** How many people each filter shows, for the search it keeps; `all` is everyone. */
export type MemberListCounts = Record<MemberFilter | "all", number>;

/** One page of people with their base membership, newest first. */
async function memberRows(where: Prisma.UserWhereInput, page: { skip?: number; take: number }, moment: GymMoment): Promise<MemberListItem[]> {
  const users = await db.user.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    ...page,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      membershipSeats: {
        where: { planType: "BASE" },
        // The open seat (there is at most one), else the one that ended last.
        orderBy: [{ endedAt: { sort: "desc", nulls: "first" } }, { joinedAt: "desc" }, { id: "desc" }],
        take: 1,
        select: {
          role: true,
          joinedAt: true,
          endedAt: true,
          membership: { select: { ...membershipStateSelect, owner: { select: { name: true } } } },
        },
      },
    },
  });
  return users.map(({ membershipSeats, ...user }): MemberListItem => {
    const seat = membershipSeats[0];
    if (!seat) return { ...user, base: null };
    const m = seat.membership;
    const leftAt = partnerLeftAt(seat, m.endedAt);
    return {
      ...user,
      base: {
        membershipId: m.id,
        planName: m.plan.name,
        seatRole: seat.role,
        ownerName: m.owner.name,
        ...membershipEnd(m, moment),
        ...(leftAt ? { status: "LEFT", endedAt: leftAt, accessUntil: null, frozenUntil: null, endsSoon: false } : {}),
      },
    };
  });
}

/** Everyone who isn't anonymized with their base membership, newest first, by name or email and by filter (unknown ones are ignored). */
export async function listMembers(params: unknown): Promise<{
  members: MemberListItem[];
  counts: MemberListCounts;
  page: number;
  pageCount: number;
  query: string;
  filter: MemberFilter | null;
  timeZone: string;
  now: Date;
}> {
  await requireRole("ADMIN");
  const { q, page, status: filter } = memberListQuery.parse(params ?? {});
  const query = q ?? "";
  const now = new Date();
  const searched = userSearchWhere(query);
  const where = filter ? { AND: [searched, memberFilterWhere(filter, now)] } : searched;
  const { timeZone } = await getGymClock(db);

  const [members, all, perFilter] = await Promise.all([
    memberRows(where, { skip: (page - 1) * LIST_PAGE_SIZE, take: LIST_PAGE_SIZE }, { timeZone, now }),
    db.user.count({ where: searched }),
    countEach(MEMBER_FILTERS, (name) => db.user.count({ where: { AND: [searched, memberFilterWhere(name, now)] } })),
  ]);
  const counts: MemberListCounts = { all, ...perFilter };

  return {
    members,
    counts,
    page,
    pageCount: pageCount(counts[filter ?? "all"]),
    query,
    filter: filter ?? null,
    timeZone,
    now,
  };
}

export type AdminMembershipSummary = MembershipStanding & MembershipEnd & {
  id: string;
  plan: PlanSummary;
  source: MembershipSource;
  /** Null while it runs and the member holds a seat on it; otherwise how it ended for them. */
  past: PastMembership | null;
  startsAt: Date;
  currentPeriodStart: Date;
  owner: { id: string; name: string };
  /** The member's seat on it. */
  seat: { role: MemberRole; joinedAt: Date; endedAt: Date | null };
  creditBalance: number | null;
  /** The approved and completed freezes, for `periodProgress`. */
  freezes: FreezeWindow[];
  /** As the owner sees them (`MyMembership.freezeDays`), without pending requests; null for a partner or a plan without freezes. */
  freezeDays: Omit<FreezeDays, "pendingDays"> | null;
  /** Set only on the owner's seat: the owner pays an extension, so it is recorded from their page. */
  extension: ExtensionPreview | null;
};

export type AdminPaymentListItem = {
  id: string;
  membershipId: string | null;
  planName: string | null;
  member: { id: string; name: string };
  method: PaymentMethod;
  status: PaymentStatus;
  amountCents: number;
  amountRefundedCents: number;
  currency: string;
  periodStart: Date | null;
  periodEnd: Date | null;
  paidAt: Date | null;
  reference: string | null;
  recordedByName: string | null;
  createdAt: Date;
};

const adminPaymentListSelect = {
  id: true,
  membershipId: true,
  method: true,
  status: true,
  amountCents: true,
  amountRefundedCents: true,
  currency: true,
  periodStart: true,
  periodEnd: true,
  paidAt: true,
  reference: true,
  createdAt: true,
  user: { select: { id: true, name: true } },
  recordedBy: { select: { name: true } },
  membership: { select: { plan: { select: { name: true } } } },
} satisfies Prisma.PaymentSelect;

function toAdminPaymentListItem(row: Prisma.PaymentGetPayload<{ select: typeof adminPaymentListSelect }>): AdminPaymentListItem {
  const { user, recordedBy, membership, ...payment } = row;
  return { ...payment, member: user, planName: membership?.plan.name ?? null, recordedByName: recordedBy?.name ?? null };
}

const PAYMENT_LIST_ORDER = [
  { paidAt: { sort: "desc", nulls: "last" } },
  { createdAt: "desc" },
  { id: "desc" },
] as const satisfies Prisma.PaymentOrderByWithRelationInput[];

/** The member's running open base, what a switch would give up, and its partner. */
export type OpenBaseView = {
  membershipId: string;
  planName: string;
  seatRole: MemberRole;
  remainingDays: number;
  /** An approved freeze is ahead or running, and `remainingDays` leaves its days out. */
  withoutFreeze: boolean;
  /** The member owns the base and a partner holds its second seat (a switch would end it). */
  hasPartner: boolean;
};

export type RecordablePlan = PlanSummary & {
  /** What recording this plan does to the open base (decision 13). */
  replacement: OpenBaseReplacement;
  /** A calendar-day plan (Day Pass) after today's closing time or on a closed day. */
  closedForToday: boolean;
};

export type MemberDetail = {
  timeZone: string;
  member: {
    id: string;
    name: string;
    email: string;
    role: AppRole;
    emailVerified: boolean;
    createdAt: Date;
    anonymized: boolean;
    /** Our emails to them are sent, e.g. a receipt (`notificationRecipient`). */
    getsEmail: boolean;
  };
  /** Every membership the member holds or held a seat on; running ones first. */
  memberships: AdminMembershipSummary[];
  payments: AdminPaymentListItem[];
  trialsUsed: { kind: TrialKind; membershipId: string; redeemedAt: Date }[];
  recordPayment: { allowed: boolean; openBase: OpenBaseView | null; plans: RecordablePlan[] };
};

/** What runs comes first, the gym membership before class packs and passes, then what is over. */
function listRank({ past, plan }: AdminMembershipSummary): number {
  if (past) return 2;
  return plan.type === "BASE" ? 0 : 1;
}

/** An admin's view of one person: profile, memberships, payments, trials used, and the record-payment options. */
export async function getMemberDetail(userId: string): Promise<MemberDetail | null> {
  await requireRole("ADMIN");
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) return null;
  const id = parsed.data;
  const now = new Date();

  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, emailVerified: true, createdAt: true, anonymizedAt: true },
  });
  if (!user) return null;

  const [seats, payments, redemptions, plans, clock] = await Promise.all([
    db.membershipMember.findMany({
      where: { userId: id },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      select: {
        role: true,
        planType: true,
        joinedAt: true,
        endedAt: true,
        membership: {
          select: {
            ...membershipStateSelect,
            plan: { select: { ...planSummarySelect, maxFreezeDaysPerYear: true } },
            owner: { select: { id: true, name: true } },
            _count: { select: { members: { where: { role: "PARTNER", endedAt: null } } } },
          },
        },
      },
    }),
    db.payment.findMany({
      where: { userId: id },
      orderBy: [...PAYMENT_LIST_ORDER],
      take: MEMBER_PAYMENTS_LIMIT,
      select: adminPaymentListSelect,
    }),
    db.trialRedemption.findMany({
      where: { userId: id },
      orderBy: { createdAt: "asc" },
      select: { kind: true, membershipId: true, createdAt: true },
    }),
    db.plan.findMany({
      where: { active: true, trialKind: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: planSummarySelect,
    }),
    getGymClock(db),
  ]);

  const latestSeats = seats.filter((seat, index) => seats.findIndex((s) => s.membership.id === seat.membership.id) === index);
  const balanceOf = await creditBalances(latestSeats.map((seat) => seat.membership));

  const memberships = latestSeats
    .map(
      ({ membership: m, ...seat }): AdminMembershipSummary => ({
        id: m.id,
        plan: m.plan,
        source: m.source,
        ...standing(m, m.freezes, now),
        ...membershipEnd(m, { timeZone: clock.timeZone, now }),
        past: seat.endedAt === null && isRunning(m, now) ? null : pastMembership(seat, m, m.freezes, now),
        startsAt: m.startsAt,
        currentPeriodStart: m.currentPeriodStart,
        owner: m.owner,
        seat: { role: seat.role, joinedAt: seat.joinedAt, endedAt: seat.endedAt },
        creditBalance: balanceOf(m.id),
        freezes: m.freezes,
        freezeDays: freezeDaysSummary(m, seat.role === "OWNER" && isRunning(m, now), now, clock.timeZone),
        extension: seat.role === "OWNER" ? extensionPreview(m, clock, now) : null,
      }),
    )
    .sort((a, b) => listRank(a) - listRank(b));

  // Overdue cleanup runs before a payment is recorded, so an open base whose period is over doesn't count.
  const baseSeat = latestSeats.find(
    (seat) => seat.planType === "BASE" && seat.endedAt === null && isRunning(seat.membership, now),
  );
  const openBase: OpenBaseView | null = baseSeat
    ? {
        membershipId: baseSeat.membership.id,
        planName: baseSeat.membership.plan.name,
        seatRole: baseSeat.role,
        remainingDays: remainingUsableDays(baseSeat.membership, baseSeat.membership.freezes, now, clock.timeZone),
        withoutFreeze: baseSeat.membership.freezes.some((freeze) => freezeDisplayStatus(freeze, now) === "APPROVED"),
        hasPartner: baseSeat.role === "OWNER" && baseSeat.membership._count.members > 0,
      }
    : null;
  const openBaseSnapshot = baseSeat
    ? {
        seatRole: baseSeat.role,
        source: baseSeat.membership.source,
        planId: baseSeat.membership.plan.id,
        plan: baseSeat.membership.plan,
      }
    : null;

  return {
    timeZone: clock.timeZone,
    member: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      anonymized: user.anonymizedAt !== null,
      getsEmail: notificationRecipient(user) !== null,
    },
    memberships,
    payments: payments.map(toAdminPaymentListItem),
    trialsUsed: redemptions.map((r) => ({ kind: r.kind, membershipId: r.membershipId, redeemedAt: r.createdAt })),
    recordPayment: {
      allowed: user.anonymizedAt === null,
      openBase,
      plans: plans.map((plan) => ({
        ...plan,
        replacement: openBaseReplacement(openBaseSnapshot, plan),
        closedForToday: isCalendarDayPlan(plan) && computePeriod(plan, now, clock) === null,
      })),
    },
  };
}

// ─── Admin: memberships ──────────────────────────────────────────────────────

const membershipListQuery = z.object({
  status: z.enum(MEMBERSHIP_FILTERS).catch("running").default("running"),
  planId: z.uuid().optional().catch(undefined),
  source: z.enum(MEMBERSHIP_SOURCES).optional().catch(undefined),
  q: userListQuery.shape.q,
  page: pageSchema,
});

export type MembershipListFilters = {
  status: MembershipFilter;
  planId: string | null;
  source: MembershipSource | null;
  /** The searched name or email, empty without a search. */
  query: string;
};

export type MembershipListItem = MembershipEnd & {
  id: string;
  owner: { id: string; name: string; email: string; getsEmail: boolean };
  /** The people with an open partner seat, whom a search finds too. */
  partnerNames: string[];
  planName: string;
  /** Only gives class credits and has none left (`isUsedUp`). */
  usedUp: boolean;
  /** What an extension would do. Only in the group `soon`, and null there too for one paid online. */
  extension: ExtensionPreview | null;
};

/** The running memberships come in `END_GROUPS`; every other filter is one group of its own. */
export type MembershipGroupId = EndGroup | Exclude<MembershipFilter, "running">;

export type MembershipGroup = {
  id: MembershipGroupId;
  /** How many the whole group has, also where this page shows only a part of it. */
  total: number;
  memberships: MembershipListItem[];
};

const membershipListSelect = {
  ...membershipStateSelect,
  owner: { select: { id: true, ...RECIPIENT_SELECT } },
  members: { where: { endedAt: null, role: "PARTNER" }, orderBy: { joinedAt: "asc" }, select: { user: { select: { name: true } } } },
} satisfies Prisma.MembershipSelect;

type MembershipListRow = Prisma.MembershipGetPayload<{ select: typeof membershipListSelect }>;

/**
 * The memberships of the people `query` finds: the owner's, and those with an open partner seat of theirs. Without a
 * search it is no filter at all, because `userSearchWhere` leaves out anonymized people, whose memberships still count.
 */
function membershipSearchWhere(query: string): Prisma.MembershipWhereInput {
  if (!query) return {};
  const person = userSearchWhere(query);
  return { OR: [{ owner: person }, { members: { some: { endedAt: null, user: person } } }] };
}

/**
 * One page of the ended memberships in `scope`, latest end first. An overdue membership ends with its period but has
 * no `endedAt` until something marks it ended, so each kind is sorted by its own column and the two are merged.
 */
async function endedMembershipsPage(scope: Prisma.MembershipWhereInput, page: number, now: Date) {
  const upToThisPage = page * LIST_PAGE_SIZE;
  const key = { id: true, endedAt: true, currentPeriodEnd: true } satisfies Prisma.MembershipSelect;
  const [marked, overdue] = await Promise.all([
    db.membership.findMany({
      where: { AND: [scope, { status: { in: ENDED_STATUSES } }] },
      orderBy: [{ endedAt: "desc" }, { id: "desc" }],
      take: upToThisPage,
      select: key,
    }),
    db.membership.findMany({
      where: { AND: [scope, overdueWhere(now)] },
      orderBy: [{ currentPeriodEnd: "desc" }, { id: "desc" }],
      take: upToThisPage,
      select: key,
    }),
  ]);
  const ids = [...marked, ...overdue]
    .map((m) => ({ id: m.id, end: (m.endedAt ?? m.currentPeriodEnd).getTime() }))
    .sort((a, b) => b.end - a.end || (a.id < b.id ? 1 : -1))
    .slice(upToThisPage - LIST_PAGE_SIZE, upToThisPage)
    .map(({ id }) => id);
  const rows = await db.membership.findMany({ where: { id: { in: ids } }, select: membershipListSelect });
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/** One page of a list in groups, soonest end first within each: how many rows the groups have, then only the rows of this page. */
async function groupedMembershipsPage(scope: Prisma.MembershipWhereInput, page: number, moment: GymMoment) {
  const whereOf = (group: EndGroup): Prisma.MembershipWhereInput => ({ AND: [scope, endGroupWhere(group, moment)] });
  const totals = await countEach(END_GROUPS, (group) => db.membership.count({ where: whereOf(group) }));
  const parts = groupsOnPage(END_GROUPS.map((id) => ({ id, total: totals[id] })), page, LIST_PAGE_SIZE);
  return Promise.all(
    parts.map(async ({ id, skip, take }) => ({
      id,
      total: totals[id],
      rows: await db.membership.findMany({
        where: whereOf(id),
        orderBy: [{ currentPeriodEnd: "asc" }, { id: "asc" }],
        skip,
        take,
        select: membershipListSelect,
      }),
    })),
  );
}

/**
 * Memberships by how they stand (as `effectiveStatus` works it out), by plan, by source and by person; unknown values are ignored.
 * The running ones are grouped by when they end (`END_GROUPS`), soonest first, and pages go on across the groups; ended ones come
 * latest first. Groups without a row on the page are left out.
 */
export async function listMemberships(params: unknown): Promise<{
  groups: MembershipGroup[];
  /** How many memberships each filter shows for the search and the chosen plan and source. */
  counts: Record<MembershipFilter, number>;
  page: number;
  pageCount: number;
  filters: MembershipListFilters;
  plans: { id: string; name: string; active: boolean }[];
  timeZone: string;
  now: Date;
}> {
  await requireRole("ADMIN");
  const { status, planId, source, q, page } = membershipListQuery.parse(params ?? {});
  const query = q ?? "";
  const now = new Date();
  const scope: Prisma.MembershipWhereInput = {
    ...membershipSearchWhere(query),
    ...(planId ? { planId } : {}),
    ...(source ? { source } : {}),
  };

  const clock = await getGymClock(db);
  const moment: GymMoment = { timeZone: clock.timeZone, now };

  async function pageRows(): Promise<{ id: MembershipGroupId; total?: number; rows: MembershipListRow[] }[]> {
    if (status === "running") return groupedMembershipsPage(scope, page, moment);
    if (status === "ended") return [{ id: status, rows: await endedMembershipsPage(scope, page, now) }];
    const rows = await db.membership.findMany({
      where: { AND: [scope, membershipFilterWhere(status, now)] },
      orderBy: [{ currentPeriodEnd: "asc" }, { id: "asc" }],
      skip: (page - 1) * LIST_PAGE_SIZE,
      take: LIST_PAGE_SIZE,
      select: membershipListSelect,
    });
    return [{ id: status, rows }];
  }

  const [parts, counts, plans] = await Promise.all([
    pageRows(),
    countEach(MEMBERSHIP_FILTERS, (name) => db.membership.count({ where: { AND: [scope, membershipFilterWhere(name, now)] } })),
    db.plan.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, active: true } }),
  ]);
  const balanceOf = await creditBalances(parts.flatMap(({ rows }) => rows));

  return {
    groups: parts
      .filter(({ rows }) => rows.length > 0)
      .map(({ id, total, rows }) => ({
        id,
        total: total ?? counts[status],
        memberships: rows.map((m): MembershipListItem => {
          const end = membershipEnd(m, moment);
          return {
            id: m.id,
            owner: { id: m.owner.id, name: m.owner.name, email: m.owner.email, getsEmail: notificationRecipient(m.owner) !== null },
            planName: m.plan.name,
            partnerNames: m.members.map((seat) => seat.user.name),
            usedUp: isUsedUp({ status: end.status, creditBalance: balanceOf(m.id), plan: m.plan }),
            extension: id === "soon" ? extensionPreview(m, clock, now) : null,
            ...end,
          };
        }),
      })),
    counts,
    page,
    pageCount: pageCount(counts[status]),
    filters: { status, planId: planId ?? null, source: source ?? null, query },
    plans,
    ...moment,
  };
}

export type PendingFreeze = {
  id: string;
  membershipId: string;
  owner: { id: string; name: string };
  planName: string;
  startsAt: Date;
  endsAt: Date;
  category: FreezeCategory;
  requestedAt: Date;
  currentPeriodEnd: Date;
};

/**
 * The freeze requests an admin can still decide: REQUESTED, not started (a request whose start
 * has passed has lapsed), on a running membership. The list and the count share it.
 */
function pendingFreezesWhere(now: Date): Prisma.MembershipFreezeWhereInput {
  return { status: "REQUESTED", startsAt: { gt: now }, membership: runningWhere(now) };
}

/**
 * The pending freeze requests (`pendingFreezesWhere`), soonest start first: the first `limit`, at most
 * `PENDING_FREEZES_LIMIT`, and how many there are.
 */
export async function listPendingFreezes({ limit = PENDING_FREEZES_LIMIT }: { limit?: number } = {}): Promise<{
  freezes: PendingFreeze[];
  total: number;
  timeZone: string;
}> {
  await requireRole("ADMIN");
  const now = new Date();
  const where = pendingFreezesWhere(now);

  const [rows, total, clock] = await Promise.all([
    db.membershipFreeze.findMany({
      where,
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: Math.min(limit, PENDING_FREEZES_LIMIT),
      select: {
        id: true,
        membershipId: true,
        startsAt: true,
        endsAt: true,
        category: true,
        createdAt: true,
        membership: {
          select: { currentPeriodEnd: true, owner: { select: { id: true, name: true } }, plan: { select: { name: true } } },
        },
      },
    }),
    db.membershipFreeze.count({ where }),
    getGymClock(db),
  ]);

  return {
    freezes: rows.map(({ membership, createdAt, ...freeze }) => ({
      ...freeze,
      owner: membership.owner,
      planName: membership.plan.name,
      requestedAt: createdAt,
      currentPeriodEnd: membership.currentPeriodEnd,
    })),
    total,
    timeZone: clock.timeZone,
  };
}

/** How many freeze requests wait for a decision, by the same rule as `listPendingFreezes` and without its limit. */
export async function countPendingFreezes(): Promise<number> {
  await requireRole("ADMIN");
  return db.membershipFreeze.count({ where: pendingFreezesWhere(new Date()) });
}

// ─── Admin: today ────────────────────────────────────────────────────────────

/** How many rows each list on the admin's Today page shows. */
export const TODAY_LIST_LIMIT = 5;
/** How many people a search on the Today page shows; the rest are on the members list. */
export const TODAY_SEARCH_LIMIT = 8;
/** People who joined within this many local days, today included, count as new. */
const NEW_MEMBER_DAYS = 14;

/** The time now and the gym's time zone, for the Today page's date. */
export async function getGymMoment(): Promise<GymMoment> {
  await requireRole("ADMIN");
  const { timeZone } = await getGymClock(db);
  return { timeZone, now: new Date() };
}

/** The people the members list finds for `q`, as its rows: the first `TODAY_SEARCH_LIMIT`, and how many there are. */
export async function searchMembers({ q }: { q: unknown }): Promise<GymMoment & { members: MemberListItem[]; total: number }> {
  await requireRole("ADMIN");
  const now = new Date();
  const where = userSearchWhere(parseListSearch(q));
  const { timeZone } = await getGymClock(db);
  const [members, total] = await Promise.all([memberRows(where, { take: TODAY_SEARCH_LIMIT }, { timeZone, now }), db.user.count({ where })]);
  return { members, total, timeZone, now };
}

export type EndingMembership = {
  id: string;
  planName: string;
  owner: { id: string; name: string; getsEmail: boolean };
  currentPeriodEnd: Date;
  /** What `extendManualMembership` would do; null for one paid online, which nobody extends at the front desk. */
  extension: ExtensionPreview | null;
};

/**
 * The gym memberships to ask about soon: running, on a recurring base plan, with 7 days left or fewer and nothing that renews
 * them. The same as the first group of the memberships list (`endGroupWhere`). Soonest end first; passes, class packs and trials
 * aren't renewed, so they aren't here.
 */
export async function listMembershipsToExtend(): Promise<GymMoment & { memberships: EndingMembership[]; total: number }> {
  await requireRole("ADMIN");
  const now = new Date();
  const clock = await getGymClock(db);
  const where = endGroupWhere("soon", { timeZone: clock.timeZone, now });
  const [rows, total] = await Promise.all([
    db.membership.findMany({
      where,
      orderBy: [{ currentPeriodEnd: "asc" }, { id: "asc" }],
      take: TODAY_LIST_LIMIT,
      include: { plan: { select: planSummarySelect }, owner: { select: { id: true, ...RECIPIENT_SELECT } } },
    }),
    db.membership.count({ where }),
  ]);
  return {
    memberships: rows.map((m) => ({
      id: m.id,
      planName: m.plan.name,
      owner: { id: m.owner.id, name: m.owner.name, getsEmail: notificationRecipient(m.owner) !== null },
      currentPeriodEnd: m.currentPeriodEnd,
      extension: extensionPreview(m, clock, now),
    })),
    total,
    timeZone: clock.timeZone,
    now,
  };
}

export type NewMember = { id: string; name: string; createdAt: Date };

/** Members who joined in the last 14 local days and never had a membership of any kind, newest first. */
export async function listNewWithoutMembership(): Promise<GymMoment & { members: NewMember[]; total: number }> {
  await requireRole("ADMIN");
  const now = new Date();
  const { timeZone } = await getGymClock(db);
  const firstDay = addDaysToDate(localDateOf(now, timeZone), 1 - NEW_MEMBER_DAYS);
  const where: Prisma.UserWhereInput = {
    anonymizedAt: null,
    role: "MEMBER",
    createdAt: { gte: startOfZonedDay(firstDay, timeZone) },
    membershipSeats: { none: {} },
  };
  const [members, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: TODAY_LIST_LIMIT,
      select: { id: true, name: true, createdAt: true },
    }),
    db.user.count({ where }),
  ]);
  return { members, total, timeZone, now };
}

export type MembershipDetailSeat = {
  id: string;
  user: { id: string; name: string; email: string };
  role: MemberRole;
  joinedAt: Date;
  endedAt: Date | null;
};

export type MembershipDetailInvite = {
  id: string;
  email: string;
  /** PENDING past its expiry shows as EXPIRED. */
  status: InviteStatus;
  createdAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByName: string | null;
  revokedAt: Date | null;
  revokedByName: string | null;
  /** Revoked by the system when the membership ended. */
  revokedBySystem: boolean;
};

export type MembershipDetailPayment = AdminPaymentListItem & {
  note: string | null;
  voidedAt: Date | null;
  voidedByName: string | null;
  voidReason: string | null;
  refundedAt: Date | null;
  refundedByName: string | null;
  refundReason: string | null;
  corrections: CorrectionOptions;
};

export type MembershipDetailFreeze = {
  id: string;
  /** Lapsed requests show as CANCELLED, approved freezes that are over as COMPLETED. */
  status: FreezeStatus;
  startsAt: Date;
  endsAt: Date;
  category: FreezeCategory;
  requestedAt: Date;
  requestedByName: string;
  decidedAt: Date | null;
  decidedByName: string | null;
  reason: string | null;
};

export type CreditEntry = { id: string; delta: number; reason: CreditReason; createdAt: Date; actorName: string | null };

export type AuditEntryView = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  actorName: string | null;
  details: Prisma.JsonValue;
  createdAt: Date;
};

export type MembershipDetail = {
  timeZone: string;
  membership: MembershipStanding & MembershipEnd & {
    id: string;
    plan: PlanSummary;
    source: MembershipSource;
    storedStatus: MembershipStatus;
    /** `getsEmail`: our emails to them are sent, e.g. a receipt (`notificationRecipient`). */
    owner: { id: string; name: string; email: string; getsEmail: boolean };
    /** The plan's freeze days a year; 0 when it can't be frozen. */
    maxFreezeDaysPerYear: number;
    createdByName: string | null;
    startsAt: Date;
    currentPeriodStart: Date;
    cancelAtPeriodEnd: boolean;
    createdAt: Date;
    extension: ExtensionPreview | null;
  };
  seats: MembershipDetailSeat[];
  invites: MembershipDetailInvite[];
  payments: MembershipDetailPayment[];
  freezes: MembershipDetailFreeze[];
  /** Null unless the plan uses credits or the ledger has entries. */
  credits: { balance: number; entries: CreditEntry[] } | null;
  /** One page of the rows on the membership and its payments, freezes, and invites; newest first. */
  audit: { entries: AuditEntryView[]; page: number; pageCount: number };
};

/**
 * An admin's view of one membership, with its seats, invites, payments (and allowed corrections),
 * freezes, credits, and the `auditPage` page of its audit trail.
 */
export async function getMembershipDetail(membershipId: string, { auditPage }: { auditPage?: unknown } = {}): Promise<MembershipDetail | null> {
  await requireRole("ADMIN");
  const parsed = z.uuid().safeParse(membershipId);
  if (!parsed.success) return null;
  const id = parsed.data;
  const now = new Date();

  const [m, latestValid, clock] = await Promise.all([
    db.membership.findUnique({
      where: { id },
      select: {
        ...membershipStateSelect,
        createdAt: true,
        plan: { select: { ...planSummarySelect, maxFreezeDaysPerYear: true } },
        owner: { select: { id: true, ...RECIPIENT_SELECT } },
        createdBy: { select: { name: true } },
        members: {
          orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
          select: { id: true, role: true, joinedAt: true, endedAt: true, user: { select: { id: true, name: true, email: true } } },
        },
        invites: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            email: true,
            status: true,
            createdAt: true,
            expiresAt: true,
            acceptedAt: true,
            revokedAt: true,
            revokedById: true,
            acceptedBy: { select: { name: true } },
            revokedBy: { select: { name: true } },
          },
        },
        payments: {
          orderBy: [{ periodStart: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }],
          select: {
            ...adminPaymentListSelect,
            note: true,
            voidedAt: true,
            voidReason: true,
            refundedAt: true,
            refundReason: true,
            voidedBy: { select: { name: true } },
            refundedBy: { select: { name: true } },
          },
        },
        creditEntries: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true, delta: true, reason: true, createdAt: true, actor: { select: { name: true } } },
        },
      },
    }),
    db.payment.findFirst({
      where: { membershipId: id, status: { in: [...VALID_PAYMENT_STATUSES] } },
      orderBy: [...LATEST_VALID_PAYMENT_ORDER],
      select: { id: true },
    }),
    getGymClock(db),
  ]);
  if (!m) return null;

  const freezes = await db.membershipFreeze.findMany({
    where: { membershipId: id },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      status: true,
      startsAt: true,
      endsAt: true,
      category: true,
      createdAt: true,
      decidedAt: true,
      reason: true,
      requestedBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
    },
  });

  const page = parseListPage(auditPage);
  const auditWhere: Prisma.AuditLogWhereInput = {
    OR: [
      { targetType: "membership", targetId: id },
      { targetType: "payment", targetId: { in: m.payments.map((p) => p.id) } },
      { targetType: "membership_freeze", targetId: { in: freezes.map((f) => f.id) } },
      { targetType: "membership_invite", targetId: { in: m.invites.map((i) => i.id) } },
    ],
  };
  const [auditRows, auditTotal] = await Promise.all([
    db.auditLog.findMany({
      where: auditWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: { id: true, action: true, targetType: true, targetId: true, details: true, createdAt: true, actor: { select: { name: true } } },
    }),
    db.auditLog.count({ where: auditWhere }),
  ]);

  const credits =
    m.plan.classAccess === "CREDITS" || m.creditEntries.length > 0
      ? {
          balance: m.creditEntries.reduce((sum, entry) => sum + entry.delta, 0),
          entries: m.creditEntries.map(({ actor, ...entry }) => ({ ...entry, actorName: actor?.name ?? null })),
        }
      : null;

  return {
    timeZone: clock.timeZone,
    membership: {
      id: m.id,
      plan: m.plan,
      source: m.source,
      storedStatus: m.status,
      ...standing(m, m.freezes, now),
      ...membershipEnd(m, { timeZone: clock.timeZone, now }),
      owner: { id: m.owner.id, name: m.owner.name, email: m.owner.email, getsEmail: notificationRecipient(m.owner) !== null },
      maxFreezeDaysPerYear: m.plan.maxFreezeDaysPerYear,
      createdByName: m.createdBy?.name ?? null,
      startsAt: m.startsAt,
      currentPeriodStart: m.currentPeriodStart,
      cancelAtPeriodEnd: m.cancelAtPeriodEnd,
      createdAt: m.createdAt,
      extension: extensionPreview(m, clock, now),
    },
    seats: m.members.map(({ user, ...seat }) => ({ ...seat, user })),
    invites: m.invites.map(({ acceptedBy, revokedBy, revokedById, ...invite }) => ({
      ...invite,
      status: invite.status === "PENDING" && invite.expiresAt.getTime() <= now.getTime() ? "EXPIRED" : invite.status,
      acceptedByName: acceptedBy?.name ?? null,
      revokedByName: revokedBy?.name ?? null,
      revokedBySystem: invite.status === "REVOKED" && revokedById === null,
    })),
    payments: m.payments.map(({ note, voidedAt, voidReason, refundedAt, refundReason, voidedBy, refundedBy, ...row }) => ({
      ...toAdminPaymentListItem(row),
      note,
      voidedAt,
      voidedByName: voidedBy?.name ?? null,
      voidReason,
      refundedAt,
      refundedByName: refundedBy?.name ?? null,
      refundReason,
      corrections: correctionOptions(row, row.id === latestValid?.id),
    })),
    freezes: freezes.map(({ requestedBy, decidedBy, createdAt, ...freeze }) => ({
      ...freeze,
      status: freezeDisplayStatus(freeze, now),
      requestedAt: createdAt,
      requestedByName: requestedBy.name,
      decidedByName: decidedBy?.name ?? null,
    })),
    credits,
    audit: {
      entries: auditRows.map(({ actor, ...entry }) => ({ ...entry, actorName: actor?.name ?? null })),
      page,
      pageCount: pageCount(auditTotal, AUDIT_PAGE_SIZE),
    },
  };
}

/**
 * The currency of a payment, for parsing a refund amount typed in currency units. The form never
 * sends the currency; null when the payment doesn't exist.
 */
export async function getPaymentCurrency(paymentId: string): Promise<string | null> {
  await requireRole("ADMIN");
  const parsed = z.uuid().safeParse(paymentId);
  if (!parsed.success) return null;
  const payment = await db.payment.findUnique({ where: { id: parsed.data }, select: { currency: true } });
  return payment?.currency ?? null;
}

// ─── Admin: payments ─────────────────────────────────────────────────────────

/** The payments list's ranges (`?range=`): `week` is the default, `dates` the days typed in `from` and `to`. */
export const PAYMENT_RANGES = ["week", "today", "month", "all", "dates"] as const;
export type PaymentRange = (typeof PAYMENT_RANGES)[number];

const paymentListQuery = z.object({
  range: z.enum(PAYMENT_RANGES).catch("week").default("week"),
  method: z.enum(PAYMENT_METHODS).optional().catch(undefined),
  status: z.enum(PAYMENT_STATUSES).optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  q: userListQuery.shape.q,
  page: pageSchema,
});

export type PaymentListFilters = {
  range: PaymentRange;
  method: PaymentMethod | null;
  status: PaymentStatus | null;
  /** The range as local dates (YYYY-MM-DD, inclusive) of `paidAt` in the gym's time zone; null where it is open. */
  from: string | null;
  to: string | null;
  /** The searched name or email of the member, empty without a search. */
  query: string;
};

export type MethodTotals = {
  method: PaymentMethod;
  netCents: number;
  count: number;
  /** Its part of the currency's `netCents` in whole percents, which add up to 100 (`wholePercents`). */
  share: number;
};

/** Per currency: taken, refunded, and kept (`net`); voided, pending, and failed payments excluded. */
export type PaymentTotals = {
  currency: string;
  grossCents: number;
  refundedCents: number;
  netCents: number;
  count: number;
  /**
   * What each method with payments kept, in the order of `PAYMENT_METHODS`; their amounts and counts add up to the
   * currency's. The chosen method is in it without payments too, so that it can be let go again.
   */
  methods: MethodTotals[];
};

/** What the totals are in when no payment says so; the schema's default. */
const DEFAULT_CURRENCY = "usd";

function localDayStart(isoDate: string, timeZone: string, offsetDays = 0): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return startOfZonedDay({ year, month, day: day + offsetDays }, timeZone);
}

/** The first and last local day of a range on the day it is `now`; typed dates win over the named range. */
function paymentRangeDays(
  { range, from, to }: { range: PaymentRange; from?: string; to?: string },
  now: Date,
  timeZone: string,
): Pick<PaymentListFilters, "range" | "from" | "to"> {
  if (from || to || range === "dates") return { range: "dates", from: from ?? null, to: to ?? null };
  if (range === "all") return { range, from: null, to: null };
  const today = localDateOf(now, timeZone);
  const first = range === "today" ? today : range === "month" ? { ...today, day: 1 } : addDaysToDate(today, -6);
  return { range, from: isoDate(first), to: isoDate(today) };
}

/**
 * The payments that match `where` summed per currency, and within it per method: one entry at least, with nothing in it when
 * nothing counts. `notCounted` is how many matching payments are voided, pending or failed.
 */
async function paymentTotals(
  where: Prisma.PaymentWhereInput,
  chosen: PaymentMethod | null = null,
): Promise<{ totals: PaymentTotals[]; notCounted: number }> {
  const groups = await db.payment.groupBy({
    by: ["currency", "method", "status"],
    where,
    orderBy: [{ currency: "asc" }, { method: "asc" }, { status: "asc" }],
    _sum: { amountCents: true, amountRefundedCents: true },
    _count: { _all: true },
  });
  const counted = groups.filter(({ status }) => !UNCOLLECTED_PAYMENT_STATUSES.includes(status));
  const currencies = [...new Set((counted.length > 0 ? counted : groups.slice(0, 1)).map(({ currency }) => currency))];

  const totals = (currencies.length > 0 ? currencies : [DEFAULT_CURRENCY]).map((currency): PaymentTotals => {
    const sumOf = (rows: typeof counted) => {
      const grossCents = rows.reduce((sum, { _sum }) => sum + (_sum.amountCents ?? 0), 0);
      const refundedCents = rows.reduce((sum, { _sum }) => sum + (_sum.amountRefundedCents ?? 0), 0);
      return { grossCents, refundedCents, netCents: grossCents - refundedCents, count: rows.reduce((sum, { _count }) => sum + _count._all, 0) };
    };
    const rows = counted.filter((row) => row.currency === currency);
    const methods = PAYMENT_METHODS.map((method) => {
      const { netCents, count } = sumOf(rows.filter((row) => row.method === method));
      return { method, netCents, count };
    }).filter(({ method, count }) => count > 0 || method === chosen);
    const shares = wholePercents(methods.map(({ netCents }) => netCents));
    return { currency, ...sumOf(rows), methods: methods.map((entry, index) => ({ ...entry, share: shares[index] })) };
  });
  return { totals, notCounted: groups.reduce((sum, { _count }) => sum + _count._all, 0) - totals.reduce((sum, { count }) => sum + count, 0) };
}

/**
 * Payments filtered by paid date, method, status and member. The totals, and `notCounted` beside them, follow everything
 * but the method, since that is chosen among them: it changes the list, its `total` and its pages only. Ranges are whole
 * local days. A payment that isn't paid yet has no paid date, so only `all` lists it. Without a search the members don't
 * matter: `userSearchWhere` leaves out anonymized people, whose payments still count.
 */
export async function listPayments(params: unknown): Promise<{
  payments: AdminPaymentListItem[];
  total: number;
  page: number;
  pageCount: number;
  totals: PaymentTotals[];
  notCounted: number;
  filters: PaymentListFilters;
  timeZone: string;
  now: Date;
}> {
  await requireRole("ADMIN");
  const { method, status, page, q, ...asked } = paymentListQuery.parse(params ?? {});
  const query = q ?? "";
  const now = new Date();
  const { timeZone } = await getGymClock(db);
  const { range, from, to } = paymentRangeDays(asked, now, timeZone);

  const paidAt: Prisma.DateTimeNullableFilter = {
    ...(from ? { gte: localDayStart(from, timeZone) } : {}),
    ...(to ? { lt: localDayStart(to, timeZone, 1) } : {}),
  };
  const ofAnyMethod: Prisma.PaymentWhereInput = {
    ...(status ? { status } : {}),
    ...(from || to ? { paidAt } : {}),
    ...(query ? { user: userSearchWhere(query) } : {}),
  };
  const where: Prisma.PaymentWhereInput = { ...ofAnyMethod, ...(method ? { method } : {}) };

  const [rows, total, { totals, notCounted }] = await Promise.all([
    db.payment.findMany({
      where,
      orderBy: [...PAYMENT_LIST_ORDER],
      skip: (page - 1) * LIST_PAGE_SIZE,
      take: LIST_PAGE_SIZE,
      select: adminPaymentListSelect,
    }),
    db.payment.count({ where }),
    paymentTotals(ofAnyMethod, method),
  ]);

  return {
    payments: rows.map(toAdminPaymentListItem),
    total,
    page,
    pageCount: pageCount(total),
    totals,
    notCounted,
    filters: { range, method: method ?? null, status: status ?? null, from, to, query },
    timeZone,
    now,
  };
}

/** What was paid on the current local day: the same totals as `listPayments`, and how many payments they count together. */
export async function getTakenToday(): Promise<{ totals: PaymentTotals[]; count: number }> {
  await requireRole("ADMIN");
  const { timeZone } = await getGymClock(db);
  const today = isoDate(localDateOf(new Date(), timeZone));
  const { totals } = await paymentTotals({ paidAt: { gte: localDayStart(today, timeZone), lt: localDayStart(today, timeZone, 1) } });
  return { totals, count: totals.reduce((sum, { count }) => sum + count, 0) };
}
