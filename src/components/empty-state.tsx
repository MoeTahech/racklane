import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

/**
 * A card saying there is nothing to show. `headingLevel` makes the title a heading at that level,
 * for an empty state that stands in for a section (the membership page's "No membership yet");
 * without it the title is plain text, e.g. inside a section that has its own heading.
 */
export function EmptyState({
  title,
  description,
  action,
  icon,
  headingLevel,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}) {
  return (
    <Empty className="border bg-card">
      <EmptyHeader>
        {icon ? <EmptyMedia variant="icon">{icon}</EmptyMedia> : null}
        <EmptyTitle {...(headingLevel ? { role: "heading", "aria-level": headingLevel } : {})}>{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
