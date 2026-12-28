"use client";

import { useSyncExternalStore } from "react";
import { openingStatus } from "@/lib/opening-hours";
import type { GymClock } from "@/lib/services/memberships/rules";
import { cn } from "@/lib/utils";

const MINUTE_MS = 60_000;
const REFRESH_MS = 30_000;

/** The start of the minute, so the store's value changes only when the text can. */
function startOfMinute(ms: number): number {
  return Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

/**
 * Checks the time every 30 s, when the tab is shown again, and at once on subscribing: a route coming
 * back from a hidden `<Activity>` subscribes again and may show an old time.
 */
export function subscribeToMinute(onChange: () => void): () => void {
  const timer = setInterval(onChange, REFRESH_MS);
  document.addEventListener("visibilitychange", onChange);
  onChange();
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

type OpeningStatusProps = GymClock & {
  /** The server's time in ms. Hydration uses it too, so the first text always matches the server's. */
  serverNow: number;
};

/** "Open now, until 23:00", kept current by the visitor's clock. */
export function OpeningStatus({ timeZone, openingHours, serverNow }: OpeningStatusProps) {
  const now = useSyncExternalStore(
    subscribeToMinute,
    () => startOfMinute(Date.now()),
    () => startOfMinute(serverNow),
  );
  const { state, text } = openingStatus(new Date(now), { timeZone, openingHours });

  return (
    <p className="font-semibold">
      {state === "unknown" ? null : (
        <span
          aria-hidden
          className={cn(
            "relative mr-2.25 inline-block size-2.25 rounded-full",
            state === "open" ? "bg-landing-open" : "bg-header-muted",
          )}
        >
          {/* Two pulses, then still: WCAG 2.2.2 limits motion that starts by itself to 5 seconds. */}
          {state === "open" ? (
            <span className="absolute inset-0 animate-ping rounded-full bg-landing-open [animation-duration:2.2s] [animation-iteration-count:2]" />
          ) : null}
        </span>
      )}
      {text}
    </p>
  );
}
