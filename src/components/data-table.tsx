/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role --
   the explicit table roles are deliberate: card mode changes `display`, which drops native table
   semantics in some browsers. */
import type { Key, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /**
   * Takes the remaining width and wraps its text, so it is never cut off. It only gets what the
   * other columns (one line each in table mode) leave over: keep those few and narrow, and fold
   * secondary details into this column as extra lines.
   */
  grow?: boolean;
  /** `end` right-aligns the cell in table mode only. */
  align?: "start" | "end";
  /** Keeps the header for screen readers only (e.g. an actions column). */
  hideHeader?: boolean;
  /** Shows the header above the value in card mode. Defaults to `!hideHeader`; never shown in the `rows` look. */
  stackedLabel?: boolean;
  /**
   * Where the cell goes in the stacked `rows` look: `end`, beside the growing column (a status label), or `hidden`,
   * when the growing column says it there in its own words. Otherwise it gets its own line.
   */
  stacked?: "end" | "hidden";
  /** Shown only in a table at least 56rem wide. In a narrower one, and while stacked, the growing column says it. */
  wideOnly?: boolean;
};

export type DataTableLook = "cards" | "rows";

const PANEL = "overflow-hidden rounded-2xl bg-card text-card-foreground ring-1 ring-border";
const PANEL_FROM_2XL =
  "@2xl/data-table:overflow-hidden @2xl/data-table:rounded-2xl @2xl/data-table:bg-card @2xl/data-table:text-card-foreground @2xl/data-table:ring-1 @2xl/data-table:ring-border";

const ROW =
  "@2xl/data-table:table-row @2xl/data-table:border-b @2xl/data-table:p-0 @2xl/data-table:transition-colors @2xl/data-table:last:border-b-0 @2xl/data-table:hover:bg-accent/50";
const ROW_LOOK: Record<DataTableLook, string> = {
  cards:
    "flex flex-col gap-3 rounded-2xl bg-card p-4 text-card-foreground ring-1 ring-border @2xl/data-table:rounded-none @2xl/data-table:bg-transparent @2xl/data-table:ring-0",
  // Positioned only here, where a row is a grid: not every browser positions a real table row.
  rows: "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-4 py-3.5 last:border-b-0 @2xl/data-table:static",
};

/**
 * Record list that is a table when its container is at least 42rem wide and stacked below that: `cards`, one per
 * record with a label above each value, or `rows`, one panel with a compact row per record, for the lists whose
 * growing column says it all on a phone. Explicit roles keep table semantics while stacked, where the display changes.
 */
export function DataTable<T>({
  label,
  rows,
  rowKey,
  columns,
  look = "cards",
  headless = false,
}: {
  /** Keeps the column names for screen readers only, for a list of people and their buttons. */
  headless?: boolean;
  label: string;
  rows: readonly T[];
  rowKey: (row: T) => Key;
  columns: readonly DataTableColumn<T>[];
  look?: DataTableLook;
}) {
  return (
    <div className="@container/data-table">
      <div className={look === "rows" ? PANEL : PANEL_FROM_2XL}>
        <table role="table" aria-label={label} className="block w-full text-sm @2xl/data-table:table @2xl/data-table:text-[0.9375rem]">
          <thead
            role="rowgroup"
            className={cn("sr-only", !headless && "@2xl/data-table:not-sr-only @2xl/data-table:table-header-group")}
          >
            <tr role="row" className="border-b">
              {columns.map((column) => (
                <th
                  key={column.id}
                  role="columnheader"
                  scope="col"
                  className={cn(
                    "h-12 px-5 text-left align-middle text-sm font-semibold whitespace-nowrap text-muted-foreground",
                    column.align === "end" && "text-right",
                    column.wideOnly && "hidden @4xl/data-table:table-cell",
                  )}
                >
                  {column.hideHeader ? <span className="sr-only">{column.header}</span> : column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            role="rowgroup"
            className={cn("@2xl/data-table:table-row-group", look === "rows" ? "block" : "flex flex-col gap-3")}
          >
            {rows.map((row) => (
              <tr key={rowKey(row)} role="row" className={cn(ROW_LOOK[look], ROW)}>
                {columns.map((column) => (
                  <DataTableCell key={column.id} column={column} row={row} look={look} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DataTableCell<T>({ column, row, look }: { column: DataTableColumn<T>; row: T; look: DataTableLook }) {
  const showLabel = look === "cards" && (column.stackedLabel ?? !column.hideHeader);
  const content = column.cell(row);
  const empty = content === null || content === undefined || content === false;
  return (
    <td
      role="cell"
      className={cn(
        column.wideOnly ? "hidden @4xl/data-table:table-cell" : "block @2xl/data-table:table-cell",
        "min-w-0 @2xl/data-table:px-5 @2xl/data-table:py-3.5 @2xl/data-table:align-middle",
        look === "rows" && !column.grow && column.stacked !== "end" && "col-span-full",
        (empty || (look === "rows" && column.stacked === "hidden")) && "hidden",
        column.grow ? "wrap-anywhere @2xl/data-table:w-full" : "@2xl/data-table:whitespace-nowrap",
      )}
    >
      {showLabel ? (
        <span aria-hidden="true" className="mb-1 block text-xs font-medium text-muted-foreground @2xl/data-table:hidden">
          {column.header}
        </span>
      ) : null}
      {column.align === "end" ? <div className="flex @2xl/data-table:justify-end">{content}</div> : content}
    </td>
  );
}
