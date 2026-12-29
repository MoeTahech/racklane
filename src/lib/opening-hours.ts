import type { GymClock } from "@/lib/services/memberships/rules";
import { formatMinutes, localMinutes, zonedParts } from "@/lib/time";

const MINUTES_PER_DAY = 24 * 60;
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type DayHours = GymClock["openingHours"][number];

/** In two parts, so they can look different: "Open now" and "until 23:00". Open all week has no second part. */
export type OpeningStatus = { state: "open" | "closed"; label: string; detail: string | null };

export type OpeningHoursLine = { days: string; hours: string };

/** The ISO weekday (Monday = 1) `days` days after `weekday`. */
function weekdayAfter(weekday: number, days: number): number {
  return ((weekday - 1 + days) % 7) + 1;
}

function weekdayName(weekday: number): string {
  return WEEKDAY_NAMES[weekday - 1];
}

function isAllDay(hours: DayHours): boolean {
  return hours.opensAtMin === 0 && hours.closesAtMin === MINUTES_PER_DAY;
}

function closingTimeText(closesAtMin: number): string {
  return closesAtMin === MINUTES_PER_DAY ? "midnight" : formatMinutes(closesAtMin);
}

/**
 * Whether the gym is open at `now`, in words, by its local wall clock. Days that meet at midnight
 * count as one opening. A closing 24 hours away or more names its day, unless it is tonight's
 * midnight; an opening on the next local day says "tomorrow", and a later one names its day. Null
 * without opening hours.
 */
export function openingStatus(now: Date, { timeZone, openingHours }: GymClock): OpeningStatus | null {
  if (openingHours.length === 0) return null;
  if (openingHours.length === 7 && openingHours.every(isAllDay)) {
    return { state: "open", label: "Open 24 hours", detail: null };
  }

  const { weekday } = zonedParts(now, timeZone);
  const minute = localMinutes(now, timeZone);
  const hoursIn = (days: number) => openingHours.find((h) => h.weekday === weekdayAfter(weekday, days));
  const today = hoursIn(0);

  if (today && today.opensAtMin <= minute && minute < today.closesAtMin) {
    let days = 0;
    let { closesAtMin } = today;
    while (closesAtMin === MINUTES_PER_DAY) {
      const next = hoursIn(days + 1);
      if (next?.opensAtMin !== 0) break;
      days += 1;
      closesAtMin = next.closesAtMin;
    }
    const time = closingTimeText(closesAtMin);
    const timeAloneIsClear = days === 0 || days * MINUTES_PER_DAY + closesAtMin - minute < MINUTES_PER_DAY;
    const until = timeAloneIsClear ? time : `${weekdayName(weekdayAfter(weekday, days))} at ${time}`;
    return { state: "open", label: "Open now", detail: `until ${until}` };
  }

  const next = openingHours
    .map((hours) => ({ hours, days: (hours.weekday - weekday + 7) % 7 || (hours.opensAtMin > minute ? 0 : 7) }))
    .reduce((soonest, candidate) => (candidate.days < soonest.days ? candidate : soonest));
  const time = formatMinutes(next.hours.opensAtMin);
  const day = next.days === 0 ? "" : next.days === 1 ? "tomorrow " : `${weekdayName(next.hours.weekday)} `;
  return { state: "closed", label: "Closed now", detail: `opens ${day}at ${time}` };
}

/**
 * The week's hours, Monday first, with equal neighbouring days on one line: "Monday to Saturday" and
 * "06:00 to 23:00". A day without hours gets no line.
 */
export function openingHoursLines(openingHours: GymClock["openingHours"]): OpeningHoursLine[] {
  const groups: { first: DayHours; last: DayHours }[] = [];
  for (const day of [...openingHours].sort((a, b) => a.weekday - b.weekday)) {
    const group = groups.at(-1);
    const joins =
      group &&
      day.weekday === group.last.weekday + 1 &&
      day.opensAtMin === group.first.opensAtMin &&
      day.closesAtMin === group.first.closesAtMin;
    if (joins) group.last = day;
    else groups.push({ first: day, last: day });
  }

  return groups.map(({ first, last }) => {
    const days =
      first.weekday === last.weekday
        ? weekdayName(first.weekday)
        : `${weekdayName(first.weekday)} to ${weekdayName(last.weekday)}`;
    const hours = isAllDay(first) ? "24 hours" : `${formatMinutes(first.opensAtMin)} to ${closingTimeText(first.closesAtMin)}`;
    return { days, hours };
  });
}
