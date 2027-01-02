import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A count in words beside a section's title: "5 people" in grey, or "2 waiting" in the brand orange when somebody has to
 * act (`waiting`). The words say the same, so the colour is never the only sign. The transparent border draws the chip's
 * edge in forced colours, where the fill is dropped.
 */
export function CountChip({
  waiting = false,
  onPanel = false,
  children,
}: {
  waiting?: boolean;
  /** Lies on `panel`, where the grey of the other chips would hardly show. */
  onPanel?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      data-slot="count-chip"
      className={cn(
        "ms-1 inline-flex h-5.75 items-center rounded-[7px] border border-transparent px-2.25 align-[0.1em] font-sans text-[0.8125rem] leading-none font-semibold tracking-normal whitespace-nowrap normal-case print:px-0",
        waiting ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground",
        onPanel && !waiting && "bg-border print:bg-transparent",
      )}
    >
      {children}
    </span>
  );
}
