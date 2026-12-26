import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AppRole } from "@/lib/auth/constants";
import { db } from "@/lib/db";
import { audit } from "./audit";

export type TwoFactorErrorCode = "NOT_ADMIN" | "ALREADY_ENABLED" | "NOT_ENABLED" | "SETUP_NOT_STARTED" | "SESSION_ENDED";

export class TwoFactorError extends Error {
  readonly code: TwoFactorErrorCode;

  constructor(code: TwoFactorErrorCode) {
    super(code);
    this.name = "TwoFactorError";
    this.code = code;
  }
}

type LockedUser = { role: AppRole; twoFactorEnabled: boolean; anonymizedAt: Date | null };

async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<LockedUser | undefined> {
  const [user] = await tx.$queryRaw<LockedUser[]>`
    SELECT role::text AS role, two_factor_enabled AS "twoFactorEnabled", anonymized_at AS "anonymizedAt"
    FROM users WHERE id = ${userId} FOR UPDATE
  `;
  return user;
}

async function requireLiveSession(tx: Prisma.TransactionClient, sessionId: string, userId: string): Promise<void> {
  if ((await tx.session.count({ where: { id: sessionId, userId } })) === 0) throw new TwoFactorError("SESSION_ENDED");
}

/**
 * Turns two-factor sign-in on once a code from the new app was right: the flag, the verified mark
 * on the secret, the end of every other session and the audit row, all or nothing. Runs from
 * Better Auth's user update hook, so it commits before the plugin's own writes, which then repeat
 * the same values without waiting on a lock of ours. Rechecks everything under the user lock: a
 * second confirmation, a demotion, a password reset or another setup, which replaces the key and the
 * recovery codes, may have happened since the code was checked. `isKeyOnScreen` says whether an
 * encrypted secret is the key the user is confirming.
 */
export async function completeTwoFactorSetup(input: {
  userId: string;
  sessionId: string;
  isKeyOnScreen: (encryptedSecret: string) => Promise<boolean>;
  now: Date;
  ipHash: string | null;
}): Promise<void> {
  const { userId, sessionId, isKeyOnScreen, now, ipHash } = input;
  await db.$transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (!user || user.role !== "ADMIN" || user.anonymizedAt) throw new TwoFactorError("NOT_ADMIN");
    if (user.twoFactorEnabled) throw new TwoFactorError("ALREADY_ENABLED");
    await requireLiveSession(tx, sessionId, userId);

    const setup = await tx.twoFactor.findFirst({ where: { userId, verified: false }, select: { secret: true } });
    if (!setup || !(await isKeyOnScreen(setup.secret))) throw new TwoFactorError("SETUP_NOT_STARTED");
    // The secret again: starting another setup doesn't wait for the user lock.
    const { count } = await tx.twoFactor.updateMany({
      where: { userId, verified: false, secret: setup.secret },
      data: { verified: true },
    });
    if (count === 0) throw new TwoFactorError("SETUP_NOT_STARTED");

    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: true, updatedAt: now } });
    await tx.session.deleteMany({ where: { userId, id: { not: sessionId } } });
    await audit(tx, {
      actorId: userId,
      action: "user.two_factor_enabled",
      targetType: "user",
      targetId: userId,
      ipHash,
      createdAt: now,
    });
  });
}

/**
 * Turns two-factor sign-in off once the password and a code were right: the secret and recovery
 * codes, the flag, the password-only sessions and the audit row, all or nothing. Rechecks under the
 * user lock: another request may have turned it off, replaced the app (which ends this session) or
 * reset the password since. `change_app` also needs the admin role, because only an admin can set up
 * the new app; anyone else would be left without two-factor.
 *
 * Sessions the code step did not make read as signed out only while two-factor is on, so they end
 * here instead of coming back to life. The current session and other verified ones stay.
 */
export async function turnOffTwoFactor(input: {
  userId: string;
  sessionId: string;
  reason: "turned_off" | "change_app";
  now: Date;
  ipHash: string | null;
}): Promise<void> {
  const { userId, sessionId, reason, now, ipHash } = input;
  await db.$transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (!user?.twoFactorEnabled) throw new TwoFactorError("NOT_ENABLED");
    if (reason === "change_app" && (user.role !== "ADMIN" || user.anonymizedAt)) throw new TwoFactorError("NOT_ADMIN");
    await requireLiveSession(tx, sessionId, userId);

    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, updatedAt: now } });
    await tx.session.deleteMany({ where: { userId, twoFactorVerified: false, id: { not: sessionId } } });
    await audit(tx, {
      actorId: userId,
      action: "user.two_factor_disabled",
      targetType: "user",
      targetId: userId,
      details: { reason },
      ipHash,
      createdAt: now,
    });
  });
}

/**
 * Gets a locked-out user back to password sign-in, for `npm run auth:reset-2fa`: the secret and
 * recovery codes, the flag, every session, the pending code-step challenges and the audit row, all
 * or nothing. It never decrypts anything, so it works after `BETTER_AUTH_SECRET` changed.
 *
 * Challenges are stored under hashed identifiers, so every verification row that points at the user
 * goes, which also cancels an open password-reset link.
 */
export async function resetTwoFactor(input: { userId: string; now: Date }): Promise<void> {
  const { userId, now } = input;
  await db.$transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (!user?.twoFactorEnabled) throw new TwoFactorError("NOT_ENABLED");

    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, updatedAt: now } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.verification.deleteMany({ where: { value: userId } });
    await audit(tx, {
      actorId: null,
      action: "user.two_factor_reset",
      targetType: "user",
      targetId: userId,
      details: { via: "script" },
      createdAt: now,
    });
  });
}

export type RecoveryCodeUse = "sign_in" | "turn_off" | "new_codes" | "change_app";

/**
 * Records that a recovery code was spent. The plugin has already stored the shorter list by then, so
 * this can't share its transaction; it runs before the session or the change the code was for, and a
 * failure must stop that: the code is lost, but nothing happens unrecorded.
 */
export async function recordRecoveryCodeUsed(input: {
  userId: string;
  during: RecoveryCodeUse;
  now: Date;
  ipHash: string | null;
}): Promise<void> {
  const { userId, during, now, ipHash } = input;
  await audit(db, {
    actorId: userId,
    action: "user.recovery_code_used",
    targetType: "user",
    targetId: userId,
    details: { during },
    ipHash,
    createdAt: now,
  });
}

/** Records new recovery codes, which the plugin has already stored; if this fails they must not be shown. */
export async function recordRecoveryCodesRegenerated(input: {
  userId: string;
  now: Date;
  ipHash: string | null;
}): Promise<void> {
  const { userId, now, ipHash } = input;
  await audit(db, {
    actorId: userId,
    action: "user.recovery_codes_regenerated",
    targetType: "user",
    targetId: userId,
    ipHash,
    createdAt: now,
  });
}
