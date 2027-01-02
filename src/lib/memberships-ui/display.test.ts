import { describe, expect, it } from "vitest";
import type { FreezeStatus, InviteStatus, MembershipStatus, PaymentStatus } from "@/generated/prisma/client";
import {
  computePeriod,
  extendPeriod,
  periodLastDay,
  shiftPeriodEnd,
  type GymClock,
  type OpenBaseReplacement,
  type PeriodPlan,
} from "@/lib/services/memberships/rules";
import { localDateOf, localDaysBetween, startOfZonedDay, zonedToInstant, type LocalDate } from "@/lib/time";
import type { JoinablePlan, MyMembership, MyPayment } from "@/lib/services/memberships/queries";
import {
  addOnLines,
  canCancelFreeze,
  changePlanOptions,
  changePlanText,
  closingText,
  correctionEffect,
  creditsText,
  freezeDayCount,
  freezeDaysText,
  freezeLastDay,
  freezesFold,
  freezeTiles,
  formatPeriodEnd,
  formatPeriodEndDay,
  endsSoonText,
  groupFreezes,
  invitesFold,
  lastPayment,
  membershipEndText,
  membershipLineText,
  membershipPeriodText,
  pastFreezesText,
  membershipRowText,
  nearDayText,
  pastPeriodText,
  paidText,
  paymentCoversText,
  keptFromText,
  noPaymentsText,
  notCountedText,
  paidAtText,
  paymentDaysTitle,
  paymentRangeText,
  periodEndParts,
  periodProgress,
  periodText,
  freezeButtonContext,
  paymentButtonContext,
  paymentHistoryLines,
  planPriceText,
  primaryMemberAction,
  receiptLines,
  receiptLinkContext,
  receiptNotice,
  receiptPath,
  recordPaymentNotice,
  refundEffectText,
  shortenedPayments,
} from "./display";
import { CONFLICT_REASON_MESSAGES } from "./messages";

const TZ = "Asia/Beirut";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2).
const NOW = new Date("2026-12-02T08:00:00.000Z");
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

function freeze(first: LocalDate, last: LocalDate) {
  return {
    startsAt: startOfZonedDay(first, TZ),
    endsAt: startOfZonedDay({ year: last.year, month: last.month, day: last.day + 1 }, TZ),
  };
}

describe("periodText", () => {
  it("shows the period as local dates joined by \"to\", with the time it ends", () => {
    const text = periodText({ currentPeriodStart: NOW, currentPeriodEnd: new Date("2027-01-02T08:00:00.000Z"), endsAtClosing: false }, TZ, NOW);
    expect(text).toBe("2 Dec 2026 to 2 Jan 2027, until 10:00");
  });

  it("uses the local date and time, not the UTC ones", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2026-12-01T22:30:00.000Z"), currentPeriodEnd: new Date("2027-01-01T22:30:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("2 Dec 2026 to 2 Jan 2027, until 00:30");
  });

  it("shows a pass that ends at closing as valid today on its day", () => {
    const closing = new Date("2026-12-02T20:00:00.000Z");
    expect(periodText({ currentPeriodStart: NOW, currentPeriodEnd: closing, endsAtClosing: true }, TZ, NOW)).toBe(
      "Valid today until closing (22:00)",
    );
  });

  it("dates a closing-time pass from another day", () => {
    const closing = new Date("2026-12-02T20:00:00.000Z");
    expect(periodText({ currentPeriodStart: NOW, currentPeriodEnd: closing, endsAtClosing: true }, TZ, at(DAY))).toBe(
      "2 Dec 2026, until closing (22:00)",
    );
  });

  it("shows a midnight end as the end of the last day, not the next day", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2026-11-26T12:37:00.000Z"), currentPeriodEnd: new Date("2026-12-26T22:00:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("26 Nov to 26 Dec 2026, end of day");
  });

  it("shows a DST-gap midnight end as the end of the day before the gap", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2027-02-27T12:00:00.000Z"), currentPeriodEnd: new Date("2027-03-27T22:00:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("27 Feb to 27 Mar 2027, end of day");
  });

  it("shows a closing-time pass with a midnight end on its last day", () => {
    const midnight = new Date("2026-12-02T22:00:00.000Z");
    expect(periodText({ currentPeriodStart: NOW, currentPeriodEnd: midnight, endsAtClosing: true }, TZ, NOW)).toBe(
      "Valid today until the end of the day",
    );
    expect(periodText({ currentPeriodStart: NOW, currentPeriodEnd: midnight, endsAtClosing: true }, TZ, at(-DAY))).toBe(
      "2 Dec 2026, until the end of the day",
    );
  });

  it("shows a 7-day plan's end with its time", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2026-11-26T19:15:00.000Z"), currentPeriodEnd: new Date("2026-12-03T19:15:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("26 Nov to 3 Dec 2026, until 21:15");
  });

  it("shows a monthly plan's end with its time", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2026-11-26T12:37:00.000Z"), currentPeriodEnd: new Date("2026-12-26T12:37:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("26 Nov to 26 Dec 2026, until 14:37");
  });

  it("names a period that starts and ends in different years in full", () => {
    const text = periodText(
      { currentPeriodStart: new Date("2026-12-26T12:37:00.000Z"), currentPeriodEnd: new Date("2027-01-26T19:00:00.000Z"), endsAtClosing: false },
      TZ,
      NOW,
    );
    expect(text).toBe("26 Dec 2026 to 26 Jan 2027, until 21:00");
  });
});

describe("closingText", () => {
  it("shows the closing time", () => {
    expect(closingText(new Date("2026-12-02T19:00:00.000Z"), TZ)).toBe("closing (21:00)");
  });

  it("shows the end of the day for an end at midnight (closing at 1440)", () => {
    expect(closingText(new Date("2026-12-02T22:00:00.000Z"), TZ)).toBe("the end of the day");
  });

  it("shows the end of the day for a DST-gap midnight", () => {
    expect(closingText(new Date("2027-03-27T22:00:00.000Z"), TZ)).toBe("the end of the day");
  });
});

describe("formatPeriodEnd and formatPeriodEndDay", () => {
  it("shows a closing-time end with its time on its own day, in the words of periodEndParts", () => {
    const end = new Date("2026-12-26T21:00:00.000Z");
    expect(formatPeriodEnd(end, TZ)).toBe("26 Dec 2026, until 23:00");
    const { day, time } = periodEndParts(end, TZ);
    expect(formatPeriodEnd(end, TZ)).toBe(`${day}, ${time}`);
    expect(formatPeriodEndDay(end, TZ)).toBe("26 Dec 2026");
  });

  it("shows a midnight end as the end of the day before it", () => {
    const end = new Date("2026-12-26T22:00:00.000Z");
    expect(formatPeriodEnd(end, TZ)).toBe("26 Dec 2026, end of day");
    expect(formatPeriodEndDay(end, TZ)).toBe("26 Dec 2026");
  });

  it("shows an end at 23:59 as a time, not the end of day", () => {
    const end = new Date("2026-12-26T21:59:00.000Z");
    expect(formatPeriodEnd(end, TZ)).toBe("26 Dec 2026, until 23:59");
  });

  it("shows a DST-gap midnight end (01:00 on 28 Mar 2027) as the end of 27 Mar", () => {
    const end = new Date("2027-03-27T22:00:00.000Z");
    expect(formatPeriodEnd(end, TZ)).toBe("27 Mar 2027, end of day");
    expect(formatPeriodEndDay(end, TZ)).toBe("27 Mar 2027");
  });

  it("crosses a month and year end", () => {
    const end = new Date("2026-12-31T22:00:00.000Z");
    expect(formatPeriodEndDay(end, TZ)).toBe("31 Dec 2026");
  });
});

describe("periodEndParts", () => {
  it("splits a closing-time end into its day and closing time", () => {
    expect(periodEndParts(new Date("2027-02-04T21:00:00.000Z"), TZ)).toEqual({ day: "4 Feb 2027", time: "until 23:00" });
  });

  it("shows a midnight end as the end of the day before it", () => {
    expect(periodEndParts(new Date("2027-02-04T22:00:00.000Z"), TZ)).toEqual({ day: "4 Feb 2027", time: "end of day" });
  });

  it("shows a DST-gap midnight end as the end of the day before the gap", () => {
    expect(periodEndParts(new Date("2027-03-27T22:00:00.000Z"), TZ)).toEqual({ day: "27 Mar 2027", time: "end of day" });
  });
});

describe("freeze days", () => {
  it("counts whole days and shows the first and last day", () => {
    const f = freeze({ year: 2026, month: 12, day: 4 }, { year: 2026, month: 12, day: 10 });
    expect(freezeDayCount(f, TZ)).toBe(7);
    expect(freezeDaysText(f, TZ)).toBe("4 to 10 Dec 2026 (7 days)");
  });

  it("shows a one-day freeze as a single date", () => {
    const f = freeze({ year: 2026, month: 12, day: 4 }, { year: 2026, month: 12, day: 4 });
    expect(freezeDaysText(f, TZ)).toBe("4 Dec 2026 (1 day)");
  });

  it("names both months across a month end, once the year", () => {
    const f = freeze({ year: 2027, month: 1, day: 28 }, { year: 2027, month: 2, day: 3 });
    expect(freezeDaysText(f, TZ)).toBe("28 Jan to 3 Feb 2027 (7 days)");
  });

  it("names both years across a year end", () => {
    expect(freezeDaysText(freeze({ year: 2026, month: 12, day: 28 }, { year: 2027, month: 1, day: 3 }), TZ)).toBe(
      "28 Dec 2026 to 3 Jan 2027 (7 days)",
    );
    expect(freezeDaysText(freeze({ year: 2026, month: 12, day: 30 }, { year: 2027, month: 1, day: 2 }), TZ)).toBe(
      "30 Dec 2026 to 2 Jan 2027 (4 days)",
    );
  });

  it("keeps a two-day freeze in one month as a range", () => {
    const f = freeze({ year: 2027, month: 1, day: 10 }, { year: 2027, month: 1, day: 11 });
    expect(freezeDaysText(f, TZ)).toBe("10 to 11 Jan 2027 (2 days)");
  });

  describe("across DST (Beirut: midnight is skipped on 28 Mar 2027 and repeated hours end 24 Oct 2026)", () => {
    it("counts a freeze over the spring gap", () => {
      const f = freeze({ year: 2027, month: 3, day: 27 }, { year: 2027, month: 3, day: 29 });
      expect(f.endsAt.getTime() - f.startsAt.getTime()).toBe(3 * DAY - HOUR);
      expect(freezeDaysText(f, TZ)).toBe("27 to 29 Mar 2027 (3 days)");
    });

    it("finds the last day when that day starts after the gap", () => {
      const f = freeze({ year: 2027, month: 3, day: 26 }, { year: 2027, month: 3, day: 28 });
      expect(freezeLastDay(f, TZ).toISOString()).toBe("2027-03-27T22:00:00.000Z");
      expect(freezeDaysText(f, TZ)).toBe("26 to 28 Mar 2027 (3 days)");
    });

    it("counts a freeze that starts on the gap day", () => {
      const f = freeze({ year: 2027, month: 3, day: 28 }, { year: 2027, month: 3, day: 28 });
      expect(freezeDaysText(f, TZ)).toBe("28 Mar 2027 (1 day)");
    });

    it("counts a freeze over the autumn overlap", () => {
      const f = freeze({ year: 2026, month: 10, day: 24 }, { year: 2026, month: 10, day: 26 });
      expect(f.endsAt.getTime() - f.startsAt.getTime()).toBe(3 * DAY + HOUR);
      expect(freezeDaysText(f, TZ)).toBe("24 to 26 Oct 2026 (3 days)");
    });

    it("counts the longest freeze over a DST change", () => {
      const f = freeze({ year: 2027, month: 3, day: 15 }, { year: 2027, month: 4, day: 13 });
      expect(freezeDayCount(f, TZ)).toBe(30);
    });
  });
});

describe("periodProgress", () => {
  // The gym closes at 22:00 every day, so periods end at 22:00 on their last day.
  const CLOCK: GymClock = {
    timeZone: TZ,
    openingHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  };
  const recurring = (intervalMonths: number): PeriodPlan => ({ billing: "RECURRING", intervalMonths, durationDays: null, durationMode: null });
  const classTrial: PeriodPlan = { billing: "ONE_TIME", intervalMonths: null, durationDays: 7, durationMode: "ROLLING" };
  /** 10:00 on a local day. */
  const morning = (year: number, month: number, day: number) => zonedToInstant({ year, month, day, hour: 10 }, TZ);

  function membership(start: Date, end: Date, freezes: Parameters<typeof periodProgress>[0]["freezes"] = []) {
    return { currentPeriodStart: start, currentPeriodEnd: end, endsAtClosing: false, freezes };
  }
  function running(plan: PeriodPlan, start: Date) {
    const period = computePeriod(plan, start, CLOCK);
    if (!period) throw new Error("Expected a period");
    return membership(period.start, period.end);
  }
  function progressAt(m: ReturnType<typeof membership>, now: Date) {
    const progress = periodProgress(m, TZ, now);
    if (progress.kind !== "period") throw new Error("Expected a period");
    return progress;
  }

  describe("a monthly plan started on 2 Dec 2026 (32 days, to 2 Jan 2027)", () => {
    const monthly = running(recurring(1), NOW);

    it("on the first day", () => {
      expect(progressAt(monthly, NOW)).toEqual({
        kind: "period",
        day: 1,
        totalDays: 32,
        daysLeft: 31,
        isLastDay: false,
        started: "2 Dec 2026",
        end: { day: "2 Jan 2027", time: "until 22:00" },
        valueText: "Day 1 of 32, 31 days left, ends 2 Jan 2027",
        freezeNote: null,
      });
    });

    it("on a middle day", () => {
      expect(progressAt(monthly, morning(2026, 12, 17))).toMatchObject({ day: 16, daysLeft: 16, isLastDay: false });
    });

    it("on the day before the last, with one day left", () => {
      expect(progressAt(monthly, morning(2027, 1, 1)).valueText).toBe("Day 31 of 32, 1 day left, ends 2 Jan 2027");
    });

    it("on the last day, until its closing time", () => {
      const lastEvening = new Date("2027-01-02T19:59:00.000Z");
      expect(progressAt(monthly, lastEvening)).toMatchObject({
        day: 32,
        daysLeft: 0,
        isLastDay: true,
        valueText: "Day 32 of 32, last day, ends 2 Jan 2027",
      });
    });

    it("clamps the day to the period", () => {
      expect(progressAt(monthly, at(-3 * DAY))).toMatchObject({ day: 1, daysLeft: 31 });
      expect(progressAt(monthly, morning(2027, 1, 9))).toMatchObject({ day: 32, daysLeft: 0, isLastDay: true });
    });
  });

  it("spans two manual extensions and keeps counting from the original start", () => {
    const first = running(recurring(1), morning(2026, 11, 5));
    const plan = { intervalMonths: 1 };
    const end = extendPeriod(plan, extendPeriod(plan, first.currentPeriodEnd, CLOCK).end, CLOCK).end;
    const extended = membership(first.currentPeriodStart, end);
    const now = morning(2026, 12, 14);

    const progress = progressAt(extended, now);
    expect(progress).toMatchObject({ day: 40, totalDays: 93, daysLeft: 53, started: "5 Nov 2026", end: { day: "5 Feb 2027" } });
    expect(progress.daysLeft).toBe(localDaysBetween(localDateOf(now, TZ), periodLastDay(end, TZ)));
  });

  it("spans a yearly plan renewed once, over 29 Feb 2028, in days only", () => {
    const first = running(recurring(12), morning(2026, 12, 6));
    const extended = membership(first.currentPeriodStart, extendPeriod({ intervalMonths: 12 }, first.currentPeriodEnd, CLOCK).end);

    expect(progressAt(extended, morning(2028, 1, 9)).valueText).toBe("Day 400 of 732, 332 days left, ends 6 Dec 2028");
    expect(progressAt(extended, morning(2028, 2, 28)).day).toBe(450);
    expect(progressAt(extended, morning(2028, 2, 29)).day).toBe(451);
    expect(progressAt(extended, morning(2028, 3, 1)).valueText).toBe("Day 452 of 732, 280 days left, ends 6 Dec 2028");
  });

  it("ends a period with a midnight end on the day before it", () => {
    const m = membership(new Date("2026-11-26T12:37:00.000Z"), new Date("2026-12-26T22:00:00.000Z"));
    expect(progressAt(m, NOW)).toMatchObject({ day: 7, totalDays: 31, daysLeft: 24, end: { day: "26 Dec 2026", time: "end of day" } });
    expect(progressAt(m, new Date("2026-12-26T21:30:00.000Z"))).toMatchObject({ day: 31, isLastDay: true });
  });

  describe("across DST in Beirut", () => {
    it("counts the spring gap day (28 Mar 2027) as one day", () => {
      const m = running(recurring(1), morning(2027, 3, 1));
      expect(progressAt(m, new Date("2027-03-27T21:59:00.000Z"))).toMatchObject({ day: 27, totalDays: 32 });
      expect(progressAt(m, new Date("2027-03-27T22:30:00.000Z"))).toMatchObject({ day: 28, totalDays: 32, daysLeft: 4 });
    });

    it("counts both copies of the repeated autumn hour (24 Oct 2026) on the same day", () => {
      const m = running(recurring(1), morning(2026, 10, 1));
      expect(progressAt(m, new Date("2026-10-24T20:30:00.000Z"))).toMatchObject({ day: 24, totalDays: 32 });
      expect(progressAt(m, new Date("2026-10-24T21:30:00.000Z"))).toMatchObject({ day: 24, totalDays: 32 });
      expect(progressAt(m, new Date("2026-10-24T22:30:00.000Z"))).toMatchObject({ day: 25, totalDays: 32 });
    });
  });

  describe("with an approved freeze of 10 to 17 Jan 2027 on a 3-month plan started 5 Nov 2026", () => {
    const base = running(recurring(3), morning(2026, 11, 5));
    const approved = { status: "APPROVED" as const, ...freeze({ year: 2027, month: 1, day: 10 }, { year: 2027, month: 1, day: 17 }) };
    const frozen = membership(base.currentPeriodStart, shiftPeriodEnd(base.currentPeriodEnd, 8, CLOCK), [approved]);

    it("lengthens the period by the freeze days and names the freeze", () => {
      expect(progressAt(base, NOW)).toMatchObject({ day: 28, totalDays: 93, end: { day: "5 Feb 2027" } });
      expect(progressAt(frozen, NOW)).toMatchObject({
        day: 28,
        totalDays: 101,
        end: { day: "13 Feb 2027" },
        freezeNote: { kind: "includes_freeze", text: "Includes a freeze, 10 to 17 Jan 2027 (8 days)" },
      });
    });

    it("inside the freeze, keeps counting calendar days, and says how many days it adds and when it is over", () => {
      const note = {
        kind: "frozen",
        text: "Paused. 8 days are added at the end.",
        days: 8,
        dates: "10 to 17 Jan 2027",
        startsAgain: "Monday 18 January",
      };
      expect(progressAt(frozen, morning(2027, 1, 12))).toMatchObject({ day: 69, totalDays: 101, freezeNote: note });
      expect(progressAt(frozen, approved.startsAt).freezeNote).toEqual(note);
      expect(progressAt(frozen, new Date(approved.endsAt.getTime() - 1)).freezeNote).toEqual(note);
      expect(progressAt(frozen, approved.endsAt).freezeNote).toBeNull();
    });

    it("adds one day for a freeze of one day, also over the spring gap night and into the next month", () => {
      const oneDay = { status: "APPROVED" as const, ...freeze({ year: 2027, month: 3, day: 27 }, { year: 2027, month: 3, day: 27 }) };
      const m = membership(morning(2027, 3, 1), morning(2027, 4, 2), [oneDay]);
      expect(progressAt(m, morning(2027, 3, 27)).freezeNote).toMatchObject({
        text: "Paused. 1 day is added at the end.",
        dates: "27 Mar 2027",
        startsAgain: "Sunday 28 March",
      });
      const monthEnd = { ...oneDay, ...freeze({ year: 2027, month: 3, day: 27 }, { year: 2027, month: 3, day: 31 }) };
      expect(progressAt({ ...m, freezes: [monthEnd] }, morning(2027, 3, 30)).freezeNote).toMatchObject({
        days: 5,
        startsAgain: "Thursday 1 April",
      });
    });

    it("says nothing once the freeze is over, or about a freeze that wasn't approved", () => {
      expect(progressAt(frozen, morning(2027, 1, 18)).freezeNote).toBeNull();
      for (const status of ["REQUESTED", "REJECTED", "CANCELLED"] as const) {
        const m = membership(base.currentPeriodStart, base.currentPeriodEnd, [{ ...approved, status }]);
        expect(progressAt(m, NOW).freezeNote).toBeNull();
      }
    });
  });

  it("shows a Day Pass as valid today until closing, with no day count", () => {
    const dayPass = { ...membership(NOW, new Date("2026-12-02T20:00:00.000Z")), endsAtClosing: true };
    expect(periodProgress(dayPass, TZ, NOW)).toEqual({ kind: "pass", isToday: true, day: "2 Dec 2026", until: "closing (22:00)" });
  });

  it("shows a Gym Trial ending at midnight as valid until the end of the day", () => {
    const trial = { ...membership(NOW, new Date("2026-12-02T22:00:00.000Z")), endsAtClosing: true };
    expect(periodProgress(trial, TZ, NOW)).toMatchObject({ kind: "pass", isToday: true, until: "the end of the day" });
  });

  it("counts a Class Trial over its 8 local days", () => {
    const trial = running(classTrial, NOW);
    expect(progressAt(trial, NOW)).toMatchObject({ day: 1, totalDays: 8, daysLeft: 7, end: { day: "9 Dec 2026" } });
    expect(progressAt(trial, morning(2026, 12, 9))).toMatchObject({ day: 8, isLastDay: true });
  });
});

describe("canCancelFreeze", () => {
  const future = { startsAt: at(2 * DAY), endsAt: at(5 * DAY) };
  const started = { startsAt: at(-DAY), endsAt: at(2 * DAY) };

  it.each<[FreezeStatus, boolean]>([
    ["REQUESTED", true],
    ["APPROVED", true],
    ["REJECTED", false],
    ["CANCELLED", false],
    ["COMPLETED", false],
  ])("a future %s freeze: %s", (status, expected) => {
    expect(canCancelFreeze({ status, ...future }, NOW)).toBe(expected);
  });

  it("not once the freeze has started (approved) or lapsed (requested)", () => {
    expect(canCancelFreeze({ status: "APPROVED", ...started }, NOW)).toBe(false);
    expect(canCancelFreeze({ status: "REQUESTED", ...started }, NOW)).toBe(false);
  });

  it("not at the start instant", () => {
    expect(canCancelFreeze({ status: "APPROVED", startsAt: NOW, endsAt: at(DAY) }, NOW)).toBe(false);
  });
});

describe("changePlanOptions", () => {
  const plan = (overrides: Partial<JoinablePlan>): JoinablePlan => ({
    id: "plan",
    name: "Plan",
    type: "BASE",
    billing: "RECURRING",
    openAccess: true,
    classAccess: "NONE",
    credits: null,
    intervalMonths: 1,
    durationDays: null,
    durationMode: null,
    maxMembers: 1,
    trialKind: null,
    priceCents: 3000,
    currency: "USD",
    description: null,
    ...overrides,
  });
  const oneTime = { billing: "ONE_TIME", intervalMonths: null, durationDays: 1, durationMode: "CALENDAR_DAYS" } as const;

  const basic = plan({ id: "basic", name: "Basic" });
  const premium = plan({ id: "premium", name: "Premium", priceCents: 4500 });
  const couples = plan({ id: "couples", name: "Couples Basic", maxMembers: 2 });
  const dayPass = plan({ id: "day-pass", name: "Day Pass", ...oneTime });
  const gymTrial = plan({ id: "gym-trial", name: "Gym Trial", trialKind: "GYM", ...oneTime });
  const classPack = plan({ id: "pack", name: "Class Pack", type: "ADDON", billing: "ONE_TIME", intervalMonths: null });
  const all = [basic, premium, couples, dayPass, gymTrial, classPack];

  const holding = (
    current: JoinablePlan,
    role: "OWNER" | "PARTNER" = "OWNER",
    source: MyMembership["source"] = "MANUAL",
  ): Pick<MyMembership, "plan" | "seat" | "source">[] => [{ plan: current, seat: { role, joinedAt: NOW, endedAt: null }, source }];
  const ids = (plans: readonly JoinablePlan[]) => plans.map((p) => p.id);

  it("lists the recurring base plans for an owner, their own among them", () => {
    expect(ids(changePlanOptions(all, holding(basic)))).toEqual(["basic", "premium", "couples"]);
  });

  it("adds the owner's plan when it is no longer sold, to compare with", () => {
    const old = plan({ id: "old", name: "Old Basic", description: "Not sold any more" });
    const options = changePlanOptions(all, holding(old));
    expect(ids(options)).toEqual(["basic", "premium", "couples", "old"]);
    expect(options.at(-1)?.description).toBeNull();
    expect(changePlanOptions([dayPass], holding(old))).toEqual([]);
  });

  it("says where to change and the least a month costs", () => {
    expect(changePlanText([premium, basic])).toBe("At the front desk, from $30 a month");
    expect(changePlanText([basic, plan({ id: "euro", currency: "EUR" })])).toBe("At the front desk");
  });

  it("leaves out the Day Pass, trials and add-ons", () => {
    const options = ids(changePlanOptions(all, holding(premium)));
    expect(options).not.toContain("day-pass");
    expect(options).not.toContain("gym-trial");
    expect(options).not.toContain("pack");
  });

  it("returns nothing for someone who only holds a partner seat", () => {
    expect(changePlanOptions(all, holding(couples, "PARTNER"))).toEqual([]);
  });

  it("returns nothing for an owner whose base is a Day Pass or Gym Trial", () => {
    expect(changePlanOptions(all, holding(dayPass))).toEqual([]);
    expect(changePlanOptions(all, holding(gymTrial))).toEqual([]);
  });

  it("returns nothing for an online subscription, which the front desk can't switch", () => {
    expect(changePlanOptions(all, holding(basic, "OWNER", "STRIPE"))).toEqual([]);
  });

  it("returns nothing for an owner who only holds an add-on", () => {
    expect(changePlanOptions(all, holding(classPack))).toEqual([]);
  });

  it("returns nothing without a current membership", () => {
    expect(changePlanOptions(all, [])).toEqual([]);
  });

  it("returns nothing when no other plan is on offer", () => {
    expect(changePlanOptions([basic], holding(basic))).toEqual([]);
  });
});

describe("paidText", () => {
  it.each([
    ["CASH", "$81 in cash"],
    ["WHISH", "$81 with Whish"],
    ["OMT", "$81 with OMT"],
    ["BANK_TRANSFER", "$81 by bank transfer"],
    ["OTHER", "$81"],
    [null, "$81"],
  ] as const)("%s → %s", (method, expected) => {
    expect(paidText(8100, "usd", method)).toBe(expected);
  });
});

describe("paymentRangeText", () => {
  it.each([
    ["2026-12-24", "2026-12-30", "24 to 30 Dec 2026"],
    ["2026-12-30", "2026-12-30", "30 Dec 2026"],
    ["2026-12-01", null, "From 1 Dec 2026"],
    [null, "2026-12-30", "Up to 30 Dec 2026"],
    [null, null, "All days"],
  ])("%s to %s → %s", (from, to, expected) => {
    expect(paymentRangeText({ from, to })).toBe(expected);
  });
});

describe("paymentDaysTitle", () => {
  // 1 January 2027, 00:30 in Beirut, while it is still 2026 in UTC.
  const newYear = new Date("2026-12-31T22:30:00.000Z");
  const lateDecember = new Date("2026-12-31T12:00:00.000Z");

  it.each([
    ["2026-12-25", "2026-12-31", "25 to 31 December"],
    ["2026-11-28", "2026-12-04", "28 November to 4 December"],
    ["2026-12-31", "2026-12-31", "Thursday 31 December"],
    ["2025-12-25", "2025-12-31", "25 to 31 Dec 2025"],
    ["2025-12-31", "2026-01-02", "31 Dec 2025 to 2 Jan 2026"],
    ["2026-12-01", null, "From 1 Dec 2026"],
    [null, "2026-12-30", "Up to 30 Dec 2026"],
    [null, null, "All days"],
  ])("%s to %s → %s", (from, to, expected) => {
    expect(paymentDaysTitle({ from, to }, TZ, lateDecember)).toBe(expected);
  });

  it("goes by the year at the gym", () => {
    expect(paymentDaysTitle({ from: "2026-12-26", to: "2027-01-01" }, TZ, newYear)).toBe("26 Dec 2026 to 1 Jan 2027");
    expect(paymentDaysTitle({ from: "2027-01-01", to: "2027-01-01" }, TZ, newYear)).toBe("Friday 1 January");
  });
});

describe("keptFromText and notCountedText", () => {
  it.each([
    [14, false, "kept from 14 payments"],
    [1, false, "kept from 1 payment"],
    [0, false, "no payments"],
    [2, true, "from 2 matching payments"],
    [1, true, "from 1 matching payment"],
    [0, true, "no matching payments"],
  ])("%i payments, searched %s → %s", (count, searched, expected) => {
    expect(keptFromText(count, searched)).toBe(expected);
  });

  it.each([
    [0, null, null],
    [1, null, "1 voided or unpaid payment doesn't count"],
    [3, null, "3 voided or unpaid payments don't count"],
    [3, "Voided", "Voided payments don't count"],
    [0, "Voided", null],
  ])("%i not counted, status %s → %s", (notCounted, status, expected) => {
    expect(notCountedText(notCounted, status)).toBe(expected);
  });
});

describe("noPaymentsText", () => {
  it.each([
    ["CASH", null, "", "No payments in cash"],
    ["WHISH", "Partly refunded", "", "No partly refunded payments by Whish"],
    ["OMT", null, "maya", "No payments by OMT match “maya”"],
    ["BANK_TRANSFER", "Voided", "maya", "No voided payments by bank transfer match “maya”"],
    ["STRIPE", null, "", "No payments by card"],
    ["OTHER", null, "", "No payments by another method"],
  ] as const)("%s, status %s, search %j → %s", (method, status, query, expected) => {
    expect(noPaymentsText({ method, status, query })).toBe(expected);
  });
});

describe("paidAtText", () => {
  const now = new Date("2026-12-31T12:00:00.000Z");

  it.each([
    ["2026-12-31T11:19:00.000Z", "31 Dec, 13:19"],
    ["2026-12-30T22:05:00.000Z", "31 Dec, 00:05"],
    ["2026-01-01T09:00:00.000Z", "1 Jan, 11:00"],
    ["2025-12-31T09:00:00.000Z", "31 Dec 2025, 11:00"],
  ])("%s → %s", (paidAt, expected) => {
    expect(paidAtText(new Date(paidAt), TZ, now)).toBe(expected);
  });
});

describe("paymentCoversText", () => {
  // 26 Nov 2026, 14:37 in Beirut; the first period ends at closing (21:00) on 26 Dec.
  const membershipStart = new Date("2026-11-26T12:37:00.000Z");
  const firstEnd = new Date("2026-12-26T19:00:00.000Z");
  const extensionEnd = new Date("2027-01-26T19:00:00.000Z");

  it("starts the first payment on the membership's start day, in the freezes' range format", () => {
    expect(paymentCoversText({ periodStart: membershipStart, periodEnd: firstEnd }, membershipStart, TZ)).toBe("26 Nov to 26 Dec 2026");
  });

  it("starts an extension on the day after the previous period's last day, so no day shows twice", () => {
    expect(paymentCoversText({ periodStart: firstEnd, periodEnd: extensionEnd }, membershipStart, TZ)).toBe("27 Dec 2026 to 26 Jan 2027");
  });

  it("starts an extension after a midnight end on that end's day", () => {
    const midnightEnd = startOfZonedDay({ year: 2026, month: 12, day: 27 }, TZ);
    expect(paymentCoversText({ periodStart: midnightEnd, periodEnd: extensionEnd }, membershipStart, TZ)).toBe("27 Dec 2026 to 26 Jan 2027");
  });

  it("ends a payment on the day before a midnight end", () => {
    const midnightEnd = startOfZonedDay({ year: 2026, month: 12, day: 27 }, TZ);
    expect(paymentCoversText({ periodStart: membershipStart, periodEnd: midnightEnd }, membershipStart, TZ)).toBe("26 Nov to 26 Dec 2026");
  });

  it("uses the start's day without a membership", () => {
    expect(paymentCoversText({ periodStart: firstEnd, periodEnd: extensionEnd }, null, TZ)).toBe("26 Dec 2026 to 26 Jan 2027");
  });
});

describe("receiptLines", () => {
  const membershipStart = new Date("2026-11-26T12:37:00.000Z");
  const firstEnd = new Date("2026-12-26T19:00:00.000Z");
  const receipt = {
    receiptNumber: "0197a3c2-1111-7000-8000-000000000001",
    planName: "Basic",
    amountCents: 3000,
    currency: "usd",
    method: "BANK_TRANSFER",
    paidAt: membershipStart,
    periodStart: membershipStart,
    periodEnd: firstEnd,
    membershipPeriodStart: membershipStart,
  } as const;

  it("lists the number, plan, amount, method, paid day and covered days in that order", () => {
    expect(receiptLines(receipt, TZ)).toEqual([
      ["Receipt number", "0197a3c2-1111-7000-8000-000000000001"],
      ["Plan", "Basic"],
      ["Amount", "$30.00"],
      ["Method", "Bank transfer"],
      ["Paid on", "26 Nov 2026"],
      ["Covers", "26 Nov to 26 Dec 2026"],
    ]);
  });

  it("starts an extension's covered days the day after the previous end", () => {
    const lines = receiptLines({ ...receipt, periodStart: firstEnd, periodEnd: new Date("2027-01-26T19:00:00.000Z") }, TZ);
    expect(lines).toContainEqual(["Covers", "27 Dec 2026 to 26 Jan 2027"]);
  });

  it("leaves out the plan and the covered days when the payment has none", () => {
    const terms = receiptLines({ ...receipt, planName: null, periodStart: null, periodEnd: null }, TZ).map(([term]) => term);
    expect(terms).toEqual(["Receipt number", "Amount", "Method", "Paid on"]);
  });
});

describe("receiptPath", () => {
  it("holds the payment id only, with no token or query string", () => {
    expect(receiptPath("0197a3c2-1111-7000-8000-000000000001")).toBe("/receipts/0197a3c2-1111-7000-8000-000000000001");
  });
});

describe("receiptNotice", () => {
  const payment = {
    status: "SUCCEEDED",
    amountCents: 3000,
    amountRefundedCents: 0,
    currency: "usd",
    voidedAt: null,
    refundedAt: null,
  } as const;
  const dec12 = new Date("2026-12-12T09:00:00.000Z");

  it("says nothing for a payment that stands as paid", () => {
    expect(receiptNotice(payment, TZ)).toBeNull();
  });

  it("names the day a payment was voided", () => {
    expect(receiptNotice({ ...payment, status: "VOIDED", voidedAt: dec12 }, TZ)).toBe(
      "This payment was voided on 12 Dec 2026, so it no longer counts as paid.",
    );
  });

  it("names the refunded amount and day, in full or in part", () => {
    expect(receiptNotice({ ...payment, status: "REFUNDED", amountRefundedCents: 3000, refundedAt: dec12 }, TZ)).toBe(
      "The full amount, $30.00, was refunded on 12 Dec 2026.",
    );
    expect(receiptNotice({ ...payment, status: "PARTIALLY_REFUNDED", amountRefundedCents: 1250, refundedAt: dec12 }, TZ)).toBe(
      "$12.50 of $30.00 was refunded on 12 Dec 2026.",
    );
  });

  it("uses the gym's day, not the UTC one", () => {
    const lateEvening = new Date("2026-12-12T22:30:00.000Z");
    expect(receiptNotice({ ...payment, status: "VOIDED", voidedAt: lateEvening }, TZ)).toContain("on 13 Dec 2026");
  });

  it("flags a disputed payment", () => {
    expect(receiptNotice({ ...payment, status: "DISPUTED" }, TZ)).toBe("This payment is disputed with the card issuer.");
  });
});

describe("receiptLinkContext", () => {
  const payment = { amountCents: 13500, currency: "usd", paidAt: new Date("2026-12-12T12:05:00.000Z") };

  it("names the amount and the paid time after the visible word", () => {
    expect(receiptLinkContext(payment, TZ)).toBe(" for $135, paid 12 Dec 2026, 14:05");
  });

  it("names the payer first where a list mixes members", () => {
    expect(receiptLinkContext(payment, TZ, "Dana Haddad")).toBe(" for Dana Haddad, $135, paid 12 Dec 2026, 14:05");
  });

  it("keeps two payments on one day apart by their time", () => {
    const later = { ...payment, paidAt: new Date("2026-12-12T15:40:00.000Z") };
    expect(receiptLinkContext(later, TZ)).not.toBe(receiptLinkContext(payment, TZ));
  });
});

describe("planPriceText", () => {
  const plan = { priceCents: 3000, currency: "USD", billing: "RECURRING", intervalMonths: 1 } as const;

  it("adds the period to a monthly plan's price", () => {
    expect(planPriceText(plan)).toBe("$30/month");
  });

  it("shows the bare price for longer plans and one-time plans, whose names carry the period", () => {
    expect(planPriceText({ ...plan, intervalMonths: 3 })).toBe("$30");
    expect(planPriceText({ ...plan, billing: "ONE_TIME", intervalMonths: null })).toBe("$30");
  });
});

describe("freezeButtonContext", () => {
  it("names the member and the freeze days, after the visible button word", () => {
    const f = { ...freeze({ year: 2026, month: 12, day: 4 }, { year: 2026, month: 12, day: 10 }), owner: { name: "Sam Lee" } };
    expect(freezeButtonContext(f, TZ)).toBe(" freeze for Sam Lee, 4 to 10 Dec 2026 (7 days)");
  });
});

describe("paymentButtonContext", () => {
  it("names the payment by amount and local day, after the visible button word", () => {
    const payment = { amountCents: 13_500, currency: "USD", paidAt: new Date("2026-12-12T22:30:00.000Z") };
    expect(paymentButtonContext(payment, TZ)).toBe(" payment, $135, 13 Dec 2026");
  });

  it("leaves the date out of a payment that has none", () => {
    expect(paymentButtonContext({ amountCents: 13_500, currency: "USD", paidAt: null }, TZ)).toBe(" payment, $135");
  });
});

describe("correctionEffect and refundEffectText", () => {
  const running = (status: MembershipStatus = "ACTIVE") => ({ status, currentPeriodStart: at(-40 * DAY) });
  const payment = (periodStart: Date | null) => ({ periodStart, amountCents: 3000 });

  it("cancels when the payment activated the membership", () => {
    expect(correctionEffect(payment(at(-40 * DAY)), running(), TZ, NOW)).toBe("This cancels the membership.");
    expect(correctionEffect(payment(at(-41 * DAY)), running(), TZ, NOW)).toBe("This cancels the membership.");
  });

  it("moves the end back to the payment's period start", () => {
    expect(correctionEffect(payment(new Date("2026-12-20T08:00:00.000Z")), running(), TZ, NOW)).toBe(
      "The membership's end moves back to 20 Dec 2026.",
    );
  });

  it("names the last day of a midnight period start, not the next day", () => {
    expect(correctionEffect(payment(new Date("2026-12-20T22:00:00.000Z")), running(), TZ, NOW)).toBe(
      "The membership's end moves back to 20 Dec 2026.",
    );
  });

  it("treats a frozen membership as running", () => {
    expect(correctionEffect(payment(at(10 * DAY)), running("FROZEN"), TZ, NOW)).toContain("end moves back to 12 Dec 2026");
  });

  it("ends the membership when the new end has passed", () => {
    expect(correctionEffect(payment(at(-10 * DAY)), running(), TZ, NOW)).toBe(
      "The membership's end moves back to 22 Nov 2026, which has passed, so it ends now.",
    );
  });

  it.each<MembershipStatus>(["CANCELLED", "EXPIRED"])("leaves a %s membership as it is", (status) => {
    expect(correctionEffect(payment(at(-40 * DAY)), running(status), TZ, NOW)).toBe("The membership has ended, so it stays as it is.");
  });

  const refundable = (periodStart: Date | null, canRefundFull = true) => ({ ...payment(periodStart), canRefundFull });
  const PARTIAL = "A partial refund changes only the amounts; the membership stays as it is.";

  it("a full refund says what a void says", () => {
    const p = refundable(new Date("2026-12-20T08:00:00.000Z"));
    const text = refundEffectText(3000, p, running(), TZ, NOW);
    expect(text).toContain(correctionEffect(p, running(), TZ, NOW));
    expect(refundEffectText(3000, refundable(at(-40 * DAY)), running(), TZ, NOW)).toContain("This cancels the membership.");
  });

  it("a full refund on an ended membership leaves it as it is", () => {
    const text = refundEffectText(3000, refundable(at(-40 * DAY)), running("EXPIRED"), TZ, NOW);
    expect(text).toContain("The membership has ended, so it stays as it is.");
  });

  it("a partial or unparsed amount changes only the amounts", () => {
    const p = refundable(at(-40 * DAY));
    for (const amount of [1, 2999, null]) {
      expect(refundEffectText(amount, p, running(), TZ, NOW)).toBe(PARTIAL);
    }
  });

  it("never describes a full refund for a payment that can't be refunded in full", () => {
    const text = refundEffectText(3000, refundable(new Date("2026-12-20T08:00:00.000Z"), false), running(), TZ, NOW);
    expect(text).toBe(PARTIAL);
  });
});

describe("paymentHistoryLines", () => {
  const recorded = {
    recordedByName: "Front Desk",
    reference: null,
    note: null,
    voidedAt: null,
    voidedByName: null,
    voidReason: null,
    refundedAt: null,
    refundedByName: null,
    refundReason: null,
    amountRefundedCents: 0,
    currency: "usd",
  };

  it("names who recorded the payment, with its reference and note", () => {
    expect(paymentHistoryLines({ ...recorded, reference: "TX-42", note: "Paid at the desk" }, TZ)).toEqual([
      "Recorded by Front Desk",
      "Reference: TX-42",
      "Note: Paid at the desk",
    ]);
  });

  it("shows who voided the payment, when, and why", () => {
    const voided = { ...recorded, voidedAt: NOW, voidedByName: "MoeTahech", voidReason: "Recorded By Mistake" };
    expect(paymentHistoryLines(voided, TZ)).toEqual(["Recorded by Front Desk", "Voided 2 Dec 2026 by MoeTahech: Recorded By Mistake"]);
  });

  it("shows the refunded amount, who refunded it, when, and why", () => {
    const refunded = { ...recorded, refundedAt: NOW, refundedByName: "MoeTahech", refundReason: "Goodwill", amountRefundedCents: 1250 };
    expect(paymentHistoryLines(refunded, TZ)).toEqual([
      "Recorded by Front Desk",
      "Refunded $12.50 on 2 Dec 2026 by MoeTahech: Goodwill",
    ]);
  });

  it("names the system when no person acted", () => {
    const voided = { ...recorded, recordedByName: null, voidedAt: NOW, voidReason: null };
    expect(paymentHistoryLines(voided, TZ)).toEqual(["Recorded by the system", "Voided 2 Dec 2026 by the system"]);
  });
});

describe("recordPaymentNotice", () => {
  const openBase = { planName: "Basic", remainingDays: 12, withoutFreeze: false, hasPartner: false };
  const plan = (replacement: OpenBaseReplacement, closedForToday = false) => ({ name: "Premium", replacement, closedForToday });

  it("says nothing when no open base is affected", () => {
    expect(recordPaymentNotice(plan({ action: "none" }), null)).toBeNull();
  });

  it("supersede: the trial or Day Pass ends now", () => {
    const notice = recordPaymentNotice(plan({ action: "supersede" }), { ...openBase, planName: "Gym Trial" });
    expect(notice).toMatchObject({ tone: "info", text: "Their Gym Trial ends now.", blocked: false, needsConfirm: false });
  });

  it("switch: warns with the days lost and asks for confirmation", () => {
    const notice = recordPaymentNotice(plan({ action: "switch" }), openBase);
    expect(notice).toEqual({
      tone: "warning",
      text: "Basic ends now and 12 days left will be lost; paid time isn't refunded.",
      blocked: false,
      needsConfirm: true,
      confirmTitle: "Switch Basic to Premium?",
      confirmText: "Basic ends now and 12 days left will be lost; paid time isn't refunded.",
    });
  });

  it("switch: says that the days leave out an approved freeze, whose days the page counts", () => {
    const text = "Basic ends now and 12 days left without the freeze will be lost; paid time isn't refunded.";
    expect(recordPaymentNotice(plan({ action: "switch" }), { ...openBase, withoutFreeze: true })).toMatchObject({ text, confirmText: text });
  });

  it("switch: mentions the partner who will be removed", () => {
    const notice = recordPaymentNotice(plan({ action: "switch" }), { ...openBase, hasPartner: true });
    expect(notice?.confirmText).toContain("The partner will be removed.");
  });

  it("same plan: points to Extend and blocks submit", () => {
    const notice = recordPaymentNotice(plan({ action: "same_plan" }), { ...openBase, planName: "Premium" });
    expect(notice).toMatchObject({ tone: "info", blocked: true, needsConfirm: false });
    expect(notice?.text).toMatch(/extend/i);
  });

  it.each(Object.keys(CONFLICT_REASON_MESSAGES) as (keyof typeof CONFLICT_REASON_MESSAGES)[])(
    "conflict %s: explains and blocks submit",
    (reason) => {
      const notice = recordPaymentNotice(plan({ action: "conflict", reason }), openBase);
      expect(notice).toMatchObject({ tone: "error", text: CONFLICT_REASON_MESSAGES[reason], blocked: true, needsConfirm: false });
    },
  );

  it("closed for today blocks submit, whatever the replacement", () => {
    for (const replacement of [{ action: "none" }, { action: "supersede" }] as const) {
      const notice = recordPaymentNotice({ name: "Day Pass", replacement, closedForToday: true }, null);
      expect(notice).toMatchObject({ tone: "warning", blocked: true, needsConfirm: false });
      expect(notice?.text).toContain("Day Pass");
    }
  });
});

describe("lastPayment", () => {
  const payment = (id: string, overrides: Partial<Pick<MyPayment, "status" | "paidAt">> = {}) => ({
    id,
    status: "SUCCEEDED" as PaymentStatus,
    paidAt: NOW,
    ...overrides,
  });

  it("picks the latest paid or partly refunded payment", () => {
    const payments = [payment("older", { paidAt: at(-60 * DAY) }), payment("partly", { status: "PARTIALLY_REFUNDED", paidAt: at(-30 * DAY) })];
    expect(lastPayment(payments)?.id).toBe("partly");
  });

  it.each<PaymentStatus>(["VOIDED", "REFUNDED", "PENDING", "FAILED", "DISPUTED"])("skips a %s payment", (status) => {
    const payments = [payment("skipped", { status, paidAt: NOW }), payment("paid", { paidAt: at(-DAY) })];
    expect(lastPayment(payments)?.id).toBe("paid");
  });

  it("is null without one that counts", () => {
    expect(lastPayment([])).toBeNull();
    expect(lastPayment([payment("voided", { status: "VOIDED" })])).toBeNull();
  });
});

describe("the member's memberships in words", () => {
  const BASE_PLAN = { type: "BASE", openAccess: true, classAccess: "NONE", credits: null, trialKind: null } as MyMembership["plan"];
  const PACK_PLAN = { ...BASE_PLAN, type: "ADDON", openAccess: false, classAccess: "CREDITS", credits: 10 } as MyMembership["plan"];
  const mine = (overrides: Partial<Parameters<typeof addOnLines>[0]> = {}) => ({
    status: "ACTIVE" as MembershipStatus,
    plan: BASE_PLAN,
    creditBalance: null,
    freezes: [],
    currentPeriodStart: at(-5 * DAY),
    currentPeriodEnd: new Date("2026-12-30T20:00:00.000Z"),
    endsAtClosing: false,
    ...overrides,
  });
  const pack = (creditBalance: number) => mine({ plan: PACK_PLAN, creditBalance });
  const running = { id: "f1", category: null, reason: null, requestedAt: null, status: "APPROVED" as FreezeStatus, ...freeze({ year: 2026, month: 12, day: 1 }, { year: 2026, month: 12, day: 7 }) };
  const today = { endsAtClosing: true, currentPeriodStart: at(-HOUR), currentPeriodEnd: new Date("2026-12-02T20:00:00.000Z") };

  it("says an add-on's credits, then how long they last with the time they end", () => {
    expect(addOnLines(pack(8), TZ, NOW)).toEqual(["8 of 10 credits left", "28 days left, ends 30 Dec 2026, until 22:00"]);
    expect(addOnLines({ ...pack(8), ...today, endsAtClosing: false }, TZ, NOW)[1]).toBe("Last day, ends 2 Dec 2026, until 22:00");
  });

  it("says of a used-up add-on only that", () => {
    expect(addOnLines(pack(0), TZ, NOW)).toEqual(["All 10 credits used"]);
  });

  it("gives a trial no day count, which would contradict the 7 days it was offered with", () => {
    const trial = mine({ plan: { ...PACK_PLAN, credits: 1, trialKind: "CLASS" }, creditBalance: 1 });
    expect(addOnLines(trial, TZ, NOW)).toEqual(["1 credit left", "Ends 30 Dec 2026, until 22:00"]);
  });

  it("says a membership in one line, by what matters about it today", () => {
    expect(membershipLineText(mine(), TZ, NOW)).toBe("28 days left, ends 30 Dec 2026");
    expect(membershipLineText(mine({ freezes: [running] }), TZ, NOW)).toBe("Starts again on Tuesday 8 December, ends 30 Dec 2026");
    expect(membershipLineText(mine(today), TZ, NOW)).toBe("Valid today until closing (22:00)");
    expect(membershipLineText(pack(8), TZ, NOW)).toBe("8 of 10 credits left, ends 30 Dec 2026");
    expect(membershipLineText(pack(0), TZ, NOW)).toBe("All 10 credits used");
    const withCredits = mine({ plan: { ...BASE_PLAN, classAccess: "CREDITS", credits: 8 }, creditBalance: 0 });
    expect(membershipLineText(withCredits, TZ, NOW)).toBe("28 days left, all 8 credits used, ends 30 Dec 2026");
  });
});

describe("a member's freezes", () => {
  const days = freeze({ year: 2026, month: 11, day: 10 }, { year: 2026, month: 11, day: 16 });
  const ahead = freeze({ year: 2026, month: 12, day: 10 }, { year: 2026, month: 12, day: 16 });
  const of = (status: FreezeStatus, window = days) => ({ status, ...window });

  it("are running, open or past", () => {
    const now = of("APPROVED", freeze({ year: 2026, month: 12, day: 1 }, { year: 2026, month: 12, day: 7 }));
    const [requested, approved, lapsed, over] = [of("REQUESTED", ahead), of("APPROVED", ahead), of("REQUESTED"), of("APPROVED")];
    const past = [lapsed, over, of("REJECTED", ahead), of("CANCELLED", ahead), of("COMPLETED")];
    expect(groupFreezes([now, requested, approved, ...past], NOW)).toEqual({ running: true, open: [requested, approved], past });
    expect(groupFreezes([], NOW)).toEqual({ running: false, open: [], past: [] });
  });

  it("stand open on the admin's page while one waits, is approved and ahead, or runs", () => {
    const now = of("APPROVED", freeze({ year: 2026, month: 12, day: 1 }, { year: 2026, month: 12, day: 7 }));
    const past = [of("REJECTED", ahead), of("COMPLETED")];
    expect(freezesFold([of("REQUESTED", ahead)], NOW)).toEqual({ startsOpen: true, note: "1 waiting" });
    expect(freezesFold([...past, of("REQUESTED", ahead)], NOW)).toEqual({ startsOpen: true, note: "1 waiting, 2 past freezes" });
    expect(freezesFold([of("APPROVED", ahead), ...past], NOW)).toEqual({ startsOpen: true, note: "1 approved, 2 past freezes" });
    expect(freezesFold([now], NOW)).toEqual({ startsOpen: true, note: "1 running now" });
  });

  it("are folded there once all are over, with how many there are", () => {
    for (const over of [of("COMPLETED"), of("APPROVED"), of("REJECTED", ahead), of("CANCELLED", ahead), of("REQUESTED")]) {
      expect(freezesFold([over], NOW), over.status).toEqual({ startsOpen: false, note: "1 past freeze" });
    }
  });

  it("are counted with how many were used", () => {
    expect(pastFreezesText([of("REJECTED"), of("CANCELLED")], NOW)).toBe("2 requests, none used");
    expect(pastFreezesText([of("REJECTED"), of("COMPLETED"), of("APPROVED")], NOW)).toBe("3 requests, 2 used");
    expect(pastFreezesText([of("COMPLETED")], NOW)).toBe("1 request, used");
    expect(pastFreezesText([of("REJECTED")], NOW)).toBe("1 request, not used");
  });

  it("have a tile for the first and the last day, and the year once that day has come round again", () => {
    const window = freeze({ year: 2026, month: 11, day: 28 }, { year: 2026, month: 11, day: 29 });
    expect(freezeTiles(window, TZ, NOW)).toEqual({ first: { day: "28", month: "Nov" }, last: { day: "29", month: "Nov" }, year: null });
    expect(freezeTiles(window, TZ, new Date("2027-11-27T08:00:00.000Z")).year).toBeNull();
    expect(freezeTiles(window, TZ, new Date("2027-11-28T08:00:00.000Z")).year).toBe("2026");
  });
});

describe("invitesFold", () => {
  const of = (...statuses: InviteStatus[]) => invitesFold(statuses.map((status) => ({ status })));

  it("stands open while an invite waits, whatever else is there", () => {
    expect(of("PENDING")).toEqual({ startsOpen: true, note: "1 waiting" });
    expect(of("ACCEPTED", "PENDING", "REVOKED")).toEqual({ startsOpen: true, note: "1 waiting, 2 past invites" });
  });

  it("is closed otherwise, with how many there were", () => {
    expect(of("ACCEPTED")).toEqual({ startsOpen: false, note: "1 past invite" });
    expect(of("EXPIRED", "REVOKED")).toEqual({ startsOpen: false, note: "2 past invites" });
  });
});

describe("shortenedPayments", () => {
  it("leaves up to 4 payments as they are, and shows 3 of 5 or more", () => {
    for (const total of [1, 3, 4]) expect(shortenedPayments(total)).toBeNull();
    expect(shortenedPayments(5)).toEqual({ count: 3, more: "Show all 5 payments" });
    expect(shortenedPayments(9, 200)).toEqual({ count: 3, more: "Show all 9 payments" });
  });

  it("doesn't promise all of them where the read model may have stopped", () => {
    expect(shortenedPayments(199, 200)?.more).toBe("Show all 199 payments");
    expect(shortenedPayments(200, 200)?.more).toBe("Show more payments");
    expect(shortenedPayments(200)?.more).toBe("Show all 200 payments");
  });
});

describe("primaryMemberAction", () => {
  const AVAILABLE = { state: "available", earliestStart: NOW, daysLeft: 30, capDays: 30 } as const;
  const membership = (overrides: Partial<Pick<MyMembership, "freezeRequest" | "canInvite" | "pendingInvite">> = {}) => ({
    freezeRequest: null,
    canInvite: false,
    pendingInvite: null,
    ...overrides,
  });
  const trials = (gym: boolean, cls: boolean) => ({ GYM: { eligible: gym }, CLASS: { eligible: cls } });
  const INVITE = { id: "invite", email: "partner@example.test", createdAt: NOW, expiresAt: at(DAY) };

  it("prefers requesting a freeze over everything else", () => {
    const current = [membership({ freezeRequest: AVAILABLE, canInvite: true })];
    expect(primaryMemberAction({ current, trials: trials(true, true) })).toBe("request_freeze");
  });

  it("then the Gym Trial", () => {
    expect(primaryMemberAction({ current: [membership({ canInvite: true })], trials: trials(true, true) })).toBe("start_trial:GYM");
  });

  it("then the Class Trial", () => {
    expect(primaryMemberAction({ current: [membership({ canInvite: true })], trials: trials(false, true) })).toBe("start_trial:CLASS");
  });

  it("then sending an invite", () => {
    expect(primaryMemberAction({ current: [membership({ canInvite: true })], trials: trials(false, false) })).toBe("send_invite");
  });

  it("finds the action on any current membership", () => {
    const current = [membership(), membership({ freezeRequest: AVAILABLE })];
    expect(primaryMemberAction({ current, trials: trials(true, false) })).toBe("request_freeze");
  });

  it("doesn't count a freeze that can't be requested, or an invite already pending", () => {
    const current = [
      membership({ freezeRequest: { state: "not_on_plan" } }),
      membership({ freezeRequest: { state: "no_days_left", capDays: 30 } }),
      membership({ canInvite: true, pendingInvite: INVITE }),
    ];
    expect(primaryMemberAction({ current, trials: trials(false, false) })).toBeNull();
  });

  it("is null with nothing to do", () => {
    expect(primaryMemberAction({ current: [], trials: trials(false, false) })).toBeNull();
  });
});

describe("membershipEndText", () => {
  // 10:00 on 2 December in Beirut; periods end at 22:00.
  const row = {
    status: "ACTIVE",
    endedAt: null,
    endsAtClosing: false,
    currentPeriodEnd: new Date("2026-12-26T20:00:00.000Z"),
    accessUntil: null,
    frozenUntil: null,
    endsSoon: false,
  } as const;
  const text = (overrides: Partial<Parameters<typeof membershipEndText>[0]> = {}, now = NOW) => membershipEndText({ ...row, ...overrides }, TZ, now);

  it("counts the whole local days that are left", () => {
    expect(text()).toEqual({ day: "26 Dec 2026", detail: "24 days left", soon: false });
    expect(text({ currentPeriodEnd: new Date("2026-12-03T20:00:00.000Z") })).toMatchObject({ day: "3 Dec 2026", detail: "1 day left" });
    expect(text({}, new Date("2026-12-25T21:59:00.000Z")).detail).toBe("1 day left");
    expect(text({}, new Date("2026-12-25T22:00:00.000Z")).detail).toBe("Last day");
  });

  it("counts a midnight end as the end of the day before", () => {
    expect(text({ currentPeriodEnd: new Date("2026-12-26T22:00:00.000Z") })).toMatchObject({ day: "26 Dec 2026", detail: "24 days left" });
  });

  it("is soon only while the days left are what counts", () => {
    const soon = (overrides: Parameters<typeof text>[0] = {}) => text({ endsSoon: true, currentPeriodEnd: at(3 * DAY), ...overrides }).soon;
    expect(soon()).toBe(true);
    expect(soon({ currentPeriodEnd: at(HOUR) })).toBe(true);
    expect(soon({ status: "FROZEN", frozenUntil: at(DAY) })).toBe(false);
    expect(soon({ status: "PAST_DUE", accessUntil: at(DAY) })).toBe(false);
    expect(soon({ endsAtClosing: true })).toBe(false);
    expect(soon({ status: "CANCELLED", endedAt: at(-HOUR) })).toBe(false);
    expect(soon({ currentPeriodEnd: at(-2 * DAY) })).toBe(false);
  });

  it("shows until when a pass for today works", () => {
    const today = { endsAtClosing: true, currentPeriodEnd: new Date("2026-12-02T20:00:00.000Z") };
    expect(text(today)).toEqual({ day: "2 Dec 2026", detail: "Today, until 22:00", soon: false });
    expect(text({ ...today, currentPeriodEnd: new Date("2026-12-02T22:00:00.000Z") }).detail).toBe("Today, end of day");
  });

  it("shows the day a frozen membership starts again", () => {
    const frozenUntil = new Date("2027-01-05T22:00:00.000Z");
    expect(text({ status: "FROZEN", frozenUntil })).toEqual({ day: "26 Dec 2026", detail: "Back on 6 Jan 2027", soon: false });
    expect(text({ status: "FROZEN" }).detail).toBe("24 days left");
  });

  it("shows until when a past due membership still opens the door", () => {
    expect(text({ status: "PAST_DUE", accessUntil: at(2 * DAY) }).detail).toBe("Access until 4 Dec 2026");
    expect(text({ status: "PAST_DUE", accessUntil: at(0) }).detail).toBe("No access since 2 Dec 2026");
  });

  it("shows when an ended membership ended, not when its period would have", () => {
    const ended = (day: string, detail: string) => ({ day, detail, soon: false });
    expect(text({ status: "CANCELLED", endedAt: at(-HOUR) })).toEqual(ended("2 Dec 2026", "Ended today"));
    expect(text({ status: "EXPIRED", endedAt: new Date("2026-12-01T20:00:00.000Z") })).toEqual(ended("1 Dec 2026", "Ended 1 day ago"));
    expect(text({ status: "EXPIRED", endedAt: new Date("2026-11-20T22:00:00.000Z") })).toEqual(ended("20 Nov 2026", "Ended 12 days ago"));
  });

  it("shows the day a partner left, also right after midnight", () => {
    expect(text({ status: "LEFT", endedAt: new Date("2026-11-29T22:00:00.000Z") })).toEqual({ day: "30 Nov 2026", detail: "Left 2 days ago", soon: false });
  });

  it("says nothing about days when the period is over but renews", () => {
    expect(text({ currentPeriodEnd: at(-2 * DAY) }).detail).toBeNull();
  });

  describe("on one line with the plan, for phones", () => {
    const line = (overrides = {}) => membershipRowText({ ...row, planName: "Basic", ...overrides }, TZ, NOW);

    it("names the last day, also while frozen", () => {
      expect(line()).toBe("Basic, ends 26 Dec");
      expect(line({ currentPeriodEnd: new Date("2027-03-31T20:00:00.000Z") })).toBe("Basic, ends 31 Mar");
      expect(line({ status: "FROZEN", frozenUntil: at(DAY) })).toBe("Basic, ends 26 Dec");
      expect(line({ endsAtClosing: true })).toBe("Basic, ends 26 Dec");
    });

    it("has the year once the day alone could be this year's or next year's", () => {
      expect(line({ currentPeriodEnd: new Date("2027-12-01T20:00:00.000Z") })).toBe("Basic, ends 1 Dec");
      expect(line({ currentPeriodEnd: new Date("2027-12-02T20:00:00.000Z") })).toBe("Basic, ends 2 Dec 2027");
    });

    it("says what has ended, is past due or is for today", () => {
      expect(line({ status: "CANCELLED", endedAt: at(-HOUR) })).toBe("Basic, ended today");
      expect(line({ status: "PAST_DUE", accessUntil: at(2 * DAY) })).toBe("Basic, access until 4 Dec 2026");
      expect(line({ endsAtClosing: true, currentPeriodEnd: new Date("2026-12-02T20:00:00.000Z") })).toBe("Basic, today, until 22:00");
      expect(line({ currentPeriodEnd: at(-2 * DAY) })).toBe("Basic");
    });
  });
});

describe("creditsText", () => {
  it.each([
    [10, 10, "10 of 10 credits left"],
    [1, 10, "1 of 10 credits left"],
    [0, 10, "All 10 credits used"],
    [-1, 10, "All 10 credits used"],
    [12, 10, "12 credits left"],
    [1, 1, "1 credit left"],
    [0, 1, "The only credit is used"],
    [3, null, "3 credits left"],
    [0, null, "No credits left"],
  ])("%i left of %j: %s", (balance, planCredits, text) => {
    expect(creditsText(balance, planCredits)).toBe(text);
  });
});

describe("nearDayText and endsSoonText", () => {
  const today = { year: 2026, month: 12, day: 31 };

  it("names the days around today, and the others with their weekday", () => {
    expect(nearDayText(today, today)).toBe("today");
    expect(nearDayText({ year: 2027, month: 1, day: 1 }, today)).toBe("tomorrow");
    expect(nearDayText({ year: 2026, month: 12, day: 30 }, today)).toBe("yesterday");
    expect(nearDayText({ year: 2027, month: 1, day: 2 }, today)).toBe("Saturday 2 January");
    expect(nearDayText({ year: 2026, month: 12, day: 20 }, today)).toBe("Sunday 20 December");
  });

  it("goes by the last local day, so an end at midnight is the day before", () => {
    // 4 December 22:00 (closing time), and 5 December 00:00 in Beirut.
    expect(endsSoonText(new Date("2026-12-04T20:00:00.000Z"), TZ, NOW)).toBe("ends Friday 4 December");
    expect(endsSoonText(new Date("2026-12-04T22:00:00.000Z"), TZ, NOW)).toBe("ends Friday 4 December");
    expect(endsSoonText(new Date("2026-12-02T20:00:00.000Z"), TZ, NOW)).toBe("ends today");
  });
});

describe("pastPeriodText", () => {
  const entry ={ id: "m1", planName: "Couples" };

  it("shows a former partner's days from joining to leaving, in local days and without a time", () => {
    const left = { ...entry, status: "LEFT", joinedAt: new Date("2026-11-25T22:30:00.000Z"), endedAt: new Date("2026-12-10T08:00:00.000Z") } as const;
    expect(pastPeriodText(left, TZ, NOW)).toBe("26 Nov to 10 Dec 2026");
  });

  it("counts the day a partner left at local midnight, and shows one day once", () => {
    const midnight = new Date("2026-12-09T22:00:00.000Z");
    expect(pastPeriodText({ ...entry, status: "LEFT", joinedAt: NOW, endedAt: midnight }, TZ, NOW)).toBe("2 to 10 Dec 2026");
    expect(pastPeriodText({ ...entry, status: "LEFT", joinedAt: NOW, endedAt: at(HOUR) }, TZ, NOW)).toBe("2 Dec 2026");
  });

  it("shows an ended membership's period like periodText", () => {
    const period = { currentPeriodStart: at(-31 * DAY), currentPeriodEnd: new Date("2026-12-01T20:00:00.000Z"), endsAtClosing: false };
    expect(pastPeriodText({ ...entry, status: "EXPIRED", endedAt: period.currentPeriodEnd, ...period }, TZ, NOW)).toBe(
      periodText(period, TZ, NOW),
    );
  });

  it("shows only the days a cancelled membership ran, without a closing time", () => {
    // Started 3 November, paid until 3 December 22:00.
    const paid = { currentPeriodStart: new Date("2026-11-03T08:00:00.000Z"), currentPeriodEnd: new Date("2026-12-03T20:00:00.000Z"), endsAtClosing: false };
    const cancelled = (endedAt: Date) => pastPeriodText({ ...entry, status: "CANCELLED", endedAt, ...paid }, TZ, NOW);
    expect(cancelled(new Date("2026-11-20T10:00:00.000Z"))).toBe("3 to 20 Nov 2026");
    expect(cancelled(NOW)).toBe("3 Nov to 2 Dec 2026");
    // Local midnight belongs to the day before, as in membershipEndText.
    expect(cancelled(new Date("2026-11-20T22:00:00.000Z"))).toBe("3 to 20 Nov 2026");
    // On its last paid day, before closing: it didn't run until closing time.
    expect(cancelled(new Date("2026-12-03T10:00:00.000Z"))).toBe("3 Nov to 3 Dec 2026");
  });

  it("shows one day for a membership cancelled on its first day", () => {
    const paid = { currentPeriodStart: at(-HOUR), currentPeriodEnd: new Date("2027-01-02T20:00:00.000Z"), endsAtClosing: false };
    expect(pastPeriodText({ ...entry, status: "CANCELLED", endedAt: NOW, ...paid }, TZ, NOW)).toBe("2 Dec 2026");
  });

  it("doesn't call a pass that is over valid, today or later", () => {
    const pass = { currentPeriodStart: at(-HOUR), currentPeriodEnd: new Date("2026-12-02T20:00:00.000Z"), endsAtClosing: true };
    const cancelled = { ...entry, status: "CANCELLED", endedAt: NOW, ...pass } as const;
    expect(pastPeriodText(cancelled, TZ, NOW)).toBe("2 Dec 2026");
    expect(pastPeriodText(cancelled, TZ, at(3 * DAY))).toBe("2 Dec 2026");
    const expired = { ...cancelled, status: "EXPIRED", endedAt: pass.currentPeriodEnd } as const;
    // On its own evening, after closing, and later.
    expect(pastPeriodText(expired, TZ, at(13 * HOUR))).toBe("2 Dec 2026");
    expect(pastPeriodText(expired, TZ, at(3 * DAY))).toBe("2 Dec 2026");
    const midnight = new Date("2026-12-02T22:00:00.000Z");
    expect(pastPeriodText({ ...expired, currentPeriodEnd: midnight, endedAt: midnight }, TZ, at(3 * DAY))).toBe("2 Dec 2026");
  });
});

describe("membershipPeriodText", () => {
  it("is the period itself while the membership runs", () => {
    const period = { currentPeriodStart: at(-DAY), currentPeriodEnd: new Date("2027-01-01T20:00:00.000Z"), endsAtClosing: false };
    expect(membershipPeriodText({ status: "ACTIVE", endedAt: null, ...period }, TZ, NOW)).toBe("1 Dec 2026 to 1 Jan 2027, until 22:00");
  });
});
