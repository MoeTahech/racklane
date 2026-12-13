import type { ReactNode } from "react";

type StatusPanelProps = {
  /** A `StatusBadge` or similar; always carries text. */
  badge?: ReactNode;
  title: ReactNode;
  /** The explanation under the title. */
  children?: ReactNode;
  /** A row action such as a cancel button: beside the text from `sm`, below it on phones. */
  action?: ReactNode;
};

/**
 * A muted inset panel for something waiting inside a card, such as an open freeze. The transparent
 * border keeps its edge in forced colours, where the fill is dropped.
 */
export function StatusPanel({ badge, title, children, action }: StatusPanelProps) {
  return (
    <div
      data-slot="status-panel"
      className="flex flex-col gap-3 rounded-lg border border-transparent bg-muted p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        {badge}
        <p className="font-semibold wrap-anywhere">{title}</p>
        {children ? <p className="text-sm text-muted-foreground">{children}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}
