import { cn } from "@/lib/utils";

type ProgressBarProps = {
  /** Names the bar for assistive technology, e.g. "Membership period". */
  label: string;
  /** Position within `min..max`; the fill covers `value / max`, because positions are inclusive counts (day 31 of 92). */
  value: number;
  max: number;
  /** What the position means in words, e.g. "Day 31 of 92, 61 days left, ends 4 Feb 2027". */
  valueText: string;
  min?: number;
  className?: string;
};

/**
 * A determinate progress bar. The same information must always be shown as text next to it. The
 * track and the fill keep a transparent border so forced colours (Windows High Contrast) still draw
 * them; `globals.css` gives the fill system colours there.
 */
export function ProgressBar({ label, value, max, valueText, min = 1, className }: ProgressBarProps) {
  const fraction = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <div
      role="progressbar"
      data-slot="progress-track"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={cn("h-2.5 w-full overflow-hidden rounded-full border border-transparent bg-border", className)}
    >
      <div
        data-slot="progress-fill"
        className="h-full rounded-full border border-transparent bg-primary"
        style={{ width: `${Math.round(fraction * 10000) / 100}%` }}
      />
    </div>
  );
}
