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
  /** `ticks` cuts the bar into 40 ticks, for the membership card. */
  look?: "line" | "ticks";
  /** `over` is grey, for something that is used up; `ice` blue, for a frozen membership. */
  tone?: keyof typeof FILLS;
  className?: string;
};

const FILLS = { running: "bg-primary", over: "bg-muted-foreground", ice: "bg-pass-ice" };

/** As many as `mask-ticks` in `globals.css` cuts. */
const TICKS = 40;

const percent = (fraction: number) => `${Math.round(fraction * 10000) / 100}%`;

/** The share of the bar in whole ticks: never none for a part that exists, and all of them only for the whole bar. */
function wholeTicks(fraction: number): number {
  if (fraction <= 0 || fraction >= 1) return fraction <= 0 ? 0 : 1;
  return Math.min(Math.max(Math.round(fraction * TICKS), 1), TICKS - 1) / TICKS;
}

/**
 * A determinate progress bar. The same information must always be shown as text next to it. The
 * track and the fill keep a transparent border so forced colours (Windows High Contrast) still draw
 * them; `globals.css` gives the fill system colours there.
 */
export function ProgressBar({ label, value, max, valueText, min = 1, look = "line", tone = "running", className }: ProgressBarProps) {
  const share = (part: number) => (max > 0 ? Math.min(Math.max(part / max, 0), 1) : 0);
  const aria = {
    role: "progressbar",
    "data-slot": "progress-track",
    "aria-label": label,
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": value,
    "aria-valuetext": valueText,
  } as const;

  if (look === "ticks") {
    return (
      <div {...aria} className={cn("h-4 w-full border border-transparent", className)}>
        <div className="h-full bg-foreground/24 mask-ticks">
          <div data-slot="progress-fill" className={cn("h-full", FILLS[tone])} style={{ width: percent(wholeTicks(share(value))) }} />
        </div>
      </div>
    );
  }

  return (
    <div {...aria} className={cn("h-2.5 w-full overflow-hidden rounded-full border border-transparent bg-border", className)}>
      <div
        data-slot="progress-fill"
        className={cn("h-full rounded-full border border-transparent", FILLS[tone])}
        style={{ width: percent(share(value)) }}
      />
    </div>
  );
}
