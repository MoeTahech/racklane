import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../tests/support/database";
import { createSession, createUser } from "../../../tests/support/factories";
import { completeTwoFactorSetup, recordRecoveryCodeSignIn } from "./two-factor";

const NOW = new Date("2026-12-24T08:00:00.000Z");

beforeEach(async () => {
  await resetDatabase();
});

/** An admin who scanned the QR code and has two sessions; the setup is confirmed from `current`. */
async function readyToConfirm() {
  const user = await createUser({ role: "ADMIN" });
  await db.twoFactor.create({
    data: { id: randomUUID(), userId: user.id, secret: "encrypted-secret", backupCodes: "encrypted-codes" },
  });
  const current = await createSession(user.id);
  const other = await createSession(user.id);
  return { user, current, other };
}

function confirm(userId: string, sessionId: string) {
  return completeTwoFactorSetup({ userId, sessionId, now: NOW, ipHash: "ip-hash" });
}

async function state(userId: string) {
  const [user, secret, sessions, auditRows] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId } }),
    db.twoFactor.findUnique({ where: { userId } }),
    db.session.findMany({ where: { userId }, orderBy: { id: "asc" } }),
    db.auditLog.count(),
  ]);
  return { enabled: user.twoFactorEnabled, verified: secret?.verified, sessionIds: sessions.map(({ id }) => id), auditRows };
}

describe("completeTwoFactorSetup", () => {
  it("sets the flag and the verified mark, ends the other sessions and writes the audit row", async () => {
    const { user, current } = await readyToConfirm();
    const bystander = await createSession((await createUser({ role: "ADMIN" })).id);

    await confirm(user.id, current.id);

    expect(await state(user.id)).toEqual({ enabled: true, verified: true, sessionIds: [current.id], auditRows: 1 });
    expect(await db.session.findUnique({ where: { id: bystander.id } })).not.toBeNull();
    expect(await db.auditLog.findFirstOrThrow()).toMatchObject({
      actorId: user.id,
      action: "user.two_factor_enabled",
      targetType: "user",
      targetId: user.id,
      details: {},
      ipHash: "ip-hash",
      createdAt: NOW,
    });
  });

  it.each([
    ["the user was demoted to member", "NOT_ADMIN", (userId: string) => db.user.update({ where: { id: userId }, data: { role: "MEMBER" } })],
    ["the user was demoted to trainer", "NOT_ADMIN", (userId: string) => db.user.update({ where: { id: userId }, data: { role: "TRAINER" } })],
    ["the user was anonymized", "NOT_ADMIN", (userId: string) => db.user.update({ where: { id: userId }, data: { anonymizedAt: NOW } })],
    [
      "another request confirmed first",
      "ALREADY_ENABLED",
      (userId: string) => db.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } }),
    ],
    ["the secret is gone", "SETUP_NOT_STARTED", (userId: string) => db.twoFactor.delete({ where: { userId } })],
    ["the session ended meanwhile", "SESSION_ENDED", (_userId: string, sessionId: string) => db.session.delete({ where: { id: sessionId } })],
  ])("refuses and changes nothing when %s", async (_label, code, arrange) => {
    // A second active admin, so the last-admin guard allows the changes above.
    await createUser({ role: "ADMIN" });
    const { user, current } = await readyToConfirm();
    await arrange(user.id, current.id);
    const before = await state(user.id);

    await expect(confirm(user.id, current.id)).rejects.toMatchObject({ name: "TwoFactorError", code });

    expect(await state(user.id)).toEqual(before);
  });
});

describe("recordRecoveryCodeSignIn", () => {
  it("writes one row that says when the code was used", async () => {
    const user = await createUser({ role: "ADMIN" });
    await recordRecoveryCodeSignIn({ userId: user.id, now: NOW, ipHash: null });
    expect(await db.auditLog.findMany()).toEqual([
      expect.objectContaining({
        actorId: user.id,
        action: "user.recovery_code_used",
        targetType: "user",
        targetId: user.id,
        details: { during: "sign_in" },
        ipHash: null,
        createdAt: NOW,
      }),
    ]);
  });
});
