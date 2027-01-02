import type { ReactNode } from "react";

export type DetailItem = { term: string; value: ReactNode };

/**
 * Term and value pairs. As `columns` they are side by side from `sm` and stacked below; as `rows` each pair is one line
 * with the value at its end, for a narrow card. Long values wrap instead of scrolling.
 */
export function DetailList({ items, look = "columns" }: { items: readonly DetailItem[]; look?: "columns" | "rows" }) {
  if (look === "rows") {
    return (
      <dl className="flex flex-col gap-3 text-[0.9375rem]">
        {items.map(({ term, value }) => (
          <div key={term} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_1fr] sm:gap-y-4">
      {items.map(({ term, value }) => (
        <DetailRow key={term} term={term} value={value} />
      ))}
    </dl>
  );
}

function DetailRow({ term, value }: DetailItem) {
  return (
    <>
      <dt className="mt-3 text-muted-foreground first:mt-0 sm:mt-0">{term}</dt>
      <dd className="font-medium wrap-anywhere">{value}</dd>
    </>
  );
}
