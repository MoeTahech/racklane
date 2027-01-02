import { notFound } from "next/navigation";
import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { DataTable } from "@/components/data-table";
import type { DetailItem } from "@/components/detail-list";
import { EmptyState } from "@/components/empty-state";
import { Fold } from "@/components/fold";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { PageColumns, PageSections } from "@/components/page-parts";
import { PaymentAmountCell, PaymentNotes } from "@/components/payment-cells";
import { ReceiptLink } from "@/components/receipt-link";
import { MembershipStatusBadge, PaymentStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { ROLE_LABELS } from "@/lib/auth/constants";
import { requirePageUser } from "@/lib/auth/session";
import { countText } from "@/lib/found-text";
import {
  formatDay,
  pastPeriodText,
  planPriceText,
  receiptLinkContext,
  recordPaymentNotice,
  shortenedPayments,
} from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS, TRIAL_KIND_LABELS } from "@/lib/memberships-ui/labels";
import { remainingDaysText } from "@/lib/memberships-ui/messages";
import { formatMoney } from "@/lib/money";
import {
  getMemberDetail,
  MEMBER_PAYMENTS_LIMIT,
  type AdminMembershipSummary,
  type AdminPaymentListItem,
  type MemberDetail,
  type OpenBaseView,
} from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";
import { DetailsSection } from "../../details-section";
import { ExtendButton } from "../../memberships/extend-panel";
import { CurrentMembership } from "./current-membership";
import { RecordPaymentButton, type RecordPaymentPlanOption } from "./record-payment-form";

function membershipHref(membershipId: string): string {
  return `/admin/memberships/${membershipId}`;
}

function openBaseText(openBase: OpenBaseView | null): string {
  if (!openBase) return "No gym membership is running.";
  if (openBase.seatRole === "PARTNER") return `Running now: ${openBase.planName}, as the partner on someone else's membership.`;
  return `Running now: ${openBase.planName}, ${remainingDaysText(openBase)}.`;
}

/** The running gym membership the page's main button extends; the read model offers an extension only to its owner. */
function mainExtension(detail: MemberDetail): AdminMembershipSummary | null {
  return detail.memberships.find((m) => m.plan.type === "BASE" && m.extension !== null) ?? null;
}

/** Extend is the main button while there is something to extend, else starting a membership is. */
function MemberActions({ detail }: { detail: MemberDetail }) {
  const { member, timeZone, recordPayment } = detail;
  const extendable = mainExtension(detail);
  const plans: RecordPaymentPlanOption[] = recordPayment.plans.map((plan) => ({
    id: plan.id,
    label: `${plan.name} · ${planPriceText(plan)}`,
    priceCents: plan.priceCents,
    currency: plan.currency,
    notice: recordPaymentNotice(plan, recordPayment.openBase),
  }));
  return (
    <>
      {extendable?.extension ? (
        <ExtendButton
          membershipId={extendable.id}
          planName={extendable.plan.name}
          payer={member}
          extension={extendable.extension}
          timeZone={timeZone}
        />
      ) : null}
      {recordPayment.allowed ? (
        <RecordPaymentButton
          userId={member.id}
          plans={plans}
          payer={member}
          label={extendable ? "Change or add plan" : "Start a membership"}
          variant={extendable ? "outline" : "default"}
          description={`${member.name}. ${openBaseText(recordPayment.openBase)}`}
        />
      ) : null}
    </>
  );
}

function Current({ detail, now }: { detail: MemberDetail; now: Date }) {
  const running = detail.memberships.filter((m) => m.past === null);
  const extendedAbove = mainExtension(detail)?.id;
  if (running.length === 0) {
    return (
      <EmptyState
        headingLevel={2}
        title="No membership running"
        description={detail.recordPayment.allowed ? "Start one when they pay at the front desk." : undefined}
      />
    );
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-3.5">
      {running.map((m) => (
        <CurrentMembership
          key={m.id}
          membership={m}
          member={detail.member}
          extendedAbove={m.id === extendedAbove}
          timeZone={detail.timeZone}
          now={now}
        />
      ))}
    </div>
  );
}

function paidOn(payment: AdminPaymentListItem, timeZone: string): string {
  return payment.paidAt ? formatDay(payment.paidAt, timeZone) : "Not paid";
}

function Payments({ payments, timeZone, memberName }: { payments: readonly AdminPaymentListItem[]; timeZone: string; memberName: string }) {
  return (
    <section>
      <SectionHeader title="Payments" />
      {payments.length === 0 ? (
        <EmptyState title="No payments yet" />
      ) : (
        <DataTable
          label={`Payments of ${memberName}`}
          look="rows"
          rows={payments}
          shortened={shortenedPayments(payments.length, MEMBER_PAYMENTS_LIMIT)}
          rowKey={(payment) => payment.id}
          columns={[
            { id: "date", header: "Date", stacked: "hidden", cell: (payment) => paidOn(payment, timeZone) },
            {
              id: "plan",
              header: "Plan",
              grow: true,
              cell: (payment) => (
                <>
                  <p className="font-medium">
                    {payment.membershipId ? (
                      <TextLink href={membershipHref(payment.membershipId)} className="text-foreground no-underline hover:underline">
                        {payment.planName ?? "Membership"}
                      </TextLink>
                    ) : (
                      (payment.planName ?? "No plan")
                    )}
                    <span className="@2xl/data-table:hidden">, {formatMoney(payment.amountCents, payment.currency)}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {PAYMENT_METHOD_LABELS[payment.method]}
                    <span className="@2xl/data-table:hidden">, {paidOn(payment, timeZone)}</span>
                  </p>
                  {payment.amountRefundedCents > 0 ? (
                    <p className="text-sm text-muted-foreground @2xl/data-table:hidden">
                      {formatMoney(payment.amountRefundedCents, payment.currency)} back
                    </p>
                  ) : null}
                  <PaymentNotes payment={payment} />
                </>
              ),
            },
            { id: "status", header: "Status", stacked: "end", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
            { id: "amount", header: "Amount", align: "end", stacked: "hidden", cell: (payment) => <PaymentAmountCell payment={payment} /> },
            {
              id: "receipt",
              header: "Receipt",
              hideHeader: true,
              cell: (payment) =>
                hasReceipt(payment) ? <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone)} /> : null,
            },
          ]}
        />
      )}
    </section>
  );
}

/** Folded while something runs; without that there is nothing newer to read. */
function EarlierMemberships({ detail, now }: { detail: MemberDetail; now: Date }) {
  const { member, timeZone } = detail;
  const earlier = detail.memberships.flatMap((m) => (m.past ? [{ ...m, past: m.past }] : []));
  if (earlier.length === 0) return null;
  return (
    <Fold
      flush
      title="Earlier memberships"
      note={countText(earlier.length, "membership", "memberships")}
      startsOpen={earlier.length === detail.memberships.length}
    >
      <DataTable
        label={`Earlier memberships of ${member.name}`}
        look="rows"
        rows={earlier}
        rowKey={(m) => m.id}
        columns={[
          {
            id: "plan",
            header: "Plan",
            grow: true,
            cell: (m) => (
              <>
                <p className="font-semibold">
                  <TextLink href={membershipHref(m.id)} className="text-foreground no-underline hover:underline">
                    {m.plan.name}
                    <span className="sr-only">, {pastPeriodText(m.past, timeZone, now)}</span>
                  </TextLink>
                </p>
                <p className="text-sm text-muted-foreground">{pastPeriodText(m.past, timeZone, now)}</p>
                {m.seat.role === "PARTNER" ? <p className="text-sm text-muted-foreground">Partner of {m.owner.name}</p> : null}
                {m.creditBalance !== null ? <p className="text-sm text-muted-foreground">Credits left: {m.creditBalance}</p> : null}
              </>
            ),
          },
          { id: "status", header: "Status", stacked: "end", cell: (m) => <MembershipStatusBadge status={m.past.status} /> },
        ]}
      />
    </Fold>
  );
}

function detailItems({ member, trialsUsed, timeZone }: MemberDetail): DetailItem[] {
  const items: DetailItem[] = [
    { term: "Joined", value: formatDay(member.createdAt, timeZone) },
    { term: "Email confirmed", value: member.emailVerified ? "Yes" : "No" },
    { term: "Role", value: ROLE_LABELS[member.role] },
    {
      term: "Trials used",
      value: trialsUsed.length === 0 ? "None" : trialsUsed.map((trial) => TRIAL_KIND_LABELS[trial.kind]).join(", "),
    },
  ];
  if (member.anonymized) items.push({ term: "Account", value: "Deleted" });
  return items;
}

/** One member for the admin: what runs now with its main action, payments, earlier memberships and details. */
export async function MemberDetailView({ params }: { params: PageProps<"/admin/members/[userId]">["params"] }) {
  const { userId } = await params;
  await requirePageUser(`/admin/members/${encodeURIComponent(userId)}`, "ADMIN");
  const detail = await getMemberDetail(userId);
  if (!detail) notFound();
  const now = new Date();

  return (
    <ActionResultsProvider>
      <PageHeader
        back={{ href: "/admin/members", label: "All members" }}
        person
        title={detail.member.name}
        description={<span className="text-base wrap-anywhere">{detail.member.email}</span>}
        actions={<MemberActions detail={detail} />}
      />
      <ActionResults />
      <PageSections>
        <Current detail={detail} now={now} />
        <PageColumns aside={<DetailsSection items={detailItems(detail)} />}>
          <Payments payments={detail.payments} timeZone={detail.timeZone} memberName={detail.member.name} />
          <EarlierMemberships detail={detail} now={now} />
        </PageColumns>
      </PageSections>
    </ActionResultsProvider>
  );
}
