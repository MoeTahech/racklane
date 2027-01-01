import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LogoMark } from "./layout/logo-mark";
import lanes from "./photos/lanes.webp";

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
 * The membership card: the mark and the member's name, the status, and what the card says about the period. Still lanes on
 * the right, decoration only. The name keeps to the left, where there are none. Forced colours and paper have no
 * lanes and no fill.
 */
export function PassCard({ tone = "warm", name, badge, children }: PassCardProps) {
  return (
    <div
      data-slot="pass-card"
      data-tone={tone}
      className={cn(
        "relative isolate grid min-h-62.5 content-between gap-3.5 overflow-hidden rounded-3xl border border-transparent bg-origin-border px-4.5 py-4 text-foreground ring-1 md:min-h-65.5 md:px-5.5 md:py-4.5 forced-colors:bg-none",
        TONES[tone],
      )}
    >
      <Image
        src={lanes}
        alt=""
        fill
        sizes="62rem"
        className={cn(
          // Dimmed below `md`, where the days left reach the lanes.
          "-z-10 mask-pass-lanes object-cover object-right opacity-55 mix-blend-screen md:opacity-100 forced-colors:hidden print:hidden",
          tone === "cold" && "brightness-115 hue-rotate-185 saturate-90",
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-h-7 max-w-[62%] items-center gap-2.5">
          <LogoMark className="h-6" />
          <span className="display-heading min-w-0 text-[1.4375rem] wrap-anywhere">{name}</span>
        </p>
        {badge}
      </div>
      {children}
    </div>
  );
}
