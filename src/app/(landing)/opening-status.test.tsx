import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byAttr, classesOf, find, renderMarkup, textOf } from "../../../tests/support/markup";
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
    expect(textOf(render("2027-01-18T22:59:59+02:00"))).toBe("Open now, until 23:00");
  });

  it("marks open and closed with a hidden dot, next to the words", () => {
    const open = find(render("2027-01-18T12:00:00+02:00"), byAttr("aria-hidden", "true"));
    const closed = find(render("2027-01-18T23:00:00+02:00"), byAttr("aria-hidden", "true"));
    expect(classesOf(open)).toContain("bg-landing-open");
    expect(classesOf(closed)).toContain("bg-header-muted");
  });

  it("has no dot without hours", () => {
    const page = render("2027-01-18T12:00:00+02:00", []);
    expect(textOf(page)).toBe("Ask at the front desk for our opening hours.");
    expect(find(page, byAttr("aria-hidden", "true"))).toBeUndefined();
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
