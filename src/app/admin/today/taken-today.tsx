import Link from "next/link";
import { DetailList } from "@/components/detail-list";
import { ADMIN_HOME } from "@/components/layout/nav";
import { PaymentAmountCell } from "@/components/payment-cells";
import { StatValue } from "@/components/stat-tile";
import { TextLink } from "@/components/text-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageUser } from "@/lib/auth/session";
import { listHref } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import { getTakenToday, type AdminPaymentListItem, type PaymentTotals } from "@/lib/services/memberships/queries";
import { PartUnavailable } from "./today-section";

/** What a currency kept today, and how much of it by each method. */
function CurrencyTotals({ totals }: { totals: PaymentTotals }) {
  const { currency, netCents, refundedCents, methods } = totals;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p>
          <StatValue>{formatMoney(netCents, currency)}</StatValue>
        </p>
        {refundedCents > 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">After {formatMoney(refundedCents, currency)} went back</p>
        ) : null}
      </div>
      <div className="border-t pt-4">
        <DetailList
          look="rows"
          items={methods.map(({ method, netCents: kept }) => ({ term: PAYMENT_METHOD_LABELS[method], value: formatMoney(kept, currency) }))}
        />
      </div>
    </div>
  );
}

function LatestPayments({ payments }: { payments: readonly AdminPaymentListItem[] }) {
  return (
    <ul aria-label="Latest payments" className="flex flex-col gap-3.5 border-t pt-4 text-[0.9375rem]">
      {payments.map((payment) => (
        <li key={payment.id} className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-semibold wrap-anywhere">
              <TextLink href={`/admin/members/${payment.member.id}`} className="font-semibold text-foreground no-underline hover:underline">
                {payment.member.name}
              </TextLink>
            </p>
            <p className="text-sm wrap-anywhere text-muted-foreground">
              {payment.planName ? `${payment.planName}, ` : null}
              {PAYMENT_METHOD_LABELS[payment.method]}
            </p>
          </div>
          <PaymentAmountCell payment={payment} />
        </li>
      ))}
    </ul>
  );
}

function TakenTodayCard({ children }: { children: React.ReactNode }) {
  return (
    <section>
      <Card size="lg">
        <CardContent className="flex flex-col gap-4">
          <h2 className="-mb-3 text-[0.9375rem] text-muted-foreground">Taken today</h2>
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

export function TakenTodayFallback() {
  return (
    <TakenTodayCard>
      <Skeleton className="mt-3 h-40 rounded-xl" />
    </TakenTodayCard>
  );
}

/** The day's payments: what was kept, by method, and the latest ones. */
export async function TakenToday() {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const taken = await loadOrNull("[today] payments unavailable", getTakenToday);
  return (
    <TakenTodayCard>
      {!taken ? (
        <div className="mt-3">
          <PartUnavailable />
        </div>
      ) : taken.totals.length === 0 ? (
        <p className="mt-3 text-base font-medium">No payments yet</p>
      ) : (
        <>
          {taken.totals.map((totals) => (
            <CurrencyTotals key={totals.currency} totals={totals} />
          ))}
          <LatestPayments payments={taken.latest} />
        </>
      )}
      <Link href={listHref("/admin/payments", { range: "today" })} className={buttonVariants({ variant: "outline" })}>
        See all payments
      </Link>
    </TakenTodayCard>
  );
}
