import { useCallback, useEffect, useRef, type RefObject } from "react";

/**
 * For a result that replaces the control the user acted on (a form that unmounts after a success,
 * a form swapped for an error view): call the returned function once the outcome is known, and
 * focus moves to `target` (an always-mounted message with `tabIndex={-1}`) after the first commit
 * in which `shown` is true, so focus doesn't drop to `<body>` and the message is read out.
 */
export function useFocusOnResult(target: RefObject<HTMLElement | null>, shown: boolean): () => void {
  const requested = useRef(false);

  useEffect(() => {
    if (!shown || !requested.current) return;
    requested.current = false;
    target.current?.focus();
  });

  return useCallback(() => {
    requested.current = true;
  }, []);
}
