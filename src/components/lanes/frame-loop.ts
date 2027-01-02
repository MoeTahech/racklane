import { MOTION_QUERY } from "@/lib/motion";

/** What moves the page, eased, so nothing follows the wheel or the pointer in steps. */
export type Motion = {
  /** Seconds the lanes have run. They run faster while the page scrolls. */
  time: number;
  /** The same seconds without that, for lanes that stay calm. */
  calmTime: number;
  /** The eased scroll position, and how far the page is ahead of it, in px. */
  scrollY: number;
  scrollAhead: number;
  /** The mouse's distance from the middle of the window, from -0.5 to 0.5. Touch doesn't move it. */
  pointerX: number;
  pointerY: number;
  /** From 0 to 1 in the first second, so nothing jumps to its place when the script starts. */
  strength: number;
};

/** The one frame that is drawn with reduced motion, paused or not. */
export const STILL: Motion = { time: 6, calmTime: 6, scrollY: 0, scrollAhead: 0, pointerX: 0, pointerY: 0, strength: 0 };

type Subscriber = {
  draw: (motion: Motion) => void;
  /** Moves by itself. The others only need frames until the page and the pointer are at rest. */
  continuous: boolean;
  visible: boolean;
  /** Came on screen and hasn't been drawn since. */
  stale: boolean;
};

type Options = { continuous?: boolean; margin?: string };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const subscribers = new Set<Subscriber>();
let motion: Motion = { ...STILL };
let speed = 0;
let pointer = { x: 0, y: 0 };
let request = 0;
let lastFrame = 0;
let allowed: MediaQueryList | null = null;

/** The frame that everything continuous shows while the visitor has paused it. Kept until a reload. */
let held: Motion | null = null;
const pauseListeners = new Set<() => void>();

/** Where everything is now, for an element that joins between two frames. */
export const currentMotion = (): Motion => motion;

export const isPaused = (): boolean => held !== null;

/** Stops what moves by itself, on the frame it shows, or lets it go on from there. The rest still follows the visitor. */
export function setPaused(paused: boolean) {
  if (paused === isPaused()) return;
  if (held) motion = { ...motion, time: held.time, calmTime: held.calmTime };
  held = paused ? motion : null;
  wake();
  pauseListeners.forEach((listener) => listener());
}

export function onPauseChange(listener: () => void): () => void {
  pauseListeners.add(listener);
  return () => {
    pauseListeners.delete(listener);
  };
}

const visible = () => [...subscribers].filter((subscriber) => subscriber.visible);

function atRest(): boolean {
  return (
    Math.abs(motion.scrollAhead) < 0.4 &&
    Math.abs(pointer.x - motion.pointerX) + Math.abs(pointer.y - motion.pointerY) < 0.002 &&
    motion.strength === 1
  );
}

function frame(now: number) {
  request = 0;
  const seconds = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;

  const distance = window.scrollY - motion.scrollY;
  const scrollY = motion.scrollY + distance * Math.min(1, seconds * 9);
  speed += (Math.min(6, Math.abs(distance) / 90) - speed) * 0.12;
  motion = {
    time: motion.time + seconds * (1 + speed),
    calmTime: motion.calmTime + seconds,
    scrollY,
    scrollAhead: window.scrollY - scrollY,
    pointerX: motion.pointerX + (pointer.x - motion.pointerX) * 0.08,
    pointerY: motion.pointerY + (pointer.y - motion.pointerY) * 0.08,
    strength: Math.min(1, motion.strength + seconds),
  };
  const rest = atRest();
  if (rest) {
    motion = { ...motion, scrollY: window.scrollY, scrollAhead: 0, pointerX: pointer.x, pointerY: pointer.y };
  }

  const drawn = visible();
  for (const subscriber of drawn) {
    if (!held || !subscriber.continuous) subscriber.draw(motion);
    else if (subscriber.stale) subscriber.draw(held);
    subscriber.stale = false;
  }
  if (!rest || (!held && drawn.some((subscriber) => subscriber.continuous))) wake();
}

/** Asks for the next frame, but only while something on screen can move. */
function wake() {
  if (request || document.hidden || !allowed?.matches || visible().length === 0) return;
  request = requestAnimationFrame(frame);
}

function sleep() {
  cancelAnimationFrame(request);
  request = 0;
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  pointer = { x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 };
  wake();
}

function onVisibilityChange() {
  if (document.hidden) sleep();
  else wake();
}

function onMotionChange() {
  if (allowed?.matches) return wake();
  sleep();
  motion = { ...STILL };
  for (const subscriber of subscribers) subscriber.draw(motion);
}

function start() {
  allowed = matchMedia(MOTION_QUERY);
  motion = { ...STILL, scrollY: window.scrollY };
  pointer = { x: 0, y: 0 };
  speed = 0;
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  allowed.addEventListener("change", onMotionChange);
}

function stop() {
  sleep();
  window.removeEventListener("scroll", wake);
  window.removeEventListener("pointermove", onPointerMove);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  allowed?.removeEventListener("change", onMotionChange);
  allowed = null;
}

/**
 * Calls `draw` on every frame while `element` is on screen, from one loop for the whole page. Nothing runs
 * with a hidden tab, with nothing on screen, or with reduced motion, which gets the `STILL` frame once.
 * While paused, a `continuous` one is drawn only when it comes on screen, always with the held frame.
 * Returns the cleanup, which also runs when the route is kept in a hidden `<Activity>`.
 */
export function onFrames(
  element: Element,
  draw: (motion: Motion) => void,
  { continuous = false, margin = "0px" }: Options = {},
): () => void {
  if (subscribers.size === 0) start();
  const subscriber: Subscriber = { draw, continuous, visible: false, stale: false };
  subscribers.add(subscriber);
  if (!allowed?.matches) draw(STILL);

  const observer = new IntersectionObserver(
    (entries) => {
      const alone = visible().length === 0;
      subscriber.visible = entries.at(-1)!.isIntersecting;
      if (!subscriber.visible) {
        if (visible().length === 0) sleep();
        return;
      }
      // Nothing followed the page in the meantime: go on from here, not from where it was last seen.
      if (alone) motion = { ...motion, scrollY: window.scrollY, scrollAhead: 0 };
      subscriber.stale = true;
      wake();
    },
    { rootMargin: margin },
  );
  observer.observe(element);

  return () => {
    observer.disconnect();
    subscribers.delete(subscriber);
    if (subscribers.size === 0) stop();
    else if (visible().length === 0) sleep();
  };
}
