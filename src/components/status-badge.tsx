import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { FreezeStatus, InviteStatus, MembershipStatus, PaymentStatus } from "@/generated/prisma/client";
import { cn } from "@/lib/utils";
import { StatusSign, type StatusTone } from "./status-sign";

export type { StatusTone };

type StatusDisplay = { tone: StatusTone; label: string };

/** Where a label is only its sign: in a `DataTable` while it is stacked, or anywhere on a phone. */
const SIGN_ONLY = {
  stacked: {
    badge: "relative not-print:@max-2xl/data-table:w-6.5 not-print:@max-2xl/data-table:rounded-full not-print:@max-2xl/data-table:p-0",
    word: "not-print:@max-2xl/data-table:sr-only",
  },
  phone: {
    badge: "relative not-print:max-md:w-6.5 not-print:max-md:rounded-full not-print:max-md:p-0",
    word: "not-print:max-md:sr-only",
  },
};

type SignOnly = keyof typeof SIGN_ONLY;

/**
 * Status label: a sign and always a word, so neither the color nor the sign is the only signal. `signOnly` leaves the word
 * to screen readers where a list has little room; the sign has its own shape, and paper keeps the word.
 */
export function StatusBadge({ tone, signOnly, children }: { tone: StatusTone; signOnly?: SignOnly; children: ReactNode }) {
  return (
    <Badge variant={`status-${tone}`} className={cn(signOnly && SIGN_ONLY[signOnly].badge)}>
      <StatusSign tone={tone} />
      {signOnly ? <span className={SIGN_ONLY[signOnly].word}>{children}</span> : children}
    </Badge>
  );
}

/** What a membership's label can say. `LEFT`: a partner whose seat ended while the membership went on. `USED_UP`: `isUsedUp`. */
export type ShownMembershipStatus = MembershipStatus | "LEFT" | "USED_UP";

const MEMBERSHIP_STATUS: Record<ShownMembershipStatus, StatusDisplay> = {
  ACTIVE: { tone: "good", label: "Active" },
  PAST_DUE: { tone: "problem", label: "Past due" },
  FROZEN: { tone: "ice", label: "Frozen" },
  CANCELLED: { tone: "stopped", label: "Cancelled" },
  EXPIRED: { tone: "over", label: "Expired" },
  LEFT: { tone: "stopped", label: "Left" },
  USED_UP: { tone: "over", label: "Used up" },
};

/** The badge's label, for places that name a status without the pill (e.g. "Stored as Active"). */
export function membershipStatusLabel(status: MembershipStatus): string {
  return MEMBERSHIP_STATUS[status].label;
}

/**
 * `inRow`: in a list, where "Active" is the usual case and only its sign shows on a phone. Every other status keeps its word.
 * `phone` is for rows that aren't a `DataTable`'s.
 */
export function MembershipStatusBadge({ status, inRow = false }: { status: ShownMembershipStatus; inRow?: boolean | "phone" }) {
  const { tone, label } = MEMBERSHIP_STATUS[status];
  const place = inRow === "phone" ? "phone" : "stacked";
  return (
    <StatusBadge tone={tone} signOnly={inRow && status === "ACTIVE" ? place : undefined}>
      {label}
    </StatusBadge>
  );
}

const INVITE_STATUS: Record<InviteStatus, StatusDisplay> = {
  PENDING: { tone: "waiting", label: "Pending" },
  ACCEPTED: { tone: "good", label: "Accepted" },
  REVOKED: { tone: "stopped", label: "Withdrawn" },
  EXPIRED: { tone: "over", label: "Expired" },
};

export function InviteStatusBadge({ status }: { status: InviteStatus }) {
  const { tone, label } = INVITE_STATUS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

const FREEZE_STATUS: Record<FreezeStatus, StatusDisplay> = {
  REQUESTED: { tone: "waiting", label: "Pending" },
  APPROVED: { tone: "ice", label: "Approved" },
  COMPLETED: { tone: "good", label: "Completed" },
  REJECTED: { tone: "over", label: "Rejected" },
  CANCELLED: { tone: "stopped", label: "Cancelled" },
};

export function FreezeStatusBadge({ status }: { status: FreezeStatus }) {
  const { tone, label } = FREEZE_STATUS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

const PAYMENT_STATUS: Record<PaymentStatus, StatusDisplay> = {
  SUCCEEDED: { tone: "good", label: "Paid" },
  PARTIALLY_REFUNDED: { tone: "refunded", label: "Partly refunded" },
  REFUNDED: { tone: "refunded", label: "Refunded" },
  VOIDED: { tone: "stopped", label: "Voided" },
  PENDING: { tone: "waiting", label: "Pending" },
  FAILED: { tone: "problem", label: "Failed" },
  DISPUTED: { tone: "problem", label: "Disputed" },
};

/** The badge's label, for places that name a payment status without the pill (e.g. a filter option). */
export function paymentStatusLabel(status: PaymentStatus): string {
  return PAYMENT_STATUS[status].label;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const { tone, label } = PAYMENT_STATUS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
