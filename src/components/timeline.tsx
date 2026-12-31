import type { ReactNode } from "react";

export type TimelineEntry = { id: string; title: ReactNode; detail: ReactNode };

/** What happened, one entry under the other with a dot and a line, newest first. `label` names the list. */
export function Timeline({ label, entries }: { label: string; entries: readonly TimelineEntry[] }) {
  return (
    <ul aria-label={label} className="flex flex-col text-[0.9375rem]">
      {entries.map(({ id, title, detail }) => (
        <li
          key={id}
          className="relative pb-5 pl-6 before:absolute before:top-2 before:left-1 before:size-2 before:rounded-full before:bg-muted-foreground last:pb-0 not-last:after:absolute not-last:after:top-5 not-last:after:-bottom-1.5 not-last:after:left-[0.4375rem] not-last:after:w-px not-last:after:bg-border"
        >
          <p className="font-medium wrap-anywhere">{title}</p>
          <p className="text-sm wrap-anywhere text-muted-foreground">{detail}</p>
        </li>
      ))}
    </ul>
  );
}
