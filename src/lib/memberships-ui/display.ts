import type { FreezeStatus, MembershipStatus, PaymentMethod, PaymentStatus, TrialKind } from "@/generated/prisma/client";
import { formatMoney, formatReceiptMoney } from "@/lib/money";
import type {
  BaseSummary,
  JoinablePlan,
  MembershipDetailPayment,
  MyFreeze,
  MyMembership,
  MyPayment,
  OpenBaseView,
  PastMembership,
  RecordablePlan,
} from "@/lib/services/memberships/queries";
import { freezeDisplayStatus, freezeLocalDays, periodLastDay, type FreezeWindow } from "@/lib/services/memberships/rules";
import { localDateSchema } from "@/lib/services/memberships/schemas";
import {
  addDaysToDate,
  addDaysZoned,
  addMonthsToDate,
  formatLocal,
  formatLocalDate,
  formatLocalDateInWords,
  formatLocalDateParts,
  formatLocalDayMonth,
  formatLocalTime,
  localDateOf,
  localDaysBetween,
  type LocalDate,
} from "@/lib/time";
import { PAYMENT_METHOD_LABELS } from "./labels";
import { CONFLICT_REASON_MESSAGES, switchLossText } from "./messages";

const DATE_ONLY = { dateStyle: "medium" } as const;

/** A date as "12 Nov 2026" in the gym's time zone. */
export function formatDay(instant: Date, timeZone: string): string {
  return formatLocal(instant, timeZone, DATE_ONLY);
}

/** The last day a period end covers, as "26 Dec 2026": a midnight end shows the day before. */
export function formatPeriodEndDay(end: Date, timeZone: string): string {
  return formatLocalDate(periodLastDay(end, timeZone));
}

/** An end at the start of a local day (closing at 1440, a closed day, or a DST-gap midnight) covers the whole last day. */
function isMidnightEnd(end: Date, timeZone: string): boolean {
  const lastDay = periodLastDay(end, timeZone);
  const endDay = localDateOf(end, timeZone);
  return lastDay.year !== endDay.year || lastDay.month !== endDay.month || lastDay.day !== endDay.day;
}

/** When a pass ends: "closing (21:00)", or "the end of the day" when the end falls at midnight (closing at 1440). */
export function closingText(end: Date, timeZone: string): string {
  return isMidnightEnd(end, timeZone) ? "the end of the day" : `closing (${formatLocalTime(end, timeZone)})`;
}

/** A period end's last day and its closing time, or null for a midnight end (the whole day). */
function periodEndPieces(end: Date, timeZone: string): { day: string; closing: string | null } {
  return { day: formatPeriodEndDay(end, timeZone), closing: isMidnightEnd(end, timeZone) ? null : formatLocalTime(end, timeZone) };
}

export type PeriodEndParts = { day: string; time: string };

/** A period end split for display: `{ day: "4 Feb 2027", time: "until 23:00" }`, or `time: "end of day"` for a midnight end. */
export function periodEndParts(end: Date, timeZone: string): PeriodEndParts {
  const { day, closing } = periodEndPieces(end, timeZone);
  return { day, time: closing === null ? "end of day" : `until ${closing}` };
}

/** A period end on one line, in the words of `periodEndParts`: "26 Dec 2026, until 23:00", or "26 Dec 2026, end of day". */
export function formatPeriodEnd(end: Date, timeZone: string): string {
  const { day, time } = periodEndParts(end, timeZone);
  return `${day}, ${time}`;
}

export function pluralDays(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** The admin menu's count for screen readers: "1 freeze request waiting", "3 freeze requests waiting". */
export function freezeRequestsWaitingText(count: number): string {
  return `${count} ${count === 1 ? "freeze request" : "freeze requests"} waiting`;
}

function isEndedStatus(status: MembershipStatus): boolean {
  return status === "CANCELLED" || status === "EXPIRED";
}

// ─── Periods and freezes ─────────────────────────────────────────────────────

type PeriodView = { currentPeriodStart: Date; currentPeriodEnd: Date; endsAtClosing: boolean };

/**
 * The period in the freezes' range format, with its end ("26 Nov to 26 Dec 2026, until 23:00"): memberships end at closing time
 * on their last day, or "end of day" when that end falls at midnight. A pass that ends at closing
 * time (Day Pass, Gym Trial) shows "Valid today until closing (21:00)" on its day, else its date
 * with the closing time.
 */
export function periodText(m: PeriodView, timeZone: string, now: Date): string {
  if (m.endsAtClosing) {
    const until = closingText(m.currentPeriodEnd, timeZone);
    const lastDay = periodLastDay(m.currentPeriodEnd, timeZone);
    const today = localDateOf(now, timeZone);
    if (lastDay.year === today.year && lastDay.month === today.month && lastDay.day === today.day) {
      return `Valid today until ${until}`;
    }
    return `${formatPeriodEndDay(m.currentPeriodEnd, timeZone)}, until ${until}`;
  }
  const range = localDateRangeText(localDateOf(m.currentPeriodStart, timeZone), periodLastDay(m.currentPeriodEnd, timeZone));
  return `${range}, ${periodEndParts(m.currentPeriodEnd, timeZone).time}`;
}

type FreezeDates = Pick<FreezeWindow, "startsAt" | "endsAt">;

/** The freeze's last day: `endsAt` is the start of the day after it. */
export function freezeLastDay(f: FreezeDates, timeZone: string): Date {
  return addDaysZoned(f.endsAt, -1, timeZone);
}

/** Whole local days the freeze covers (a DST shift inside it changes nothing). */
export function freezeDayCount(f: FreezeDates, timeZone: string): number {
  const { firstDay, lastDay } = freezeLocalDays(f, timeZone);
  return localDaysBetween(firstDay, lastDay) + 1;
}

/** "10 to 17 Jan 2027", "28 Jan to 3 Feb 2027", "28 Dec 2026 to 3 Jan 2027", or "4 Dec 2026" for one day. */
function localDateRangeText(first: LocalDate, last: LocalDate): string {
  const from = formatLocalDateParts(first);
  const to = formatLocalDate(last);
  if (first.year !== last.year) return `${from.day} ${from.month} ${from.year} to ${to}`;
  if (first.month !== last.month) return `${from.day} ${from.month} to ${to}`;
  if (first.day !== last.day) return `${from.day} to ${to}`;
  return to;
}

/** A day close to today, inside a sentence: "today", "tomorrow", "yesterday", else "Friday 1 January". */
export function nearDayText(day: LocalDate, today: LocalDate): string {
  const away = localDaysBetween(today, day);
  if (away === 0) return "today";
  if (away === 1) return "tomorrow";
  if (away === -1) return "yesterday";
  return formatLocalDateInWords(day);
}

/** "ends tomorrow", "ends Friday 1 January": the last local day of a period that ends soon. */
export function endsSoonText(end: Date, timeZone: string, now: Date): string {
  return `ends ${nearDayText(periodLastDay(end, timeZone), localDateOf(now, timeZone))}`;
}

/** Days given as YYYY-MM-DD, open where null: "24 to 30 Dec 2026", "From 1 Dec 2026", "Up to 30 Dec 2026", "All days" for neither. */
export function paymentRangeText({ from, to }: { from: string | null; to: string | null }): string {
  const first = from ? localDateSchema.parse(from) : null;
  const last = to ? localDateSchema.parse(to) : null;
  if (first && last) return localDateRangeText(first, last);
  if (first) return `From ${formatLocalDate(first)}`;
  if (last) return `Up to ${formatLocalDate(last)}`;
  return "All days";
}

/**
 * The same days as a title: "25 to 31 December", "28 November to 4 December", "Thursday 31 December" for one day. Days
 * outside this year keep theirs, and so do open ranges, in the words of `paymentRangeText`.
 */
export function paymentDaysTitle(range: { from: string | null; to: string | null }, timeZone: string, now: Date): string {
  if (!range.from || !range.to) return paymentRangeText(range);
  const [first, last] = [localDateSchema.parse(range.from), localDateSchema.parse(range.to)];
  const { year } = localDateOf(now, timeZone);
  if (first.year !== year || last.year !== year) return paymentRangeText(range);
  if (range.from === range.to) return formatLocalDateInWords(first);
  return `${first.month === last.month ? first.day : formatLocalDayMonth(first)} to ${formatLocalDayMonth(last)}`;
}

/** What the amount kept is the sum of: "kept from 14 payments", "from 2 matching payments" for a search, "no payments". */
export function keptFromText(count: number, searched: boolean): string {
  const payments = `${searched ? "matching " : ""}${count === 1 ? "payment" : "payments"}`;
  if (count === 0) return `no ${payments}`;
  return `${searched ? "from" : "kept from"} ${count} ${payments}`;
}

/**
 * Why the totals have fewer payments than the list, or none: "2 voided or unpaid payments don't count", and "Voided
 * payments don't count" when `status`, the chosen one's label, is such a kind. Null when every payment counts.
 */
export function notCountedText(notCounted: number, status: string | null): string | null {
  if (notCounted === 0) return null;
  if (status) return `${status} payments don't count`;
  return notCounted === 1 ? "1 voided or unpaid payment doesn't count" : `${notCounted} voided or unpaid payments don't count`;
}

const PAID_BY: Readonly<Record<PaymentMethod, string>> = {
  CASH: "in cash",
  WHISH: "by Whish",
  OMT: "by OMT",
  BANK_TRANSFER: "by bank transfer",
  OTHER: "by another method",
  STRIPE: "by card",
};

/**
 * Which filters found nothing while a method is chosen: "No payments in cash", "No partly refunded payments by Whish",
 * "No payments by Whish match “maya”". `status` is the chosen one's label.
 */
export function noPaymentsText({ method, status, query }: { method: PaymentMethod; status: string | null; query: string }): string {
  const payments = `${status ? `${status.toLowerCase()} ` : ""}payments ${PAID_BY[method]}`;
  return `No ${payments}${query ? ` match “${query}”` : ""}`;
}

/** When a payment was made, for a list's row: "31 Dec, 13:19", with the year once the day has come round again since. */
export function paidAtText(paidAt: Date, timeZone: string, now: Date): string {
  const day = localDateOf(paidAt, timeZone);
  const { day: date, month } = formatLocalDateParts(day);
  const withinAYear = localDaysBetween(addMonthsToDate(localDateOf(now, timeZone), -12), day) > 0;
  return `${withinAYear ? `${date} ${month}` : formatLocalDate(day)}, ${formatLocalTime(paidAt, timeZone)}`;
}

/** "10 to 17 Jan 2027 (8 days)", "28 Dec 2026 to 3 Jan 2027 (7 days)", or "4 Dec 2026 (1 day)". */
export function freezeDaysText(f: FreezeDates, timeZone: string): string {
  const { firstDay, lastDay } = freezeLocalDays(f, timeZone);
  return `${localDateRangeText(firstDay, lastDay)} (${pluralDays(freezeDayCount(f, timeZone))})`;
}

// ─── Period progress ─────────────────────────────────────────────────────────

type ProgressFreeze = Pick<MyFreeze, "status" | "startsAt" | "endsAt">;
type ProgressMembership = PeriodView & { freezes: readonly ProgressFreeze[] };

/**
 * A line under the bar: inside an approved freeze, or an approved freeze still ahead. Inside one it also has the
 * freeze's days, which the period end already includes, its dates ("10 to 17 Jan 2027") and the day the membership
 * starts again ("Monday 18 January"). Only one freeze can be open at a time, so no other one follows it directly.
 */
export type PeriodFreezeNote =
  | { kind: "frozen"; text: string; days: number; dates: string; startsAgain: string }
  | { kind: "includes_freeze"; text: string };

/**
 * What the period card shows (decision 11):
 * - `pass`: a pass that ends at closing (Day Pass, Gym Trial) has no bar; `until` is
 *   `closingText` ("closing (21:00)", "the end of the day"), `isToday` whether its day is today;
 * - `period`: Day `day` of `totalDays`, counted in local calendar days from the start day to the
 *   last day (both inclusive), `day` clamped to `1..totalDays`; `daysLeft` is the whole days after
 *   today. `valueText` is the progress bar's `aria-valuetext`.
 */
export type PeriodProgress =
  | { kind: "pass"; isToday: boolean; day: string; until: string }
  | {
      kind: "period";
      day: number;
      totalDays: number;
      daysLeft: number;
      isLastDay: boolean;
      started: string;
      end: PeriodEndParts;
      valueText: string;
      freezeNote: PeriodFreezeNote | null;
    };

function periodFreezeNote(freezes: readonly ProgressFreeze[], timeZone: string, now: Date): PeriodFreezeNote | null {
  const t = now.getTime();
  const approved = freezes.filter((f) => f.status === "APPROVED" && f.endsAt.getTime() > t);
  const current = approved.find((f) => f.startsAt.getTime() <= t);
  if (current) {
    const { firstDay, lastDay } = freezeLocalDays(current, timeZone);
    const days = freezeDayCount(current, timeZone);
    return {
      kind: "frozen",
      text: `Paused. ${pluralDays(days)} ${days === 1 ? "is" : "are"} added at the end.`,
      days,
      dates: localDateRangeText(firstDay, lastDay),
      startsAgain: formatLocalDateInWords(addDaysToDate(lastDay, 1)),
    };
  }
  const next = approved.reduce<ProgressFreeze | null>(
    (soonest, f) => (soonest === null || f.startsAt.getTime() < soonest.startsAt.getTime() ? f : soonest),
    null,
  );
  return next ? { kind: "includes_freeze", text: `Includes a freeze, ${freezeDaysText(next, timeZone)}` } : null;
}

export function periodProgress(m: ProgressMembership, timeZone: string, now: Date): PeriodProgress {
  const today = localDateOf(now, timeZone);
  const lastDay = periodLastDay(m.currentPeriodEnd, timeZone);
  if (m.endsAtClosing) {
    return {
      kind: "pass",
      isToday: localDaysBetween(today, lastDay) === 0,
      day: formatLocalDate(lastDay),
      until: closingText(m.currentPeriodEnd, timeZone),
    };
  }

  const startDay = localDateOf(m.currentPeriodStart, timeZone);
  const totalDays = Math.max(1, localDaysBetween(startDay, lastDay) + 1);
  const day = Math.min(totalDays, Math.max(1, localDaysBetween(startDay, today) + 1));
  const daysLeft = totalDays - day;
  const end = periodEndParts(m.currentPeriodEnd, timeZone);
  const left = daysLeft === 0 ? "last day" : `${pluralDays(daysLeft)} left`;
  return {
    kind: "period",
    day,
    totalDays,
    daysLeft,
    isLastDay: daysLeft === 0,
    started: formatLocalDate(startDay),
    end,
    valueText: `Day ${day} of ${totalDays}, ${left}, ends ${end.day}`,
    freezeNote: periodFreezeNote(m.freezes, timeZone, now),
  };
}

// ─── Stat tiles and the primary action ───────────────────────────────────────

const LAST_PAYMENT_STATUSES: readonly PaymentStatus[] = ["SUCCEEDED", "PARTIALLY_REFUNDED"];

/**
 * The latest paid or partly refunded payment on the membership, from the viewer's own payments
 * (`MyMembershipsView.payments`), so a partner never sees the owner's; null without one.
 */
export function lastPaymentFor<P extends Pick<MyPayment, "membershipId" | "status" | "paidAt">>(
  membershipId: string,
  payments: readonly P[],
): P | null {
  const paidAt = (p: P) => p.paidAt?.getTime() ?? -Infinity;
  return payments
    .filter((p) => p.membershipId === membershipId && LAST_PAYMENT_STATUSES.includes(p.status))
    .reduce<P | null>((latest, p) => (latest === null || paidAt(p) > paidAt(latest) ? p : latest), null);
}

export type PrimaryMemberAction = "request_freeze" | `start_trial:${TrialKind}` | "send_invite" | null;

type PrimaryActionView = {
  current: readonly Pick<MyMembership, "freezeRequest" | "canInvite" | "pendingInvite">[];
  trials: Readonly<Record<TrialKind, { eligible: boolean }>>;
};

/**
 * The one action the member page fills (decision 12), in priority order among those on the page:
 * requesting a freeze, starting the Gym Trial, then the Class Trial, then sending an invite (the
 * invite form shows only without a pending invite). Null when none is there.
 */
export function primaryMemberAction({ current, trials }: PrimaryActionView): PrimaryMemberAction {
  if (current.some((m) => m.freezeRequest?.state === "available")) return "request_freeze";
  if (trials.GYM.eligible) return "start_trial:GYM";
  if (trials.CLASS.eligible) return "start_trial:CLASS";
  if (current.some((m) => m.canInvite && m.pendingInvite === null)) return "send_invite";
  return null;
}

const CANCELLABLE_FREEZE_STATUSES: readonly FreezeStatus[] = ["REQUESTED", "APPROVED"];

/** The owner (or an admin) can cancel a requested or approved freeze until it starts. */
export function canCancelFreeze(f: FreezeWindow, now: Date): boolean {
  return CANCELLABLE_FREEZE_STATUSES.includes(freezeDisplayStatus(f, now)) && f.startsAt.getTime() > now.getTime();
}

// ─── Change plan ─────────────────────────────────────────────────────────────

/**
 * The plans to show a member who could change plan: the other recurring base plans, when they own
 * a current manual recurring base membership (not a Day Pass or Gym Trial, not a partner seat, not
 * an online subscription, which the front desk can't switch). Trials, the Day Pass and add-ons
 * never appear. Empty for anyone else.
 */
export function changePlanOptions(
  plans: readonly JoinablePlan[],
  current: readonly Pick<MyMembership, "plan" | "seat" | "source">[],
): JoinablePlan[] {
  const owned = current.find(
    ({ plan, seat, source }) => seat.role === "OWNER" && source === "MANUAL" && plan.type === "BASE" && plan.billing === "RECURRING",
  );
  if (!owned) return [];
  return plans.filter(
    (plan) => plan.id !== owned.plan.id && plan.type === "BASE" && plan.billing === "RECURRING" && plan.trialKind === null,
  );
}

// ─── Admin lists ─────────────────────────────────────────────────────────────

type RowEnd = Pick<BaseSummary, "status" | "endedAt" | "endsAtClosing" | "currentPeriodEnd" | "accessUntil" | "frozenUntil" | "endsSoon">;

/** The last local day of what ended: a partner's seat ends at the moment they left, a membership at its last day's end, which may be the next midnight. */
function endedLastDay(status: RowEnd["status"], endedAt: Date, timeZone: string): LocalDate {
  return status === "LEFT" ? localDateOf(endedAt, timeZone) : periodLastDay(endedAt, timeZone);
}

/** Whole local days until a period's last day: "3 days left", "Last day", or null once it is over. */
export function daysLeftText(end: Date, timeZone: string, now: Date): string | null {
  const daysLeft = localDaysBetween(localDateOf(now, timeZone), periodLastDay(end, timeZone));
  if (daysLeft < 0) return null;
  return daysLeft === 0 ? "Last day" : `${pluralDays(daysLeft)} left`;
}

/**
 * `soon`: the detail counts the last 7 days, so it is shown in yellow (`EndsSoon`). Not for a freeze, whose days are paused,
 * for a past due membership, or for a pass that is over at closing time, which is in its last days from the start.
 */
export type MembershipEndText = { day: string; detail: string | null; soon: boolean };

/**
 * A list row's end: its day, and what it means today. "Ended 12 days ago", "Back on 6 Jan 2027" while frozen, "Access until
 * 31 Dec 2026" while past due, else "54 days left", "Last day", or the closing time of a pass that is for today.
 */
export function membershipEndText(m: RowEnd, timeZone: string, now: Date): MembershipEndText {
  if (m.endedAt) {
    const lastDay = endedLastDay(m.status, m.endedAt, timeZone);
    const ago = localDaysBetween(lastDay, localDateOf(now, timeZone));
    const verb = m.status === "LEFT" ? "Left" : "Ended";
    return { day: formatLocalDate(lastDay), detail: ago <= 0 ? `${verb} today` : `${verb} ${pluralDays(ago)} ago`, soon: false };
  }
  const { day, time } = periodEndParts(m.currentPeriodEnd, timeZone);
  if (m.frozenUntil) return { day, detail: `Back on ${formatDay(m.frozenUntil, timeZone)}`, soon: false };
  if (m.accessUntil) {
    const over = m.accessUntil.getTime() <= now.getTime();
    return { day, detail: `${over ? "No access since" : "Access until"} ${formatDay(m.accessUntil, timeZone)}`, soon: false };
  }
  const left = daysLeftText(m.currentPeriodEnd, timeZone, now);
  if (m.endsAtClosing) return { day, detail: left === "Last day" ? `Today, ${time}` : left, soon: false };
  return { day, detail: left, soon: m.endsSoon && left !== null };
}

/** "ends 31 Mar": without the year, unless the day comes round once more before it. */
function endsText(end: Date, timeZone: string, now: Date): string {
  const lastDay = periodLastDay(end, timeZone);
  const { day, month } = formatLocalDateParts(lastDay);
  const withinAYear = localDaysBetween(lastDay, addMonthsToDate(localDateOf(now, timeZone), 12)) > 0;
  return `ends ${withinAYear ? `${day} ${month}` : formatLocalDate(lastDay)}`;
}

/**
 * The plan and its end on one line, for a list on a phone: "Basic 3 months, ends 31 Mar". A membership that has ended, a
 * past due one and a pass for today say what that means instead, as in the list's "Ends" column.
 */
export function membershipRowText(m: RowEnd & { planName: string }, timeZone: string, now: Date): string {
  const { detail } = membershipEndText(m, timeZone, now);
  if (!detail) return m.planName;
  if (m.endedAt || m.accessUntil || (m.endsAtClosing && detail.startsWith("Today"))) {
    return `${m.planName}, ${detail.charAt(0).toLowerCase()}${detail.slice(1)}`;
  }
  return `${m.planName}, ${endsText(m.currentPeriodEnd, timeZone, now)}`;
}

/** "8 of 10 credits left", "All 10 credits used". A balance above the plan's credits, after a correction, stands alone. */
export function creditsText(balance: number, planCredits: number | null): string {
  if (balance <= 0) {
    if (planCredits === null) return "No credits left";
    return planCredits === 1 ? "The only credit is used" : `All ${planCredits} credits used`;
  }
  if (planCredits !== null && planCredits > 1 && balance <= planCredits) return `${balance} of ${planCredits} credits left`;
  return `${balance} ${balance === 1 ? "credit" : "credits"} left`;
}

// ─── Past memberships ────────────────────────────────────────────────────────

/**
 * A membership's period, running or ended: `periodText`, unless it ended before the period did (cancelled, switched, voided).
 * Then only the days it ran, without a closing time: "3 to 20 Dec 2026", or "31 Dec 2026" for one day.
 */
export function membershipPeriodText(
  m: PeriodView & { status: MembershipStatus; endedAt: Date | null },
  timeZone: string,
  now: Date,
): string {
  if (m.endedAt === null || m.endedAt.getTime() >= m.currentPeriodEnd.getTime()) return periodText(m, timeZone, now);
  return localDateRangeText(localDateOf(m.currentPeriodStart, timeZone), endedLastDay(m.status, m.endedAt, timeZone));
}

/** A former partner's own days ("26 Nov to 10 Dec 2026"), or the ended membership's (`membershipPeriodText`). */
export function pastPeriodText(entry: PastMembership, timeZone: string, now: Date): string {
  if (entry.status !== "LEFT") return membershipPeriodText(entry, timeZone, now);
  return localDateRangeText(localDateOf(entry.joinedAt, timeZone), endedLastDay(entry.status, entry.endedAt, timeZone));
}

// ─── Payment periods ─────────────────────────────────────────────────────────

/**
 * The local days a payment covers, in the freezes' range format: "27 Dec 2026 to 26 Jan 2027".
 * An extension (its period starts after the membership's current period start) starts at the
 * previous end, so it covers from the day after that end's last day; the first payment covers
 * from its start's day.
 */
export function paymentCoversText(
  payment: { periodStart: Date; periodEnd: Date },
  membershipPeriodStart: Date | null,
  timeZone: string,
): string {
  const isExtension = membershipPeriodStart !== null && payment.periodStart.getTime() > membershipPeriodStart.getTime();
  const firstDay = isExtension ? addDaysToDate(periodLastDay(payment.periodStart, timeZone), 1) : localDateOf(payment.periodStart, timeZone);
  return localDateRangeText(firstDay, periodLastDay(payment.periodEnd, timeZone));
}

// ─── Receipts ────────────────────────────────────────────────────────────────

/** What a receipt shows of a payment: the same fields in the receipt email and on the receipt page. */
export type ReceiptFields = {
  /** The payment's id. */
  receiptNumber: string;
  planName: string | null;
  amountCents: number;
  currency: string;
  method: PaymentMethod;
  paidAt: Date;
  periodStart: Date | null;
  periodEnd: Date | null;
  /** The membership's current period start, so an extension's covered days start the day after the previous end. */
  membershipPeriodStart: Date | null;
};

/** The printable receipt's path: the payment id only, no token or query string; the page checks who may see it. */
export function receiptPath(paymentId: string): string {
  return `/receipts/${encodeURIComponent(paymentId)}`;
}

/**
 * A receipt's lines as term and value pairs: receipt number, plan, amount, method, paid on and the
 * days covered. The plan and the days are left out when the payment has none.
 */
export function receiptLines(receipt: ReceiptFields, timeZone: string): (readonly [string, string])[] {
  const { periodStart, periodEnd } = receipt;
  return [
    ["Receipt number", receipt.receiptNumber],
    ...(receipt.planName ? [["Plan", receipt.planName] as const] : []),
    ["Amount", formatReceiptMoney(receipt.amountCents, receipt.currency)],
    ["Method", PAYMENT_METHOD_LABELS[receipt.method]],
    ["Paid on", formatDay(receipt.paidAt, timeZone)],
    ...(periodStart && periodEnd
      ? [["Covers", paymentCoversText({ periodStart, periodEnd }, receipt.membershipPeriodStart, timeZone)] as const]
      : []),
  ];
}

type ReceiptCorrection = {
  status: PaymentStatus;
  amountCents: number;
  amountRefundedCents: number;
  currency: string;
  voidedAt: Date | null;
  refundedAt: Date | null;
};

/**
 * The sentence at the top of a receipt whose payment was corrected or disputed: "This payment was
 * voided on 12 Dec 2026, so it no longer counts as paid.", "$10.00 of $30.00 was refunded on
 * 12 Dec 2026." Null for a payment that stands as paid.
 */
export function receiptNotice(payment: ReceiptCorrection, timeZone: string): string | null {
  const on = (at: Date | null) => (at ? ` on ${formatDay(at, timeZone)}` : "");
  const refunded = formatReceiptMoney(payment.amountRefundedCents, payment.currency);
  switch (payment.status) {
    case "VOIDED":
      return `This payment was voided${on(payment.voidedAt)}, so it no longer counts as paid.`;
    case "REFUNDED":
      return `The full amount, ${refunded}, was refunded${on(payment.refundedAt)}.`;
    case "PARTIALLY_REFUNDED":
      return `${refunded} of ${formatReceiptMoney(payment.amountCents, payment.currency)} was refunded${on(payment.refundedAt)}.`;
    case "DISPUTED":
      return "This payment is disputed with the card issuer.";
    default:
      return null;
  }
}

/**
 * The visually hidden text after a payment row's "Receipt" link: " for $135, paid 12 Dec 2026,
 * 14:05", with the payer first where a list mixes members (" for Dana Haddad, $135, …"). The
 * paid time keeps two payments on one day apart.
 */
export function receiptLinkContext(
  payment: { amountCents: number; currency: string; paidAt: Date | null },
  timeZone: string,
  payerName?: string,
): string {
  const parts = [
    ...(payerName ? [payerName] : []),
    formatMoney(payment.amountCents, payment.currency),
    ...(payment.paidAt ? [`paid ${formatLocal(payment.paidAt, timeZone)}`] : []),
  ];
  return ` for ${parts.join(", ")}`;
}

// ─── Plan prices ─────────────────────────────────────────────────────────────

/**
 * A plan's price in a plan list: "$30/month" for a monthly plan. Other plans show the bare
 * price, since their names carry the period ("Basic 3 months", "Day Pass").
 */
export function planPriceText(plan: Pick<JoinablePlan, "priceCents" | "currency" | "billing" | "intervalMonths">): string {
  const price = formatMoney(plan.priceCents, plan.currency);
  return plan.billing === "RECURRING" && plan.intervalMonths === 1 ? `${price}/month` : price;
}

// ─── Payment corrections ─────────────────────────────────────────────────────

type CorrectedPayment = { periodStart: Date | null; amountCents: number };
type CorrectedMembership = { status: MembershipStatus; currentPeriodStart: Date };

/**
 * What voiding the payment (or refunding it in full) does to its membership, as the service
 * decides it: nothing once the membership has ended; cancellation when the payment activated it
 * (its period starts at or before the current period start); else the end moves back to the
 * payment's period start, which ends the membership when that is already past.
 */
export function correctionEffect(payment: CorrectedPayment, membership: CorrectedMembership, timeZone: string, now: Date): string {
  if (isEndedStatus(membership.status) || payment.periodStart === null) return "The membership has ended, so it stays as it is.";
  if (payment.periodStart.getTime() <= membership.currentPeriodStart.getTime()) return "This cancels the membership.";
  const date = formatPeriodEndDay(payment.periodStart, timeZone);
  return payment.periodStart.getTime() <= now.getTime()
    ? `The membership's end moves back to ${date}, which has passed, so it ends now.`
    : `The membership's end moves back to ${date}.`;
}

/**
 * The refund dialog's description for the amount typed so far: a full refund withdraws the paid
 * period like a void; a partial one (or an amount not parsed yet) changes only the amounts. A
 * payment that can't be refunded in full (`canRefundFull`) only ever gets the partial text.
 */
export function refundEffectText(
  amountCents: number | null,
  payment: CorrectedPayment & { canRefundFull: boolean },
  membership: CorrectedMembership,
  timeZone: string,
  now: Date,
): string {
  if (payment.canRefundFull && amountCents !== null && amountCents === payment.amountCents) {
    return `Refunding the full amount withdraws the paid period. ${correctionEffect(payment, membership, timeZone, now)}`;
  }
  return "A partial refund changes only the amounts; the membership stays as it is.";
}

/** The visually hidden text after Approve or Reject in the pending freeze queue: " freeze for Sam Lee, 10 to 17 Jan 2027 (8 days)". */
export function freezeButtonContext(freeze: FreezeDates & { owner: { name: string } }, timeZone: string): string {
  return ` freeze for ${freeze.owner.name}, ${freezeDaysText(freeze, timeZone)}`;
}

/**
 * The visually hidden text after a payment row's "Void" or "Refund": " payment, $135, 12 Dec
 * 2026". The date is left out when the payment has none.
 */
export function paymentButtonContext(payment: { amountCents: number; currency: string; paidAt: Date | null }, timeZone: string): string {
  const amount = formatMoney(payment.amountCents, payment.currency);
  return payment.paidAt ? ` payment, ${amount}, ${formatDay(payment.paidAt, timeZone)}` : ` payment, ${amount}`;
}

// ─── Payment history (admin only) ────────────────────────────────────────────

type PaymentHistory = Pick<
  MembershipDetailPayment,
  | "recordedByName"
  | "reference"
  | "note"
  | "voidedAt"
  | "voidedByName"
  | "voidReason"
  | "refundedAt"
  | "refundedByName"
  | "refundReason"
  | "amountRefundedCents"
  | "currency"
>;

function actorName(name: string | null): string {
  return name ?? "the system";
}

/**
 * What happened to a payment, for the admin's membership page: who recorded it, its reference
 * and note, and who voided or refunded it, when, and why. Never shown to members.
 */
export function paymentHistoryLines(p: PaymentHistory, timeZone: string): string[] {
  const lines = [`Recorded by ${actorName(p.recordedByName)}`];
  if (p.reference) lines.push(`Reference: ${p.reference}`);
  if (p.note) lines.push(`Note: ${p.note}`);
  if (p.voidedAt) {
    const reason = p.voidReason ? `: ${p.voidReason}` : "";
    lines.push(`Voided ${formatDay(p.voidedAt, timeZone)} by ${actorName(p.voidedByName)}${reason}`);
  }
  if (p.refundedAt) {
    const reason = p.refundReason ? `: ${p.refundReason}` : "";
    const amount = formatMoney(p.amountRefundedCents, p.currency);
    lines.push(`Refunded ${amount} on ${formatDay(p.refundedAt, timeZone)} by ${actorName(p.refundedByName)}${reason}`);
  }
  return lines;
}

// ─── Record payment ──────────────────────────────────────────────────────────

const PAID_HOW: Readonly<Record<PaymentMethod, string>> = {
  CASH: " in cash",
  WHISH: " with Whish",
  OMT: " with OMT",
  BANK_TRANSFER: " by bank transfer",
  OTHER: "",
  STRIPE: " by card",
};

/** An amount and how it was paid: "$81 in cash", "$135 with OMT"; "$81" for another or no method. */
export function paidText(amountCents: number, currency: string, method: PaymentMethod | null): string {
  return `${formatMoney(amountCents, currency)}${method ? PAID_HOW[method] : ""}`;
}

export type RecordPaymentNotice = {
  tone: "info" | "warning" | "error";
  text: string;
  /** Recording this plan can't succeed; submit is disabled. */
  blocked: boolean;
  /** Submit opens a confirmation (a switch) that sends `confirmSwitch`. */
  needsConfirm: boolean;
  confirmTitle: string | null;
  confirmText: string | null;
};

type NoticePlan = Pick<RecordablePlan, "name" | "replacement" | "closedForToday">;
type NoticeOpenBase = Pick<OpenBaseView, "planName" | "remainingDays" | "hasPartner">;

function notice(tone: RecordPaymentNotice["tone"], text: string, blocked: boolean): RecordPaymentNotice {
  return { tone, text, blocked, needsConfirm: false, confirmTitle: null, confirmText: null };
}

/** What recording `plan` does to the member's open base (decision 3), or null when nothing needs saying. */
export function recordPaymentNotice(plan: NoticePlan, openBase: NoticeOpenBase | null): RecordPaymentNotice | null {
  if (plan.closedForToday) {
    return notice("warning", `The gym is closed for the rest of today, so a ${plan.name} can't start now.`, true);
  }

  const current = openBase?.planName ?? "current membership";
  const { replacement } = plan;
  switch (replacement.action) {
    case "none":
      return null;
    case "supersede":
      return notice("info", `Their ${current} ends now.`, false);
    case "same_plan":
      return notice("info", `They already have ${plan.name}. Use Extend on that membership to add a period.`, true);
    case "conflict":
      return notice("error", CONFLICT_REASON_MESSAGES[replacement.reason], true);
    case "switch": {
      const text = switchLossText({
        fromName: openBase?.planName ?? "The current membership",
        remainingDays: openBase?.remainingDays ?? 0,
        hasPartner: openBase?.hasPartner ?? false,
      });
      const confirmTitle = openBase ? `Switch ${openBase.planName} to ${plan.name}?` : `Switch to ${plan.name}?`;
      return { tone: "warning", text, blocked: false, needsConfirm: true, confirmTitle, confirmText: text };
    }
  }
}
