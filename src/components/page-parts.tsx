import type { ReactNode } from "react";

/** The parts of an admin list page, one below the other: search and filters, the list, the page links. */
export function PageParts({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3.5">{children}</div>;
}

/** An admin page's sections, one below the other. */
export function PageSections({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4.5">{children}</div>;
}

/** Sections with a narrow column beside them in a wide window, below them in a narrower one. */
export function PageColumns({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid items-start gap-x-5 gap-y-4.5 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <PageSections>{children}</PageSections>
      <PageSections>{aside}</PageSections>
    </div>
  );
}
