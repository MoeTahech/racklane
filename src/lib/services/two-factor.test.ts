import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../tests/support/database";
import { createSession, createUser } from "../../../tests/support/factories";
import { completeTwoFactorSetup, recordRecoveryCodeUsed, turnOffTwoFactor } from "./two-factor";

const NOW = new Date("2026-12-24T08:00:00.000Z");

beforeEach(async () => {
  await resetDatabase();
});

/** An admin who scanned the QR code and has two sessions; the setup is confirmed from `current`. */
async function readyToConfirm() {
  const user = await createUser({ role: "ADMIN", twoFactorEnabled: false });
  await db.twoFactor.create({
    data: { id: randomUUID(), userId: user.id, secret: "encrypted-secret", backupCodes: "encrypted-codes" },
  });
  const current = await createSession(user.id);
  const other = await createSession(user.id);
  return { user, current, other };
}

function confirm(userId: string, sessionId: string, isKeyOnScreen = async (secret: string) => secret === "encrypted-secret") {
  return completeTwoFactorSetup({ userId, sessionId, isKeyOnScreen, now: NOW, ipHash: "ip-hash" });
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
    [
      "another setup replaced the key",
      "SETUP_NOT_STARTED",
      (userId: string) => db.twoFactor.update({ where: { userId }, data: { secret: "another-secret" } }),
    ],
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

  it("refuses when the key is replaced while it is being compared", async () => {
    const { user, current } = await readyToConfirm();
    const before = await state(user.id);
    const replacedMeanwhile = async () => {
      await db.twoFactor.update({ where: { userId: user.id }, data: { secret: "another-secret" } });
      return true;
    };

    await expect(confirm(user.id, current.id, replacedMeanwhile)).rejects.toMatchObject({ code: "SETUP_NOT_STARTED" });

    expect(await state(user.id)).toEqual(before);
  });
});

describe("turnOffTwoFactor", () => {
  type Reason = Parameters<typeof turnOffTwoFactor>[0]["reason"];

  /** An admin with two-factor on, two verified sessions and a password-only one; it is turned off from `current`. */
  async function readyToTurnOff() {
    const ready = await readyToConfirm();
    await db.twoFactor.update({ where: { userId: ready.user.id }, data: { verified: true } });
    await db.user.update({ where: { id: ready.user.id }, data: { twoFactorEnabled: true } });
    await db.session.updateMany({ where: { userId: ready.user.id }, data: { twoFactorVerified: true } });
    return { ...ready, passwordOnly: await createSession(ready.user.id) };
  }

  function turnOff(userId: string, sessionId: string, reason: Reason = "turned_off") {
    return turnOffTwoFactor({ userId, sessionId, reason, now: NOW, ipHash: "ip-hash" });
  }

  it.each(["turned_off", "change_app"] as const)("removes the secret and the password-only session, clears the flag and records %s", async (reason) => {
    const bystander = await readyToTurnOff();
    const { user, current, other } = await readyToTurnOff();

    await turnOff(user.id, current.id, reason);

    const sessionIds = [current.id, other.id].sort();
    expect(await state(user.id)).toEqual({ enabled: false, verified: undefined, sessionIds, auditRows: 1 });
    const others = [bystander.current.id, bystander.other.id, bystander.passwordOnly.id].sort();
    expect(await state(bystander.user.id)).toMatchObject({ enabled: true, verified: true, sessionIds: others });
    expect(await db.auditLog.findFirstOrThrow()).toMatchObject({
      actorId: user.id,
      action: "user.two_factor_disabled",
      targetType: "user",
      targetId: user.id,
      details: { reason },
      ipHash: "ip-hash",
      createdAt: NOW,
    });
  });

  it("works for someone who lost the admin role", async () => {
    await createUser({ role: "ADMIN" });
    const { user, current } = await readyToTurnOff();
    await db.user.update({ where: { id: user.id }, data: { role: "MEMBER" } });
    await turnOff(user.id, current.id);
    expect(await state(user.id)).toMatchObject({ enabled: false, verified: undefined, auditRows: 1 });
  });

  const demote = (role: "MEMBER" | "TRAINER") => (userId: string) => db.user.update({ where: { id: userId }, data: { role } });
  const endSession = (_userId: string, sessionId: string) => db.session.delete({ where: { id: sessionId } });
  const alreadyOff = (userId: string) => db.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });

  it.each<[Reason, string, string, (userId: string, sessionId: string) => Promise<unknown>]>([
    ["turned_off", "it is off already", "NOT_ENABLED", alreadyOff],
    ["turned_off", "the session ended meanwhile", "SESSION_ENDED", endSession],
    ["change_app", "it is off already", "NOT_ENABLED", alreadyOff],
    ["change_app", "the session ended meanwhile", "SESSION_ENDED", endSession],
    ["change_app", "the user was demoted to member", "NOT_ADMIN", demote("MEMBER")],
    ["change_app", "the user was demoted to trainer", "NOT_ADMIN", demote("TRAINER")],
  ])("refuses %s and changes nothing when %s", async (reason, _label, code, arrange) => {
    await createUser({ role: "ADMIN" });
    const { user, current } = await readyToTurnOff();
    await arrange(user.id, current.id);
    const before = await state(user.id);

    await expect(turnOff(user.id, current.id, reason)).rejects.toMatchObject({ name: "TwoFactorError", code });

    expect(await state(user.id)).toEqual(before);
  });

  it("refuses a session of someone else", async () => {
    const { current } = await readyToTurnOff();
    const { user } = await readyToTurnOff();
    await expect(turnOff(user.id, current.id)).rejects.toMatchObject({ code: "SESSION_ENDED" });
    expect(await state(user.id)).toMatchObject({ enabled: true, verified: true, auditRows: 0 });
  });

  it("waits for a change that holds the user, then sees it", async () => {
    const { user, current } = await readyToTurnOff();
    const results = await Promise.allSettled([turnOff(user.id, current.id), turnOff(user.id, current.id)]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await state(user.id)).toMatchObject({ enabled: false, auditRows: 1 });
  });
});

describe("recordRecoveryCodeUsed", () => {
  it("writes one row that says when the code was used", async () => {
    const user = await createUser({ role: "ADMIN" });
    await recordRecoveryCodeUsed({ userId: user.id, during: "sign_in", now: NOW, ipHash: null });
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
