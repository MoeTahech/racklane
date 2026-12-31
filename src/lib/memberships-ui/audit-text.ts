import { z } from "zod";
import { PaymentMethod } from "@/generated/prisma/enums";
import { formatMoney } from "@/lib/money";
import type { MembershipDetail } from "@/lib/services/memberships/queries";
import { formatPeriodEndDay, freezeDaysText, paidText } from "./display";

type AuditedMembership = {
  payments: readonly Pick<MembershipDetail["payments"][number], "id" | "currency">[];
  freezes: readonly Pick<MembershipDetail["freezes"][number], "id" | "startsAt" | "endsAt">[];
  timeZone: string;
};

type Entry = Pick<MembershipDetail["audit"]["entries"][number], "action" | "targetId" | "details">;

const newEndDetails = z.object({ newEnd: z.iso.datetime() });
const endedDetails = z.object({ via: z.string() });
const recordedDetails = z.object({ method: z.enum(PaymentMethod), amountCents: z.int(), currency: z.string().length(3) });
const voidedDetails = z.object({ amountCents: z.int() });
const refundedDetails = z.object({ amountRefundedCents: z.int() });

/** Why a membership ended, for the ways that say more than "ended". */
const ENDED_BECAUSE: Readonly<Record<string, string>> = {
  switched: ", changed to another plan",
  superseded: ", replaced by a new one",
  voided: ", payment voided",
  refunded: ", payment refunded",
};

const SIMPLE: Readonly<Record<string, string>> = {
  "membership.created": "Membership started",
  "membership.trial_started": "Trial started",
  "membership.partner_joined": "Partner joined",
  "membership.partner_left": "Partner left",
  "membership.partner_removed": "Partner removed",
  "membership_invite.created": "Partner invited",
  "membership_invite.accepted": "Invite accepted",
  "membership_invite.revoked": "Invite withdrawn",
};

const FREEZES: Readonly<Record<string, string>> = {
  "membership_freeze.requested": "Freeze requested",
  "membership_freeze.approved": "Freeze approved",
  "membership_freeze.rejected": "Freeze rejected",
  "membership_freeze.cancelled": "Freeze cancelled",
};

/**
 * An audit row in words, for the membership's history: "Extended to 9 Feb 2027", "Payment recorded, $50 in cash". What
 * a row says comes from its stored details; one that doesn't hold them says what happened without them, and an action
 * without words here shows as it is stored, so no row is ever hidden.
 */
export function auditEntryText({ action, targetId, details }: Entry, { payments, freezes, timeZone }: AuditedMembership): string {
  const simple = SIMPLE[action];
  if (simple) return simple;

  const freezeText = FREEZES[action];
  if (freezeText) {
    const freeze = freezes.find((f) => f.id === targetId);
    return freeze ? `${freezeText}, ${freezeDaysText(freeze, timeZone)}` : freezeText;
  }

  const currency = payments.find((p) => p.id === targetId)?.currency;
  switch (action) {
    case "membership.extended": {
      const parsed = newEndDetails.safeParse(details);
      return parsed.success ? `Extended to ${formatPeriodEndDay(new Date(parsed.data.newEnd), timeZone)}` : "Membership extended";
    }
    case "membership.period_rolled_back": {
      const parsed = newEndDetails.safeParse(details);
      return parsed.success ? `End moved back to ${formatPeriodEndDay(new Date(parsed.data.newEnd), timeZone)}` : "End moved back";
    }
    case "membership.ended": {
      const parsed = endedDetails.safeParse(details);
      return `Membership ended${parsed.success ? (ENDED_BECAUSE[parsed.data.via] ?? "") : ""}`;
    }
    case "payment.recorded": {
      const parsed = recordedDetails.safeParse(details);
      return parsed.success
        ? `Payment recorded, ${paidText(parsed.data.amountCents, parsed.data.currency, parsed.data.method)}`
        : "Payment recorded";
    }
    case "payment.voided": {
      const parsed = voidedDetails.safeParse(details);
      return parsed.success && currency ? `Payment of ${formatMoney(parsed.data.amountCents, currency)} voided` : "Payment voided";
    }
    case "payment.refunded": {
      const parsed = refundedDetails.safeParse(details);
      return parsed.success && currency ? `${formatMoney(parsed.data.amountRefundedCents, currency)} refunded` : "Payment refunded";
    }
    default:
      return action;
  }
}
