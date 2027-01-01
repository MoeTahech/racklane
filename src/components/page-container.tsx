import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Main } from "./main";

type PageContainerProps = {
  width?: "default" | "narrow";
  /** Less room around the page and the shared components' smaller sizes (`data-compact`), as in the admin area. */
  compact?: boolean;
  children: ReactNode;
};

/** A standard page's `Main`: centered column with page padding. */
export function PageContainer({ width = "default", compact = false, children }: PageContainerProps) {
  return (
    <Main
      data-compact={compact || undefined}
      className={cn(
        "mx-auto w-full flex-1 px-4",
        compact ? "pt-3.5 pb-14" : "pt-6.75 pb-8 sm:pt-8.75 sm:pb-10",
        width === "narrow" ? "max-w-2xl" : "max-w-5xl",
      )}
    >
      {children}
    </Main>
  );
}
