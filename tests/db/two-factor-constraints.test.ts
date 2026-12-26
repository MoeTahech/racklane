import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { resetDatabase } from "../support/database";
import { createUser } from "../support/factories";

const NOW = new Date("2026-12-24T08:00:00.000Z");

beforeEach(async () => {
  await resetDatabase();
});

function createTwoFactor(userId: string, overrides: Partial<Prisma.TwoFactorUncheckedCreateInput> = {}) {
  return db.twoFactor.create({
    data: { id: randomUUID(), userId, secret: "encrypted-secret", backupCodes: "encrypted-codes", ...overrides },
  });
}

describe("two_factors", () => {
  it("allows one row per user", async () => {
    const user = await createUser();
    await createTwoFactor(user.id);
    await expect(createTwoFactor(user.id)).rejects.toThrow(/Unique constraint failed/);

    const other = await createUser();
    await expect(createTwoFactor(other.id)).resolves.toBeDefined();
  });

  it("is deleted with its user only", async () => {
    const user = await createUser();
    const other = await createUser();
    await createTwoFactor(user.id);
    await createTwoFactor(other.id);

    await db.$executeRaw`DELETE FROM users WHERE id = ${user.id}`;

    const rows = await db.twoFactor.findMany({ select: { userId: true } });
    expect(rows).toEqual([{ userId: other.id }]);
  });

  it("rejects a negative failure count", async () => {
    const user = await createUser();
    await expect(createTwoFactor(user.id, { failedVerificationCount: -1 })).rejects.toThrow(
      /two_factors_failed_verification_count_check/,
    );
    await expect(createTwoFactor(user.id, { failedVerificationCount: 0 })).resolves.toBeDefined();
  });
});

// Raw inserts that leave the new columns out: Prisma fills in defaults itself, and this is also how
// a deployment that predates the migration writes.
describe("database defaults", () => {
  it("creates users without two-factor sign-in", async () => {
    const id = randomUUID();
    await db.$executeRaw`
      INSERT INTO users (id, name, email, updated_at) VALUES (${id}, 'Test User', ${`user-${id}@example.test`}, ${NOW})
    `;
    expect((await db.user.findUniqueOrThrow({ where: { id } })).twoFactorEnabled).toBe(false);
  });

  it("creates sessions that are not marked as verified", async () => {
    const user = await createUser();
    const id = randomUUID();
    await db.$executeRaw`
      INSERT INTO sessions (id, token, expires_at, user_id, updated_at)
      VALUES (${id}, ${randomUUID()}, ${new Date(NOW.getTime() + 60_000)}, ${user.id}, ${NOW})
    `;
    expect((await db.session.findUniqueOrThrow({ where: { id } })).twoFactorVerified).toBe(false);
  });

  it("creates two-factor rows unverified, with no failures and no lock", async () => {
    const user = await createUser();
    await db.$executeRaw`
      INSERT INTO two_factors (id, user_id, secret, backup_codes)
      VALUES (${randomUUID()}, ${user.id}, 'encrypted-secret', 'encrypted-codes')
    `;
    expect(await db.twoFactor.findUniqueOrThrow({ where: { userId: user.id } })).toMatchObject({
      verified: false,
      failedVerificationCount: 0,
      lockedUntil: null,
    });
  });
});
