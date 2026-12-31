"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";

/**
 * A link in place of the list of a `ListWithPanel` that brings its rows back. It goes away with that, so the focus moves
 * to the list's place first, for a mouse as well as the keyboard.
 */
export function ListLink({ href, children }: { href: string; children: ReactNode }) {
  const link = useRef<HTMLAnchorElement>(null);
  return (
    <Link
      ref={link}
      href={href}
      scroll={false}
      onNavigate={() => link.current?.closest<HTMLElement>('[data-slot="panel-list"]')?.focus({ preventScroll: true })}
      className={buttonVariants({ variant: "secondary" })}
    >
      {children}
    </Link>
  );
}
