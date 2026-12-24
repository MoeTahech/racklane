import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/brand";
import { receiptLines } from "@/lib/memberships-ui/display";
import {
  freezeApprovedEmail,
  freezeRejectedEmail,
  membershipEndingEmail,
  partnerJoinedEmail,
  partnerLeftEmail,
  partnerSeatEndedEmail,
  paymentReceiptEmail,
} from "./notification-templates";
import type { EmailContent } from "./templates";

const timeZone = "Asia/Beirut";
const url = "https://racklane.example.test/account/membership";
const freeze = { startsAt: new Date("2027-01-09T22:00:00Z"), endsAt: new Date("2027-01-17T22:00:00Z") };
const closingEnd = new Date("2027-03-17T21:00:00Z");
const midnightEnd = new Date("2027-03-17T22:00:00Z");
const common = { name: "Sam Rivera", timeZone, url };
const receiptUrl = "https://racklane.example.test/receipts/0197a3c2-1111-7000-8000-000000000001";

function urlsIn(content: EmailContent): string[] {
  const found = (value: string) => value.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
  return [...found(content.text), ...found(content.html)].map((value) => value.replaceAll("&amp;", "&"));
}

describe("freezeApprovedEmail", () => {
  const email = freezeApprovedEmail({ ...common, planName: "3 Months Premium", freeze, newEnd: closingEnd });

  it("names the plan, the freeze days and the new end", () => {
    expect(email.subject).toBe("Your freeze is approved");
    expect(email.text).toContain("Hi Sam Rivera,");
    expect(email.text).toContain(
      "Your 3 Months Premium freeze is approved for 10 to 17 Jan 2027 (8 days). You can't check in on those days.",
    );
    expect(email.text).toContain("The last day of your membership is now 17 Mar 2027, until 23:00.");
    expect(email.html).toContain("10 to 17 Jan 2027 (8 days)");
    expect(email.html).toContain("17 Mar 2027, until 23:00");
  });

  it("says end of day for a midnight end", () => {
    const midnight = freezeApprovedEmail({ ...common, planName: "Plan", freeze, newEnd: midnightEnd });
    expect(midnight.text).toContain("The last day of your membership is now 17 Mar 2027, end of day.");
  });
});

describe("freezeRejectedEmail", () => {
  it("states the request, the reason and the unchanged end", () => {
    const email = freezeRejectedEmail({ ...common, freeze, reason: "Too close to the end of the period.", currentEnd: closingEnd });
    expect(email.subject).toBe("Your freeze request wasn't approved");
    expect(email.text).toContain("Your freeze request for 10 to 17 Jan 2027 (8 days) wasn't approved.");
    expect(email.text).toContain("Reason: Too close to the end of the period.");
    expect(email.text).toContain("The last day of your membership is still 17 Mar 2027, until 23:00.");
  });

  it.each([undefined, null, "", "   "])("leaves the reason line out for %j", (reason) => {
    const email = freezeRejectedEmail({ ...common, freeze, reason, currentEnd: closingEnd });
    expect(email.text).not.toContain("Reason");
    expect(email.html).not.toContain("Reason");
  });

  it("escapes the reason in HTML", () => {
    const email = freezeRejectedEmail({ ...common, freeze, reason: "<b>no</b> & \"never\"", currentEnd: closingEnd });
    expect(email.html).not.toContain("<b>no</b>");
    expect(email.html).toContain("Reason: &lt;b&gt;no&lt;/b&gt; &amp; &quot;never&quot;");
  });
});

describe("partnerSeatEndedEmail", () => {
  const input = { ...common, ownerName: " Alex Owner ", planName: "Couples Premium" };

  it.each([
    ["removed_by_owner", "Alex Owner removed you from their Couples Premium membership."],
    ["removed_by_gym", "The gym removed you from the Couples Premium membership you shared with Alex Owner."],
    [
      "plan_changed",
      "Alex Owner's membership was changed to another plan at the front desk, so your partner seat ended today.",
    ],
  ] as const)("words %s", (reason, line) => {
    const email = partnerSeatEndedEmail({ ...input, reason });
    expect(email.subject).toBe("Your shared membership has ended");
    expect(email.text).toContain(line);
    expect(email.text).toContain(
      "You no longer have access through this membership. You can join another membership at the front desk.",
    );
  });

  it("escapes the owner's name in HTML", () => {
    const email = partnerSeatEndedEmail({ ...input, ownerName: "<i>Alex</i>", reason: "removed_by_owner" });
    expect(email.html).not.toContain("<i>Alex</i>");
    expect(email.html).toContain("&lt;i&gt;Alex&lt;/i&gt; removed you");
  });
});

describe("partnerLeftEmail", () => {
  const input = { ...common, partnerName: " Jo Partner ", planName: "Couples Premium" };

  it("names the partner and when a new one can be invited", () => {
    const email = partnerLeftEmail({ ...input, newPartnerFrom: new Date("2027-01-24T22:00:00Z") });
    expect(email.subject).toBe("Your partner left your membership");
    expect(email.text).toContain("Jo Partner left your Couples Premium membership.");
    expect(email.text).toContain("You can invite a new partner from 25 Jan 2027.");
  });

  it("leaves the cooldown sentence out when there is no date", () => {
    const email = partnerLeftEmail({ ...input, newPartnerFrom: null });
    expect(email.text).toContain("Jo Partner left your Couples Premium membership.");
    expect(email.text).not.toContain("invite a new partner");
    expect(email.html).not.toContain("invite a new partner");
  });

  it("escapes the partner's name in HTML", () => {
    const email = partnerLeftEmail({ ...input, partnerName: "<script>x</script>", newPartnerFrom: null });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;x&lt;/script&gt; left your");
  });
});

describe("partnerJoinedEmail", () => {
  const input = { ...common, partnerName: " Jo Partner ", planName: "Couples Premium" };

  it("names the partner and the plan", () => {
    const email = partnerJoinedEmail(input);
    expect(email.subject).toBe("Your partner joined your membership");
    expect(email.text).toContain("Hi Sam Rivera,");
    expect(email.text).toContain("Jo Partner accepted your invite and joined your Couples Premium membership.");
    expect(email.html).toContain("Jo Partner accepted your invite and joined your Couples Premium membership.");
  });

  it("escapes the partner's name in HTML", () => {
    const email = partnerJoinedEmail({ ...input, partnerName: "<script>x</script>" });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;x&lt;/script&gt; accepted your invite");
  });
});

describe("paymentReceiptEmail", () => {
  const input = {
    name: common.name,
    timeZone,
    receiptUrl,
    receiptNumber: "0197a3c2-1111-7000-8000-000000000001",
    planName: "Monthly Premium",
    amountCents: 4500,
    currency: "USD",
    method: "WHISH" as const,
    paidAt: new Date("2026-12-21T10:30:00Z"),
    periodStart: new Date("2026-12-21T10:30:00Z"),
    periodEnd: new Date("2027-01-20T21:00:00Z"),
    membershipPeriodStart: new Date("2026-12-21T10:30:00Z"),
  };

  it("lists the receipt details in text and as a table in HTML", () => {
    const email = paymentReceiptEmail(input);
    expect(email.subject).toBe("Your payment receipt");
    expect(email.text).toContain("Receipt number: 0197a3c2-1111-7000-8000-000000000001");
    expect(email.text).toContain("Plan: Monthly Premium");
    expect(email.text).toContain("Amount: US$45.00");
    expect(email.text).toContain("Method: Whish");
    expect(email.text).toContain("Paid on: 21 Dec 2026");
    expect(email.text).toContain("Covers: 21 Dec 2026 to 20 Jan 2027");
    expect(email.html).toContain("<table");
    expect(email.html).not.toContain("role=");
    expect(email.html).toContain('<th scope="row" style="padding:4px 16px 4px 0;text-align:left;font-weight:600;vertical-align:top">Amount</th>');
    expect(email.html).toContain(">US$45.00</td>");
  });

  it("starts an extension's covered days the day after the previous end", () => {
    const email = paymentReceiptEmail({
      ...input,
      periodStart: new Date("2027-01-20T21:00:00Z"),
      periodEnd: new Date("2027-02-19T21:00:00Z"),
    });
    expect(email.text).toContain("Covers: 21 Jan to 19 Feb 2027");
  });

  it("leads to the printable receipt instead of the membership page, in text and HTML", () => {
    const email = paymentReceiptEmail(input);
    expect(email.text).toContain(`View and print receipt: ${receiptUrl}`);
    expect(email.html).toContain(`<a href="${receiptUrl}"`);
    expect(email.html).toContain(">View and print receipt</a>");
    for (const content of [email.text, email.html]) {
      expect(content).not.toContain("Open your membership");
      expect(content).not.toContain("/account/membership");
    }
  });

  it("has the receipt page's lines, from the shared receiptLines", () => {
    const email = paymentReceiptEmail(input);
    for (const [term, value] of receiptLines(input, timeZone)) {
      expect(email.text).toContain(`${term}: ${value}`);
    }
  });

  it("shows no reference, note or recorder", () => {
    const email = paymentReceiptEmail(input);
    for (const word of ["Reference", "Note", "Recorded by"]) {
      expect(email.text).not.toContain(word);
      expect(email.html).not.toContain(word);
    }
  });

  it("escapes the plan name in HTML", () => {
    const email = paymentReceiptEmail({ ...input, planName: "<u>Gold</u>" });
    expect(email.html).not.toContain("<u>Gold</u>");
    expect(email.html).toContain("&lt;u&gt;Gold&lt;/u&gt;");
  });
});

describe("membershipEndingEmail", () => {
  it("tells the owner the date and to renew", () => {
    const email = membershipEndingEmail({ ...common, seat: "owner", planName: "3 Months Premium", periodEnd: closingEnd });
    expect(email.subject).toBe("Your membership ends on 17 Mar 2027");
    expect(email.text).toContain(
      "The last day of your 3 Months Premium membership is 17 Mar 2027, until 23:00. To keep access, renew at the front desk before then.",
    );
  });

  it("tells the partner and names the owner", () => {
    const email = membershipEndingEmail({
      ...common,
      seat: "partner",
      ownerName: " Alex Owner ",
      planName: "Couples Premium",
      periodEnd: midnightEnd,
    });
    expect(email.subject).toBe("Your membership ends on 17 Mar 2027");
    expect(email.text).toContain(
      "The last day of the Couples Premium membership you share with Alex Owner is 17 Mar 2027, end of day. Alex Owner can renew it at the front desk.",
    );
  });

  it("names a date, not a number of days", () => {
    const email = membershipEndingEmail({ ...common, seat: "owner", planName: "Plan", periodEnd: closingEnd });
    expect(email.text).not.toMatch(/in \d+ days?/);
  });
});

describe("every notification email", () => {
  const emails: [string, EmailContent][] = [
    ["freeze approved", freezeApprovedEmail({ ...common, planName: "Plan", freeze, newEnd: closingEnd })],
    ["freeze rejected", freezeRejectedEmail({ ...common, freeze, reason: "Because", currentEnd: closingEnd })],
    ["partner seat ended", partnerSeatEndedEmail({ ...common, reason: "removed_by_owner", ownerName: "Alex", planName: "Plan" })],
    ["partner left", partnerLeftEmail({ ...common, partnerName: "Jo", planName: "Plan", newPartnerFrom: closingEnd })],
    ["partner joined", partnerJoinedEmail({ ...common, partnerName: "Jo", planName: "Plan" })],
    ["ending", membershipEndingEmail({ ...common, seat: "owner", planName: "Plan", periodEnd: closingEnd })],
  ];
  const receipt = paymentReceiptEmail({
    name: common.name,
    timeZone,
    receiptUrl,
    receiptNumber: "id",
    planName: "Plan",
    amountCents: 1000,
    currency: "USD",
    method: "CASH",
    paidAt: closingEnd,
    periodStart: closingEnd,
    periodEnd: closingEnd,
    membershipPeriodStart: null,
  });

  it.each(emails)("%s has the membership page as its only URL, behind its button", (_name, email) => {
    const urls = urlsIn(email);
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls)).toEqual(new Set([url]));
    expect(email.text).toContain(`Open your membership: ${url}`);
    expect(email.html).toContain(`href="${url}"`);
    expect(email.html).toContain(">Open your membership</a>");
  });

  it("receipt has the printable receipt as its only URL", () => {
    expect(new Set(urlsIn(receipt))).toEqual(new Set([receiptUrl]));
  });

  it.each([...emails, ["receipt", receipt] as [string, EmailContent]])("%s explains in the footer why it was sent", (_name, email) => {
    const footer = `You get this email about a membership on your ${APP_NAME} account.`;
    expect(email.text).toContain(footer);
    expect(email.html).toContain(footer);
    expect(email.text.endsWith(`— ${APP_NAME}`)).toBe(true);
  });

  it("escapes the recipient's name in HTML", () => {
    const email = membershipEndingEmail({ ...common, name: "<img src=x>", seat: "owner", planName: "Plan", periodEnd: closingEnd });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("Hi &lt;img src=x&gt;,");
  });
});
