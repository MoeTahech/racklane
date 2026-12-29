export const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

/** For motion a script starts. CSS animations and transitions are turned off in `globals.css`. */
export function motionAllowed(): boolean {
  return matchMedia(MOTION_QUERY).matches;
}
