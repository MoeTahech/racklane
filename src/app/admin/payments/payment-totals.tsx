import { PaymentsPanel } from "@/components/payments-panel";
import { paymentStatusLabel } from "@/components/status-badge";
import type { PaymentMethod } from "@/generated/prisma/client";
import { keptFromText, notCountedText, paymentDaysTitle } from "@/lib/memberships-ui/display";
import type { listPayments } from "@/lib/services/memberships/queries";

type PaymentTotalsSummaryProps = Pick<Awaited<ReturnType<typeof listPayments>>, "totals" | "notCounted" | "filters" | "timeZone" | "now"> & {
  /** The list by a method, or by all of them, with its other filters. */
  hrefFor: (method: PaymentMethod | null) => string;
};

/** What the filtered payments kept, over every method whichever one the list shows; choosing one is in it too. */
export function PaymentTotalsSummary({ totals, notCounted, filters, timeZone, now, hrefFor }: PaymentTotalsSummaryProps) {
  const { method, status, query } = filters;
  return (
    <section aria-label="Totals">
      <PaymentsPanel
        title={paymentDaysTitle(filters, timeZone, now)}
        totals={totals}
        // A status that never counts says so in the note, which "no payments" would contradict beside a list of them.
        lineFor={({ count }) => (count === 0 && notCounted > 0 ? null : keptFromText(count, query !== ""))}
        note={notCountedText(notCounted, status && paymentStatusLabel(status))}
        chosen={method}
        hrefFor={hrefFor}
        twoColumns
      />
    </section>
  );
}
