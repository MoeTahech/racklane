/**
 * The light lanes: a bundle of curves with streaks running down them. Behind the landing page's opening and ending, and on the
 * right part of the membership card.
 */
import type { Motion } from "./frame-loop";

/** How fast the card's lanes are: px a second, on average, at every size of the card. The landing page's do 85 to 115 at rest. */
export const CARD_PACE = 95;

export type LanesShape = "opening" | "ending" | "card";

type Four = readonly [number, number, number, number];

/** A cubic curve in fractions of the canvas, and how far the lanes spread at each of its points. */
type Bundle = { x: Four; y: Four; spread: Four };

/** The least, and how much can come on top. */
type Range = readonly [least: number, more: number];

type Settings = {
  wide: Bundle;
  narrow: Bundle;
  /** How many lanes, and streaks on each. */
  lanes: number;
  streaks: number;
  /** A streak's way in a second and its length, in fractions of its lane, and its width in px, which changes down the lane by `growth`. */
  speed: Range;
  /** The average streak's px a second, whatever the canvas measures. `speed` then only says how much the streaks differ. */
  pace?: number;
  length: Range;
  width: Range;
  growth: Range;
  /** A wide, faint stroke around every streak. */
  halo: boolean;
  /** Where on the middle curve, how large and how strong. */
  glows: readonly { at: number; radius: number; alpha: number }[];
  /** A small one in a page of text: the lanes lie side by side, follow no mouse and don't run faster while the page scrolls. */
  calm: boolean;
};

const WIDE_FROM = 768;

const LANDING = {
  streaks: 3,
  speed: [0.035, 0.075],
  length: [0.14, 0.34],
  width: [1.8, 4.8],
  growth: [0.5, 1.7],
  halo: true,
  glows: [
    { at: 0.3, radius: 0.62, alpha: 0.3 },
    { at: 0.6, radius: 0.55, alpha: 0.24 },
    { at: 0.9, radius: 0.5, alpha: 0.14 },
  ],
  calm: false,
} satisfies Partial<Settings>;

const ENDING_BUNDLE: Bundle = { x: [0.5, 0.5, 0.5, 0.5], y: [-0.25, 0.15, 0.5, 1.25], spread: [0.05, 0.14, 0.34, 1] };
const CARD_BUNDLE: Bundle = { x: [0.92, 0.62, 1.02, 0.66], y: [-0.2, 0.2, 0.55, 1.25], spread: [0.1, 0.2, 0.26, 0.42] };

const SETTINGS: Record<LanesShape, Settings> = {
  opening: {
    ...LANDING,
    wide: { x: [0.98, 0.5, 1.06, 0.52], y: [-0.2, 0.12, 0.5, 1.25], spread: [0.2, 0.42, 0.5, 0.6] },
    narrow: { x: [1.2, 0.2, 1.2, 0.3], y: [-0.15, 0.08, 0.36, 1.1], spread: [0.12, 0.26, 0.36, 0.4] },
    lanes: 34,
  },
  ending: { ...LANDING, wide: ENDING_BUNDLE, narrow: ENDING_BUNDLE, lanes: 30 },
  card: {
    wide: CARD_BUNDLE,
    narrow: CARD_BUNDLE,
    lanes: 20,
    streaks: 2,
    speed: [0.03, 0.055],
    pace: CARD_PACE,
    length: [0.16, 0.34],
    width: [1.2, 2.8],
    growth: [1, 0],
    halo: false,
    glows: [
      { at: 0.25, radius: 0.55, alpha: 0.34 },
      { at: 0.75, radius: 0.48, alpha: 0.3 },
    ],
    calm: true,
  },
};

type Streak = { offset: number; speed: number; length: number; color: number; width: number };
/** `side` goes from -1 to 1 across the bundle. */
type Lane = { side: number; streaks: Streak[] };

/** The colours as `r,g,b`: one per streak, the thin lines', and one per glow. */
export type LaneColors = { streaks: string[]; line: string; glows: string[] };

export type LanesPalette = "landing" | "pass-warm" | "pass-cold";

const STREAK_COLORS = 7;

type Tokens = {
  /** `STREAK_COLORS` of them, the main colour twice, so it stays the main one. */
  streaks: readonly string[];
  line: string;
  glows: readonly string[];
};

function passTokens(main: string, lane: string): Tokens {
  const [light, lighter, deep, white] = [1, 2, 3, 4].map((number) => `${lane}-${number}`);
  return { streaks: [main, main, light, lighter, white, deep, light], line: light, glows: [main, deep] };
}

export const LANE_TOKENS: Readonly<Record<LanesPalette, Tokens>> = {
  landing: {
    streaks: [
      "--primary",
      "--primary",
      "--landing-lane-1",
      "--landing-lane-2",
      "--landing-lane-5",
      "--landing-lane-3",
      "--landing-lane-4",
    ],
    line: "--landing-lane-1",
    glows: ["--landing-glow-1", "--landing-glow-2", "--landing-glow-3"],
  },
  "pass-warm": passTokens("--primary", "--pass-warm-lane"),
  "pass-cold": passTokens("--pass-ice", "--pass-cold-lane"),
};

/** The same lanes on every visit: a small generator with a fixed start, not `Math.random()`. */
export function createLanes(shape: LanesShape): Lane[] {
  let seed = 77;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const within = ([least, more]: Range) => least + random() * more;
  const { lanes: count, streaks, speed, length, width } = SETTINGS[shape];
  return Array.from({ length: count }, (_lane, index) => ({
    side: (index / (count - 1)) * 2 - 1,
    streaks: Array.from({ length: streaks }, () => ({
      offset: random(),
      speed: within(speed),
      length: within(length),
      color: Math.floor(random() * STREAK_COLORS),
      width: within(width),
    })),
  }));
}

/** A cubic curve's value at `t`. */
export function curveAt(points: ArrayLike<number>, t: number): number {
  const u = 1 - t;
  return u * u * u * points[0] + 3 * u * u * t * points[1] + 3 * u * t * t * points[2] + t * t * t * points[3];
}

export type Curve = { x: number[]; y: number[] };

type View = { width: number; height: number; pointerX: number; pointerY: number };

/** The middle curve in px, and every lane's own, pushed aside from it. */
export function laneCurves(shape: LanesShape, lanes: readonly Lane[], { width, height, pointerX, pointerY }: View) {
  const { calm, ...bundles } = SETTINGS[shape];
  const bundle = bundles[width >= WIDE_FROM ? "wide" : "narrow"];
  const unit = Math.max(width, height) * 0.62;
  const follow = calm ? [0, 0, 0, 0] : [0, 0.14, 0.1, 0];
  const middle: Curve = {
    x: bundle.x.map((x, index) => (x + pointerX * follow[index]) * width),
    y: bundle.y.map((y, index) => (y + pointerY * follow[index]) * height),
  };
  const normals = bundle.spread.map((spread, index) => {
    if (calm) return { x: spread * 0.6 * width, y: spread * 0.22 * height };
    const [from, to] = [Math.max(0, index - 1), Math.min(3, index + 1)];
    const [dx, dy] = [middle.x[to] - middle.x[from], middle.y[to] - middle.y[from]];
    const length = Math.hypot(dx, dy) || 1;
    return { x: (-dy / length) * spread * unit * 0.55, y: (dx / length) * spread * unit * 0.55 };
  });
  const curves = lanes.map(({ side }) => ({
    x: middle.x.map((x, index) => x + normals[index].x * side),
    y: middle.y.map((y, index) => y + normals[index].y * side),
  }));
  return { middle, curves, unit };
}

const PACE_STEPS = 40;

/** The average streak's px a second where it can be seen, if a second of `drawLanes`' time takes a second. */
export function naturalPace(shape: LanesShape, lanes: readonly Lane[], { width, height }: Pick<View, "width" | "height">): number {
  const { curves } = laneCurves(shape, lanes, { width, height, pointerX: 0, pointerY: 0 });
  const paces = lanes.flatMap(({ streaks }, index) => {
    const { x, y } = curves[index];
    const points = Array.from({ length: PACE_STEPS + 1 }, (_, step) => [curveAt(x, step / PACE_STEPS), curveAt(y, step / PACE_STEPS)]);
    const seen = points.slice(1).flatMap(([toX, toY], step) => {
      const [fromX, fromY] = points[step];
      const inside = fromX >= 0 && fromX <= width && fromY >= 0 && fromY <= height;
      return inside ? [Math.hypot(toX - fromX, toY - fromY) * PACE_STEPS] : [];
    });
    if (seen.length === 0) return [];
    const lane = seen.reduce((sum, way) => sum + way, 0) / seen.length;
    return streaks.map((streak) => lane * streak.speed * (1 + streak.length));
  });
  return paces.length === 0 ? 0 : paces.reduce((sum, pace) => sum + pace, 0) / paces.length;
}

/**
 * The time one canvas draws. The landing page's is the loop's own, which runs faster while the page scrolls. A shape with a
 * `pace` keeps that on every size, and only its speed changes with the size, never where its streaks are.
 */
export function createClock(shape: LanesShape, lanes: readonly Lane[]) {
  const { calm, pace } = SETTINGS[shape];
  let rate = 1;
  let last = 0;
  let time = 0;
  return {
    resize(size: Pick<View, "width" | "height">) {
      const natural = pace === undefined ? 0 : naturalPace(shape, lanes, size);
      rate = pace !== undefined && natural > 0 ? pace / natural : 1;
    },
    at(motion: Pick<Motion, "time" | "calmTime">): number {
      if (!calm) return motion.time;
      time += Math.max(0, motion.calmTime - last) * rate;
      last = motion.calmTime;
      return time;
    },
  };
}

/** The pieces one streak is drawn in. Its head is short and bright, its tail fades out. */
const SEGMENTS = 20;
/** Pieces with less than this can't be seen. */
const FAINTEST = 0.01;

type Context = Pick<
  CanvasRenderingContext2D,
  | "clearRect"
  | "fillRect"
  | "createRadialGradient"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "bezierCurveTo"
  | "stroke"
  | "globalCompositeOperation"
  | "globalAlpha"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
>;

export function drawLanes(
  context: Context,
  shape: LanesShape,
  lanes: readonly Lane[],
  colors: LaneColors,
  view: View & { time: number },
) {
  const { width, height, time } = view;
  const { glows, growth, halo } = SETTINGS[shape];
  const { middle, curves, unit } = laneCurves(shape, lanes, view);
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  // The strokes fade with globalAlpha, not rgba(): parsing a new colour for each of about 3,000 is most of a frame.
  context.globalAlpha = 1;

  const glow = (t: number, radius: number, color: string, alpha: number) => {
    const [x, y] = [curveAt(middle.x, t), curveAt(middle.y, t)];
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(${color},${alpha})`);
    gradient.addColorStop(1, `rgba(${color},0)`);
    context.fillStyle = gradient;
    // Only where the glow reaches: filling the whole canvas three times is most of a frame without a GPU.
    context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  };
  glows.forEach(({ at, radius, alpha }, index) => glow(at, unit * radius, colors.glows[index], alpha));

  lanes.forEach(({ streaks }, index) => {
    const { x, y } = curves[index];
    context.beginPath();
    context.moveTo(x[0], y[0]);
    context.bezierCurveTo(x[1], y[1], x[2], y[2], x[3], y[3]);
    context.strokeStyle = `rgb(${colors.line})`;
    context.globalAlpha = 0.13;
    context.lineWidth = 1;
    context.stroke();

    for (const streak of streaks) {
      const head = ((streak.offset + time * streak.speed) % 1) * (1 + streak.length);
      context.strokeStyle = `rgb(${colors.streaks[streak.color]})`;
      let from: [number, number] | null = null;
      for (let segment = 0; segment <= SEGMENTS; segment++) {
        const part = segment / SEGMENTS;
        const t = head - streak.length + streak.length * part;
        if (t < 0 || t > 1) {
          from = null;
          continue;
        }
        const to: [number, number] = [curveAt(x, t), curveAt(y, t)];
        const tip = Math.min(1, (SEGMENTS - segment + 0.4) / 3);
        const alpha = part * part * tip;
        if (from && alpha > FAINTEST) {
          const size = streak.width * (growth[0] + t * growth[1]) * (0.35 + 0.65 * part) * (0.4 + 0.6 * tip);
          context.beginPath();
          context.moveTo(...from);
          context.lineTo(...to);
          if (halo) {
            context.globalAlpha = 0.12 * alpha;
            context.lineWidth = size * 5;
            context.stroke();
          }
          context.globalAlpha = 0.95 * alpha;
          context.lineWidth = size;
          context.stroke();
        }
        from = to;
      }
    }
  });
}

/** `#ff6b2c` as `255,107,44`. The build shortens a token such as `#ffffff` to `#fff`. */
export function hexToRgb(hex: string): string {
  const digits = hex.trim().slice(1);
  const value = Number.parseInt(digits.length === 3 ? digits.replace(/./g, "$&$&") : digits, 16);
  return [value >> 16, (value >> 8) & 255, value & 255].join(",");
}
