import { describe, expect, it } from "vitest";
import { FreezeStatus, InviteStatus, MembershipStatus, PaymentStatus } from "@/generated/prisma/enums";
import { byAttr, classesOf, elements, find, renderMarkup, textOf } from "../../tests/support/markup";
import { FreezeStatusBadge, InviteStatusBadge, MembershipStatusBadge, PaymentStatusBadge } from "./status-badge";
import type { StatusTone } from "./status-badge";

/** The background and text tokens of each look; a stopped one is as grey as one that is over. */
const COLORS: Record<StatusTone, string> = {
  good: "good",
  ice: "ice",
  problem: "problem",
  waiting: "waiting",
  over: "over",
  stopped: "over",
  refunded: "refunded",
};

function expectDisplay(element: Parameters<typeof renderMarkup>[0], label: string, tone: StatusTone) {
  const [badge] = elements(renderMarkup(element));
  expect(textOf(badge)).toBe(label);
  expect(classesOf(badge)).toEqual(expect.arrayContaining([`bg-status-${COLORS[tone]}`, `text-status-${COLORS[tone]}-foreground`]));
  // Forced colours drop the background, so the edge is what is left.
  expect(classesOf(badge)).toEqual(expect.arrayContaining(["border", "border-transparent"]));
  expect(find(badge, byAttr("data-slot", "status-sign"))?.attrs["aria-hidden"]).toBe("true");
}

describe("FreezeStatusBadge", () => {
  const expected: Record<FreezeStatus, [string, StatusTone]> = {
    REQUESTED: ["Pending", "waiting"],
    APPROVED: ["Approved", "ice"],
    COMPLETED: ["Completed", "good"],
    REJECTED: ["Rejected", "over"],
    CANCELLED: ["Cancelled", "stopped"],
  };

  it.each(Object.values(FreezeStatus))("shows %s with its label and look", (status) => {
    const [label, tone] = expected[status];
    expectDisplay(<FreezeStatusBadge status={status} />, label, tone);
  });
});

describe("PaymentStatusBadge", () => {
  const expected: Record<PaymentStatus, [string, StatusTone]> = {
    SUCCEEDED: ["Paid", "good"],
    PARTIALLY_REFUNDED: ["Partly refunded", "refunded"],
    REFUNDED: ["Refunded", "refunded"],
    VOIDED: ["Voided", "stopped"],
    PENDING: ["Pending", "waiting"],
    FAILED: ["Failed", "problem"],
    DISPUTED: ["Disputed", "problem"],
  };

  it.each(Object.values(PaymentStatus))("shows %s with its label and look", (status) => {
    const [label, tone] = expected[status];
    expectDisplay(<PaymentStatusBadge status={status} />, label, tone);
  });
});

describe("MembershipStatusBadge", () => {
  const expected: Record<MembershipStatus, [string, StatusTone]> = {
    ACTIVE: ["Active", "good"],
    FROZEN: ["Frozen", "ice"],
    PAST_DUE: ["Past due", "problem"],
    EXPIRED: ["Expired", "over"],
    CANCELLED: ["Cancelled", "stopped"],
  };

  it.each(Object.values(MembershipStatus))("shows %s with its label and look", (status) => {
    const [label, tone] = expected[status];
    expectDisplay(<MembershipStatusBadge status={status} />, label, tone);
  });

  it("shows a pack without credits as over", () => {
    expectDisplay(<MembershipStatusBadge status="USED_UP" />, "Used up", "over");
  });

  it("leaves only the word Active to screen readers in a stacked list, and keeps it on paper", () => {
    const word = (status: MembershipStatus, inRow = true) =>
      find(renderMarkup(<MembershipStatusBadge status={status} inRow={inRow} />), (element) =>
        classesOf(element).includes("not-print:@max-2xl/data-table:sr-only"),
      );
    expect(textOf(word("ACTIVE")!)).toBe("Active");
    expect(word("ACTIVE", false)).toBeUndefined();
    for (const status of Object.values(MembershipStatus).filter((name) => name !== "ACTIVE")) expect(word(status)).toBeUndefined();
  });

  it("does the same on a phone in rows that aren't a table's", () => {
    const word = (status: MembershipStatus) =>
      find(renderMarkup(<MembershipStatusBadge status={status} inRow="phone" />), (element) =>
        classesOf(element).includes("not-print:max-md:sr-only"),
      );
    expect(textOf(word("ACTIVE")!)).toBe("Active");
    for (const status of Object.values(MembershipStatus).filter((name) => name !== "ACTIVE")) expect(word(status)).toBeUndefined();
  });
});

describe("InviteStatusBadge", () => {
  const expected: Record<InviteStatus, [string, StatusTone]> = {
    PENDING: ["Pending", "waiting"],
    ACCEPTED: ["Accepted", "good"],
    REVOKED: ["Withdrawn", "stopped"],
    EXPIRED: ["Expired", "over"],
  };

  it.each(Object.values(InviteStatus))("shows %s with its label and look", (status) => {
    const [label, tone] = expected[status];
    expectDisplay(<InviteStatusBadge status={status} />, label, tone);
  });
});
