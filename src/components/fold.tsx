import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { FoldDetails } from "@/components/fold-details";

type FoldProps = {
  title: string;
  /** What is inside, in a few words, so it needn't be opened to know. Beside the title, below it on phones. */
  note: string;
  /** When it holds something to act on or there is nothing newer to read. Turning true in a refresh opens it too. */
  startsOpen?: boolean;
  /**
   * For a `DataTable` alone in the fold, as on the admin's pages: it reaches the fold's edges instead of being a lighter panel
   * in it, so it is a table as soon as one outside a fold is, and its quiet buttons stand out as they do there.
   */
  flush?: boolean;
  children: ReactNode;
};

/**
 * A section that starts closed, for what is read rarely. Native `<details>`, so it opens before the page's script has
 * loaded and keeps its state through a refresh. On paper it is open (`globals.css`).
 */
export function Fold({ title, note, startsOpen = false, flush = false, children }: FoldProps) {
  return (
    <FoldDetails
      startsOpen={startsOpen}
      className="group/fold plain-page:lit-edge rounded-2xl border border-transparent bg-card text-[0.9375rem] text-card-foreground ring-1 ring-border"
    >
      {/* The heading is a direct child: a `<summary>` allows no other element around it. */}
      <summary className="grid min-h-13 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-3 rounded-2xl px-4 py-2 outline-none group-open/fold:rounded-b-none hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid sm:grid-cols-[auto_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
        <h2 className="display-heading text-xl wrap-anywhere">{title}</h2>
        <span className="col-start-1 text-sm text-muted-foreground sm:col-start-2">{note}</span>
        <ChevronRightIcon
          aria-hidden
          className="col-start-2 row-span-2 row-start-1 size-4.5 text-muted-foreground transition-transform group-open/fold:rotate-90 sm:col-start-3 sm:row-span-1 print:hidden"
        />
      </summary>
      {flush ? (
        <div data-fold-content="flush" className="border-t">
          {children}
        </div>
      ) : (
        <div data-fold-content="padded" className="flex flex-col gap-3 px-4 pt-1 pb-4">
          {children}
        </div>
      )}
    </FoldDetails>
  );
}
