import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The parts of an admin list page, one below the other: search and filters, the list, the page links. */
export function PageParts({ children }: { children: ReactNode }) {
  return (
    <div data-rises className="flex flex-col gap-3.5">
      {children}
    </div>
  );
}

/** An admin page's sections, one below the other. */
export function PageSections({ children }: { children: ReactNode }) {
  return (
    <div data-rises className="flex min-w-0 flex-col gap-4.5">
      {children}
    </div>
  );
}

/**
 * A section in its own `<Suspense>` whose fallback looks like it: this is the part that rises in, so it does so once, whenever
 * the rows arrive. A section that turns out to have nothing takes no room.
 */
export function StreamedSection({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <div className="empty:hidden">
      <Suspense fallback={fallback}>{children}</Suspense>
    </div>
  );
}

/** Sections with a narrow column beside them in a wide window, below them in a narrower one. */
export function PageColumns({
  children,
  aside,
  wideAside = false,
}: {
  children: ReactNode;
  aside: ReactNode;
  /**
   * The column holds lists of its own, so it grows with the page, to a bit more than a third of it. The sections beside it
   * get 42rem at least, from which a `DataTable` is a table.
   */
  wideAside?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid items-start gap-x-5 gap-y-4.5",
        wideAside ? "xl:grid-cols-[minmax(42rem,1.75fr)_minmax(0,1fr)]" : "xl:grid-cols-[minmax(0,1fr)_18rem]",
      )}
    >
      <PageSections>{children}</PageSections>
      <PageSections>{aside}</PageSections>
    </div>
  );
}

/**
 * A list with a panel about all of it on its right, which stays in view while the list scrolls (`sticky`, for one that a
 * window of 500 px holds). Above the list where that would get too narrow, and on paper. The panel comes first in the
 * page, since it filters the list. The list's place, named `label`, stays whatever it shows, so `ListLink` can focus it.
 */
export function ListWithPanel({ label, panel, sticky = false, children }: { label: string; panel: ReactNode; sticky?: boolean; children: ReactNode }) {
  return (
    <div className="@container/list-with-panel">
      <div className="grid items-start gap-x-3 gap-y-3.5 not-print:@min-[46rem]/list-with-panel:grid-cols-[minmax(0,1fr)_13.125rem] not-print:@min-[60rem]/list-with-panel:grid-cols-[minmax(0,1fr)_15.25rem] not-print:@min-[60rem]/list-with-panel:gap-x-4">
        <div
          className={cn(
            "min-w-0 not-print:@min-[46rem]/list-with-panel:col-start-2 not-print:@min-[46rem]/list-with-panel:row-start-1",
            sticky && "not-print:@min-[46rem]/list-with-panel:sticky not-print:@min-[46rem]/list-with-panel:top-3 short:static!",
          )}
        >
          {panel}
        </div>
        <div
          role="group"
          aria-label={label}
          data-slot="panel-list"
          tabIndex={-1}
          className="flex min-w-0 flex-col gap-3.5 outline-none not-print:@min-[46rem]/list-with-panel:col-start-1 not-print:@min-[46rem]/list-with-panel:row-start-1"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
