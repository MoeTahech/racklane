import { afterEach, describe, expect, it, vi } from "vitest";
import { openingHoursLines, openingStatus } from "./opening-hours";

const BEIRUT = "Asia/Beirut";

type Day = { weekday: number; opensAtMin: number; closesAtMin: number };

const day = (weekday: number, opensAtMin: number, closesAtMin: number): Day => ({ weekday, opensAtMin, closesAtMin });
const week = (opensAtMin: number, closesAtMin: number, weekdays = [1, 2, 3, 4, 5, 6, 7]) =>
  weekdays.map((weekday) => day(weekday, opensAtMin, closesAtMin));

// Monday to Saturday 06:00 to 23:00, Sunday 08:00 to 20:00.
const SEED = [...week(360, 1380, [1, 2, 3, 4, 5, 6]), day(7, 480, 1200)];

const statusAt = (iso: string, openingHours: readonly Day[] = SEED) =>
  openingStatus(new Date(iso), { timeZone: BEIRUT, openingHours });

const open = (text: string) => ({ state: "open", text });
const closed = (text: string) => ({ state: "closed", text });

afterEach(() => {
  vi.unstubAllEnvs();
});

// In January 2027 Beirut is UTC+2; the 15th is a Friday, the 16th a Saturday, the 18th a Monday.
describe("openingStatus", () => {
  it.each([
    ["Monday 05:59", "2027-01-18T05:59:00+02:00", closed("Closed now, opens at 06:00")],
    ["Monday 06:00", "2027-01-18T06:00:00+02:00", open("Open now, until 23:00")],
    ["Monday 22:59", "2027-01-18T22:59:59+02:00", open("Open now, until 23:00")],
    ["Monday 23:00", "2027-01-18T23:00:00+02:00", closed("Closed now, opens tomorrow at 06:00")],
    ["Saturday 23:30", "2027-01-16T23:30:00+02:00", closed("Closed now, opens tomorrow at 08:00")],
    ["Sunday 07:59", "2027-01-17T07:59:00+02:00", closed("Closed now, opens at 08:00")],
    ["Sunday 08:00", "2027-01-17T08:00:00+02:00", open("Open now, until 20:00")],
    ["Sunday 20:00", "2027-01-17T20:00:00+02:00", closed("Closed now, opens tomorrow at 06:00")],
    ["Sunday 23:30", "2027-01-17T23:30:00+02:00", closed("Closed now, opens tomorrow at 06:00")],
    ["Monday 00:00", "2027-01-18T00:00:00+02:00", closed("Closed now, opens at 06:00")],
  ])("%s", (_, iso, expected) => {
    expect(statusAt(iso)).toEqual(expected);
  });

  it("reads a closing at midnight as midnight", () => {
    const hours = week(360, 1440);
    expect(statusAt("2027-01-18T06:00:00+02:00", hours)).toEqual(open("Open now, until midnight"));
    expect(statusAt("2027-01-18T23:59:00+02:00", hours)).toEqual(open("Open now, until midnight"));
    expect(statusAt("2027-01-19T00:00:00+02:00", hours)).toEqual(closed("Closed now, opens at 06:00"));
  });

  it("counts days that join at midnight as one opening", () => {
    const hours = [day(5, 1080, 1440), day(6, 0, 120)];
    expect(statusAt("2027-01-15T20:00:00+02:00", hours)).toEqual(open("Open now, until 02:00"));
    expect(statusAt("2027-01-16T01:00:00+02:00", hours)).toEqual(open("Open now, until 02:00"));
    expect(statusAt("2027-01-16T02:00:00+02:00", hours)).toEqual(closed("Closed now, opens Friday at 18:00"));
  });

  it("joins the end of Sunday to the start of Monday", () => {
    const hours = [day(7, 1080, 1440), day(1, 0, 120)];
    expect(statusAt("2027-01-17T20:00:00+02:00", hours)).toEqual(open("Open now, until 02:00"));
  });

  it("names the day of a closing more than 24 hours away", () => {
    const toSunday = [day(5, 360, 1440), day(6, 0, 1440), day(7, 0, 1200)];
    expect(statusAt("2027-01-15T12:00:00+02:00", toSunday)).toEqual(open("Open now, until Sunday at 20:00"));
    expect(statusAt("2027-01-16T20:00:00+02:00", toSunday)).toEqual(open("Open now, until Sunday at 20:00"));
    expect(statusAt("2027-01-16T20:01:00+02:00", toSunday)).toEqual(open("Open now, until 20:00"));

    const toTuesdayMidnight = [day(1, 0, 1440), day(2, 0, 1440)];
    expect(statusAt("2027-01-18T12:00:00+02:00", toTuesdayMidnight)).toEqual(open("Open now, until Tuesday at midnight"));
    expect(statusAt("2027-01-19T12:00:00+02:00", toTuesdayMidnight)).toEqual(open("Open now, until midnight"));
  });

  it("says open 24 hours only when the whole week is", () => {
    expect(statusAt("2027-01-18T03:00:00+02:00", week(0, 1440))).toEqual(open("Open 24 hours"));

    const shortSunday = [...week(0, 1440, [1, 2, 3, 4, 5, 6]), day(7, 0, 1200)];
    expect(statusAt("2027-01-18T12:00:00+02:00", shortSunday)).toEqual(open("Open now, until Sunday at 20:00"));
  });

  it("skips a closed day", () => {
    const hours = week(360, 1380, [1, 2, 3, 4, 5, 6]);
    expect(statusAt("2027-01-16T23:30:00+02:00", hours)).toEqual(closed("Closed now, opens Monday at 06:00"));
    expect(statusAt("2027-01-17T00:30:00+02:00", hours)).toEqual(closed("Closed now, opens tomorrow at 06:00"));
  });

  it("finds next week's opening when the gym opens one day a week", () => {
    expect(statusAt("2027-01-18T23:30:00+02:00", [day(1, 360, 1380)])).toEqual(closed("Closed now, opens Monday at 06:00"));
  });

  it("asks to see the front desk when there are no hours", () => {
    expect(statusAt("2027-01-18T12:00:00+02:00", [])).toEqual({
      state: "unknown",
      text: "Ask at the front desk for our opening hours.",
    });
  });

  // 28 March 2027, a Sunday: 00:00 jumps to 01:00, so the zone is UTC+3 from then on.
  it("follows the clock change in spring", () => {
    expect(statusAt("2027-03-28T04:59:00Z")).toEqual(closed("Closed now, opens at 08:00"));
    expect(statusAt("2027-03-28T05:00:00Z")).toEqual(open("Open now, until 20:00"));
    expect(statusAt("2027-03-28T17:00:00Z")).toEqual(closed("Closed now, opens tomorrow at 06:00"));
    expect(statusAt("2027-03-29T03:00:00Z")).toEqual(open("Open now, until 23:00"));
  });

  // Saturday 30 October 2027: 24:00 falls back to 23:00, so 23:00 to 23:59 happens twice.
  it("follows the clock change in autumn", () => {
    expect(statusAt("2027-10-30T19:59:00Z")).toEqual(open("Open now, until 23:00"));
    expect(statusAt("2027-10-30T20:00:00Z")).toEqual(closed("Closed now, opens tomorrow at 08:00"));
    expect(statusAt("2027-10-30T21:00:00Z")).toEqual(closed("Closed now, opens tomorrow at 08:00"));
    expect(statusAt("2027-10-31T05:59:00Z")).toEqual(closed("Closed now, opens at 08:00"));
    expect(statusAt("2027-10-31T06:00:00Z")).toEqual(open("Open now, until 20:00"));
  });

  it.each(["Pacific/Auckland", "America/Los_Angeles"])("uses the gym's time on a host in %s", (hostZone) => {
    vi.stubEnv("TZ", hostZone);
    expect(new Date("2027-01-18T12:00:00Z").getHours()).not.toBe(14);
    expect(statusAt("2027-01-18T05:59:00+02:00")).toEqual(closed("Closed now, opens at 06:00"));
    expect(statusAt("2027-01-18T06:00:00+02:00")).toEqual(open("Open now, until 23:00"));
  });
});

describe("openingHoursLines", () => {
  it("groups equal neighbouring days", () => {
    expect(openingHoursLines(SEED)).toEqual(["Monday to Saturday 06:00 to 23:00", "Sunday 08:00 to 20:00"]);
  });

  it("orders by weekday whatever the input order", () => {
    expect(openingHoursLines([...SEED].reverse())).toEqual(["Monday to Saturday 06:00 to 23:00", "Sunday 08:00 to 20:00"]);
  });

  it("doesn't group equal days that aren't neighbours", () => {
    const hours = [day(1, 360, 1380), day(2, 360, 1380), day(3, 480, 1200), day(4, 360, 1380)];
    expect(openingHoursLines(hours)).toEqual([
      "Monday to Tuesday 06:00 to 23:00",
      "Wednesday 08:00 to 20:00",
      "Thursday 06:00 to 23:00",
    ]);
  });

  it("leaves a closed day out and breaks the group there", () => {
    expect(openingHoursLines(week(360, 1380, [1, 2, 4, 5]))).toEqual([
      "Monday to Tuesday 06:00 to 23:00",
      "Thursday to Friday 06:00 to 23:00",
    ]);
  });

  it("words midnight and whole days", () => {
    expect(openingHoursLines(week(360, 1440))).toEqual(["Monday to Sunday 06:00 to midnight"]);
    expect(openingHoursLines(week(0, 1440))).toEqual(["Monday to Sunday 24 hours"]);
  });

  it("has no lines without hours", () => {
    expect(openingHoursLines([])).toEqual([]);
  });
});
