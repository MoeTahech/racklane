import { useState } from "react";

export type ShownAt = {
  result: unknown;
  /** The list's address when the result arrived; undefined on a page that isn't a list. */
  address: string | undefined;
  /** The list went to another address since. Stays true when it comes back. */
  left: boolean;
};

/** What is known about `result` once the list stands at `address`; `shown` itself when nothing changed. */
export function followAddress(shown: ShownAt, result: unknown, address: string | undefined): ShownAt {
  if (!Object.is(shown.result, result)) return { result, address, left: false };
  if (shown.left || shown.address === address) return shown;
  return { ...shown, left: true };
}

/**
 * Whether a list has gone to another address (a filter, a search, a page) since `result` (an action's outcome, compared by
 * identity) arrived: it then stands above rows it isn't about. `address` comes from the server with the rows, so a result
 * goes when the new rows are there, and the refresh right after an action, which keeps the address, keeps it. A result that
 * settles after the list has moved on still shows, since nobody has seen it.
 *
 * `useStaleAfterNavigation` covers coming back from another route, which this can't see.
 */
export function useLeftAddress(result: unknown, address: string | undefined): boolean {
  const [shown, setShown] = useState<ShownAt>({ result, address, left: false });
  const next = followAddress(shown, result, address);
  if (next !== shown) setShown(next);
  return next.left;
}
