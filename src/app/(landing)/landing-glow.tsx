import type { ReactNode } from "react";
import { GlowLines } from "@/components/glow-lines";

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
        <GlowLines
          look="landing"
          className="opacity-55 mask-[linear-gradient(black_12%,rgb(0_0_0/.35)_30%,rgb(0_0_0/.9)_62%,transparent)] md:opacity-100 print:hidden forced-colors:hidden"
        />
      </div>
      {children}
    </div>
  );
}
