import { formatMoney } from "@/lib/money";
import type { AdminPaymentListItem } from "@/lib/services/memberships/queries";

type PaidAmount = Pick<AdminPaymentListItem, "amountCents" | "amountRefundedCents" | "currency" | "status">;

/** A payment's amount in an admin list: struck through once voided, with what went back below it. */
export function PaymentAmountCell({ payment }: { payment: PaidAmount }) {
  const amount = formatMoney(payment.amountCents, payment.currency);
  return (
    <div className="@2xl/data-table:text-right">
      <p className="font-semibold">{payment.status === "VOIDED" ? <s className="text-muted-foreground">{amount}</s> : amount}</p>
      {payment.amountRefundedCents > 0 ? (
        <p className="text-sm text-muted-foreground">{formatMoney(payment.amountRefundedCents, payment.currency)} back</p>
      ) : null}
    </div>
  );
}

/** The reference and who recorded it, as muted lines under a payment's plan or member. */
export function PaymentNotes({ payment }: { payment: Pick<AdminPaymentListItem, "reference" | "recordedByName"> }) {
  return (
    <>
      {payment.reference ? <p className="text-sm text-muted-foreground">Reference: {payment.reference}</p> : null}
      {payment.recordedByName ? <p className="text-sm text-muted-foreground">Recorded by {payment.recordedByName}</p> : null}
    </>
  );
}
