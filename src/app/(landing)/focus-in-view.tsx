"use client";

import type { FocusEvent, ReactNode } from "react";

/**
 * Brings a control that gets keyboard focus fully into view, clear of its scroll margins (the header's
 * bar, the peeking pass). Firefox leaves one that is only partly covered or off screen where it is. Not
 * on a tap: the page would move under it.
 */
export function FocusInView({ children }: { children: ReactNode }) {
  function show({ target }: FocusEvent<HTMLElement>) {
    if (target.matches(":focus-visible")) target.scrollIntoView({ block: "nearest" });
  }

  return <div onFocus={show}>{children}</div>;
}
