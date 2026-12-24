import "server-only";
import {
  EmailDeliveryError,
  freezeApprovedEmail,
  freezeRejectedEmail,
  membershipEndingEmail,
  partnerJoinedEmail,
  partnerLeftEmail,
  partnerSeatEndedEmail,
  paymentReceiptEmail,
  sendEmail,
  type EmailContent,
} from "@/lib/email";
import { env } from "@/lib/env";
import { receiptPath } from "@/lib/memberships-ui/display";
import type { NotificationEvent } from "./events";

export type { NotificationEvent, NotificationKind, NotificationRecipient } from "./events";

function buildEmail(event: NotificationEvent): EmailContent {
  const common = {
    name: event.recipient.name,
    timeZone: event.timeZone,
    url: `${env.BETTER_AUTH_URL}/account/membership`,
  };

  switch (event.kind) {
    case "freeze_approved":
      return freezeApprovedEmail({ ...common, planName: event.planName, freeze: event.freeze, newEnd: event.newEnd });
    case "freeze_rejected":
      return freezeRejectedEmail({ ...common, freeze: event.freeze, reason: event.reason, currentEnd: event.currentEnd });
    case "partner_seat_ended":
      return partnerSeatEndedEmail({ ...common, reason: event.reason, ownerName: event.ownerName, planName: event.planName });
    case "partner_left":
      return partnerLeftEmail({
        ...common,
        partnerName: event.partnerName,
        planName: event.planName,
        newPartnerFrom: event.newPartnerFrom,
      });
    case "partner_joined":
      return partnerJoinedEmail({ ...common, partnerName: event.partnerName, planName: event.planName });
    case "payment_receipt":
      return paymentReceiptEmail({
        name: common.name,
        timeZone: common.timeZone,
        receiptUrl: `${env.BETTER_AUTH_URL}${receiptPath(event.paymentId)}`,
        receiptNumber: event.paymentId,
        planName: event.planName,
        amountCents: event.amountCents,
        currency: event.currency,
        method: event.method,
        paidAt: event.paidAt,
        periodStart: event.periodStart,
        periodEnd: event.periodEnd,
        membershipPeriodStart: event.membershipPeriodStart,
      });
    case "membership_ending":
      return event.seat === "owner"
        ? membershipEndingEmail({ ...common, seat: "owner", planName: event.planName, periodEnd: event.periodEnd })
        : membershipEndingEmail({
            ...common,
            seat: "partner",
            ownerName: event.ownerName,
            planName: event.planName,
            periodEnd: event.periodEnd,
          });
    default:
      return event satisfies never;
  }
}

function logNotSent(kind: string, error: unknown): void {
  console.error(`[notify] ${kind} not sent`, { name: error instanceof Error ? error.name : typeof error });
}

/**
 * Sends the email for a notification event. Call it after the change has committed: it never throws,
 * and returns whether the email was sent. A delivery failure is logged once by the email sender
 * (with the event's `kind`); a failure to build the email is a bug and is logged here. Neither log
 * line holds an address, a name or a link.
 */
export async function notify(event: NotificationEvent): Promise<boolean> {
  const { kind } = event;

  let content: EmailContent;
  try {
    content = buildEmail(event);
  } catch (error) {
    logNotSent(kind, error);
    return false;
  }

  try {
    await sendEmail({ to: event.recipient.email, ...content }, { kind });
    return true;
  } catch (error) {
    if (error instanceof EmailDeliveryError) return false;
    logNotSent(kind, error);
    return false;
  }
}
