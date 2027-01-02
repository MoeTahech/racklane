import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HighlightedText, matchesQuery } from "@/components/highlighted-text";
import { InitialsAvatar } from "@/components/layout/initials-avatar";

type PersonCellProps = {
  name: string;
  /** The name to take the initials from, when `name` has more than the name. */
  initialsOf?: string;
  /** Where the name leads. On phones the whole row does, and with the mouse too in a table with `rowLinks`. */
  href?: string;
  /** Hidden text after the name, where a list can have the same person twice (starts with a comma). */
  linkContext?: string;
  /** A second line, e.g. the email. */
  detail?: ReactNode;
  /**
   * What the second line says on phones, where a `rows` table shows no other columns. `detail` when not given. A person
   * whom the search found by `detail` alone has it there too, so the row shows why it is in the list.
   */
  phoneDetail?: ReactNode;
  /**
   * What the second line says in a table too narrow for the `wideOnly` columns: what those columns say, in place of
   * `detail`, for which there would be no room beside them. Needs `phoneDetail`.
   */
  narrowDetail?: ReactNode;
  /** What the list was searched for: marked in the name, and in `detail` when that is text. */
  highlight?: string;
};

const DETAIL = "text-sm text-muted-foreground wrap-anywhere compact:leading-[1.3]";

/** The main column of a `DataTable` with `look="rows"` that lists people: initials, name and a second line. */
export function PersonCell({ name, initialsOf = name, href, linkContext, detail, phoneDetail, narrowDetail, highlight }: PersonCellProps) {
  const shownName = <HighlightedText text={name} query={highlight} />;
  const shownDetail = typeof detail === "string" ? <HighlightedText text={detail} query={highlight} /> : detail;
  const foundByDetail = typeof detail === "string" && matchesQuery(detail, highlight) && !matchesQuery(name, highlight);
  const detailFrom = narrowDetail === undefined ? "hidden @2xl/data-table:block" : "hidden @4xl/data-table:block";
  return (
    <div className="flex items-center gap-3">
      {/* On the narrowest phones the text beside a button needs their room. */}
      <div className="shrink-0 max-[360px]:hidden">
        <InitialsAvatar name={initialsOf} tone="surface" size="lg" />
      </div>
      <div className="min-w-0">
        <p className="font-semibold">
          {href ? (
            <Link
              href={href}
              // Where a click in the row leads, in a table with `rowLinks`.
              data-row-link=""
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
            {detail ? <p className={foundByDetail ? DETAIL : `${detailFrom} ${DETAIL}`}>{shownDetail}</p> : null}
            {narrowDetail === undefined ? null : (
              <p className={`hidden @2xl/data-table:block @4xl/data-table:hidden ${DETAIL}`}>{narrowDetail}</p>
            )}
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
      className="flex size-8.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:size-11 print:hidden"
    >
      <ChevronRightIcon className="size-5 transition-transform duration-300 motion-safe:group-hover/row:translate-x-1" />
    </Link>
  );
}
