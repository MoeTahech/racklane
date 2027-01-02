"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { PrintOnly } from "@/components/print-only";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LiveSearch } from "@/lib/forms/live-search";
import { listHref } from "@/lib/list-href";
import { onNavigationStart } from "@/lib/navigation-start";

type SearchFormProps = {
  /** The field's name for screen readers, e.g. "Search members". */
  label: string;
  /** The list's own path. */
  path: string;
  /** What was searched for, sent as `q`. */
  query?: string;
  /** Other parts of the address the search keeps, e.g. the chosen filter. The page isn't one: a new search starts at page 1. */
  keep?: Readonly<Record<string, string | null | undefined>>;
  /** What the search found, e.g. "3 people found", for screen readers. */
  found?: string;
};

const noSubscription = () => () => {};

/**
 * A list's search. It searches while typing (`LiveSearch`), and it is a plain GET form, so before the script has loaded
 * Enter sends it. The field owns its text: React never writes it, so an answer that arrives while the admin types changes
 * neither the text nor the caret. Keep it at the same place in the page whatever the list shows.
 */
export function SearchForm({ label, path, query = "", keep = {}, found }: SearchFormProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [live] = useState(() => new LiveSearch(path));
  const [initialText] = useState(query);
  // The search whose result is read out once it is here, so neither loading the page nor a filter says anything.
  const [searched, setSearched] = useState<string | null>(null);
  const hasScript = useSyncExternalStore(noSubscription, () => true, () => false);
  const address = listHref(path, { q: query, ...keep });

  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    const disconnect = live.connect({
      go(href, text) {
        setSearched(text);
        // Not `push`: Back leaves the list instead of undoing one letter after the other.
        router.replace(href, { scroll: false });
      },
      show(text) {
        setSearched(null);
        input.value = text;
      },
    });
    const stopListening = onNavigationStart((next) => {
      // The link in the "nothing found" text goes away with it, so focus from the keyboard would be lost.
      if (document.activeElement?.matches('[data-slot="no-matches"] a:focus-visible')) input.focus();
      live.navigating(next);
    });
    const onSubmit = (event: SubmitEvent) => {
      if (event.target === form.current) {
        event.preventDefault();
        live.submitted(input.value);
      } else if (!event.defaultPrevented) {
        // Another GET form of the page, e.g. the plan and source filters, loads the page anew.
        live.drop();
      }
    };
    window.addEventListener("submit", onSubmit);
    return () => {
      window.removeEventListener("submit", onSubmit);
      stopListening();
      disconnect();
    };
  }, [live, router]);

  useLayoutEffect(() => {
    if (field.current) live.arrived(address, field.current.value);
  }, [live, address]);

  function clear() {
    if (!field.current) return;
    // Ends a composition the button's press left running, so the keyboard can't bring its word back.
    field.current.blur();
    field.current.value = "";
    field.current.focus();
    live.search("");
  }

  return (
    <form ref={form} role="search" action={path} className="relative">
      {query ? <PrintOnly>Search: {query}</PrintOnly> : null}
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground print:hidden"
      />
      <Input
        ref={field}
        type="search"
        name="q"
        defaultValue={initialText}
        placeholder="Name or email"
        aria-label={label}
        maxLength={100}
        // Suggestions and corrections would turn names into other words.
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(event) => live.typed(event.currentTarget.value, (event.nativeEvent as InputEvent).isComposing)}
        onCompositionStart={() => live.compositionStarted()}
        onCompositionEnd={(event) => live.compositionEnded(event.currentTarget.value)}
        onKeyDown={(event) => {
          // Safari ends the composition before it reports the Enter that ended it; 229 marks a key the keyboard has used.
          if (event.key === "Enter" && event.keyCode === 229) event.preventDefault();
          if (event.key !== "Escape" || event.nativeEvent.isComposing || event.currentTarget.value === "") return;
          event.preventDefault();
          clear();
        }}
        // The browser's own clear button empties the field without searching.
        className="peer h-11 rounded-xl pr-12 pl-11 text-base compact-row:pointer-fine:h-11 md:text-base print:hidden [&::-webkit-search-cancel-button]:hidden"
      />
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      {hasScript ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear search"
          onClick={clear}
          className="absolute inset-y-0 right-1.5 my-auto peer-placeholder-shown:hidden pointer-coarse:right-0.5 print:hidden"
        >
          <XIcon />
        </Button>
      ) : null}
      <div role="status" className="sr-only">
        {searched === query ? found : null}
      </div>
    </form>
  );
}
