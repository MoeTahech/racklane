import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CARD_PACE,
  createClock,
  createLanes,
  curveAt,
  drawLanes,
  hexToRgb,
  LANE_TOKENS,
  laneCurves,
  naturalPace,
  type LanesPalette,
  type LanesShape,
} from "./lanes";

const SHAPES: LanesShape[] = ["opening", "ending", "card"];
const GLOWS: Record<LanesShape, number> = { opening: 3, ending: 3, card: 2 };
const SIZES = [
  [1440, 900],
  [604, 264],
  [390, 844],
  [320, 640],
  [1, 1],
] as const;
const PALETTES = Object.keys(LANE_TOKENS) as LanesPalette[];

describe("lanes", () => {
  it("are the same on every visit", () => {
    expect(createLanes("opening")).toEqual(createLanes("opening"));
  });

  it("spread evenly from one side to the other", () => {
    const sides = createLanes("ending").map((lane) => lane.side);
    expect([sides[0], sides.at(-1)]).toEqual([-1, 1]);
    expect([...sides].sort((a, b) => a - b)).toEqual(sides);
  });

  it.each(SHAPES.flatMap((shape) => PALETTES.map((palette) => [shape, palette] as const)))("the %s only uses colours that %s has", (shape, palette) => {
    const colors = createLanes(shape).flatMap((lane) => lane.streaks.map((streak) => streak.color));
    expect(Math.min(...colors)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...colors)).toBeLessThan(LANE_TOKENS[palette].streaks.length);
  });

  it.each(PALETTES)("%s names tokens that exist, as colours the lanes can read", (palette) => {
    const css = readFileSync(resolve("src/app/globals.css"), "utf8");
    const { streaks, line, glows } = LANE_TOKENS[palette];
    for (const token of [...streaks, line, ...glows]) expect(css, token).toMatch(new RegExp(`^  ${token}: #[0-9a-f]{6};`, "m"));
  });

  it("has a glow colour for every glow: three on the landing page, two on the card", () => {
    expect(PALETTES.map((palette) => [palette, LANE_TOKENS[palette].glows.length])).toEqual([
      ["landing", 3],
      ["pass-warm", 2],
      ["pass-cold", 2],
    ]);
  });

  it("are fewer and thinner on the card", () => {
    const streaksOf = (shape: LanesShape) => createLanes(shape).flatMap((lane) => lane.streaks);
    const meanWidth = (shape: LanesShape) => streaksOf(shape).reduce((sum, streak) => sum + streak.width, 0) / streaksOf(shape).length;
    expect(streaksOf("card").length).toBeLessThan(streaksOf("ending").length / 2);
    expect(meanWidth("card")).toBeLessThan(meanWidth("opening"));
  });

  it("don't follow the pointer on the card, as they do on the landing page", () => {
    const middleAt = (shape: LanesShape, pointerX: number) =>
      laneCurves(shape, createLanes(shape), { width: 604, height: 264, pointerX, pointerY: 0 }).middle;
    expect(middleAt("card", 0.5)).toEqual(middleAt("card", 0));
    expect(middleAt("opening", 0.5)).not.toEqual(middleAt("opening", 0));
  });

  it("stay on the right half of the card down to its middle, where the days left stand beside them", () => {
    for (const [width, height] of [[604, 264], [288, 300]]) {
      const { curves } = laneCurves("card", createLanes("card"), { width, height, pointerX: 0, pointerY: 0 });
      const leftmost = Math.min(
        ...curves.flatMap(({ x, y }) =>
          Array.from({ length: 101 }, (_, step) => step / 100).flatMap((t) => (curveAt(y, t) <= height / 2 ? [curveAt(x, t)] : [])),
        ),
      );
      expect(leftmost).toBeGreaterThan(width / 2);
    }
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

describe("the lanes' speed", () => {
  /** The canvases at 1280x602, 883x560, 390x844 and 320x640, and the card beside an open form. */
  const OPENINGS = [[1265, 602], [868, 560], [390, 844], [320, 640]] as const;
  const CARDS = [[601, 264], [505, 264], [356, 254], [286, 317], [601, 420]] as const;
  const size = ([width, height]: readonly [number, number]) => ({ width, height });
  /** How much of `drawLanes`' time passes in a second. */
  const second = (shape: LanesShape, canvas: readonly [number, number]) => {
    const clock = createClock(shape, createLanes(shape));
    clock.resize(size(canvas));
    const from = clock.at({ time: 6, calmTime: 6 });
    return clock.at({ time: 7, calmTime: 7 }) - from;
  };
  const pace = (shape: LanesShape, canvas: readonly [number, number]) =>
    naturalPace(shape, createLanes(shape), size(canvas)) * second(shape, canvas);

  it("is one number on the card, at every size", () => {
    expect(CARDS.map((canvas) => pace("card", canvas))).toEqual(CARDS.map(() => expect.closeTo(CARD_PACE, 5)));
  });

  it("is about the same on the card as on the landing page while nobody scrolls", () => {
    const openings = OPENINGS.map((canvas) => pace("opening", canvas));
    expect(CARD_PACE).toBeGreaterThanOrEqual(Math.min(...openings));
    expect(CARD_PACE).toBeLessThanOrEqual(Math.max(...openings));
  });

  it("is what a point on the lanes really moves", () => {
    const [width, height] = CARDS[0];
    const lanes = createLanes("card");
    const { curves } = laneCurves("card", lanes, { width, height, pointerX: 0, pointerY: 0 });
    const rate = second("card", CARDS[0]);
    const moved = lanes.flatMap(({ streaks }, index) => {
      const { x, y } = curves[index];
      const steps = Array.from({ length: 400 }, (_, step) => step / 400).filter((t) => {
        const [left, top] = [curveAt(x, t), curveAt(y, t)];
        return left >= 0 && left <= width && top >= 0 && top <= height;
      });
      return streaks.map((streak) => {
        const ways = steps.map((t) => {
          const next = t + 0.001 * rate * streak.speed * (1 + streak.length);
          return Math.hypot(curveAt(x, next) - curveAt(x, t), curveAt(y, next) - curveAt(y, t)) / 0.001;
        });
        return ways.reduce((sum, way) => sum + way, 0) / ways.length;
      });
    });
    const mean = moved.reduce((sum, way) => sum + way, 0) / moved.length;
    expect(Math.abs(mean - CARD_PACE)).toBeLessThan(5);
  });

  it("doesn't grow on the card while the page scrolls, as it does on the landing page", () => {
    const run = (shape: LanesShape) => {
      const clock = createClock(shape, createLanes(shape));
      clock.resize({ width: 601, height: 264 });
      const start = clock.at({ time: 6, calmTime: 6 });
      const resting = clock.at({ time: 7, calmTime: 7 }) - start;
      return (clock.at({ time: 12, calmTime: 8 }) - start - resting) / resting;
    };
    expect(run("opening")).toBeCloseTo(5);
    expect(run("card")).toBeCloseTo(1);
  });

  it("changes with the card's size without moving the streaks", () => {
    const clock = createClock("card", createLanes("card"));
    clock.resize({ width: 601, height: 264 });
    const shown = clock.at({ time: 60, calmTime: 60 });
    clock.resize({ width: 601, height: 420 });
    expect(clock.at({ time: 60, calmTime: 60 })).toBe(shown);
    expect(clock.at({ time: 60.016, calmTime: 60.016 }) - shown).toBeLessThan(0.1);
  });

  it("never runs backwards, and stays finite without a size", () => {
    const clock = createClock("card", createLanes("card"));
    clock.resize({ width: 0, height: 0 });
    const shown = clock.at({ time: 50, calmTime: 50 });
    expect(clock.at({ time: 6, calmTime: 6 })).toBe(shown);
    expect(clock.at({ time: 7, calmTime: 7 })).toBeGreaterThan(shown);
    expect(Number.isFinite(shown)).toBe(true);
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
    const palette = { streaks: LANE_TOKENS.landing.streaks.map(() => "1,2,3"), line: "4,5,6", glows: Array(GLOWS[shape]).fill("7,8,9") };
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
    expect(glowAlphas).toEqual(Array(GLOWS[shape] * frames).fill(1));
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
