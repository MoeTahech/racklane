"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Direction = "previous" | "next";

const ARROWS = {
  previous: { label: "Previous page", icon: ChevronLeftIcon },
  next: { label: "Next page", icon: ChevronRightIcon },
} as const;

/** One arrow. Without an address it leads nowhere: grey, and a disabled link for screen readers. */
function Arrow({ direction, href, onClick }: { direction: Direction; href: string | null; onClick: (event: MouseEvent<HTMLElement>) => void }) {
  const { label, icon: Icon } = ARROWS[direction];
  const className = cn(buttonVariants({ variant: "outline", size: "icon" }), "size-9 pointer-coarse:size-11");
  if (href === null) {
    return (
      <span role="link" aria-disabled="true" aria-label={label} className={className}>
        <Icon />
      </span>
    );
  }
  return (
    // The arrows are at the top already, and scrolling would move the focus to the page.
    <Link href={href} scroll={false} aria-label={label} data-arrow={direction} onClick={onClick} className={className}>
      <Icon />
    </Link>
  );
}

export type PageSwitchProps = {
  page: number;
  /** The rows on this page, e.g. "1 to 25"; null past the end of the list. */
  range: string | null;
  total: number;
  previousHref: string | null;
  nextHref: string | null;
};

/**
 * What `ListPages` shows at the end of a title's row. An arrow keeps the focus while it still leads somewhere; on the
 * first and last page, where it stops being a link, the other one gets it. Shows nothing without an address to go to, but
 * stays mounted, so a list that shrank to one page after a click can still hand the focus to the page.
 */
export function PageSwitch({ page, range, total, previousHref, nextHref }: PageSwitchProps) {
  const nav = useRef<HTMLElement>(null);
  const clicked = useRef<{ arrow: string | undefined; main: HTMLElement | null } | null>(null);
  // The new range is read out only after an arrow, since the focus stays where it is. Another total is another search or
  // filter, which `SearchForm` reads out itself.
  const [movedIn, setMovedIn] = useState<number | null>(null);

  useLayoutEffect(() => {
    const from = clicked.current;
    clicked.current = null;
    if (!from || (document.activeElement && document.activeElement !== document.body)) return;
    const link = nav.current?.querySelector<HTMLElement>(`[data-arrow="${from.arrow}"]`) ?? nav.current?.querySelector<HTMLElement>("[data-arrow]");
    (link ?? from.main)?.focus({ preventScroll: true });
  }, [page]);

  function follow(event: MouseEvent<HTMLElement>) {
    clicked.current = { arrow: event.currentTarget.dataset.arrow, main: event.currentTarget.closest("main") };
    setMovedIn(total);
  }

  if (previousHref === null && nextHref === null) return null;
  const words = (
    <>
      <span className="font-medium text-foreground">{range ?? 0}</span> of {total}
    </>
  );
  return (
    <nav ref={nav} aria-label="Pagination, top of the list" className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
      <p className="me-1.5 whitespace-nowrap">{words}</p>
      <Arrow direction="previous" href={previousHref} onClick={follow} />
      <Arrow direction="next" href={nextHref} onClick={follow} />
      <div role="status" className="sr-only">
        {movedIn === total ? words : null}
      </div>
    </nav>
  );
}
