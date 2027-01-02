"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The `<details>` of a `Fold`. Whether it is open belongs to the reader once it is there: a refresh after which it would
 * start closed (the last waiting request was decided) doesn't shut it in front of them, while one that brings something to
 * show (`startsOpen` turns true) opens it.
 */
export function FoldDetails({ startsOpen, className, children }: { startsOpen: boolean; className: string; children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  const [initiallyOpen] = useState(startsOpen);
  const startedOpen = useRef(startsOpen);

  useEffect(() => {
    if (startsOpen && !startedOpen.current && details.current) details.current.open = true;
    startedOpen.current = startsOpen;
  }, [startsOpen]);

  return (
    <details ref={details} data-slot="fold" open={initiallyOpen || undefined} className={className}>
      {children}
    </details>
  );
}
