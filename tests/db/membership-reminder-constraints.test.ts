import { beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { resetDatabase } from "../support/database";
import { createMembership, createPlan, createUser } from "../support/factories";

const NOW = new Date("2026-12-22T08:00:00.000Z");
const PERIOD_END = new Date("2026-12-24T20:00:00.000Z");

let base: { membershipId: string; userId: string };

beforeEach(async () => {
  await resetDatabase();
  const user = await createUser();
  const membership = await createMembership(user.id, (await createPlan()).id);
  base = { membershipId: membership.id, userId: user.id };
});

function createReminder(overrides: Partial<Prisma.MembershipReminderUncheckedCreateInput> = {}) {
  return db.membershipReminder.create({
    data: { ...base, periodEnd: PERIOD_END, status: "PENDING", attempts: 1, claimedAt: NOW, createdAt: NOW, ...overrides },
  });
}

describe("membership_reminders", () => {
  it("allows one reminder per membership, user and period end", async () => {
    await createReminder();
    await expect(createReminder({ status: "FAILED" })).rejects.toThrow(/Unique constraint failed/);

    const other = await createUser();
    await expect(createReminder({ userId: other.id })).resolves.toBeDefined();
    await expect(createReminder({ periodEnd: new Date(PERIOD_END.getTime() + 1) })).resolves.toBeDefined();
  });

  it("keeps attempts between 1 and 3", async () => {
    await expect(createReminder({ attempts: 0 })).rejects.toThrow(/membership_reminders_attempts_check/);
    await expect(createReminder({ attempts: 4 })).rejects.toThrow(/membership_reminders_attempts_check/);
    await expect(createReminder({ attempts: 1 })).resolves.toBeDefined();
    await expect(createReminder({ attempts: 3, periodEnd: new Date(PERIOD_END.getTime() + 1) })).resolves.toBeDefined();
  });

  it("has a sent time exactly when the status is SENT", async () => {
    await expect(createReminder({ status: "SENT", sentAt: null })).rejects.toThrow(/membership_reminders_sent_at_check/);
    await expect(createReminder({ status: "PENDING", sentAt: NOW })).rejects.toThrow(/membership_reminders_sent_at_check/);
    await expect(createReminder({ status: "FAILED", sentAt: NOW })).rejects.toThrow(/membership_reminders_sent_at_check/);
    await expect(createReminder({ status: "SENT", sentAt: NOW })).resolves.toBeDefined();
    await expect(createReminder({ status: "FAILED", periodEnd: new Date(PERIOD_END.getTime() + 1) })).resolves.toBeDefined();
  });
});
