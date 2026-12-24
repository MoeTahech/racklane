import "server-only";
import { APP_NAME } from "@/lib/brand";
import {
  formatDay,
  formatPeriodEnd,
  formatPeriodEndDay,
  freezeDaysText,
  receiptLines,
  type ReceiptFields,
} from "@/lib/memberships-ui/display";
import { render, type EmailContent } from "./templates";

const ACTION_LABEL = "Open your membership";
const RECEIPT_ACTION_LABEL = "View and print receipt";
const FOOTER = `You get this email about a membership on your ${APP_NAME} account.`;
const NO_ACCESS_LINE = "You no longer have access through this membership. You can join another membership at the front desk.";

type Freeze = { startsAt: Date; endsAt: Date };

type Recipient = {
  /** The recipient's name. */
  name: string;
  /** The gym's time zone. */
  timeZone: string;
};

type Common = Recipient & {
  /** The plain link to the membership page. */
  url: string;
};

type Content = { subject: string; paragraphs: string[]; details?: readonly (readonly [string, string])[] };

function layout(common: Common, content: Content): EmailContent {
  return render({ ...content, name: common.name, action: { label: ACTION_LABEL, url: common.url }, footer: FOOTER });
}

export function freezeApprovedEmail(input: Common & { planName: string; freeze: Freeze; newEnd: Date }): EmailContent {
  return layout(input, {
    subject: "Your freeze is approved",
    paragraphs: [
      `Your ${input.planName} freeze is approved for ${freezeDaysText(input.freeze, input.timeZone)}. You can't check in on those days.`,
      `The last day of your membership is now ${formatPeriodEnd(input.newEnd, input.timeZone)}.`,
    ],
  });
}

export function freezeRejectedEmail(
  input: Common & { freeze: Freeze; reason?: string | null; currentEnd: Date },
): EmailContent {
  const reason = input.reason?.trim();
  return layout(input, {
    subject: "Your freeze request wasn't approved",
    paragraphs: [
      `Your freeze request for ${freezeDaysText(input.freeze, input.timeZone)} wasn't approved.`,
      ...(reason ? [`Reason: ${reason}`] : []),
      `The last day of your membership is still ${formatPeriodEnd(input.currentEnd, input.timeZone)}.`,
    ],
  });
}

export type PartnerSeatEndedReason = "removed_by_owner" | "removed_by_gym" | "plan_changed";

export function partnerSeatEndedEmail(
  input: Common & { reason: PartnerSeatEndedReason; ownerName: string; planName: string },
): EmailContent {
  const owner = input.ownerName.trim();
  const reasonLine = {
    removed_by_owner: `${owner} removed you from their ${input.planName} membership.`,
    removed_by_gym: `The gym removed you from the ${input.planName} membership you shared with ${owner}.`,
    plan_changed: `${owner}'s membership was changed to another plan at the front desk, so your partner seat ended today.`,
  }[input.reason];

  return layout(input, { subject: "Your shared membership has ended", paragraphs: [reasonLine, NO_ACCESS_LINE] });
}

export function partnerLeftEmail(
  input: Common & { partnerName: string; planName: string; newPartnerFrom: Date | null },
): EmailContent {
  return layout(input, {
    subject: "Your partner left your membership",
    paragraphs: [
      `${input.partnerName.trim()} left your ${input.planName} membership.`,
      ...(input.newPartnerFrom ? [`You can invite a new partner from ${formatDay(input.newPartnerFrom, input.timeZone)}.`] : []),
    ],
  });
}

export function partnerJoinedEmail(input: Common & { partnerName: string; planName: string }): EmailContent {
  return layout(input, {
    subject: "Your partner joined your membership",
    paragraphs: [`${input.partnerName.trim()} accepted your invite and joined your ${input.planName} membership.`],
  });
}

/**
 * The payment receipt; its lines come from `receiptLines`, which the receipt page shares. Its
 * button leads to that page instead of the membership page.
 */
export function paymentReceiptEmail(
  input: Recipient &
    ReceiptFields & {
      /** The plain link to the printable receipt (`receiptPath`): the payment id only, no token or query string. */
      receiptUrl: string;
    },
): EmailContent {
  return render({
    subject: "Your payment receipt",
    name: input.name,
    paragraphs: ["We recorded your payment. Keep this email as your receipt."],
    details: receiptLines(input, input.timeZone),
    action: { label: RECEIPT_ACTION_LABEL, url: input.receiptUrl },
    footer: FOOTER,
  });
}

export function membershipEndingEmail(
  input: Common & { planName: string; periodEnd: Date } & (
      | { seat: "owner" }
      | { seat: "partner"; ownerName: string }
    ),
): EmailContent {
  const end = formatPeriodEnd(input.periodEnd, input.timeZone);
  const paragraph =
    input.seat === "owner"
      ? `The last day of your ${input.planName} membership is ${end}. To keep access, renew at the front desk before then.`
      : `The last day of the ${input.planName} membership you share with ${input.ownerName.trim()} is ${end}. ${input.ownerName.trim()} can renew it at the front desk.`;

  return layout(input, {
    subject: `Your membership ends on ${formatPeriodEndDay(input.periodEnd, input.timeZone)}`,
    paragraphs: [paragraph],
  });
}
