import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";

const noChanges = () => () => {};

/**
 * A function that is true once per visit that came by a link: for what a part of the page does when it appears, even when
 * that is long after the navigation. Call it in an effect that depends on it. A visit is the route's `bfcacheId`: a refresh
 * keeps it and Back returns to a known one. Never true for the visit a page load started.
 */
export function useLinkVisit(): () => boolean {
  const { bfcacheId } = useRouter();
  const hydrating = useSyncExternalStore(noChanges, () => false, () => true);
  const [loadedWith] = useState(hydrating ? bfcacheId : null);
  const visits = useRef(new Set([loadedWith]));

  return useCallback(() => {
    if (visits.current.has(bfcacheId)) return false;
    visits.current.add(bfcacheId);
    return true;
  }, [bfcacheId]);
}
