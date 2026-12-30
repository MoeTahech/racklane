import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type HeaderProps = { title: string; description?: ReactNode; actions?: ReactNode };

type PageHeaderProps = HeaderProps & {
  /** A small label above the title, rendered inside the `<h1>` so the heading reads "eyebrow, title". */
  eyebrow?: string;
  /** `below` stacks the actions under the title on phones; `beside` keeps them in the title's row, level with its first line. */
  actionsOnPhone?: "below" | "beside";
};

/** The page's `<h1>`, with optional eyebrow, description and actions. */
export function PageHeader({ title, eyebrow, description, actions, actionsOnPhone = "below" }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "mb-6 flex gap-3 sm:flex-row sm:items-end sm:justify-between",
        actionsOnPhone === "beside" ? "flex-row items-start justify-between" : "flex-col",
      )}
    >
      <div className="min-w-0">
        <h1 className="display-heading text-4xl wrap-anywhere text-foreground sm:text-[2.75rem]">
          {eyebrow ? (
            <>
              <span className="mb-2 block font-sans text-sm leading-normal font-semibold tracking-widest text-link">{eyebrow}</span>
              <span className="sr-only">, </span>
            </>
          ) : null}
          {title}
        </h1>
        {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** A section `<h2>` within a page. */
export function SectionHeader({ title, description, actions }: HeaderProps) {
  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="display-heading text-2xl wrap-anywhere text-foreground">{title}</h2>
        {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
