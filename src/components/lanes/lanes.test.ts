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
  /** Draws an early frame, a later one and one after hours on one context, and returns what it was given. */
  function drawFrames(shape: LanesShape) {
    const numbers: number[] = [];
    const glowColors: string[] = [];
    const strokeColors: string[] = [];
    const alphas: number[] = [];
    const glowAlphas: number[] = [];
    let strokes = 0;
    let alpha = 1;
    const record = (...values: number[]) => void numbers.push(...values);
    const context = {
      clearRect: record,
      fillRect: (...values: number[]) => {
        record(...values);
        glowAlphas.push(alpha);
      },
      moveTo: record,
      lineTo: record,
      bezierCurveTo: record,
      beginPath: () => {},
      stroke: () => void strokes++,
      createRadialGradient: (...values: number[]) => {
        record(...values);
        return { addColorStop: (_at: number, color: string) => void glowColors.push(color) };
      },
      globalCompositeOperation: "source-over",
      fillStyle: "",
      set globalAlpha(value: number) {
        alpha = value;
        alphas.push(value);
      },
      set strokeStyle(color: string) {
        strokeColors.push(color);
      },
      set lineWidth(value: number) {
        record(value);
      },
    };
    const palette = { streaks: STREAK_TOKENS.map(() => "1,2,3"), line: "4,5,6", glows: ["7,8,9", "7,8,9", "7,8,9"] };
    const lanes = createLanes(shape);
    const times = [0, 6, 90_000];
    for (const time of times) {
      drawLanes(context as never, shape, lanes, palette as never, { width: 1440, height: 900, pointerX: 0.2, pointerY: -0.1, time });
    }
    return { numbers, glowColors, strokeColors, alphas, glowAlphas, strokes, lanes, frames: times.length };
  }

  it.each(SHAPES)("draws the %s with finite numbers and known colours", (shape) => {
    const { numbers, glowColors, strokeColors } = drawFrames(shape);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(glowColors.filter((color) => !/^rgba\(7,8,9,[\d.]+\)$/.test(color))).toEqual([]);
    expect(new Set(strokeColors)).toEqual(new Set(["rgb(4,5,6)", "rgb(1,2,3)"]));
  });

  it.each(SHAPES)("fades the %s's strokes with an alpha between 0 and 1, and leaves none for the next frame's glows", (shape) => {
    const { alphas, glowAlphas, frames } = drawFrames(shape);
    expect(alphas.filter((alpha) => !(alpha >= 0 && alpha <= 1))).toEqual([]);
    expect(glowAlphas).toEqual(Array(3 * frames).fill(1));
  });

  it.each(SHAPES)("sets the %s's stroke colour at most once per line and once per streak", (shape) => {
    const { strokeColors, strokes, lanes, frames } = drawFrames(shape);
    const most = lanes.reduce((sum, lane) => sum + 1 + lane.streaks.length, 0) * frames;
    expect(strokeColors.length).toBeLessThanOrEqual(most);
    expect(strokes).toBeGreaterThan(5 * most);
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
