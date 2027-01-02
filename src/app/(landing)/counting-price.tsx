"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PriceValue } from "@/components/stat-value";
import { motionAllowed } from "@/lib/motion";
import { countAt, COUNT_MS } from "./count";

type CountingPriceProps = {
  cents: number;
  /** Whether a new price counts up or down. Not for one the visitor didn't choose. */
  counts: boolean;
};

/** The pass's price, which counts to a new one. Screen readers only ever find the new price. */
export function CountingPrice({ cents, counts }: CountingPriceProps) {
  const [onTheWay, setOnTheWay] = useState<number | null>(null);
  const shown = useRef(cents);

  // A layout effect, so the new price is never drawn before the count starts.
  useLayoutEffect(() => {
    const from = shown.current;
    if (from === cents) return;
    if (!counts || !motionAllowed()) {
      shown.current = cents;
      return;
    }

    let request = 0;
    let start: number | null = null;
    const show = (value: number) => {
      shown.current = value;
      setOnTheWay(value === cents ? null : value);
    };
    const step = (now: number) => {
      start ??= now;
      const share = (now - start) / COUNT_MS;
      show(countAt(from, cents, share));
      if (share < 1) request = requestAnimationFrame(step);
    };
    show(from);
    request = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(request);
      setOnTheWay(null);
    };
  }, [cents, counts]);

  if (onTheWay === null) return <PriceValue cents={cents} size="xl" />;
  return (
    <>
      <span className="sr-only">
        <PriceValue cents={cents} size="xl" />
      </span>
      <span aria-hidden className="contents">
        <PriceValue cents={cents} shownCents={onTheWay} size="xl" />
      </span>
    </>
  );
}
