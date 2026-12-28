import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { isEmptyNode } from "./live-regions";

function isLineList(sub: StatTileProps["sub"]): sub is readonly ReactNode[] {
  return Array.isArray(sub);
}

const VALUE_SIZES = {
  default: "text-3xl sm:text-4xl",
  lg: "text-6xl sm:text-7xl",
  xl: "text-[clamp(84px,9vw,118px)] leading-[.85] tabular-nums",
};

const VALUE_TONES = {
  default: "text-foreground",
  link: "text-link",
  inherit: "",
};

type StatValueProps = {
  children: ReactNode;
  /**
   * `link` is the brand-orange text used for the period card's big number; `inherit` takes the
   * colour around it, for the landing page's dark surfaces.
   */
  tone?: keyof typeof VALUE_TONES;
  /** `xl` is the landing page's price. */
  size?: keyof typeof VALUE_SIZES;
  className?: string;
};

/** A figure in the display font (`display-figure`: not a heading, so it keeps its case). */
export function StatValue({ children, tone = "default", size = "default", className }: StatValueProps) {
  return (
    <span className={cn("display-figure", VALUE_SIZES[size], VALUE_TONES[tone], className)}>{children}</span>
  );
}

type StatTileProps = {
  label: string;
  value: ReactNode;
  /** Smaller, muted text after the value, e.g. "of 30". */
  unit?: ReactNode;
  /**
   * Text under the value, e.g. "Cash, 5 Nov 2026". Several lines go in an array: each is its own
   * paragraph, so screen readers don't run them together. Empty lines are left out.
   */
  sub?: ReactNode | readonly ReactNode[];
  /** A decorative icon before the label; shown from `sm` up. */
  icon?: ReactNode;
};

/** A labelled figure in a card. Reads in order: label, value, unit, sub. */
export function StatTile({ label, value, unit, sub, icon }: StatTileProps) {
  const subLines = (isLineList(sub) ? sub : [sub]).filter((line) => !isEmptyNode(line));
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
              <span className="display-figure ml-0.5 text-lg text-muted-foreground sm:text-xl">{unit}</span>
            </>
          ) : null}
        </p>
        {subLines.map((line, index) => (
          <p key={index} className="text-sm text-muted-foreground wrap-anywhere">
            {line}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}
