import { neighbourPages, pageRange } from "@/lib/list-pages";
import { PageSwitch } from "./page-switch";

type ListPagesProps = {
  page: number;
  pageCount: number;
  /** How many rows a full page has. */
  pageSize: number;
  /** How many rows the search and the filters found, on all pages. */
  total: number;
  hrefFor: (page: number) => string;
};

/**
 * Where a long list is and the arrows to its other pages, for the `pages` of `PageHeader` and `SectionHeader`: "1 to 25 of
 * 42". Nothing for a single page. The list's `Pagination` stays at its end.
 */
export function ListPages({ page, pageCount, pageSize, total, hrefFor }: ListPagesProps) {
  const range = pageRange(page, total, pageSize);
  const { previous, next } = pageCount > 1 ? neighbourPages(page, pageCount) : { previous: null, next: null };
  const addressOf = (target: number | null) => (target === null ? null : hrefFor(target));
  return (
    <PageSwitch
      page={page}
      range={range && (range.first === range.last ? `${range.first}` : `${range.first} to ${range.last}`)}
      total={total}
      previousHref={addressOf(previous)}
      nextHref={addressOf(next)}
    />
  );
}
