"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { onFrames, type Motion } from "./frame-loop";
import { createClock, createLanes, drawLanes, hexToRgb, LANE_TOKENS, type LaneColors, type LanesPalette, type LanesShape } from "./lanes";

/** Sharper than this costs frames and doesn't show on moving light. */
const MAX_PIXEL_RATIO = 1.5;

function readColors(element: Element, palette: LanesPalette): LaneColors {
  const style = getComputedStyle(element);
  const color = (token: string) => hexToRgb(style.getPropertyValue(token));
  const { streaks, line, glows } = LANE_TOKENS[palette];
  return { streaks: streaks.map(color), line: color(line), glows: glows.map(color) };
}

type LightLanesProps = { shape: LanesShape; palette?: LanesPalette; className?: string };

/**
 * The moving light lanes. Decoration only: empty until the script runs, then it fades in and carries `data-drawn`. The loop
 * stops while they are off screen, the tab is hidden or the route is left; reduced motion gets one still frame.
 */
export function LightLanes({ shape, palette = "landing", className }: LightLanesProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const lanes = createLanes(shape);
    const colors = readColors(element, palette);
    const clock = createClock(shape, lanes);
    clock.resize({ width: element.clientWidth, height: element.clientHeight });
    let last: Motion | null = null;

    function draw(motion: Motion) {
      last = motion;
      const [width, height] = [element!.clientWidth, element!.clientHeight];
      if (width === 0 || height === 0) return;
      const { pointerX, pointerY } = motion;
      drawLanes(context!, shape, lanes, colors, { width, height, time: clock.at(motion), pointerX, pointerY });
      element!.style.opacity = "1";
      element!.dataset.drawn = "";
    }

    // Setting the size clears the canvas, so the last frame is drawn again at once.
    const size = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      clock.resize({ width: element.clientWidth, height: element.clientHeight });
      if (last) draw(last);
    });
    size.observe(element);
    const unsubscribe = onFrames(element, draw, { continuous: true });

    return () => {
      unsubscribe();
      size.disconnect();
      element.width = 0;
      element.height = 0;
      element.style.opacity = "";
      delete element.dataset.drawn;
    };
  }, [shape, palette]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-slot="light-lanes"
      className={cn("pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-300", className)}
    />
  );
}
