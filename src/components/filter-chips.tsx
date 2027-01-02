import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type FilterChip = {
  /** The filter's name in the address, unique in the list. */
  id: string;
  label: string;
  /** How many rows the filter shows. Left out where that isn't what the chip is for, e.g. a range of days. */
  count?: number;
  href: string;
  current: boolean;
};

const ROW = "flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:flex-wrap md:px-1";

/**
 * A list's filters as links, so they work without JavaScript and with Back; the chosen one is `aria-current`. One row
 * that scrolls sideways where it doesn't fit, up to the edges of a phone. The padding keeps the focus outlines inside
 * the row, and a browser that can starts with the chosen chip in view. On paper only the chosen one stays, as dark text.
 */
export function FilterChips({
  label,
  chips,
  after,
}: {
  label: string;
  chips: readonly FilterChip[];
  /** A `FilterSelect` at the end of the row, where it scrolls along with the chips. */
  after?: ReactNode;
}) {
  const items = chips.map(({ id, label: name, count, href, current }) => (
    <li key={id} className={cn("shrink-0", !current && "print:hidden")}>
      <Link
        href={href}
        data-slot="filter-chip"
        aria-current={current ? "true" : undefined}
        className="group/chip flex h-8.5 items-center gap-1.75 rounded-full border border-border px-3.25 text-sm font-medium whitespace-nowrap text-foreground transition-colors not-print:hover:bg-accent aria-[current=true]:font-semibold aria-[current=true]:[scroll-initial-target:nearest] not-print:aria-[current=true]:border-foreground not-print:aria-[current=true]:bg-foreground not-print:aria-[current=true]:text-background pointer-coarse:h-11 pointer-coarse:px-4 print:h-auto print:border-0 print:px-0"
      >
        {name}
        {count === undefined ? null : (
          <>
            {" "}
            <span className="text-muted-foreground not-print:group-aria-[current=true]/chip:text-background/70">{count}</span>
          </>
        )}
      </Link>
    </li>
  ));

  if (after) {
    return (
      <div className={cn("-mx-4 items-center md:-mx-1", ROW)}>
        <nav aria-label={label} className="shrink-0 md:shrink">
          <ul className="flex gap-2 md:flex-wrap">{items}</ul>
        </nav>
        {after}
      </div>
    );
  }
  return (
    <nav aria-label={label} className="-mx-4 md:-mx-1">
      <ul className={ROW}>{items}</ul>
    </nav>
  );
}
