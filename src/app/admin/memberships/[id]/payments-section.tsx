import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { SectionHeader } from "@/components/page-header";
import { PaymentAmountCell } from "@/components/payment-cells";
import { ReceiptLink } from "@/components/receipt-link";
import { PaymentStatusBadge } from "@/components/status-badge";
import type { MembershipStatus } from "@/generated/prisma/client";
import {
  correctionEffect,
  formatDay,
  paymentButtonContext,
  paymentCoversText,
  paymentHistoryLines,
  receiptLinkContext,
  shortenedPayments,
} from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import type { MembershipDetailPayment } from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";
import { RefundPaymentButton, VoidPaymentButton } from "../row-actions";

type CorrectedMembership = { status: MembershipStatus; currentPeriodStart: Date };

/** What the payment covers, how it was paid, everything that happened to it, and its receipt. */
function PaymentSummary({
  payment,
  membershipPeriodStart,
  timeZone,
}: {
  payment: MembershipDetailPayment;
  membershipPeriodStart: Date;
  timeZone: string;
}) {
  const { periodStart, periodEnd } = payment;
  const method = PAYMENT_METHOD_LABELS[payment.method];
  return (
    <div className="flex flex-col gap-0.5">
      <p className="font-medium">
        {periodStart && periodEnd ? paymentCoversText({ periodStart, periodEnd }, membershipPeriodStart, timeZone) : "No period"}
        <span className="@2xl/data-table:hidden">, {formatMoney(payment.amountCents, payment.currency)}</span>
      </p>
      <p className="text-sm text-muted-foreground">{payment.paidAt ? `${method}, ${formatDay(payment.paidAt, timeZone)}` : method}</p>
      <ul className="text-sm text-muted-foreground">
        {paymentHistoryLines(payment, timeZone).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {hasReceipt(payment) ? (
        <p className="mt-0.5">
          <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone)} />
        </p>
      ) : null}
    </div>
  );
}

/**
 * A membership's payments for the admin, with their full history (recorded, voided, refunded: by
 * whom, when, why), reference, and note, and the corrections each payment accepts.
 */
export function PaymentsSection({
  payments,
  membership,
  timeZone,
  now,
}: {
  payments: readonly MembershipDetailPayment[];
  membership: CorrectedMembership;
  timeZone: string;
  now: Date;
}) {
  return (
    <section>
      <SectionHeader title="Payments" />
      {payments.length === 0 ? (
        <EmptyState title="No payments" description="Trials have no payments." />
      ) : (
        <DataTable
          label="Payments"
          look="rows"
          rows={payments}
          shortened={shortenedPayments(payments.length)}
          rowKey={(payment) => payment.id}
          columns={[
            {
              id: "covers",
              header: "Covers",
              grow: true,
              cell: (payment) => (
                <PaymentSummary payment={payment} membershipPeriodStart={membership.currentPeriodStart} timeZone={timeZone} />
              ),
            },
            { id: "status", header: "Status", stacked: "end", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
            { id: "amount", header: "Amount", align: "end", stacked: "hidden", cell: (payment) => <PaymentAmountCell payment={payment} /> },
            {
              id: "actions",
              header: "Actions",
              hideHeader: true,
              align: "end",
              cell: (payment) => {
                const { canVoid, canRefund, canRefundFull } = payment.corrections;
                if (!canVoid && !canRefund) return null;
                return (
                  <div className="flex flex-wrap gap-2">
                    {canVoid ? (
                      <VoidPaymentButton
                        paymentId={payment.id}
                        description={correctionEffect(payment, membership, timeZone, now)}
                        context={paymentButtonContext(payment, timeZone)}
                      />
                    ) : null}
                    {canRefund ? (
                      <RefundPaymentButton
                        target={{
                          paymentId: payment.id,
                          amountCents: payment.amountCents,
                          currency: payment.currency,
                          canRefundFull,
                          periodStart: payment.periodStart,
                          membership,
                          timeZone,
                          now,
                        }}
                        context={paymentButtonContext(payment, timeZone)}
                      />
                    ) : null}
                  </div>
                );
              },
            },
          ]}
        />
      )}
    </section>
  );
}
