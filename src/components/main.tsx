import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The skip link's target. Only `Main` renders it, so every page renders exactly one; routes kept in
 * hidden `<Activity>` boundaries keep theirs, and the skip link focuses the visible one.
 */
export const MAIN_CONTENT_ID = "main-content";

/**
 * The page's `<main>`, and the target of the skip link. `tabIndex={-1}` lets the skip link move
 * focus here, so the next Tab continues inside the content.
 */
export function Main({ className, ...props }: Omit<ComponentProps<"main">, "id" | "tabIndex">) {
  return <main {...props} id={MAIN_CONTENT_ID} tabIndex={-1} className={cn("outline-none", className)} />;
}
