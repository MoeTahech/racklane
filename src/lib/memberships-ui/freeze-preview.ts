import { addDaysToDate, formatLocalDate, formatLocalDateParts, localDaysBetween, type LocalDate } from "@/lib/time";

export type FreezePreviewInput = {
  /** What the member chose so far; null for an empty or half-typed date. */
  firstDay: LocalDate | null;
  lastDay: LocalDate | null;
  /** The first day a freeze can start on. */
  earliestStart: LocalDate;
  /** The last day the membership covers now (`periodLastDay`). */
  membershipLastDay: LocalDate;
  maxDays: number;
  daysLeft: number;
};

/**
 * - `no_dates`: a date is missing, or the service would refuse the two whatever the days left.
 * - `over_days_left`: more days than the member has left.
 * - `moves_end`: once approved, the membership's last day is `newLastDay`.
 */
export type FreezePreview =
  | { kind: "no_dates" }
  | { kind: "over_days_left"; days: number }
  | { kind: "moves_end"; days: number; newLastDay: LocalDate };

/**
 * What a freeze on these days would do, for the form to say before it is sent. Only a preview: the
 * service checks the dates and the days left again. `newLastDay` is the last day of the period end
 * that `shiftPeriodEnd` gives on approval, for any opening hours.
 */
export function freezePreview({ firstDay, lastDay, earliestStart, membershipLastDay, maxDays, daysLeft }: FreezePreviewInput): FreezePreview {
  if (!firstDay || !lastDay) return { kind: "no_dates" };
  const days = localDaysBetween(firstDay, lastDay) + 1;
  const startsInTime = localDaysBetween(earliestStart, firstDay) >= 0 && localDaysBetween(firstDay, membershipLastDay) >= 0;
  if (days < 1 || days > maxDays || !startsInTime) return { kind: "no_dates" };
  if (days > daysLeft) return { kind: "over_days_left", days };
  return { kind: "moves_end", days, newLastDay: addDaysToDate(membershipLastDay, days) };
}

/** A day named right after `other`, which has its year: "16 Feb", or "27 Dec 2026" when the years differ. */
export function dayAfterAnother(day: LocalDate, other: LocalDate): string {
  if (day.year !== other.year) return formatLocalDate(day);
  const parts = formatLocalDateParts(day);
  return `${parts.day} ${parts.month}`;
}
