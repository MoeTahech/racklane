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
  /** `ticks` cuts the bar into 40 slanted ticks, for the membership card. */
  look?: "line" | "ticks";
  /** `over` fills a `line` bar in grey, for something that is used up. */
  tone?: "running" | "over";
  /** With `ticks`: how many positions at the end were added by a freeze, drawn in ice blue where the fill doesn't reach. */
  added?: number;
  className?: string;
};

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
export function ProgressBar({ label, value, max, valueText, min = 1, look = "line", tone = "running", added = 0, className }: ProgressBarProps) {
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
      <div {...aria} className={cn("h-6.5 w-full border border-transparent px-1.25", className)}>
        <div className="relative h-full skew-x-20 bg-foreground/24 mask-ticks">
          {added > 0 ? (
            <div data-slot="progress-added" className="absolute inset-y-0 right-0 bg-pass-ice" style={{ width: percent(wholeTicks(share(added))) }} />
          ) : null}
          <div data-slot="progress-fill" className="absolute inset-y-0 left-0 bg-primary" style={{ width: percent(wholeTicks(share(value))) }} />
        </div>
      </div>
    );
  }

  return (
    <div {...aria} className={cn("h-2.5 w-full overflow-hidden rounded-full border border-transparent bg-border", className)}>
      <div
        data-slot="progress-fill"
        className={cn("h-full rounded-full border border-transparent", tone === "over" ? "bg-muted-foreground" : "bg-primary")}
        style={{ width: percent(share(value)) }}
      />
    </div>
  );
}
