import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

type NoMatchesProps = {
  /** The sentence up to the searched text, e.g. "No members match". */
  before: string;
  query: string;
  /** What follows it, e.g. " in these dates". */
  after?: string;
  /** The way on: everyone, keeping the filter, or the same search in more places. */
  link: { href: string; label: string };
};

/** In place of a list the search found nothing in. */
export function NoMatches({ before, query, after = "", link }: NoMatchesProps) {
  return (
    <div data-slot="no-matches" className="wrap-anywhere">
      <EmptyState
        title={`${before} “${query}”${after}.`}
        action={
          <Link href={link.href} scroll={false} className={buttonVariants({ variant: "secondary" })}>
            {link.label}
          </Link>
        }
      />
    </div>
  );
}
