import { StatValue } from "@/components/stat-tile";
import { Card, CardContent } from "@/components/ui/card";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import type { PaymentTotals } from "@/lib/services/memberships/queries";

function TotalsCard({ totals, rangeText, showCurrency }: { totals: PaymentTotals; rangeText: string; showCurrency: boolean }) {
  const { currency, grossCents, refundedCents, netCents, count, methods } = totals;
  return (
    <Card size="lg">
      <CardContent className="flex flex-col gap-3.5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:flex sm:flex-wrap sm:gap-0">
          <div className="col-span-full sm:pr-10">
            <dt className="text-[0.9375rem] text-muted-foreground">
              Kept, after refunds{showCurrency ? ` (${currency.toUpperCase()})` : null}
            </dt>
            <dd className="mt-1">
              <StatValue>{formatMoney(netCents, currency)}</StatValue>
            </dd>
          </div>
          {methods.map(({ method, netCents: kept }) => (
            <div key={method} className="border-l pl-4.5 sm:my-1 sm:min-w-36 sm:flex-1">
              <dt className="text-sm text-muted-foreground">{PAYMENT_METHOD_LABELS[method]}</dt>
              <dd className="mt-1 text-xl font-semibold">{formatMoney(kept, currency)}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t pt-3 text-sm text-muted-foreground">
          {rangeText}: {count} {count === 1 ? "payment" : "payments"}, {formatMoney(grossCents, currency)} taken,{" "}
          {formatMoney(refundedCents, currency)} refunded. Voided, pending and failed payments don&apos;t count.
        </p>
      </CardContent>
    </Card>
  );
}

/** What was kept over the filtered payments, per currency and per method. The methods add up to the total. */
export function PaymentTotalsSummary({ totals, rangeText }: { totals: readonly PaymentTotals[]; rangeText: string }) {
  if (totals.length === 0) return null;
  return (
    <section aria-label="Totals" className="flex flex-col gap-4">
      {totals.map((entry) => (
        <TotalsCard key={entry.currency} totals={entry} rangeText={rangeText} showCurrency={totals.length > 1} />
      ))}
    </section>
  );
}
