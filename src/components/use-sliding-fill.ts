import { useLayoutEffect, useRef } from "react";
import { motionAllowed } from "@/lib/motion";

/**
 * Slides the highlight of a row of options from the old one to the new one. Each option has its own fill, marked
 * `data-sliding-fill`, and CSS alone shows the chosen one's, so the row also works before the script runs. A second choice
 * on the way starts from where the highlight is. `index` is -1 while none is chosen; then nothing slides.
 */
export function useSlidingFill<T extends HTMLElement>(index: number, slides = true) {
  const track = useRef<T>(null);
  const last = useRef(index);

  useLayoutEffect(() => {
    const from = last.current;
    last.current = index;
    if (from === index || !slides || !motionAllowed()) return;
    const fills = track.current?.querySelectorAll<HTMLElement>("[data-sliding-fill]");
    const [before, now] = [fills?.[from], fills?.[index]];
    if (!before || !now) return;
    const { left: start, width } = before.getBoundingClientRect();
    for (const fill of fills!) fill.getAnimations().forEach((animation) => animation.cancel());
    const end = now.getBoundingClientRect();
    if (end.width === 0) return;
    now.animate(
      [
        { transform: `translateX(${start - end.left}px)`, width: `${width}px` },
        { transform: "none", width: `${end.width}px` },
      ],
      { duration: 500, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }, [index, slides]);

  return track;
}
