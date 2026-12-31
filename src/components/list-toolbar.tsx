import type { ReactNode } from "react";

/** The row under a list's title: its search, with the filter chips beside it where both fit, else below. */
export function ListToolbar({ search, children }: { search: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 *:min-w-0">
      <div className="flex-[1_1_15rem]">{search}</div>
      {children}
    </div>
  );
}
