import type { PaymentMethod } from "@/generated/prisma/client";
import type { PartnerSeatEndedReason } from "@/lib/email";

export type NotificationRecipient = { email: string; name: string };

type EventBase = {
  recipient: NotificationRecipient;
  /** The gym's time zone, from the clock of the transaction that built the event. */
  timeZone: string;
};

type FreezeDates = { startsAt: Date; endsAt: Date };

export type NotificationEvent =
  | (EventBase & { kind: "freeze_approved"; planName: string; freeze: FreezeDates; newEnd: Date })
  | (EventBase & { kind: "freeze_rejected"; freeze: FreezeDates; reason: string | null; currentEnd: Date })
  | (EventBase & { kind: "partner_seat_ended"; reason: PartnerSeatEndedReason; ownerName: string; planName: string })
  | (EventBase & { kind: "partner_left"; partnerName: string; planName: string; newPartnerFrom: Date | null })
  | (EventBase & { kind: "partner_joined"; partnerName: string; planName: string })
  | (EventBase & {
      kind: "payment_receipt";
      paymentId: string;
      planName: string;
      amountCents: number;
      currency: string;
      method: PaymentMethod;
      paidAt: Date;
      periodStart: Date;
      periodEnd: Date;
      membershipPeriodStart: Date | null;
    })
  | (EventBase & { kind: "membership_ending"; planName: string; periodEnd: Date } & (
        | { seat: "owner" }
        | { seat: "partner"; ownerName: string }
      ));

export type NotificationKind = NotificationEvent["kind"];
