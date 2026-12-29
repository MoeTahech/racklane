"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** How much of the pass stays in view, in px: the mark, the name, the length and the price. */
const PEEK = 148;

/**
 * Keeps the top of the pass at the bottom of a phone's screen while the visitor chooses. It is the pass
 * itself, sticky, so it settles into its place when the page reaches it. Below `md` and from 500 px of
 * height only. Focus inside puts it back in its place: browsers don't scroll to a button that hangs
 * below the screen in a sticky box.
 */
export function PeekingPass({ children }: { children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = card.current;
    if (!element) return;

    const size = new ResizeObserver(() => setHeight(element.offsetHeight));
    size.observe(element);

    // A pass that is partly on screen would jump up, so wait until it is out of view or shows its top.
    const enough = Math.min(1, PEEK / Math.max(1, element.offsetHeight));
    const place = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)!;
        if (entry.isIntersecting && entry.intersectionRatio < enough) return;
        setReady(true);
        place.disconnect();
      },
      { threshold: [0, enough] },
    );
    place.observe(element);

    return () => {
      size.disconnect();
      place.disconnect();
    };
  }, []);

  return (
    <div
      ref={card}
      data-slot="peeking-pass"
      // Without `bottom` a sticky box stays in its place.
      style={ready && height > PEEK ? { bottom: PEEK - height } : undefined}
      className="z-10 rounded-3xl max-md:mx-auto max-md:w-full max-md:max-w-95 max-md:shadow-[0_-4px_14px_-2px] max-md:shadow-landing/15 max-md:[@media(min-height:500px)]:not-focus-within:sticky"
    >
      {children}
    </div>
  );
}
