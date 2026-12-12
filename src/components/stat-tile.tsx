import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatValueProps = {
  children: ReactNode;
  /** `link` is the brand-orange text used for the period card's big number. */
  tone?: "default" | "link";
  size?: "default" | "lg";
  className?: string;
};

/** A figure in the display font. Source text keeps its case; the uppercase is CSS only. */
export function StatValue({ children, tone = "default", size = "default", className }: StatValueProps) {
  return (
    <span
      className={cn(
        "display-heading",
        size === "lg" ? "text-6xl sm:text-7xl" : "text-3xl sm:text-4xl",
        tone === "link" ? "text-link" : "text-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

type StatTileProps = {
  label: string;
  value: ReactNode;
  /** Smaller, muted text after the value, e.g. "of 30". */
  unit?: ReactNode;
  /** A line under the value, e.g. "Cash, 5 Nov 2026". */
  sub?: ReactNode;
  /** A decorative icon before the label; shown from `sm` up. */
  icon?: ReactNode;
};

/** A labelled figure in a card. Reads in order: label, value, unit, sub. */
export function StatTile({ label, value, unit, sub, icon }: StatTileProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1.5">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {icon ? (
            <span aria-hidden="true" className="hidden sm:inline-flex [&_svg]:size-4">
              {icon}
            </span>
          ) : null}
          {label}
        </p>
        <p>
          <StatValue>{value}</StatValue>
          {unit ? (
            <>
              {" "}
              <span className="display-heading ml-0.5 text-lg normal-case text-muted-foreground sm:text-xl">{unit}</span>
            </>
          ) : null}
        </p>
        {sub ? <p className="text-sm text-muted-foreground wrap-anywhere">{sub}</p> : null}
      </CardContent>
    </Card>
  );
}
