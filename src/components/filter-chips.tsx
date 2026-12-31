import Link from "next/link";

export type FilterChip = {
  /** The filter's name in the address, unique in the list. */
  id: string;
  label: string;
  /** How many rows the filter shows. Left out where that isn't what the chip is for, e.g. a range of days. */
  count?: number;
  href: string;
  current: boolean;
};

/**
 * A list's filters as links, so they work without JavaScript and with Back; the chosen one is `aria-current`. One row
 * that scrolls sideways where it doesn't fit, up to the edges of a phone. The padding keeps the focus outlines inside
 * the row, and a browser that can starts with the chosen chip in view.
 */
export function FilterChips({ label, chips }: { label: string; chips: readonly FilterChip[] }) {
  return (
    <nav aria-label={label} className="-mx-4 md:-mx-1">
      <ul className="flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:flex-wrap md:px-1">
        {chips.map(({ id, label: name, count, href, current }) => (
          <li key={id} className="shrink-0">
            <Link
              href={href}
              data-slot="filter-chip"
              aria-current={current ? "true" : undefined}
              className="group/chip flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[0.9375rem] font-medium whitespace-nowrap text-foreground transition-colors hover:bg-accent aria-[current=true]:border-foreground aria-[current=true]:bg-foreground aria-[current=true]:font-semibold aria-[current=true]:text-background aria-[current=true]:[scroll-initial-target:nearest] pointer-coarse:h-11"
            >
              {name}
              {count === undefined ? null : (
                <>
                  {" "}
                  <span className="text-muted-foreground group-aria-[current=true]/chip:text-background/70">{count}</span>
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
