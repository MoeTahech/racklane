import { describe, expect, it } from "vitest";
import { createLanes, curveAt, drawLanes, hexToRgb, laneCurves, STREAK_TOKENS, type LanesShape } from "./lanes";

const SHAPES: LanesShape[] = ["opening", "ending"];
const SIZES = [
  [1440, 900],
  [390, 844],
  [320, 640],
  [1, 1],
] as const;

describe("lanes", () => {
  it("are the same on every visit", () => {
    expect(createLanes("opening")).toEqual(createLanes("opening"));
  });

  it("spread evenly from one side to the other", () => {
    const sides = createLanes("ending").map((lane) => lane.side);
    expect([sides[0], sides.at(-1)]).toEqual([-1, 1]);
    expect([...sides].sort((a, b) => a - b)).toEqual(sides);
  });

  it("only use the colours there are", () => {
    const colors = createLanes("opening").flatMap((lane) => lane.streaks.map((streak) => streak.color));
    expect(Math.min(...colors)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...colors)).toBeLessThan(STREAK_TOKENS.length);
  });

  it.each(SHAPES.flatMap((shape) => SIZES.map(([width, height]) => [shape, width, height] as const)))(
    "the %s's curves are finite at %i x %i, wherever the pointer is",
    (shape, width, height) => {
      for (const pointer of [-0.5, 0, 0.5]) {
        const { middle, curves, unit } = laneCurves(shape, createLanes(shape), { width, height, pointerX: pointer, pointerY: -pointer });
        const numbers = [unit, ...[middle, ...curves].flatMap(({ x, y }) => [...x, ...y])];
        expect(numbers.every(Number.isFinite)).toBe(true);
      }
    },
  );

  it("run through their first and last point", () => {
    expect([curveAt([3, 9, 9, 7], 0), curveAt([3, 9, 9, 7], 1)]).toEqual([3, 7]);
  });
});

describe("drawLanes", () => {
  it("draws finite numbers and known colours, early and after hours", () => {
    const numbers: number[] = [];
    const colors: string[] = [];
    const record = (...values: number[]) => void numbers.push(...values);
    const context = {
      clearRect: record,
      fillRect: record,
      moveTo: record,
      lineTo: record,
      bezierCurveTo: record,
      beginPath: () => {},
      stroke: () => {},
      createRadialGradient: (...values: number[]) => {
        record(...values);
        return { addColorStop: (_at: number, color: string) => void colors.push(color) };
      },
      globalCompositeOperation: "source-over",
      fillStyle: "",
      set strokeStyle(color: string) {
        colors.push(color);
      },
      lineWidth: 1,
    };
    const palette = { streaks: STREAK_TOKENS.map(() => "1,2,3"), line: "1,2,3", glows: ["1,2,3", "1,2,3", "1,2,3"] };
    for (const time of [0, 6, 90_000]) {
      drawLanes(context as never, "opening", createLanes("opening"), palette as never, {
        width: 1440,
        height: 900,
        pointerX: 0.2,
        pointerY: -0.1,
        time,
      });
    }
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(colors.filter((color) => !/^rgba\(1,2,3,[\d.e-]+\)$/.test(color))).toEqual([]);
  });
});

describe("hexToRgb", () => {
  it.each([
    ["#ff6b2c", "255,107,44"],
    [" #ffffff", "255,255,255"],
    ["#fff", "255,255,255"],
    ["#0ab", "0,170,187"],
  ])("reads %s", (hex, rgb) => {
    expect(hexToRgb(hex)).toBe(rgb);
  });
});
