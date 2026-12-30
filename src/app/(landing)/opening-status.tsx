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

/**
 * The pill "Open now until 23:00", kept current by the visitor's clock. Its own dark fill keeps the text
 * readable over the photo, and its height comes from the space around it. Nothing without opening hours.
 */
export function OpeningStatus({ timeZone, openingHours, serverNow }: OpeningStatusProps) {
  const now = useSyncExternalStore(
    subscribeToMinute,
    () => startOfMinute(Date.now()),
    () => startOfMinute(serverNow),
  );
  const status = openingStatus(new Date(now), { timeZone, openingHours });
  if (!status) return null;
  const isOpen = status.state === "open";

  return (
    <p
      className={cn(
        "inline-flex items-center gap-2.5 rounded-full border-[1.5px] bg-landing/80 py-1 pr-4 pl-3.25 text-[clamp(13px,3.9vw,15px)] leading-tight max-[22.5rem]:gap-1.5 max-[22.5rem]:pr-2.5 max-[22.5rem]:pl-2.25 md:pr-4.5 md:pl-3.75 md:text-base",
        isOpen
          ? "border-landing-open/60 shadow-[0_0_34px_var(--landing-open)] shadow-landing-open/16"
          : "border-landing-foreground/34",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative size-2.75 shrink-0 rounded-full max-[22.5rem]:size-2.25",
          isOpen ? "bg-landing-open" : "bg-landing-closed",
        )}
      >
        {/* Two pulses, then still: WCAG 2.2.2 limits motion that starts by itself to 5 seconds. */}
        {isOpen ? (
          <span className="absolute inset-0 animate-ping rounded-full bg-landing-open [animation-duration:2.2s] [animation-iteration-count:2]" />
        ) : null}
      </span>
      <strong className={cn("font-bold", isOpen && "text-landing-open")}>{status.label}</strong>
      {status.detail ? <> {status.detail}</> : null}
    </p>
  );
}
