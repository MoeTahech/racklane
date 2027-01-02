import { DataTable } from "@/components/data-table";
import { Fold } from "@/components/fold";
import { LinkedSection } from "@/components/linked-section";
import { SectionHeader } from "@/components/page-header";
import { ReceiptLink } from "@/components/receipt-link";
import { MembershipStatusBadge, PaymentStatusBadge, paymentStatusLabel } from "@/components/status-badge";
import { countText } from "@/lib/found-text";
import { formatDay, pastPeriodText, paymentCoversText, receiptLinkContext, shortenedPayments } from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import { MEMBER_PAYMENTS_LIMIT, type MyPayment, type PastMembership } from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";

const DETAIL = "text-sm text-muted-foreground";

type CellProps = { payment: MyPayment; timeZone: string };

function coversText({ payment: { periodStart, periodEnd, membershipPeriodStart }, timeZone }: CellProps): string | null {
  return periodStart && periodEnd ? `Covers ${paymentCoversText({ periodStart, periodEnd }, membershipPeriodStart, timeZone)}` : null;
}

/** What was paid for and how. While stacked it also says the days it covers, and the status unless it is simply paid. */
function PaymentCell({ payment, timeZone }: CellProps) {
  const { planName, method, paidAt, amountRefundedCents, currency, status } = payment;
  const covers = coversText({ payment, timeZone });
  return (
    <div className="flex flex-col items-start gap-0.25 leading-snug">
      <p className="font-semibold">{planName ?? "Membership"}</p>
      <p className={DETAIL}>
        {PAYMENT_METHOD_LABELS[method]}, {paidAt ? formatDay(paidAt, timeZone) : "not paid"}
        {amountRefundedCents > 0 ? `, ${formatMoney(amountRefundedCents, currency)} refunded` : null}
      </p>
      {covers ? <p className={`${DETAIL} @2xl/data-table:hidden`}>{covers}</p> : null}
      <div className="@2xl/data-table:hidden">
        {status === "SUCCEEDED" ? <span className="sr-only">{paymentStatusLabel(status)}</span> : <PaymentStatusBadge status={status} />}
      </div>
    </div>
  );
}

/** The amount and the receipt, one below the other while stacked. */
function AmountCell({ payment, timeZone }: CellProps) {
  return (
    <div className="flex flex-col items-end gap-0.5 @2xl/data-table:flex-row @2xl/data-table:items-center @2xl/data-table:gap-5">
      <p className="font-semibold">{formatMoney(payment.amountCents, payment.currency)}</p>
      <div className="@2xl/data-table:w-14 @2xl/data-table:text-right">
        {hasReceipt(payment) ? <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone)} /> : null}
      </div>
    </div>
  );
}

export function PaymentHistory({ payments, timeZone }: { payments: readonly MyPayment[]; timeZone: string }) {
  if (payments.length === 0) return null;
  return (
    <LinkedSection id="payments" riseFrom={2}>
      <SectionHeader title="Payments" />
      <DataTable
        label="Your payments"
        look="rows"
        headless
        rows={payments}
        shortened={shortenedPayments(payments.length, MEMBER_PAYMENTS_LIMIT)}
        rowKey={(payment) => payment.id}
        columns={[
          { id: "payment", header: "Payment", grow: true, cell: (payment) => <PaymentCell payment={payment} timeZone={timeZone} /> },
          {
            id: "covers",
            header: "Covers",
            stacked: "hidden",
            cell: (payment) => <span className={DETAIL}>{coversText({ payment, timeZone })}</span>,
          },
          { id: "status", header: "Status", stacked: "hidden", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
          {
            id: "amount",
            header: "Amount and receipt",
            align: "end",
            stacked: "end",
            cell: (payment) => <AmountCell payment={payment} timeZone={timeZone} />,
          },
        ]}
      />
    </LinkedSection>
  );
}

type PastMembershipsProps = {
  memberships: readonly PastMembership[];
  /** For somebody without a membership now, who has nothing newer to read. */
  startsOpen: boolean;
  timeZone: string;
  now: Date;
};

export function PastMemberships({ memberships, startsOpen, timeZone, now }: PastMembershipsProps) {
  if (memberships.length === 0) return null;
  return (
    <Fold title="Past memberships" note={countText(memberships.length, "membership", "memberships")} startsOpen={startsOpen}>
      <DataTable
        label="Your past memberships"
        look="rows"
        headless
        rows={memberships}
        rowKey={(membership) => membership.id}
        columns={[
          {
            id: "membership",
            header: "Membership",
            grow: true,
            cell: (membership) => (
              <div className="leading-snug">
                <p className="font-semibold">{membership.planName}</p>
                <p className={DETAIL}>{pastPeriodText(membership, timeZone, now)}</p>
              </div>
            ),
          },
          {
            id: "status",
            header: "Status",
            align: "end",
            stacked: "end",
            cell: (membership) => <MembershipStatusBadge status={membership.status} />,
          },
        ]}
      />
    </Fold>
  );
}
