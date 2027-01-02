import type { ReactNode } from "react";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { SectionHeader } from "@/components/page-header";
import { RowButtons } from "@/components/row-buttons";
import { TextLink } from "@/components/text-link";
import { Skeleton } from "@/components/ui/skeleton";

type TodaySectionProps = {
  title: string;
  /** How many there are, not only the rows shown, in words: "4 people". */
  count?: string;
  /** They wait for the admin, so the count is orange. */
  waiting?: boolean;
  /** The way to the full list, when it has more than the rows shown. */
  more?: { href: string; label: string } | null;
  children: ReactNode;
};

/** One of the lists on Today: its title with the count, a few rows, and a link when there are more. */
export function TodaySection({ title, count, waiting, more, children }: TodaySectionProps) {
  return (
    <section>
      <SectionHeader title={title} count={count} waiting={waiting} />
      {children}
      {more ? (
        <p className="mt-2">
          <TextLink href={more.href}>{more.label}</TextLink>
        </p>
      ) : null}
    </section>
  );
}

/** The section while its rows load; the title is there from the start. */
export function TodaySectionFallback({ title }: { title: string }) {
  return (
    <TodaySection title={title}>
      <Skeleton className="h-20 rounded-2xl" />
    </TodaySection>
  );
}

/** In place of a part that couldn't be loaded; the others work without it. */
export function PartUnavailable() {
  return <EmptyState title="This couldn't be loaded" description="Reload the page to try again." />;
}

/** The rows of a section: a person with a line about them, and what to do about it. */
export function TodayRows<T extends { id: string }>({
  label,
  rows,
  person,
  actions,
  oneAction = false,
}: {
  label: string;
  rows: readonly T[];
  person: (row: T) => ReactNode;
  actions: (row: T) => ReactNode;
  /** `actions` is a single short button, which stays beside the text on phones; several go below it. */
  oneAction?: boolean;
}) {
  return (
    <DataTable
      label={label}
      look="rows"
      headless
      rowLinks
      rows={rows}
      rowKey={(row) => row.id}
      columns={[
        { id: "person", header: "Person", grow: true, cell: person },
        {
          id: "actions",
          header: "Actions",
          hideHeader: true,
          align: "end",
          stacked: oneAction ? "end" : undefined,
          // Above the name's link, which covers the whole row on phones.
          cell: (row) => (oneAction ? <div className="relative">{actions(row)}</div> : <RowButtons>{actions(row)}</RowButtons>),
        },
      ]}
    />
  );
}
