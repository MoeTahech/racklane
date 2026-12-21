import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Main } from "./main";

/** A standard page's `Main`: centered column with page padding. */
export function PageContainer({ width = "default", children }: { width?: "default" | "narrow"; children: ReactNode }) {
  return (
    <Main className={cn("mx-auto w-full flex-1 px-4 py-8 sm:py-10", width === "narrow" ? "max-w-2xl" : "max-w-5xl")}>
      {children}
    </Main>
  );
}
