import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { deleteMessages, readMessageText, waitForMessages } from "../../../tests/support/mailpit";

const transport = vi.hoisted(() => ({ failure: undefined as (() => Promise<void>) | undefined }));

vi.mock("@/lib/email/transports", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/transports")>();
  return {
    ...actual,
    smtpTransport: (options: Parameters<typeof actual.smtpTransport>[0]) => {
      const real = actual.smtpTransport(options);
      return { send: (email: Parameters<typeof real.send>[0]) => (transport.failure ? transport.failure() : real.send(email)) };
    },
  };
});

import { notify, type NotificationEvent } from "./index";

const timeZone = "Asia/Beirut";
const freeze = { startsAt: new Date("2027-01-09T22:00:00Z"), endsAt: new Date("2027-01-17T22:00:00Z") };
const end = new Date("2027-03-17T21:00:00Z");
const RECEIPT_PAYMENT_ID = "0197a3c2-1111-7000-8000-000000000001";

function eventsFor(recipient: { email: string; name: string }): NotificationEvent[] {
  const base = { recipient, timeZone };
  return [
    { ...base, kind: "freeze_approved", planName: "3 Months Premium", freeze, newEnd: end },
    { ...base, kind: "freeze_rejected", freeze, reason: "Too late", currentEnd: end },
    { ...base, kind: "partner_seat_ended", reason: "removed_by_owner", ownerName: "Alex", planName: "Couples" },
    { ...base, kind: "partner_left", partnerName: "Jo", planName: "Couples", newPartnerFrom: end },
    { ...base, kind: "partner_joined", partnerName: "Jo", planName: "Couples" },
    {
      ...base,
      kind: "payment_receipt",
      paymentId: RECEIPT_PAYMENT_ID,
      planName: "Monthly",
      amountCents: 4500,
      currency: "USD",
      method: "CASH",
      paidAt: end,
      periodStart: end,
      periodEnd: end,
      membershipPeriodStart: null,
    },
    { ...base, kind: "membership_ending", seat: "owner", planName: "Monthly", periodEnd: end },
    { ...base, kind: "membership_ending", seat: "partner", ownerName: "Alex", planName: "Couples", periodEnd: end },
  ];
}

const SUBJECTS: Record<string, string> = {
  freeze_approved: "Your freeze is approved",
  freeze_rejected: "Your freeze request wasn't approved",
  partner_seat_ended: "Your shared membership has ended",
  partner_left: "Your partner left your membership",
  partner_joined: "Your partner joined your membership",
  payment_receipt: "Your payment receipt",
  membership_ending: "Your membership ends on 17 Mar 2027",
};

afterEach(() => {
  transport.failure = undefined;
  vi.restoreAllMocks();
});

describe("notify", () => {
  it.each(eventsFor({ email: "x@example.test", name: "X" }).map((event, index) => [event.kind, index] as const))(
    "delivers a %s email to its recipient (case %#)",
    async (kind, index) => {
      const to = `notify-${randomUUID()}@example.test`;
      const event = eventsFor({ email: to, name: "Sam Rivera" })[index];

      try {
        await expect(notify(event)).resolves.toBe(true);
        const [message] = await waitForMessages(to);
        expect(message.Subject).toBe(SUBJECTS[kind]);
        expect(message.To[0].Address).toBe(to);
        expect(message.From.Address).toBe(env.EMAIL_FROM_ADDRESS);
        const text = await readMessageText(message.ID);
        expect(text).toContain("Hi Sam Rivera,");
        if (kind === "payment_receipt") {
          const receiptUrl = `${env.BETTER_AUTH_URL}/receipts/${RECEIPT_PAYMENT_ID}`;
          expect(new Set(text.match(/https?:\/\/\S+/g))).toEqual(new Set([receiptUrl]));
          expect(text).toContain(`View and print receipt: ${receiptUrl}`);
          expect(text).not.toContain("/account/membership");
        } else {
          expect(text).toContain(`Open your membership: ${env.BETTER_AUTH_URL}/account/membership`);
        }
      } finally {
        await deleteMessages(to);
      }
    },
  );

  it("returns false and never throws when delivery fails, with one log line holding the kind and no address", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const to = `notify-${randomUUID()}@example.test`;
    transport.failure = () => Promise.reject(Object.assign(new Error(`Recipient ${to} refused`), { code: "EENVELOPE", responseCode: 550 }));

    for (const event of eventsFor({ email: to, name: "Sam Rivera" })) {
      logged.mockClear();
      await expect(notify(event)).resolves.toBe(false);
      expect(logged).toHaveBeenCalledTimes(1);
      expect(logged.mock.calls[0][0]).toBe("[email] delivery failed");
      expect(logged.mock.calls[0][1]).toMatchObject({ kind: event.kind, code: "EENVELOPE", responseCode: 550 });
      const output = JSON.stringify(logged.mock.calls);
      expect(output).not.toContain(to);
      expect(output).not.toContain("Sam Rivera");
    }
    expect(await waitForMessages(to, 1, 300)).toHaveLength(0);
  });

  it("returns false and logs one line without personal data when the email can't be built", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const to = `notify-${randomUUID()}@example.test`;
    const [event] = eventsFor({ email: to, name: "Sam Rivera" });
    const broken = { ...event, kind: "freeze_approved", freeze: undefined } as unknown as NotificationEvent;

    await expect(notify(broken)).resolves.toBe(false);

    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0][0]).toBe("[notify] freeze_approved not sent");
    expect(JSON.stringify(logged.mock.calls)).not.toContain(to);
    expect(await waitForMessages(to, 1, 300)).toHaveLength(0);
  });
});
