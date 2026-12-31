"use client";

import type { MouseEvent } from "react";
import { MAIN_CONTENT_ID } from "@/components/main";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Candidate = Pick<HTMLElement, "offsetParent"> & { checkVisibility?: () => boolean };

/** The first element that is rendered (not inside a `display: none` ancestor). */
export function firstVisible<T extends Candidate>(elements: Iterable<T>): T | null {
  for (const element of elements) {
    const visible = typeof element.checkVisibility === "function" ? element.checkVisibility() : element.offsetParent !== null;
    if (visible) return element;
  }
  return null;
}

/**
 * Routes the user left stay mounted in hidden `<Activity>` boundaries with their own `Main`, so
 * the document can hold several `#main-content`; focus the visible one. Without script the
 * `href` still jumps to the target.
 */
function focusVisibleMain(event: MouseEvent<HTMLAnchorElement>) {
  const target = firstVisible(document.querySelectorAll<HTMLElement>(`main[id="${MAIN_CONTENT_ID}"]`));
  if (!target) return;
  event.preventDefault();
  target.focus();
}

/** First Tab stop on every page: hidden above the viewport until focused, then jumps to `Main`. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      data-slot="skip-link"
      onClick={focusVisibleMain}
      className={cn(buttonVariants(), "fixed top-2 left-4 z-50 -translate-y-16 focus:translate-y-0 print:hidden")}
    >
      Skip to content
    </a>
  );
}
