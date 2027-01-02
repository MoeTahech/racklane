import { onNavigationStart } from "@/lib/navigation-start";

/** How long after a page opens its parts may still rise in, in ms: long enough for what streams in. */
export const OPENING_MS = 3000;

type Page = Pick<HTMLElement, "dataset">;
type FormEvents = Pick<Document, "addEventListener" | "removeEventListener">;

/**
 * Lets the parts of a page that has just opened rise in (`data-rises` in `globals.css`) until it is settled: after
 * `OPENING_MS`, or as soon as the user goes on, with a search, a filter, another page of the list or a form. What appears
 * later, or is hidden and shown again meanwhile, doesn't rise. Returns what to call when the page is left.
 */
export function openPage(page: Page, forms: FormEvents = document): () => void {
  delete page.dataset.settled;

  function stop() {
    clearTimeout(timer);
    stopListening();
    forms.removeEventListener("submit", settle, { capture: true });
  }
  function settle() {
    page.dataset.settled = "";
    stop();
  }

  const timer = setTimeout(settle, OPENING_MS);
  const stopListening = onNavigationStart(settle);
  forms.addEventListener("submit", settle, { capture: true });
  return stop;
}
