import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { OpeningStatus, subscribeToMinute } from "./opening-status";

const openingHours = [{ weekday: 1, opensAtMin: 360, closesAtMin: 1380 }]; // Monday 06:00 to 23:00

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("OpeningStatus", () => {
  const render = (serverNow: string, hours = openingHours) =>
    renderMarkup(<OpeningStatus timeZone="Asia/Beirut" openingHours={hours} serverNow={Date.parse(serverNow)} />);

  it("first renders the server's time, whatever the clock says, so hydration matches", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-18T23:30:00+02:00"));
    expect(textOf(render("2027-01-18T22:59:59+02:00"))).toBe("Open now until 23:00");
  });

  it("says open in green, with a hidden dot that pulses twice", () => {
    const pill = render("2027-01-18T12:00:00+02:00");
    const label = find(pill, byTag("strong"))!;
    const dot = find(pill, byAttr("aria-hidden", "true"))!;
    expect(textOf(label)).toBe("Open now");
    expect(classesOf(label)).toContain("text-landing-open");
    expect(classesOf(dot)).toContain("bg-landing-open");
    expect(classesOf(elements(dot)[0])).toContain("[animation-iteration-count:2]");
  });

  it("says closed without the green, with a grey dot that stays still", () => {
    const pill = render("2027-01-18T23:00:00+02:00");
    const label = find(pill, byTag("strong"))!;
    const dot = find(pill, byAttr("aria-hidden", "true"))!;
    expect(textOf(pill)).toBe("Closed now opens Monday at 06:00");
    expect(textOf(label)).toBe("Closed now");
    expect(findAll(pill, () => true).flatMap(classesOf).join(" ")).not.toContain("landing-open");
    expect(classesOf(dot)).toContain("bg-landing-closed");
    expect(elements(dot)).toEqual([]);
  });

  it("has only the label when the gym never closes", () => {
    const always = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 0, closesAtMin: 1440 }));
    expect(textOf(render("2027-01-18T12:00:00+02:00", always))).toBe("Open 24 hours");
  });

  it("is nothing without hours", () => {
    expect(elements(render("2027-01-18T12:00:00+02:00", []))).toEqual([]);
  });
});

describe("subscribeToMinute", () => {
  let tab: EventTarget;

  beforeEach(() => {
    vi.useFakeTimers();
    tab = new EventTarget();
    vi.stubGlobal("document", tab);
  });

  it("checks at once, every 30 seconds and when the tab is shown again", () => {
    const onChange = vi.fn();
    subscribeToMinute(onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledTimes(3);
    tab.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("leaves no timer or listener behind", () => {
    const onChange = vi.fn();
    subscribeToMinute(onChange)();
    onChange.mockClear();
    expect(vi.getTimerCount()).toBe(0);
    tab.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
