export const STEP_COUNT = 4;

/** `md`, as a media query: the pinned story has the two columns of the wide layout from here. */
export const WIDE_QUERY = "(min-width: 48rem)";
export const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

/** The lowest window the pinned story fits in, in px. Narrow windows stack photo and text. */
const MIN_HEIGHT = { wide: 500, narrow: 620 };

type Room = {
  motionAllowed: boolean;
  wide: boolean;
  /** `100svh` in px, never `innerHeight`: that one changes when a phone's address bar hides. */
  smallHeight: number;
};

export function canPin({ motionAllowed, wide, smallHeight }: Room): boolean {
  return motionAllowed && smallHeight >= (wide ? MIN_HEIGHT.wide : MIN_HEIGHT.narrow);
}

/**
 * `canPin` as an inline script inside the section, after the element that is `100svh` high. It runs
 * while the page is parsed, so the taller pinned story is there before the browser restores a scroll
 * position or jumps to a `#section`.
 */
export const PIN_SCRIPT = `{const s=document.currentScript.parentElement,h=s.querySelector('[data-slot="story-probe"]').offsetHeight;if(matchMedia("${MOTION_QUERY}").matches&&h>=(matchMedia("${WIDE_QUERY}").matches?${MIN_HEIGHT.wide}:${MIN_HEIGHT.narrow}))s.setAttribute("data-pinned","")}`;

/**
 * How far the pinned story has been scrolled, from 0 to `STEP_COUNT`. `top` is the section's distance
 * from the top of the window, `travel` the distance it scrolls while its view stays in place.
 */
export function storyProgress(top: number, travel: number): number {
  if (travel <= 0) return 0;
  return Math.min(1, Math.max(0, -top / travel)) * STEP_COUNT;
}

export function stepAt(progress: number): number {
  return Math.min(STEP_COUNT - 1, Math.floor(progress));
}

/** How much of a step has been scrolled, from 0 to 1. */
export function stepFill(progress: number, step: number): number {
  return Math.min(1, Math.max(0, progress - step));
}

/** Where a step's button scrolls to, from the section's top: a little into the step, clear of the one before. */
export function stepOffset(step: number, travel: number): number {
  return (travel * (step + 0.4)) / STEP_COUNT;
}
