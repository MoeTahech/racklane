"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

type LinkedSectionProps = { id: string; children: ReactNode };

const noChanges = () => () => {};

/**
 * A `<section>` that links point at (`…#payments`) inside a part of the page that streams in. A navigation with such a link
 * is over before the section is there, so nothing would scroll to it: it does that itself, once per visit, when it appears.
 * A visit is the route's `bfcacheId`: Back returns to a known one and keeps the place the user left. On a page load the
 * browser scrolls.
 */
export function LinkedSection({ id, children }: LinkedSectionProps) {
  const { bfcacheId } = useRouter();
  const ref = useRef<HTMLElement>(null);
  const hydrating = useSyncExternalStore(noChanges, () => false, () => true);
  const [loadedWith] = useState(hydrating ? bfcacheId : null);
  const visits = useRef(new Set([loadedWith]));

  useEffect(() => {
    if (visits.current.has(bfcacheId)) return;
    visits.current.add(bfcacheId);
    if (window.location.hash === `#${id}`) ref.current?.scrollIntoView();
  }, [id, bfcacheId]);

  return (
    <section ref={ref} id={id} className="scroll-mt-2">
      {children}
    </section>
  );
}
