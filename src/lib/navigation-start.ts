type Listener = (address: string) => void;

const listeners = new Set<Listener>();

/**
 * Calls `listener` with the new address the moment any client navigation starts (a link, Back, `router.replace`),
 * long before the page changes when the answer is slow. Returns the function that stops it.
 */
export function onNavigationStart(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** For `src/instrumentation-client.ts`, where Next reports each navigation. */
export function reportNavigationStart(address: string): void {
  for (const listener of listeners) listener(address);
}
