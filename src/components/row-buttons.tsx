import type { ReactNode } from "react";

/**
 * The buttons of a row in a `DataTable` with `look="rows"`: beside the text in a table, below it in equal columns while
 * stacked. They lie above a `PersonCell`'s link, which covers the whole row there.
 */
export function RowButtons({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid w-full auto-cols-fr grid-flow-col gap-2 @2xl/data-table:flex @2xl/data-table:w-auto [&>form>button]:w-full">
      {children}
    </div>
  );
}
