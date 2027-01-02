import { IdCardIcon, ReceiptTextIcon, TicketIcon } from "lucide-react";
import { LinkRow, LinkRows } from "@/components/link-rows";
import { MembershipStatusBadge } from "@/components/status-badge";
import { formatDay, lastPayment, membershipLineText } from "@/lib/memberships-ui/display";
import { formatMoney } from "@/lib/money";
import type { MyMembershipsView, MyPayment } from "@/lib/services/memberships/queries";
import { isUsedUp } from "@/lib/services/memberships/rules";

const MEMBERSHIP_PATH = "/account/membership";

function lastPaymentText(payments: readonly MyPayment[], timeZone: string): string | null {
  const last = lastPayment(payments);
  if (!last) return null;
  const amount = formatMoney(last.amountCents, last.currency);
  return `Last one: ${last.paidAt ? `${amount}, ${formatDay(last.paidAt, timeZone)}` : amount}`;
}

type MembershipRowsProps = { view: Pick<MyMembershipsView, "current" | "payments" | "timeZone">; now: Date };

/** Every current membership, the gym membership before add-ons, and the payments, each row leading to the membership page. */
export function MembershipRows({ view: { current: running, payments, timeZone }, now }: MembershipRowsProps) {
  const current = running.toSorted((a, b) => Number(b.plan.type === "BASE") - Number(a.plan.type === "BASE"));
  return (
    <LinkRows>
      {current.length === 0 ? (
        <LinkRow icon={IdCardIcon} title="No membership right now" detail="See the plans and how to join" href={MEMBERSHIP_PATH} />
      ) : (
        current.map((membership) => (
          <LinkRow
            key={membership.id}
            icon={membership.plan.type === "BASE" ? IdCardIcon : TicketIcon}
            title={membership.plan.name}
            detail={membershipLineText(membership, timeZone, now)}
            href={MEMBERSHIP_PATH}
            end={<MembershipStatusBadge status={isUsedUp(membership) ? "USED_UP" : membership.status} inRow="phone" />}
          />
        ))
      )}
      {payments.length > 0 ? (
        <LinkRow
          icon={ReceiptTextIcon}
          title="Payments and receipts"
          detail={lastPaymentText(payments, timeZone)}
          href={`${MEMBERSHIP_PATH}#payments`}
        />
      ) : null}
    </LinkRows>
  );
}
