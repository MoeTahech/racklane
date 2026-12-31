import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type SearchFormProps = {
  /** The field's name for screen readers, e.g. "Search members". */
  label: string;
  placeholder: string;
  /** What was searched for, sent as `q`. */
  query?: string;
  /** The list's path, for a search on another page than the list. */
  action?: string;
  /** Other parts of the address the search keeps, e.g. the chosen filter. The page isn't one: a new search starts at page 1. */
  keep?: Readonly<Record<string, string | undefined>>;
};

/** A list's search: a plain GET form, on the page's own address unless `action` names another, so it works without JavaScript. */
export function SearchForm({ label, placeholder, query = "", action, keep = {} }: SearchFormProps) {
  return (
    <form role="search" action={action} className="relative">
      <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-4.5 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        name="q"
        defaultValue={query}
        placeholder={placeholder}
        aria-label={label}
        maxLength={100}
        className="h-13.5 rounded-2xl pr-24 pl-12 text-base md:text-base"
      />
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <Button type="submit" variant="secondary" className="absolute inset-y-0 right-2 my-auto">
        Search
      </Button>
    </form>
  );
}
