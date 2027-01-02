"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { openPage } from "@/lib/page-opening";
import { cn } from "@/lib/utils";

/**
 * The skip link's target. Only `Main` renders it, so every page renders exactly one; routes kept in
 * hidden `<Activity>` boundaries keep theirs, and the skip link focuses the visible one.
 */
export const MAIN_CONTENT_ID = "main-content";

/**
 * The page's `<main>`, and the target of the skip link. `tabIndex={-1}` lets the skip link move
 * focus here, so the next Tab continues inside the content. Its parts rise in when it opens (`openPage`).
 */
export function Main({ className, ...props }: Omit<ComponentProps<"main">, "id" | "tabIndex" | "ref">) {
  const page = useRef<HTMLElement>(null);
  // Before the first paint, also when a route kept in a hidden `<Activity>` is shown again.
  useLayoutEffect(() => openPage(page.current!), []);
  return <main {...props} ref={page} id={MAIN_CONTENT_ID} tabIndex={-1} className={cn("outline-none", className)} />;
}
