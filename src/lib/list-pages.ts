/** The rows a page of a list shows, counted from 1: `{ first: 26, last: 42 }`. Null for a page past the end. */
export function pageRange(page: number, total: number, pageSize: number): { first: number; last: number } | null {
  const first = (page - 1) * pageSize + 1;
  return first > total ? null : { first, last: Math.min(page * pageSize, total) };
}

/** The pages before and after one, null where there is none. Before a page past the end comes the last one. */
export function neighbourPages(page: number, pageCount: number): { previous: number | null; next: number | null } {
  return { previous: page > 1 ? Math.min(page - 1, pageCount) : null, next: page < pageCount ? page + 1 : null };
}
