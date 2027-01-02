import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CardLanes } from "./lanes/card-lanes";
import { PauseButton } from "./lanes/pause-button";
import { LogoMark } from "./layout/logo-mark";

const TONES = {
  warm: "ring-foreground/14 bg-[radial-gradient(130%_110%_at_100%_0,var(--pass-warm-1),var(--pass-warm-2)_36%,var(--pass-warm-3)_70%,var(--pass-end))]",
  cold: "ring-pass-ice/34 bg-[radial-gradient(130%_110%_at_100%_0,var(--pass-cold-1),var(--pass-cold-2)_36%,var(--pass-cold-3)_70%,var(--pass-end))]",
};

type PassCardProps = {
  /** `cold`, blue, while the membership is frozen. */
  tone?: keyof typeof TONES;
  /** Whose card it is. */
  name: string;
  /** The status label. */
  badge: ReactNode;
  children: ReactNode;
};

/**
 * The membership card: the mark and the member's name, the status, and what the card says about the period. Light lanes move
 * on the right (`CardLanes`), with a button that stops them. The name keeps to the left, where there are none. The card turns
 * a little towards the mouse (`PointerEffects`). Forced colours and paper have no lanes and no fill.
 */
export function PassCard({ tone = "warm", name, badge, children }: PassCardProps) {
  return (
    <div
      data-slot="pass-card"
      data-tone={tone}
      data-tilts
      className={cn(
        "plain-page:lit-edge relative isolate grid min-h-62.5 content-between gap-3.5 overflow-hidden rounded-3xl border border-transparent bg-origin-border px-4.5 py-4 text-foreground ring-1 transition-transform duration-250 ease-out md:min-h-65.5 md:px-5.5 md:py-4.5 forced-colors:bg-none",
        TONES[tone],
      )}
    >
      <CardLanes tone={tone} />
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-h-7 max-w-[62%] items-center gap-2.5">
          <LogoMark className="h-6" />
          <span className="display-heading min-w-0 text-[1.4375rem] wrap-anywhere">{name}</span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {badge}
          {/* The pause button's place, kept before the script runs so that its arrival moves nothing. None where no lanes move. */}
          <span className="hidden size-7.5 motion-safe:block forced-colors:hidden print:hidden">
            <PauseButton look="card" />
          </span>
        </div>
      </div>
      {children}
    </div>
  );
}
