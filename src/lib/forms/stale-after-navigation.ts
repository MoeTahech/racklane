import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

type OnScreen = { result: unknown; bfcacheId: string };

/**
 * Whether `result` (an action's outcome, compared by identity) was already on screen before the
 * user came back to this route with a link or redirect. With Cache Components a route the user
 * leaves stays mounted in a hidden `<Activity>`, so a result message would still be there on the
 * way back; render it only while this is false.
 *
 * When the subtree is hidden, the result on screen is recorded with the route's `bfcacheId`, which
 * changes on a push or replace and stays the same for `refresh()`, search-param-only changes and
 * back/forward. The id matters because the same cleanup runs when a `<Suspense>` boundary hides
 * content that streams in again, as it does when the user returns after a refresh; that must not
 * clear a result. Layout effects don't run while hidden, so a result that settles then (an action
 * still running when the user left) shows on return. Fields and field errors are untouched.
 *
 * Only the first record of a result is kept. The cleanup can run again right after the user comes
 * back (Strict Mode in development, or a second `<Suspense>` hide), when `onScreen` already holds the
 * new `bfcacheId`; recording that would make the old result look fresh. As a consequence a cleared
 * result stays cleared on every later visit, Back and Forward included, except on the history entry
 * where it was first shown, which still restores it.
 */
export function useStaleAfterNavigation(result: unknown): boolean {
  const { bfcacheId } = useRouter();
  const onScreen = useRef<OnScreen | null>(null);
  const [hiddenWith, setHiddenWith] = useState<OnScreen | null>(null);

  useLayoutEffect(() => {
    onScreen.current = { result, bfcacheId };
  }, [result, bfcacheId]);

  useLayoutEffect(
    () => () => {
      const current = onScreen.current;
      setHiddenWith((previous) => (previous && current && Object.is(previous.result, current.result) ? previous : current));
    },
    [],
  );

  return hiddenWith !== null && Object.is(hiddenWith.result, result) && hiddenWith.bfcacheId !== bfcacheId;
}
