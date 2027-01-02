import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { FreezeStatus, InviteStatus, MembershipStatus, PaymentStatus } from "@/generated/prisma/client";
import { StatusSign, type StatusTone } from "./status-sign";

export type { StatusTone };

type StatusDisplay = { tone: StatusTone; label: string };

/** Status label: a sign and always a word, so neither the color nor the sign is the only signal. */
export function StatusBadge({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <Badge variant={`status-${tone}`}>
      <StatusSign tone={tone} />
      {children}
    </Badge>
  );
}

/** `LEFT` isn't stored: a partner whose seat ended while the membership went on. */
const MEMBERSHIP_STATUS: Record<MembershipStatus | "LEFT", StatusDisplay> = {
  ACTIVE: { tone: "good", label: "Active" },
  PAST_DUE: { tone: "problem", label: "Past due" },
  FROZEN: { tone: "ice", label: "Frozen" },
  CANCELLED: { tone: "stopped", label: "Cancelled" },
  EXPIRED: { tone: "over", label: "Expired" },
  LEFT: { tone: "stopped", label: "Left" },
};

/** The badge's label, for places that name a status without the pill (e.g. "Stored as Active"). */
export function membershipStatusLabel(status: MembershipStatus): string {
  return MEMBERSHIP_STATUS[status].label;
}

export function MembershipStatusBadge({ status }: { status: MembershipStatus | "LEFT" }) {
  const { tone, label } = MEMBERSHIP_STATUS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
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
