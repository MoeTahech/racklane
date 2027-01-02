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
        compact ? "pt-4 pb-14 md:pt-5" : "py-8 sm:py-10",
        width === "narrow" ? "max-w-2xl" : "max-w-5xl",
      )}
    >
      {children}
    </Main>
  );
}
