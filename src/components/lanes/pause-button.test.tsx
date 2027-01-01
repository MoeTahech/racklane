import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ending } from "@/app/(landing)/ending";
import { Opening } from "@/app/(landing)/opening";
import { MOTION_QUERY } from "@/lib/motion";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { isPaused, onPauseChange, setPaused } from "./frame-loop";
import { PauseButton } from "./pause-button";

/** Whether components read what the browser would see after hydration, instead of the server's snapshot. */
const browser = vi.hoisted(() => ({ hydrated: true, motionAllowed: true }));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  const useSyncExternalStore: typeof react.useSyncExternalStore = (subscribe, client, server) =>
    react.useSyncExternalStore(subscribe, client, browser.hydrated ? client : server);
  return { ...react, useSyncExternalStore };
});
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => null }));

beforeEach(() => {
  Object.assign(browser, { hydrated: true, motionAllowed: true });
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === MOTION_QUERY && browser.motionAllowed }));
});

afterEach(() => {
  setPaused(false);
  vi.unstubAllGlobals();
});

const buttonIn = (node: ReactElement) => find(renderMarkup(node), byTag("button"));
const names = () => [<Opening key="opening" />, <Ending key="ending" />].map((part) => buttonIn(part)?.attrs["aria-label"]);

describe("PauseButton", () => {
  it("is in the opening and in the ending, and both follow the one state", () => {
    expect(names()).toEqual(["Pause background motion", "Pause background motion"]);
    setPaused(true);
    expect(names()).toEqual(["Play background motion", "Play background motion"]);
    setPaused(false);
    expect(names()).toEqual(["Pause background motion", "Pause background motion"]);
  });

  it("says what it does with its name alone: a hidden icon, no text and no pressed state", () => {
    const button = buttonIn(<PauseButton />)!;
    expect(button.attrs).not.toHaveProperty("aria-pressed");
    expect(button.attrs.type).toBe("button");
    expect(textOf(button)).toBe("");
    expect(findAll(button, byTag("svg")).map((icon) => icon.attrs["aria-hidden"])).toEqual(["true"]);
  });

  it("is missing with reduced motion", () => {
    browser.motionAllowed = false;
    expect(names()).toEqual([undefined, undefined]);
  });

  it("is missing in the server's HTML, so it never shows without the script", () => {
    browser.hydrated = false;
    expect(names()).toEqual([undefined, undefined]);
  });

  it("takes no space when it arrives, is large enough for a finger, and isn't printed", () => {
    const classes = classesOf(find(renderMarkup(<PauseButton />), byAttr("data-slot", "button")));
    expect(classes).toEqual(expect.arrayContaining(["absolute", "size-10", "pointer-coarse:size-11", "print:hidden"]));
  });
});

describe("the shared state", () => {
  it("tells everyone who listens, once per change", () => {
    const [opening, ending] = [vi.fn(), vi.fn()];
    const leave = onPauseChange(opening);
    const leaveToo = onPauseChange(ending);
    setPaused(true);
    setPaused(true);
    expect(isPaused()).toBe(true);
    expect([opening.mock.calls.length, ending.mock.calls.length]).toEqual([1, 1]);
    leave();
    setPaused(false);
    expect([opening.mock.calls.length, ending.mock.calls.length]).toEqual([1, 2]);
    leaveToo();
  });
});
