"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useLinkVisit } from "@/lib/link-visit";
import { motionAllowed } from "@/lib/motion";

const COUNT_MS = 900;
const EASING = "cubic-bezier(.2,.8,.2,1)";

/** The days after `share` (0 to 1) of the way from 0 to all of them, fast at first. */
export function daysAt(days: number, share: number): number {
  if (share >= 1) return days;
  return Math.round(days * (1 - (1 - Math.max(0, share)) ** 3));
}

/** Once per page load, whichever membership it was. */
let counted = false;

/**
 * The days left on the card. They count up from 0, and the card's bar fills with them, the first time the page is opened by a
 * link. Not on a page load, where the number is drawn before the script runs, and never again after that. Screen readers only
 * find the final number, whose room is kept, so nothing beside it moves.
 */
export function DaysCount({ days }: { days: number }) {
  const number = useRef<HTMLSpanElement>(null);
  const [onTheWay, setOnTheWay] = useState<number | null>(null);
  const isLinkVisit = useLinkVisit();

  // A layout effect, so the final number is never drawn before the count starts.
  useLayoutEffect(() => {
    if (!isLinkVisit() || counted || !motionAllowed()) return;
    counted = true;

    const bar = number.current?.closest("[data-slot=pass-card]")?.querySelector("[data-slot=progress-fill]");
    const filling = bar?.animate([{ width: "0%" }, {}], { duration: 1000, delay: 150, fill: "backwards", easing: EASING });
    let request = 0;
    let start: number | null = null;
    const show = (share: number) => setOnTheWay(share < 1 ? daysAt(days, share) : null);
    const step = (now: number) => {
      start ??= now;
      const share = (now - start) / COUNT_MS;
      show(share);
      if (share < 1) request = requestAnimationFrame(step);
    };
    show(0);
    request = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(request);
      filling?.cancel();
      setOnTheWay(null);
    };
  }, [days, isLinkVisit]);

  return (
    <span ref={number}>
      {onTheWay === null ? (
        days
      ) : (
        <>
          <span className="sr-only">{days}</span>
          <span aria-hidden className="grid *:col-start-1 *:row-start-1">
            <span className="invisible">{days}</span>
            <span>{onTheWay}</span>
          </span>
        </>
      )}
    </span>
  );
}
