import { DataTable } from "@/components/data-table";
import { SectionHeader } from "@/components/page-header";
import { ReceiptLink } from "@/components/receipt-link";
import { MembershipStatusBadge, PaymentStatusBadge, StatusBadge } from "@/components/status-badge";
import { formatDay, pastPeriodText, paymentCoversText, receiptLinkContext } from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import type { MyPayment, PastMembership } from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";

function PastStatusBadge({ status }: { status: PastMembership["status"] }) {
  return status === "LEFT" ? <StatusBadge tone="stopped">Left</StatusBadge> : <MembershipStatusBadge status={status} />;
}

export function PaymentHistory({ payments, timeZone }: { payments: readonly MyPayment[]; timeZone: string }) {
  if (payments.length === 0) return null;
  return (
    <section id="payments">
      <SectionHeader title="Payments" />
      <DataTable
        label="Your payments"
        rows={payments}
        rowKey={(payment) => payment.id}
        columns={[
          {
            id: "paid",
            header: "Paid",
            cell: (payment) => (payment.paidAt ? formatDay(payment.paidAt, timeZone) : "—"),
          },
          {
            id: "plan",
            header: "Plan",
            grow: true,
            cell: (payment) => (
              <>
                <p className="font-medium">{payment.planName ?? "—"}</p>
                <p className="text-muted-foreground">{PAYMENT_METHOD_LABELS[payment.method]}</p>
              </>
            ),
          },
          {
            id: "amount",
            header: "Amount",
            cell: (payment) => (
              <>
                <p>{formatMoney(payment.amountCents, payment.currency)}</p>
                {payment.amountRefundedCents > 0 ? (
                  <p className="text-muted-foreground">Refunded {formatMoney(payment.amountRefundedCents, payment.currency)}</p>
                ) : null}
              </>
            ),
          },
          { id: "status", header: "Status", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
          {
            id: "covers",
            header: "Covers",
            cell: (payment) =>
              payment.periodStart && payment.periodEnd
                ? paymentCoversText({ periodStart: payment.periodStart, periodEnd: payment.periodEnd }, payment.membershipPeriodStart, timeZone)
                : null,
          },
          {
            id: "receipt",
            header: "Receipt",
            hideHeader: true,
            align: "end",
            cell: (payment) =>
              hasReceipt(payment) ? <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone)} /> : null,
          },
        ]}
      />
    </section>
  );
}

export function PastMemberships({ memberships, timeZone, now }: { memberships: readonly PastMembership[]; timeZone: string; now: Date }) {
  if (memberships.length === 0) return null;
  return (
    <section>
      <SectionHeader title="Past memberships" />
      <DataTable
        label="Your past memberships"
        rows={memberships}
        rowKey={(membership) => membership.id}
        columns={[
          {
            id: "plan",
            header: "Plan",
            grow: true,
            cell: (membership) => <p className="font-medium">{membership.planName}</p>,
          },
          { id: "status", header: "Status", cell: (membership) => <PastStatusBadge status={membership.status} /> },
          {
            id: "ended",
            header: "Ended",
            cell: (membership) => (membership.endedAt ? formatDay(membership.endedAt, timeZone) : "—"),
          },
          { id: "period", header: "Period", cell: (membership) => pastPeriodText(membership, timeZone, now) },
        ]}
      />
    </section>
  );
}
