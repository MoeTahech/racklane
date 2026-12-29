"use client";

import { useLayoutEffect, useRef } from "react";
import { motionAllowed } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type SegmentOption<T extends string | number> = {
  value: T;
  label: string;
  /** A short second line, e.g. "save 10%". It is part of the option's accessible name. */
  note?: string;
  disabled?: boolean;
};

/** Shared with the placeholder, so both have the same size. */
const LEGEND = "mb-2 font-semibold text-landing-foreground";
const TRACK = "isolate grid auto-cols-fr grid-flow-col rounded-full border border-landing-border bg-landing-surface p-1";
const SEGMENT =
  "grid min-h-13.5 place-items-center content-center rounded-full px-1.5 text-center text-[15px] leading-tight font-semibold text-landing-muted";

type SegmentedControlProps<T extends string | number> = {
  legend: string;
  /** The radio group's name, unique on the page. */
  name: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Whether a new value slides in. Not for one the visitor didn't choose, e.g. while the page starts. */
  slides?: boolean;
  className?: string;
};

/**
 * Slides the highlight from the old option to the new one. Each option has its own, and CSS alone shows the
 * checked one's, so the control also works before the script runs. A second choice on the way starts from
 * where the highlight is.
 */
function useSlidingFill(index: number, slides: boolean) {
  const track = useRef<HTMLDivElement>(null);
  const last = useRef(index);

  useLayoutEffect(() => {
    const from = last.current;
    last.current = index;
    if (from === index || !slides || !motionAllowed()) return;
    const fills = track.current?.querySelectorAll<HTMLElement>("[data-slot=segment-fill]");
    const [before, now] = [fills?.[from], fills?.[index]];
    if (!before || !now) return;
    const start = before.getBoundingClientRect().left;
    for (const fill of fills!) fill.getAnimations().forEach((animation) => animation.cancel());
    const distance = start - now.getBoundingClientRect().left;
    now.animate([{ transform: `translateX(${distance}px)` }, { transform: "none" }], {
      duration: 500,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
  }, [index, slides]);

  return track;
}

/**
 * One choice out of a few, on the landing page's dark surface. Native radios in a fieldset, so arrow
 * keys, the legend and disabled options work as the browser does them; each radio covers its whole
 * segment. `globals.css` gives the checked and disabled segments system colours in forced colours.
 */
export function SegmentedControl<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  slides = false,
  className,
}: SegmentedControlProps<T>) {
  const index = options.findIndex((option) => option.value === value);
  const track = useSlidingFill(index, slides);
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={LEGEND}>{legend}</legend>
      <div ref={track} className={TRACK}>
        {options.map((option) => (
          <label key={option.value} className="group/segment relative grid">
            <input
              type="radio"
              data-slot="segment"
              name={name}
              value={option.value}
              // Stops browsers from restoring an old choice after a reload or Back.
              autoComplete="off"
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              data-slot="segment-label"
              className={cn(
                SEGMENT,
                "transition-colors duration-300 peer-checked:text-landing peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid peer-disabled:opacity-45",
              )}
            >
              {option.label}
              {option.note ? (
                <>
                  {" "}
                  <span className="text-[13px] font-medium text-landing-accent group-has-checked/segment:text-inherit">
                    {option.note}
                  </span>
                </>
              ) : null}
            </span>
            {/* Under the labels of all segments, which it crosses on its way. */}
            <span
              aria-hidden
              data-slot="segment-fill"
              className="invisible absolute inset-0 -z-10 rounded-full bg-landing-foreground peer-checked:visible"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The control before its options work: the same size, with the labels as plain text. Without labels it
 * is an empty track.
 */
export function SegmentedControlFallback({ legend, labels = [""] }: { legend: string; labels?: readonly string[] }) {
  return (
    <div className="min-w-0">
      <p className={LEGEND}>{legend}</p>
      <div className={TRACK}>
        {labels.map((label) => (
          <span key={label} className={SEGMENT}>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
