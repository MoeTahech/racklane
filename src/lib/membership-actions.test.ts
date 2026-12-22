import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NotificationEvent, NotificationKind } from "@/lib/notifications";
import { deleteMessages, findMessages, waitForMessages } from "../../tests/support/mailpit";

const transport = vi.hoisted(() => ({ before: undefined as ((email: { to: string }) => Promise<void>) | undefined }));

vi.mock("@/lib/email/transports", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/transports")>();
  return {
    ...actual,
    smtpTransport: (options: Parameters<typeof actual.smtpTransport>[0]) => {
      const real = actual.smtpTransport(options);
      return {
        send: async (email: Parameters<typeof real.send>[0]) => {
          await transport.before?.(email);
          return real.send(email);
        },
      };
    },
  };
});

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { deliverNotices, notDeliveredSentence } from "./membership-actions";

const timeZone = "Asia/Beirut";
const freeze = { startsAt: new Date("2027-01-09T22:00:00Z"), endsAt: new Date("2027-01-17T22:00:00Z") };
const end = new Date("2027-03-17T21:00:00Z");

const addresses: string[] = [];

function address(): string {
  const to = `deliver-${randomUUID()}@example.test`;
  addresses.push(to);
  return to;
}

function freezeApproved(email: string): NotificationEvent {
  return { kind: "freeze_approved", recipient: { email, name: "Sam" }, timeZone, planName: "Basic", freeze, newEnd: end };
}

function seatEnded(email: string): NotificationEvent {
  return {
    kind: "partner_seat_ended",
    recipient: { email, name: "Alex" },
    timeZone,
    reason: "removed_by_gym",
    ownerName: "Sam",
    planName: "Couples",
  };
}

afterEach(async () => {
  transport.before = undefined;
  vi.restoreAllMocks();
  await Promise.all(addresses.splice(0).map((to) => deleteMessages(to)));
});

describe("deliverNotices", () => {
  it("returns no kinds when there are no notices", async () => {
    await expect(deliverNotices([])).resolves.toEqual([]);
  });

  it("sends every notice and returns only the kinds whose email failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refused = address();
    const delivered = address();
    transport.before = async (email) => {
      if (email.to === refused) throw Object.assign(new Error("Recipient refused"), { code: "EENVELOPE", responseCode: 550 });
    };

    await expect(deliverNotices([seatEnded(refused), freezeApproved(delivered)])).resolves.toEqual(["partner_seat_ended"]);

    expect(await waitForMessages(delivered)).toHaveLength(1);
    expect(await findMessages(refused)).toHaveLength(0);
  });

  it("starts the second send while the first is still pending", async () => {
    const first = address();
    const second = address();
    const { promise: firstHeld, resolve: releaseFirst } = Promise.withResolvers<void>();
    const { promise: secondStarted, resolve: markSecondStarted } = Promise.withResolvers<void>();
    let firstSent = false;
    transport.before = async (email) => {
      if (email.to === first) {
        await firstHeld;
        firstSent = true;
      } else {
        markSecondStarted();
      }
    };
    let settled = false;
    const delivery = deliverNotices([freezeApproved(first), seatEnded(second)]).finally(() => {
      settled = true;
    });

    await secondStarted;
    expect(firstSent).toBe(false);
    expect(settled).toBe(false);

    releaseFirst();
    await expect(delivery).resolves.toEqual([]);
    expect(await waitForMessages(first)).toHaveLength(1);
    expect(await waitForMessages(second)).toHaveLength(1);
  });
});

describe("notDeliveredSentence", () => {
  it.each<[NotificationKind[], string | null]>([
    [[], null],
    [["freeze_approved"], "The email to the member could not be sent."],
    [["freeze_rejected"], "The email to the member could not be sent."],
    [["payment_receipt"], "The receipt email to the member could not be sent."],
    [["partner_seat_ended"], "The email to the partner could not be sent."],
    [["payment_receipt", "partner_seat_ended"], "The emails to the member and the partner could not be sent."],
    [["partner_seat_ended", "payment_receipt"], "The emails to the member and the partner could not be sent."],
  ])("for %j is %j", (kinds, sentence) => {
    expect(notDeliveredSentence(kinds)).toBe(sentence);
  });
});
