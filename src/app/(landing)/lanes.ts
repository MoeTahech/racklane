/** The light lanes behind the opening and the ending: a bundle of curves with streaks running down them. */

export type LanesShape = "opening" | "ending";

type Four = readonly [number, number, number, number];

/** A cubic curve in fractions of the canvas, and how far the lanes spread at each of its points. */
type Bundle = { x: Four; y: Four; spread: Four };

const WIDE_FROM = 768;

const BUNDLES: Record<LanesShape, { wide: Bundle; narrow: Bundle }> = {
  opening: {
    wide: { x: [0.98, 0.5, 1.06, 0.52], y: [-0.2, 0.12, 0.5, 1.25], spread: [0.2, 0.42, 0.5, 0.6] },
    narrow: { x: [1.2, 0.2, 1.2, 0.3], y: [-0.15, 0.08, 0.36, 1.1], spread: [0.12, 0.26, 0.36, 0.4] },
  },
  ending: {
    wide: { x: [0.5, 0.5, 0.5, 0.5], y: [-0.25, 0.15, 0.5, 1.25], spread: [0.05, 0.14, 0.34, 1] },
    narrow: { x: [0.5, 0.5, 0.5, 0.5], y: [-0.25, 0.15, 0.5, 1.25], spread: [0.05, 0.14, 0.34, 1] },
  },
};

const LANE_COUNT: Record<LanesShape, number> = { opening: 34, ending: 30 };

type Streak = { offset: number; speed: number; length: number; color: number; width: number };
/** `side` goes from -1 to 1 across the bundle. */
type Lane = { side: number; streaks: Streak[] };

/** The colours as `r,g,b`: one per streak, the thin lines', and the three glows'. */
export type LaneColors = { streaks: string[]; line: string; glows: [string, string, string] };

/** The tokens, `primary` twice, so it stays the main colour. */
export const STREAK_TOKENS = [
  "--primary",
  "--primary",
  "--landing-lane-1",
  "--landing-lane-2",
  "--landing-lane-5",
  "--landing-lane-3",
  "--landing-lane-4",
] as const;
export const LINE_TOKEN = "--landing-lane-1";
export const GLOW_TOKENS = ["--landing-glow-1", "--landing-glow-2", "--landing-glow-3"] as const;

/** The same lanes on every visit: a small generator with a fixed start, not `Math.random()`. */
export function createLanes(shape: LanesShape): Lane[] {
  let seed = 77;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const count = LANE_COUNT[shape];
  return Array.from({ length: count }, (_lane, index) => ({
    side: (index / (count - 1)) * 2 - 1,
    streaks: Array.from({ length: 3 }, () => ({
      offset: random(),
      speed: 0.035 + random() * 0.075,
      length: 0.14 + random() * 0.34,
      color: Math.floor(random() * STREAK_TOKENS.length),
      width: 1.8 + random() * 4.8,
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
  const bundle = BUNDLES[shape][width >= WIDE_FROM ? "wide" : "narrow"];
  const unit = Math.max(width, height) * 0.62;
  const follow = [0, 0.14, 0.1, 0];
  const middle: Curve = {
    x: bundle.x.map((x, index) => (x + pointerX * follow[index]) * width),
    y: bundle.y.map((y, index) => (y + pointerY * follow[index]) * height),
  };
  const normals = bundle.spread.map((spread, index) => {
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
  glow(0.3, unit * 0.62, colors.glows[0], 0.3);
  glow(0.6, unit * 0.55, colors.glows[1], 0.24);
  glow(0.9, unit * 0.5, colors.glows[2], 0.14);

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
          const size = streak.width * (0.5 + t * 1.7) * (0.35 + 0.65 * part) * (0.4 + 0.6 * tip);
          context.beginPath();
          context.moveTo(...from);
          context.lineTo(...to);
          context.globalAlpha = 0.12 * alpha;
          context.lineWidth = size * 5;
          context.stroke();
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
