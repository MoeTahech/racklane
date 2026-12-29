import type { ReactNode } from "react";

/** Colour, width in px and strength of the lines, repeated across them. */
const STROKES = [
  { className: "stroke-landing-lane-4", strokeWidth: 1.2, opacity: 0.34 },
  { className: "stroke-landing-lane-1", strokeWidth: 2.2, opacity: 0.22 },
  { className: "stroke-landing-lane-2", strokeWidth: 1, opacity: 0.4 },
  { className: "stroke-landing-lane-4", strokeWidth: 3, opacity: 0.16 },
];

/** Nine lines side by side, from the top right to the bottom, in percent of the box. */
const LINES = Array.from({ length: 9 }, (_, i) => ({
  ...STROKES[i % STROKES.length],
  d: `M${77 + 2.25 * i} 0C${54 + 4 * i} 19 ${98 + 2.5 * i} 30 ${65 + 3.25 * i} 52S${80 + 3 * i} 80 ${54 + 4 * i} 100`,
}));

/**
 * The still glow and lines behind "Pick your spot" and "Build your plan". They fade in at the top, so the
 * opening has no edge under it. The wrapper must never clip with `overflow-hidden`: as a scroll container it
 * would stop the pass from sticking to a phone's screen. The SVG clips its own lines.
 */
export function LandingGlow({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate">
      <div
        aria-hidden
        data-slot="landing-glow"
        className="pointer-events-none absolute inset-0 -z-10 mask-t-from-[calc(100%-220px)] *:absolute *:inset-0"
      >
        <div className="bg-radial-[60%_34%_at_96%_0] from-landing-glow-1/26 to-landing-glow-1/0" />
        <div className="bg-radial-[46%_30%_at_0_46%] from-landing-glow-2/13 to-landing-glow-2/0" />
        <div className="bg-radial-[48%_34%_at_84%_66%] from-landing-glow-1/20 to-landing-glow-1/0" />
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="size-full fill-none opacity-55 mask-[linear-gradient(black_12%,rgb(0_0_0/.35)_30%,rgb(0_0_0/.9)_62%,transparent)] md:opacity-100 print:hidden forced-colors:hidden"
        >
          {LINES.map((line) => (
            <path key={line.d} {...line} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          ))}
        </svg>
      </div>
      {children}
    </div>
  );
}
