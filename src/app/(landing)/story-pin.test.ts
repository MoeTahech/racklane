import { describe, expect, it, vi } from "vitest";
import { MOTION_QUERY } from "@/lib/motion";
import {
  canPin,
  PIN_SCRIPT,
  STEP_COUNT,
  stepAt,
  stepFill,
  stepOffset,
  storyProgress,
  WIDE_QUERY,
} from "./story-pin";

/** Window, `md` or wider, whether motion is allowed, and whether the story is pinned. */
const WINDOWS: [string, { wide: boolean; smallHeight: number; motionAllowed: boolean }, boolean][] = [
  ["1440 x 900", { wide: true, smallHeight: 900, motionAllowed: true }, true],
  ["870 x 530", { wide: true, smallHeight: 530, motionAllowed: true }, true],
  ["768 x 500", { wide: true, smallHeight: 500, motionAllowed: true }, true],
  ["a phone in landscape, 844 x 390", { wide: true, smallHeight: 390, motionAllowed: true }, false],
  ["1440 x 900 at 200% zoom", { wide: false, smallHeight: 450, motionAllowed: true }, false],
  ["390 x 664", { wide: false, smallHeight: 664, motionAllowed: true }, true],
  ["767 x 620", { wide: false, smallHeight: 620, motionAllowed: true }, true],
  ["767 x 619", { wide: false, smallHeight: 619, motionAllowed: true }, false],
  ["a browser without svh", { wide: true, smallHeight: 0, motionAllowed: true }, false],
  ["1440 x 900 with reduced motion", { wide: true, smallHeight: 900, motionAllowed: false }, false],
];

describe("canPin", () => {
  it.each(WINDOWS)("%s", (_name, room, pinned) => {
    expect(canPin(room)).toBe(pinned);
  });
});

describe("the inline script", () => {
  const run = ({ wide, smallHeight, motionAllowed }: (typeof WINDOWS)[number][1]) => {
    const section = { querySelector: () => ({ offsetHeight: smallHeight }), setAttribute: vi.fn() };
    const matchMedia = (query: string) => {
      if (query === MOTION_QUERY) return { matches: motionAllowed };
      if (query === WIDE_QUERY) return { matches: wide };
      throw new Error(`Unexpected query ${query}`);
    };
    new Function("document", "matchMedia", PIN_SCRIPT)({ currentScript: { parentElement: section } }, matchMedia);
    return section.setAttribute.mock.calls;
  };

  it.each(WINDOWS)("decides as canPin does: %s", (_name, room, pinned) => {
    expect(run(room)).toEqual(pinned ? [["data-pinned", ""]] : []);
  });

  it("can stand inside a script element", () => {
    expect(PIN_SCRIPT).not.toContain("<");
  });
});

describe("from the scroll position to the step", () => {
  const TRAVEL = 2000;
  const stepWithTopAt = (top: number) => stepAt(storyProgress(top, TRAVEL));

  it("starts with the first step and ends with the last, also outside the story", () => {
    expect([900, 0, -1].map(stepWithTopAt)).toEqual([0, 0, 0]);
    expect([-1999, -2000, -5000].map(stepWithTopAt)).toEqual([3, 3, 3]);
  });

  it("gives each step a quarter of the way", () => {
    expect([-499, -500, -999, -1000, -1499, -1500].map(stepWithTopAt)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("stays at the first step when there is nothing to scroll", () => {
    expect([0, -100].map((travel) => stepAt(storyProgress(-50, travel)))).toEqual([0, 0]);
  });

  it("fills the lines one after the other", () => {
    const fills = (top: number) => [0, 1, 2, 3].map((step) => stepFill(storyProgress(top, TRAVEL), step));
    expect(fills(0)).toEqual([0, 0, 0, 0]);
    expect(fills(-750)).toEqual([1, 0.5, 0, 0]);
    expect(fills(-9000)).toEqual([1, 1, 1, 1]);
  });

  it("shows the step a button scrolls to", () => {
    for (let step = 0; step < STEP_COUNT; step++) {
      expect(stepWithTopAt(-stepOffset(step, TRAVEL))).toBe(step);
    }
  });
});
