import { cn } from "@/lib/utils";

/** Width in px and strength of the lines, repeated across them. */
const STROKES = [
  { strokeWidth: 1.2, opacity: 0.34 },
  { strokeWidth: 2.2, opacity: 0.22 },
  { strokeWidth: 1, opacity: 0.4 },
  { strokeWidth: 3, opacity: 0.16 },
];

/** Each look's colours, one per stroke, and the way of its line `i`, from the top right to the bottom, in percent of the box. */
const LOOKS = {
  landing: {
    colors: ["stroke-landing-lane-4", "stroke-landing-lane-1", "stroke-landing-lane-2", "stroke-landing-lane-4"],
    path: (i: number) =>
      `M${77 + 2.25 * i} 0C${54 + 4 * i} 19 ${98 + 2.5 * i} 30 ${65 + 3.25 * i} 52S${80 + 3 * i} 80 ${54 + 4 * i} 100`,
  },
  page: {
    colors: ["stroke-glow-line-1", "stroke-glow-line-2", "stroke-glow-line-3", "stroke-glow-line-1"],
    path: (i: number) => `M${77 + 2.25 * i} -4C${58 + 4 * i} 30 ${96 + 2.5 * i} 52 ${70 + 3.25 * i} 104`,
  },
};

const LINE_COUNT = 9;

/** The thin still lines of a glow, side by side: behind the landing page's sections and, as `page`, at the top of the other pages. */
export function GlowLines({ look, className }: { look: keyof typeof LOOKS; className?: string }) {
  const { colors, path } = LOOKS[look];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={cn("size-full fill-none", className)}>
      {Array.from({ length: LINE_COUNT }, (_, i) => (
        <path
          key={i}
          className={colors[i % colors.length]}
          {...STROKES[i % STROKES.length]}
          d={path(i)}
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
