import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HighlightedText } from "@/components/highlighted-text";
import { InitialsAvatar } from "@/components/layout/initials-avatar";

type PersonCellProps = {
  name: string;
  /** The name to take the initials from, when `name` has more than the name. */
  initialsOf?: string;
  /** Where the name leads. On phones the whole row does. */
  href?: string;
  /** Hidden text after the name, where a list can have the same person twice (starts with a comma). */
  linkContext?: string;
  /** A second line, e.g. the email. */
  detail?: ReactNode;
  /** What the second line says on phones, where a `rows` table shows no other columns. `detail` when not given. */
  phoneDetail?: ReactNode;
  /** What the list was searched for: marked in the name, and in `detail` when that is text. */
  highlight?: string;
};

const DETAIL = "text-sm text-muted-foreground wrap-anywhere";

/** The main column of a `DataTable` with `look="rows"` that lists people: initials, name and a second line. */
export function PersonCell({ name, initialsOf = name, href, linkContext, detail, phoneDetail, highlight }: PersonCellProps) {
  const shownName = <HighlightedText text={name} query={highlight} />;
  const shownDetail = typeof detail === "string" ? <HighlightedText text={detail} query={highlight} /> : detail;
  return (
    <div className="flex items-center gap-3">
      <InitialsAvatar name={initialsOf} tone="surface" size="lg" />
      <div className="min-w-0">
        <p className="font-semibold">
          {href ? (
            <Link
              href={href}
              // The row is the positioned box only while the table is stacked (`DataTable`).
              className="underline-offset-4 after:absolute after:inset-0 hover:underline @2xl/data-table:after:hidden"
            >
              {shownName}
              {linkContext ? <span className="sr-only">{linkContext}</span> : null}
            </Link>
          ) : (
            shownName
          )}
        </p>
        {phoneDetail === undefined ? (
          detail ? <p className={DETAIL}>{shownDetail}</p> : null
        ) : (
          <>
            {detail ? <p className={`hidden @2xl/data-table:block ${DETAIL}`}>{shownDetail}</p> : null}
            <p className={`@2xl/data-table:hidden ${DETAIL}`}>{phoneDetail}</p>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The arrow at the end of a row, for the mouse: it opens the same page as the row's name, so the keyboard and screen
 * readers get only the name.
 */
export function OpenRowLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      aria-hidden
      tabIndex={-1}
      prefetch={false}
      className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-accent pointer-coarse:size-11"
    >
      <ChevronRightIcon className="size-5" />
    </Link>
  );
}
