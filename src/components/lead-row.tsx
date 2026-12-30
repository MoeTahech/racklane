import type { ReactNode } from "react";

type LeadRowProps = {
  /** What the buttons are about. Without it the row is only the buttons. */
  lead?: ReactNode;
  /** The buttons. */
  children?: ReactNode;
};

/** A title and its text with the buttons that belong to them: beside the text from `md`, below it on phones. */
export function LeadRow({ lead, children }: LeadRowProps) {
  const buttons = children ? <div className="flex flex-wrap gap-2 md:shrink-0">{children}</div> : null;
  if (!lead) return buttons;
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
      <div className="min-w-0">{lead}</div>
      {buttons}
    </div>
  );
}
