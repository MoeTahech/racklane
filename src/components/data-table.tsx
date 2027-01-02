/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role --
   the explicit table roles are deliberate: card mode changes `display`, which drops native table
   semantics in some browsers. */
import { useId, type Key, type ReactNode } from "react";
import { CountChip } from "@/components/count-chip";
import { MoreRows } from "@/components/more-rows";
import { RowLinks } from "@/components/row-links";
import { cn } from "@/lib/utils";

type StackedPlace = "end" | "hidden";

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
   * Where the cell goes in the stacked `rows` look: `end`, beside the growing column (a status label, a short button; one
   * after the other), or `hidden`, when the growing column says it there in its own words. Otherwise it gets its own line.
   * A function decides it row by row.
   */
  stacked?: StackedPlace | ((row: T) => StackedPlace);
  /**
   * Shown only in a table at least 56rem wide, or 46rem for a column that fits sooner. In a narrower one, and while stacked,
   * the growing column says it.
   */
  wideOnly?: boolean | "46rem";
};

function wideOnlyClass(wideOnly: DataTableColumn<unknown>["wideOnly"]): string | false {
  if (!wideOnly) return false;
  return wideOnly === "46rem" ? "hidden @min-[46rem]/data-table:table-cell" : "hidden @4xl/data-table:table-cell";
}

export type DataTableLook = "cards" | "rows";

// In a `Fold` it is a lighter panel, like what the other folds hold, or with `flush` a part of the fold: a card with an edge
// there would draw the fold's twice.
const PANEL =
  "plain-page:lit-edge overflow-hidden rounded-2xl bg-card text-card-foreground ring-1 ring-border in-data-[fold-content=padded]:bg-panel in-data-[slot=fold]:ring-0 in-data-[fold-content=flush]:rounded-t-none";
const PANEL_FROM_2XL =
  "@2xl/data-table:overflow-hidden @2xl/data-table:rounded-2xl @2xl/data-table:bg-card @2xl/data-table:text-card-foreground @2xl/data-table:ring-1 @2xl/data-table:ring-border";

// On paper a row stays whole: it goes to the next page rather than being cut in two.
const ROW =
  "group/row break-inside-avoid @2xl/data-table:table-row @2xl/data-table:border-b @2xl/data-table:p-0 @2xl/data-table:transition-colors @2xl/data-table:last:border-b-0 @2xl/data-table:hover:bg-accent/50";
const ROW_LOOK: Record<DataTableLook, string> = {
  cards:
    "flex flex-col gap-3 rounded-2xl bg-card p-4 text-card-foreground ring-1 ring-border @2xl/data-table:rounded-none @2xl/data-table:bg-transparent @2xl/data-table:ring-0",
  // Positioned only while stacked: not every browser positions a real table row.
  rows: "relative flex flex-wrap items-center gap-3 border-b px-4 py-3.5 last:border-b-0 @2xl/data-table:static compact:@max-2xl/data-table:min-h-14 compact:@max-2xl/data-table:gap-y-2 compact:@max-2xl/data-table:px-3.5 compact:@max-2xl/data-table:py-2",
};

// A row behind the button of `MoreRows`. The focus outline is inside the row, since the panel cuts off what is around it.
const MORE_ROW =
  "outline-none group-data-shortened/more-rows:not-print:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid";

export type DataTableGroup<T> = {
  id: string;
  title: string;
  /** How many the group has in words, a chip beside the title: "5 people". */
  count?: string;
  rows: readonly T[];
};

type DataTableProps<T> = {
  /** Keeps the column names for screen readers only, for a list of people and their buttons. */
  headless?: boolean;
  /** A mouse click anywhere in a row opens the page of its `PersonCell`. Only for rows that lead to one page. */
  rowLinks?: boolean;
  label: string;
  rowKey: (row: T) => Key;
  columns: readonly DataTableColumn<T>[];
} & (
  | { rows: readonly T[]; groups?: undefined; look?: DataTableLook; shortened?: undefined }
  | { rows: readonly T[]; groups?: undefined; look: "rows"; shortened?: ShortenedRows | null }
  /** The rows in groups, each under its title, in place of `rows`. */
  | { groups: readonly DataTableGroup<T>[]; rows?: undefined; look: "rows"; shortened?: undefined }
);

/**
 * Shows the first `count` rows, and the others with the button `more` at the end of the panel. All rows are in the page, so
 * paper has them all.
 */
export type ShortenedRows = { count: number; more: string };

/**
 * Record list that is a table when its container is at least 42rem wide and stacked below that: `cards`, one per
 * record with a label above each value, or `rows`, one panel with a compact row per record, for the lists whose
 * growing column says it all on a phone. Explicit roles keep table semantics while stacked, where the display changes.
 */
export function DataTable<T>({
  label,
  rows,
  groups,
  rowKey,
  columns,
  look = "cards",
  headless = false,
  rowLinks = false,
  shortened,
}: DataTableProps<T>) {
  const id = useId();
  const Panel = rowLinks ? RowLinks : "div";
  const titleId = (group: DataTableGroup<T>) => `${id}-${group.id}`;
  const shownRows = shortened?.count ?? Infinity;
  const bodyRows = (items: readonly T[]) =>
    items.map((row, index) => (
      <tr
        key={rowKey(row)}
        role="row"
        className={cn(ROW_LOOK[look], ROW, rowLinks && "cursor-pointer", index >= shownRows && MORE_ROW)}
        {...(index === shownRows ? { "data-first-more": "", tabIndex: -1 } : undefined)}
      >
        {columns.map((column) => (
          <DataTableCell key={column.id} column={column} row={row} look={look} />
        ))}
      </tr>
    ));

  const table = (
    <table role="table" aria-label={label} className="block w-full text-sm @2xl/data-table:table @2xl/data-table:text-[0.9375rem]">
      <thead role="rowgroup" className={cn("sr-only", !headless && "@2xl/data-table:not-sr-only @2xl/data-table:table-header-group")}>
        <tr role="row" className="border-b">
          {columns.map((column) => (
            <th
              key={column.id}
              role="columnheader"
              scope="col"
              className={cn(
                "h-12 px-5 text-left align-middle text-sm font-semibold whitespace-nowrap text-muted-foreground compact:h-8.5 compact:px-4 compact:text-[0.8125rem]",
                column.align === "end" && "text-right",
                wideOnlyClass(column.wideOnly),
              )}
            >
              {column.hideHeader ? <span className="sr-only">{column.header}</span> : column.header}
            </th>
          ))}
        </tr>
      </thead>
      {groups ? (
        groups.map((group) => (
          <tbody
            key={group.id}
            role="rowgroup"
            aria-labelledby={titleId(group)}
            className="block border-t first-of-type:border-t-0 @2xl/data-table:table-row-group"
          >
            <GroupTitle id={titleId(group)} group={group} columnCount={columns.length} />
            {bodyRows(group.rows)}
          </tbody>
        ))
      ) : (
        <tbody role="rowgroup" className={cn("@2xl/data-table:table-row-group", look === "rows" ? "block" : "flex flex-col gap-3")}>
          {bodyRows(rows)}
        </tbody>
      )}
    </table>
  );

  return (
    <div className="@container/data-table">
      <Panel className={look === "rows" ? PANEL : PANEL_FROM_2XL}>
        {shortened ? <MoreRows more={shortened.more}>{table}</MoreRows> : table}
      </Panel>
    </div>
  );
}

/** A group's title: the header of its rows in a table, and a heading for whoever goes through the page by headings. */
function GroupTitle({ id, group, columnCount }: { id: string; group: Pick<DataTableGroup<unknown>, "title" | "count">; columnCount: number }) {
  return (
    // On paper it stays with the first row it names.
    <tr role="row" className="block break-inside-avoid break-after-avoid border-b bg-panel @2xl/data-table:table-row">
      <th
        role="rowheader"
        scope="rowgroup"
        colSpan={columnCount}
        className="block px-4 py-2 text-left align-middle font-normal compact:@max-2xl/data-table:px-3.5 @2xl/data-table:table-cell @2xl/data-table:h-10 @2xl/data-table:px-5 compact:@2xl/data-table:px-4 @2xl/data-table:py-0"
      >
        <h2 id={id} className="display-heading text-lg wrap-anywhere text-foreground">
          {group.title}
          {group.count ? (
            <>
              {" "}
              <CountChip onPanel>{group.count}</CountChip>
            </>
          ) : null}
        </h2>
      </th>
    </tr>
  );
}

function DataTableCell<T>({ column, row, look }: { column: DataTableColumn<T>; row: T; look: DataTableLook }) {
  const showLabel = look === "cards" && (column.stackedLabel ?? !column.hideHeader);
  const stacked = typeof column.stacked === "function" ? column.stacked(row) : column.stacked;
  const content = column.cell(row);
  const empty = content === null || content === undefined || content === false;
  return (
    <td
      role="cell"
      className={cn(
        wideOnlyClass(column.wideOnly) || "block @2xl/data-table:table-cell",
        // As a table cell the height is a minimum.
        "min-w-0 @2xl/data-table:px-5 @2xl/data-table:py-3.5 @2xl/data-table:align-middle compact:@2xl/data-table:h-13 compact:@2xl/data-table:px-4 compact:@2xl/data-table:py-1.25 compact:@2xl/data-table:leading-[1.3]",
        look === "rows" && (column.grow ? "flex-1" : stacked === "end" ? "flex-none" : "basis-full"),
        (empty || (look === "rows" && stacked === "hidden")) && "hidden",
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
