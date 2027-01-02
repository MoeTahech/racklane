"use client";

import { useEffect } from "react";
import { motionAllowed } from "@/lib/motion";

/** The most a card turns towards the mouse, in degrees. */
export const MAX_TILT = { x: 2, y: 2.5 };

/** The turn of a card with the mouse at `x` and `y`, from 0 to 1 across it and down it. */
export function tiltTransform(x: number, y: number): string {
  const turn = (share: number, max: number) => ((Math.min(1, Math.max(0, share)) - 0.5) * 2 * max).toFixed(2);
  return `perspective(1100px) rotateX(${turn(1 - y, MAX_TILT.x)}deg) rotateY(${turn(x, MAX_TILT.y)}deg)`;
}

const closest = (target: EventTarget | null, selector: string) =>
  target instanceof Element ? target.closest<HTMLElement>(selector) : null;

/** Tells a `hover-fill` button where the mouse came in or went out. */
function placeHoverFill(event: PointerEvent) {
  const button = closest(event.target, '[class*="hover-fill"]');
  if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
  const { left, top } = button.getBoundingClientRect();
  button.style.setProperty("--x", `${event.clientX - left}px`);
  button.style.setProperty("--y", `${event.clientY - top}px`);
}

/** Follows the mouse, at most once per frame: the light on a panel's edge (`lit-edge`) and the turn of a card (`data-tilts`). */
function followMouse(): () => void {
  let last: PointerEvent | null = null;
  let request = 0;
  let turned: HTMLElement | null = null;

  function turnBack() {
    if (turned) turned.style.transform = "";
    turned = null;
  }

  function draw() {
    request = 0;
    if (!last) return turnBack();
    const { target, clientX, clientY } = last;
    const panel = closest(target, '[class*="lit-edge"]');
    const card = closest(target, "[data-tilts]");
    // Both are measured before either is changed.
    const light = panel?.getBoundingClientRect();
    const box = card?.getBoundingClientRect();
    if (panel && light) {
      panel.style.setProperty("--light-x", `${clientX - light.left}px`);
      panel.style.setProperty("--light-y", `${clientY - light.top}px`);
    }
    if (turned !== card) turnBack();
    if (card && box) {
      card.style.transform = tiltTransform((clientX - box.left) / box.width, (clientY - box.top) / box.height);
      turned = card;
    }
  }

  function next(event: PointerEvent | null) {
    last = event;
    request ||= requestAnimationFrame(draw);
  }

  const hovers = matchMedia("(hover: hover)");
  const move = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && hovers.matches && motionAllowed()) next(event);
    else if (turned) next(null);
  };
  const leave = () => next(null);

  document.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  return () => {
    cancelAnimationFrame(request);
    turnBack();
    document.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", leave);
  };
}

/** What the mouse does on every page, with one set of listeners. Rendered once, by the root layout. */
export function PointerEffects() {
  useEffect(() => {
    document.addEventListener("pointerover", placeHoverFill);
    document.addEventListener("pointerout", placeHoverFill);
    const stopFollowing = followMouse();
    return () => {
      document.removeEventListener("pointerover", placeHoverFill);
      document.removeEventListener("pointerout", placeHoverFill);
      stopFollowing();
    };
  }, []);

  return null;
}
