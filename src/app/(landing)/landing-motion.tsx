"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { currentMotion, onFrames, type Motion } from "@/components/lanes/frame-loop";
import { motionAllowed } from "@/lib/motion";
import { cn } from "@/lib/utils";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** The styles one frame sets, custom properties mostly. Without the script they are missing. */
type Styles = Record<string, string>;

/** Sets `styles` on an element on every frame, and takes them away when the route is left. */
function useFrameStyles(styles: (element: HTMLElement, motion: Motion) => Styles, margin?: string) {
  const ref = useRef<HTMLDivElement>(null);

  // A layout effect that draws at once: an element that replaces a streamed fallback starts in its place.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const names = new Set<string>();
    const draw = (motion: Motion) => {
      for (const [name, value] of Object.entries(styles(element, motion))) {
        names.add(name);
        element.style.setProperty(name, value);
      }
    };
    const unsubscribe = onFrames(element, draw, { margin });
    draw(currentMotion());
    return () => {
      unsubscribe();
      names.forEach((name) => element.style.removeProperty(name));
    };
  }, [styles, margin]);

  return ref;
}

type BoxProps = { className?: string; children: ReactNode };

function openingStyles(_element: HTMLElement, { scrollY, pointerX, pointerY, strength }: Motion): Styles {
  return {
    "--scrolled": (clamp(scrollY / window.innerHeight, 0, 1) * strength).toFixed(4),
    "--pointer-x": (pointerX * strength).toFixed(4),
    "--pointer-y": (pointerY * strength).toFixed(4),
  };
}

/** The opening's layers move with `--scrolled` (0 to 1) and `--pointer-x` and `-y` (-0.5 to 0.5). */
export function OpeningLayers({ className, children }: BoxProps) {
  const ref = useFrameStyles(openingStyles);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

function driftStyles(element: HTMLElement, { scrollAhead, strength }: Motion): Styles {
  const { top, height } = element.getBoundingClientRect();
  const fromMiddle = (top + scrollAhead + height / 2 - window.innerHeight / 2) / window.innerHeight;
  return { "--drift": (-clamp(fromMiddle, -1, 1) * strength).toFixed(4) };
}

/** A box whose photo moves with `--drift`: negative below the middle of the window, positive above it. */
export function DriftLayers({ className, children }: BoxProps) {
  const ref = useFrameStyles(driftStyles, "200px");
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Empty while the mouse is still in the middle, so a touch screen never draws the card as a 3D layer. */
function tiltStyles(_element: HTMLElement, { pointerX, pointerY, strength }: Motion): Styles {
  const [up, right] = [(-pointerY * 9 * strength).toFixed(2), (pointerX * 12 * strength).toFixed(2)];
  const flat = Number(up) === 0 && Number(right) === 0;
  return { transform: flat ? "" : `perspective(1100px) rotateX(${up}deg) rotateY(${right}deg)` };
}

/** A card that turns a little towards the mouse. Never the sticky element itself: a transform would move it. */
export function Tilt({ className, children }: BoxProps) {
  const ref = useFrameStyles(tiltStyles);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Runs `callback` once the browser has restored its scroll position. Returns the cleanup. */
function afterScrollRestore(callback: () => void): () => void {
  let request = requestAnimationFrame(() => {
    request = requestAnimationFrame(callback);
  });
  return () => cancelAnimationFrame(request);
}

/** How far above the window's bottom edge a block comes in, in px. Less than what is below the last block. */
const ENTRANCE_LINE = 60;

/**
 * A block that rises into place when the page reaches it. The script hides it, and only while all of it is still
 * below the window: nothing that was visible disappears, and without the script nothing is hidden. It shows for
 * good once the page has reached or passed it, and at once when something in it gets focus. Printing shows it too.
 */
export function Entrance({ className, children }: BoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || shown.current) return;
    let observer: IntersectionObserver | null = null;

    function show() {
      shown.current = true;
      observer?.disconnect();
      delete element!.dataset.waiting;
    }

    function showAtOnce() {
      if (shown.current) return;
      element!.style.transition = "none";
      show();
      element!.getBoundingClientRect();
      element!.style.transition = "";
    }

    const cancel = afterScrollRestore(() => {
      const reached = element.getBoundingClientRect().top < window.innerHeight;
      if (reached || !motionAllowed()) {
        shown.current = true;
        return;
      }
      element.dataset.waiting = "";
      // Everything above the line counts, so a jump past the block shows it as well.
      observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && show(), {
        rootMargin: `10000000px 0px -${ENTRANCE_LINE}px`,
      });
      observer.observe(element);
    });
    element.addEventListener("focusin", showAtOnce);

    return () => {
      cancel();
      observer?.disconnect();
      element.removeEventListener("focusin", showAtOnce);
      delete element.dataset.waiting;
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        "transition-[opacity,translate] duration-900 ease-[cubic-bezier(.2,.8,.2,1)] not-print:data-waiting:translate-y-10 not-print:data-waiting:opacity-0 data-waiting:transition-none print:transition-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Tells a `hover-fill` button where the mouse came in or went out. One listener for all of them. */
function placeHoverFill(event: PointerEvent) {
  const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".hover-fill") : null;
  if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
  const { left, top } = button.getBoundingClientRect();
  button.style.setProperty("--x", `${event.clientX - left}px`);
  button.style.setProperty("--y", `${event.clientY - top}px`);
}

/**
 * What belongs to the whole landing page while it is open: the buttons' hover fill, and smooth scrolling to its
 * sections. The attribute tells Next to turn that off for route changes, and `globals.css` turns it off with
 * reduced motion.
 */
export function PageMotion() {
  useEffect(() => {
    document.addEventListener("pointerover", placeHoverFill);
    document.addEventListener("pointerout", placeHoverFill);
    return () => {
      document.removeEventListener("pointerover", placeHoverFill);
      document.removeEventListener("pointerout", placeHoverFill);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const cancel = afterScrollRestore(() => {
      root.dataset.scrollBehavior = "smooth";
      root.style.scrollBehavior = "smooth";
    });
    return () => {
      cancel();
      delete root.dataset.scrollBehavior;
      root.style.scrollBehavior = "";
    };
  }, []);

  return null;
}
