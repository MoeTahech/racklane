"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useLinkVisit } from "@/lib/link-visit";

type LinkedSectionProps = {
  id: string;
  /** Its place among the page's parts that rise in. */
  riseFrom?: number;
  children: ReactNode;
};

/**
 * A `<section>` that links point at (`…#payments`) inside a part of the page that streams in. A navigation with such a link
 * is over before the section is there, so nothing would scroll to it: it does that itself, once per visit, when it appears.
 * Back keeps the place the user left. On a page load the browser scrolls. What is in it rises in, not the section, whose
 * place on the page is what the link scrolls to.
 */
export function LinkedSection({ id, riseFrom = 0, children }: LinkedSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const isLinkVisit = useLinkVisit();

  useEffect(() => {
    if (isLinkVisit() && window.location.hash === `#${id}`) ref.current?.scrollIntoView();
  }, [id, isLinkVisit]);

  return (
    <section ref={ref} id={id} data-rises style={{ "--rise-from": riseFrom } as React.CSSProperties} className="scroll-mt-2">
      {children}
    </section>
  );
}
