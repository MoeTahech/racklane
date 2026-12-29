"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type SectionLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate" | "prefetch"> & {
  /** The section's id. The section needs `tabIndex={-1}`. */
  section: string;
};

/**
 * A link to a section of the same page. Next's `Link`, not a plain anchor: Next doesn't know the history
 * entry a plain one adds, so Back from another page to it would change only the address. `Link` leaves
 * focus behind, so it moves to the section here, as a plain anchor does. Without JavaScript it is one.
 */
export function SectionLink({ section, ...props }: SectionLinkProps) {
  function moveToSection() {
    const target = document.getElementById(section);
    target?.focus({ preventScroll: true });
    // Next scrolls only when the hash changes.
    if (window.location.hash === `#${section}`) target?.scrollIntoView();
  }

  return <Link {...props} href={`#${section}`} prefetch={false} onNavigate={moveToSection} />;
}
