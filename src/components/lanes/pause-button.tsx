"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { isPaused, onPauseChange, setPaused } from "./frame-loop";
import { useMotionAllowed } from "./use-motion-allowed";

const LOOKS = {
  /**
   * In the free space below its section's last line, at the right edge of `LandingContainer`, so its arrival moves nothing.
   * The section must be positioned.
   */
  landing: {
    variant: "landing-outline",
    size: "icon",
    className: "absolute right-[max(clamp(18px,4vw,48px),50%-552px)] bottom-1.5 md:bottom-1 print:hidden",
  },
  /** Small, in the place `PassCard` keeps for it. A finger can also hit 7 px around it, which makes 44. */
  card: {
    variant: "pass",
    size: "icon-xs",
    className: "relative [&_svg]:fill-current pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-['']",
  },
} as const;

/**
 * Stops and starts the light lanes everywhere on the page (WCAG 2.2.2: they start by themselves and don't end).
 * Only there when the script runs and motion is allowed.
 */
export function PauseButton({ look }: { look: keyof typeof LOOKS }) {
  const moves = useMotionAllowed();
  const paused = useSyncExternalStore(onPauseChange, isPaused, () => false);
  if (!moves) return null;

  return (
    <Button
      {...LOOKS[look]}
      aria-label={paused ? "Play background motion" : "Pause background motion"}
      onClick={() => setPaused(!paused)}
    >
      {paused ? <PlayIcon aria-hidden /> : <PauseIcon aria-hidden />}
    </Button>
  );
}
