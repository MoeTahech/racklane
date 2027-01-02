"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The `<h1>` of a `CenteredCard`. With `focus`, it is programmatically focusable and takes focus
 * when `focus` turns on, so a success view that replaces a form (and its focused submit button)
 * moves keyboard and screen reader users to its heading instead of dropping focus to the page. `long` picks the
 * smaller of the page's two title sizes, where it sets them.
 */
export function CardTitleHeading({ focus, long, children }: { focus: boolean; long: boolean; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);

  return (
    <h1
      ref={ref}
      tabIndex={focus ? -1 : undefined}
      className={cn(
        "display-heading wrap-anywhere text-card-foreground outline-none",
        long ? "text-(length:--centered-title-long,1.875rem)" : "text-(length:--centered-title,1.875rem)",
      )}
    >
      {children}
    </h1>
  );
}
