"use client";

import { cn } from "@/lib/utils";

export type SegmentOption<T extends string | number> = {
  value: T;
  label: string;
  /** A short second line, e.g. "save 10%". It is part of the option's accessible name. */
  note?: string;
  disabled?: boolean;
};

type SegmentedControlProps<T extends string | number> = {
  legend: string;
  /** The radio group's name, unique on the page. */
  name: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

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
  className,
}: SegmentedControlProps<T>) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-2 font-semibold text-landing-foreground">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col rounded-full border border-landing-border bg-landing-surface p-1">
        {options.map((option) => (
          <label key={option.value} className="group/segment relative grid">
            <input
              type="radio"
              data-slot="segment"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              data-slot="segment-label"
              className="grid min-h-13.5 place-items-center content-center rounded-full px-2.5 text-center text-[15px] leading-tight font-semibold text-landing-muted transition-colors duration-300 peer-checked:bg-landing-foreground peer-checked:text-landing peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid peer-disabled:opacity-45"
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
          </label>
        ))}
      </div>
    </fieldset>
  );
}
