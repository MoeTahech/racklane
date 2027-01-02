import { describe, expect, it } from "vitest";
import { auditEntryText } from "./audit-text";

const TZ = "Asia/Beirut";
const MEMBERSHIP = {
  payments: [{ id: "payment", currency: "usd" }],
  // 4 to 10 December in Beirut.
  freezes: [{ id: "freeze", startsAt: new Date("2026-12-03T22:00:00.000Z"), endsAt: new Date("2026-12-10T22:00:00.000Z") }],
  timeZone: TZ,
};

type Details = Parameters<typeof auditEntryText>[0]["details"];
const text = (action: string, details: Details = {}, targetId = "membership") =>
  auditEntryText({ action, details, targetId }, MEMBERSHIP);

describe("auditEntryText", () => {
  it.each([
    ["membership.created", "Membership started"],
    ["membership.trial_started", "Trial started"],
    ["membership.partner_joined", "Partner joined"],
    ["membership.partner_left", "Partner left"],
    ["membership.partner_removed", "Partner removed"],
    ["membership_invite.created", "Partner invited"],
    ["membership_invite.accepted", "Invite accepted"],
    ["membership_invite.revoked", "Invite withdrawn"],
  ])("%s → %s", (action, expected) => {
    expect(text(action)).toBe(expected);
  });

  it("names the last day of an extension, the day before a midnight end", () => {
    expect(text("membership.extended", { newEnd: "2027-02-09T20:00:00.000Z" })).toBe("Extended to 9 Feb 2027");
    expect(text("membership.extended", { newEnd: "2027-02-09T22:00:00.000Z" })).toBe("Extended to 9 Feb 2027");
    expect(text("membership.period_rolled_back", { newEnd: "2027-01-09T20:00:00.000Z" })).toBe("End moved back to 9 Jan 2027");
  });

  it("says what a payment was and what went back", () => {
    expect(text("payment.recorded", { method: "CASH", amountCents: 5000, currency: "usd" }, "payment")).toBe("Payment recorded, $50 in cash");
    expect(text("payment.voided", { amountCents: 5000 }, "payment")).toBe("Payment of $50 voided");
    expect(text("payment.refunded", { amountRefundedCents: 1250 }, "payment")).toBe("$12.50 refunded");
  });

  it("names a freeze's days", () => {
    expect(text("membership_freeze.approved", {}, "freeze")).toBe("Freeze approved, 4 to 10 Dec 2026 (7 days)");
    expect(text("membership_freeze.rejected", {}, "gone")).toBe("Freeze rejected");
  });

  it("says why a membership ended when the reason says more", () => {
    expect(text("membership.ended", { via: "switched" })).toBe("Membership ended, changed to another plan");
    expect(text("membership.ended", { via: "overdue" })).toBe("Membership ended");
    expect(text("membership.ended", null)).toBe("Membership ended");
  });

  it("says what happened without details it can't read", () => {
    expect(text("membership.extended", { newEnd: 5 })).toBe("Membership extended");
    expect(text("payment.recorded", { method: "BARTER" }, "payment")).toBe("Payment recorded");
    expect(text("payment.voided", { amountCents: 5000 }, "unknown")).toBe("Payment voided");
    expect(text("payment.refunded", [], "payment")).toBe("Payment refunded");
  });

  it("shows an action it has no words for as it is stored", () => {
    expect(text("membership.something_new")).toBe("membership.something_new");
  });
});
