"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { MOTION_QUERY, motionAllowed } from "@/lib/motion";
import { isPaused, onPauseChange, setPaused } from "./frame-loop";

function onMotionSetting(listener: () => void): () => void {
  const setting = matchMedia(MOTION_QUERY);
  setting.addEventListener("change", listener);
  return () => setting.removeEventListener("change", listener);
}

/**
 * Stops and starts the light lanes everywhere on the page (WCAG 2.2.2: they start by themselves and don't end).
 * Only there when the script runs and motion is allowed. It sits in the free space below its section's last line,
 * at the right edge of `LandingContainer`, so its arrival moves nothing. The section must be positioned.
 */
export function PauseButton() {
  const moves = useSyncExternalStore(onMotionSetting, motionAllowed, () => false);
  const paused = useSyncExternalStore(onPauseChange, isPaused, () => false);
  if (!moves) return null;

  return (
    <Button
      variant="landing-outline"
      size="icon"
      aria-label={paused ? "Play background motion" : "Pause background motion"}
      onClick={() => setPaused(!paused)}
      className="absolute right-[max(clamp(18px,4vw,48px),50%-552px)] bottom-1.5 md:bottom-1 print:hidden"
    >
      {paused ? <PlayIcon aria-hidden /> : <PauseIcon aria-hidden />}
    </Button>
  );
}
