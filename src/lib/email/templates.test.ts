import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/brand";
import {
  alreadyRegisteredEmail,
  membershipInviteEmail,
  passwordResetEmail,
  render,
  trainerInviteEmail,
  verificationEmail,
} from "./templates";

const url = "https://fitgate.app/verify?token=abc&callbackURL=%2Faccount";

describe("email templates", () => {
  it("include the link in text and HTML, escaped in HTML", () => {
    const email = verificationEmail({ name: "Sam", url, expiresInMinutes: 60 });
    expect(email.text).toContain(url);
    expect(email.html).toContain('href="https://fitgate.app/verify?token=abc&amp;callbackURL=%2Faccount"');
    expect(email.text).toContain("1 hour");
  });

  it("escape user-supplied names in HTML", () => {
    const email = passwordResetEmail({ name: '<img src=x onerror="alert(1)">', url, expiresInMinutes: 60 });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("fall back to a neutral greeting without a name", () => {
    expect(alreadyRegisteredEmail({ name: "  ", resetUrl: url }).text.startsWith("Hi,\n")).toBe(true);
  });

  it("format the trainer invite expiry in the gym time zone", () => {
    const email = trainerInviteEmail({
      url,
      expiresAt: new Date("2026-07-01T21:30:00Z"),
      timeZone: "Asia/Beirut",
    });
    expect(email.text).toContain("2 July 2026 at 00:30");
  });

  it("name the inviter and plan in the membership invite, escaped in HTML, with the expiry in the gym time zone", () => {
    const email = membershipInviteEmail({
      url,
      inviterName: " <b>Sam</b> ",
      planName: "Couples Premium",
      expiresAt: new Date("2026-12-09T08:00:00Z"),
      timeZone: "Asia/Beirut",
    });
    expect(email.subject).toBe(`You're invited to share a ${APP_NAME} membership`);
    expect(email.text).toContain(`<b>Sam</b> invited you to share their Couples Premium membership at ${APP_NAME}.`);
    expect(email.text).toContain("9 December 2026 at 10:00");
    expect(email.text).toContain(url);
    expect(email.html).not.toContain("<b>Sam</b>");
    expect(email.html).toContain("&lt;b&gt;Sam&lt;/b&gt; invited you");
  });
});

describe("render details block", () => {
  const layout = {
    subject: "Subject",
    paragraphs: ["Intro."],
    action: { label: "Open", url: "https://fitgate.app/account" },
    footer: "Footer.",
  };

  it("renders label and value lines in text and a two-column table in HTML, escaped", () => {
    const email = render({ ...layout, details: [["Plan", "<b>Gold</b>"], ["Amount", "US$10.00"]] });
    expect(email.text).toBe(
      ["Hi,", "", "Intro.", "", "Plan: <b>Gold</b>", "Amount: US$10.00", "", "Open: https://fitgate.app/account", "", "Footer.", "", `— ${APP_NAME}`].join("\n"),
    );
    expect(email.html).toContain("<table");
    expect(email.html).toContain(">Plan</th>");
    expect(email.html).toContain(">&lt;b&gt;Gold&lt;/b&gt;</td>");
    expect(email.html).not.toContain("<b>Gold</b>");
  });

  it("changes nothing without details", () => {
    const withoutDetails = render(layout);
    expect(withoutDetails).toEqual(render({ ...layout, details: [] }));
    expect(withoutDetails.html).not.toContain("<table");
    expect(withoutDetails.text).toBe(
      ["Hi,", "", "Intro.", "", "Open: https://fitgate.app/account", "", "Footer.", "", `— ${APP_NAME}`].join("\n"),
    );
  });
});
