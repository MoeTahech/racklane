import { describe, expect, it } from "vitest";
import { periodEndOn, periodLastDay, shiftPeriodEnd, type GymClock } from "@/lib/services/memberships/rules";
import { MAX_FREEZE_DAYS } from "@/lib/services/memberships/schemas";
import { addDaysToDate, type LocalDate } from "@/lib/time";
import { dayAfterAnother, freezePreview, type FreezePreviewInput } from "./freeze-preview";

const day = (year: number, month: number, date: number): LocalDate => ({ year, month, day: date });

const EARLIEST = day(2027, 1, 3);
const MEMBERSHIP_LAST_DAY = day(2027, 2, 16);

function preview(firstDay: LocalDate | null, lastDay: LocalDate | null, overrides: Partial<FreezePreviewInput> = {}) {
  return freezePreview({
    firstDay,
    lastDay,
    earliestStart: EARLIEST,
    membershipLastDay: MEMBERSHIP_LAST_DAY,
    maxDays: MAX_FREEZE_DAYS,
    daysLeft: 30,
    ...overrides,
  });
}

describe("freezePreview", () => {
  it("counts both days and moves the membership's last day by them", () => {
    expect(preview(day(2027, 1, 10), day(2027, 1, 17))).toEqual({ kind: "moves_end", days: 8, newLastDay: day(2027, 2, 24) });
    expect(preview(EARLIEST, EARLIEST)).toEqual({ kind: "moves_end", days: 1, newLastDay: day(2027, 2, 17) });
  });

  it("says nothing about the end until both dates are there", () => {
    expect(preview(null, null)).toEqual({ kind: "no_dates" });
    expect(preview(day(2027, 1, 10), null)).toEqual({ kind: "no_dates" });
    expect(preview(null, day(2027, 1, 17))).toEqual({ kind: "no_dates" });
  });

  it("says nothing about the end for a last day before the first, or more than 30 days", () => {
    expect(preview(day(2027, 1, 10), day(2027, 1, 9))).toEqual({ kind: "no_dates" });
    expect(preview(day(2027, 1, 10), day(2027, 2, 8))).toMatchObject({ kind: "moves_end", days: 30 });
    expect(preview(day(2027, 1, 10), day(2027, 2, 9))).toEqual({ kind: "no_dates" });
    expect(preview(day(2027, 1, 10), day(2027, 2, 9), { daysLeft: 22 })).toEqual({ kind: "no_dates" });
  });

  it("promises no end for a first day the gym would refuse: too soon, or after the membership", () => {
    expect(preview(day(2027, 1, 2), day(2027, 1, 9))).toEqual({ kind: "no_dates" });
    // A year typed digit by digit is a date in the year 2 first.
    expect(preview(day(2, 1, 10), day(2, 1, 17))).toEqual({ kind: "no_dates" });
    expect(preview(MEMBERSHIP_LAST_DAY, day(2027, 2, 18))).toMatchObject({ kind: "moves_end", days: 3 });
    expect(preview(day(2027, 2, 17), day(2027, 2, 18))).toEqual({ kind: "no_dates" });
  });

  it("gives no end date for more days than are left", () => {
    expect(preview(day(2027, 1, 10), day(2027, 2, 3), { daysLeft: 22 })).toEqual({ kind: "over_days_left", days: 25 });
    expect(preview(day(2027, 1, 10), day(2027, 1, 31), { daysLeft: 22 })).toMatchObject({ kind: "moves_end", days: 22 });
  });

  describe("gives the day that approval gives (shiftPeriodEnd)", () => {
    const hours = (closesAtMin: number, weekdays = [1, 2, 3, 4, 5, 6, 7]): GymClock => ({
      timeZone: "Asia/Beirut",
      openingHours: weekdays.map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin })),
    });
    const clocks: [string, GymClock][] = [
      ["closing at 22:00", hours(1320)],
      ["closing at midnight", hours(1440)],
      ["closed at weekends", hours(1320, [1, 2, 3, 4, 5])],
      ["never open", hours(1320, [])],
    ];
    const lastDays: [string, LocalDate][] = [
      ["an ordinary month", day(2027, 2, 16)],
      ["the end of a year", day(2027, 12, 20)],
      ["the end of February in a leap year", day(2028, 2, 15)],
      ["the clocks going forward", day(2027, 3, 20)],
      ["the clocks going back", day(2027, 10, 20)],
    ];

    it.each(clocks.flatMap(([clockName, clock]) => lastDays.map(([name, lastDay]) => ({ clockName, name, clock, lastDay }))))(
      "$clockName, over $name",
      ({ clock, lastDay }) => {
        const end = periodEndOn(lastDay, clock);
        const membershipLastDay = periodLastDay(end, clock.timeZone);
        const firstDay = addDaysToDate(lastDay, -3);
        for (let days = 1; days <= MAX_FREEZE_DAYS; days++) {
          expect(preview(firstDay, addDaysToDate(firstDay, days - 1), { earliestStart: firstDay, membershipLastDay })).toEqual({
            kind: "moves_end",
            days,
            newLastDay: periodLastDay(shiftPeriodEnd(end, days, clock), clock.timeZone),
          });
        }
      },
    );
  });
});

describe("dayAfterAnother", () => {
  it("names the year only when it differs", () => {
    expect(dayAfterAnother(day(2027, 2, 16), day(2027, 2, 24))).toBe("16 Feb");
    expect(dayAfterAnother(day(2026, 12, 27), day(2027, 1, 4))).toBe("27 Dec 2026");
  });
});
