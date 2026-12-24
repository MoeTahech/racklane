import "server-only";
import type { AppRole } from "@/lib/auth/constants";
import { db } from "@/lib/db";
import { audit } from "./audit";

export type TwoFactorErrorCode = "NOT_ADMIN" | "ALREADY_ENABLED" | "SETUP_NOT_STARTED" | "SESSION_ENDED";

export class TwoFactorError extends Error {
  readonly code: TwoFactorErrorCode;

  constructor(code: TwoFactorErrorCode) {
    super(code);
    this.name = "TwoFactorError";
    this.code = code;
  }
}

type LockedUser = { role: AppRole; twoFactorEnabled: boolean; anonymizedAt: Date | null };

/**
 * Turns two-factor sign-in on once a code from the new app was right: the flag, the verified mark
 * on the secret, the end of every other session and the audit row, all or nothing. Runs from
 * Better Auth's user update hook, so it commits before the plugin's own writes, which then repeat
 * the same values without waiting on a lock of ours. Rechecks everything under the user lock: a
 * second confirmation, a demotion or a password reset may have happened since the code was checked.
 */
export async function completeTwoFactorSetup(input: {
  userId: string;
  sessionId: string;
  now: Date;
  ipHash: string | null;
}): Promise<void> {
  const { userId, sessionId, now, ipHash } = input;
  await db.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<LockedUser[]>`
      SELECT role::text AS role, two_factor_enabled AS "twoFactorEnabled", anonymized_at AS "anonymizedAt"
      FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (!user || user.role !== "ADMIN" || user.anonymizedAt) throw new TwoFactorError("NOT_ADMIN");
    if (user.twoFactorEnabled) throw new TwoFactorError("ALREADY_ENABLED");
    if ((await tx.session.count({ where: { id: sessionId, userId } })) === 0) throw new TwoFactorError("SESSION_ENDED");

    const { count } = await tx.twoFactor.updateMany({ where: { userId, verified: false }, data: { verified: true } });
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
 * Records that a recovery code was spent to sign in. The plugin has already stored the shorter list
 * by then, so this can't share its transaction; it runs before the session is created, and a failure
 * must stop the sign-in: the code is lost, but nobody gets in unrecorded.
 */
export async function recordRecoveryCodeSignIn(input: { userId: string; now: Date; ipHash: string | null }): Promise<void> {
  const { userId, now, ipHash } = input;
  await audit(db, {
    actorId: userId,
    action: "user.recovery_code_used",
    targetType: "user",
    targetId: userId,
    details: { during: "sign_in" },
    ipHash,
    createdAt: now,
  });
}
