/** The rows a page of a list shows, counted from 1: `{ first: 26, last: 42 }`. Null for a page past the end. */
export function pageRange(page: number, total: number, pageSize: number): { first: number; last: number } | null {
  const first = (page - 1) * pageSize + 1;
  return first > total ? null : { first, last: Math.min(page * pageSize, total) };
}

/**
 * What a page of a list in groups shows of each group, from how many rows each has: the groups follow one another, and one that
 * doesn't fit goes on where it stopped. Groups without a row on the page are left out.
 */
export function groupsOnPage<K>(groups: readonly { id: K; total: number }[], page: number, pageSize: number): { id: K; skip: number; take: number }[] {
  const from = (page - 1) * pageSize;
  const to = from + pageSize;
  let start = 0;
  return groups.flatMap(({ id, total }) => {
    const skip = Math.max(from - start, 0);
    const take = Math.min(to - start, total) - skip;
    start += total;
    return take > 0 ? [{ id, skip, take }] : [];
  });
}

/** The pages before and after one, null where there is none. Before a page past the end comes the last one. */
export function neighbourPages(page: number, pageCount: number): { previous: number | null; next: number | null } {
  return { previous: page > 1 ? Math.min(page - 1, pageCount) : null, next: page < pageCount ? page + 1 : null };
}
