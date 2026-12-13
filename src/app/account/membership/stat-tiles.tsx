import { CirclePause, CreditCard } from "lucide-react";
import type { ReactElement } from "react";
import { StatTile } from "@/components/stat-tile";
import { formatDay, lastPaymentFor, pluralDays } from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import type { FreezeDays, MyMembership, MyPayment } from "@/lib/services/memberships/queries";
import { cn } from "@/lib/utils";

function FreezeDaysTile({ freezeDays }: { freezeDays: FreezeDays }) {
  return (
    <StatTile
      icon={<CirclePause />}
      label="Freeze days left"
      value={freezeDays.left}
      unit={`of ${freezeDays.cap}`}
      sub={
        <>
          per 12 months
          {freezeDays.pendingDays > 0 ? <span className="block">{pluralDays(freezeDays.pendingDays)} waiting for approval</span> : null}
        </>
      }
    />
  );
}

function LastPaymentTile({ payment, timeZone }: { payment: MyPayment; timeZone: string }) {
  const paid = [PAYMENT_METHOD_LABELS[payment.method], payment.paidAt ? formatDay(payment.paidAt, timeZone) : null].filter(Boolean).join(", ");
  return (
    <StatTile
      icon={<CreditCard />}
      label="Last payment"
      value={formatMoney(payment.amountCents, payment.currency)}
      sub={
        <>
          {paid}
          {payment.amountRefundedCents > 0 ? (
            <span className="block">Refunded {formatMoney(payment.amountRefundedCents, payment.currency)}</span>
          ) : null}
        </>
      }
    />
  );
}

/**
 * Freeze days left (owner of a plan with freezes) and the last payment (from the viewer's own
 * payments, so a partner sees neither): side by side from `sm`, stacked below; a lone tile takes the row.
 */
export function StatTiles({ membership, payments, timeZone }: { membership: MyMembership; payments: readonly MyPayment[]; timeZone: string }) {
  const tiles: ReactElement[] = [];
  if (membership.freezeDays) tiles.push(<FreezeDaysTile key="freeze" freezeDays={membership.freezeDays} />);
  const payment = lastPaymentFor(membership.id, payments);
  if (payment) tiles.push(<LastPaymentTile key="payment" payment={payment} timeZone={timeZone} />);
  if (tiles.length === 0) return null;

  return (
    <div data-slot="stat-tiles" className={cn("grid gap-4", tiles.length > 1 && "sm:grid-cols-2")}>
      {tiles}
    </div>
  );
}
