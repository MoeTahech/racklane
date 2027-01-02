/**
 * A list's address with its search and filters. Empty values are left out and page 1 too, so the same view always
 * has the same address.
 */
export function listHref(path: string, params: Readonly<Record<string, string | null | undefined>>, page = 1): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value) search.set(name, value);
  }
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/** The named search params that hold a single value; a repeated one (`?q=a&q=b`) is left out. */
export function singleParams<K extends string>(
  raw: Readonly<Record<string, string | string[] | undefined>>,
  names: readonly K[],
): Partial<Record<K, string>> {
  const params: Partial<Record<K, string>> = {};
  for (const name of names) {
    const value = raw[name];
    if (typeof value === "string") params[name] = value;
  }
  return params;
}
