"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { tooManyRequests } from "@/lib/auth/api-errors";
import {
  CHANGE_UNKNOWN_MESSAGE,
  NEW_CODES_UNKNOWN_MESSAGE,
  twoFactorChangeFailure,
  type ClientError,
  type TwoFactorChangeFailure,
} from "@/lib/auth/client-errors";
import { fieldErrors, twoFactorProofSchemas, type CodeMethod } from "@/lib/auth/schemas";
import { auth } from "@/lib/auth/server";
import { isAuthError, requireSession } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestIpHash } from "@/lib/request-ip";
import {
  recordRecoveryCodesRegenerated,
  recordRecoveryCodeUsed,
  turnOffTwoFactor,
  TwoFactorError,
  type RecoveryCodeUse,
} from "@/lib/services/two-factor";

/*
 * These actions take a `FormData`, never the password or code as plain arguments: `next dev` logs an
 * action's arguments, and a `FormData` shows as `{}`. They never refresh the page, and no `auth.api`
 * call here may extend the session (`NO_REFRESH`), because its cookie would make Next render the page
 * again while a new key or new recovery codes are on screen.
 */
const NO_REFRESH = { disableRefresh: true };

type Change = Exclude<RecoveryCodeUse, "sign_in">;

type ConfirmedChange = {
  userId: string;
  sessionId: string;
  password: string;
  requestHeaders: Headers;
  now: Date;
  ipHash: string | null;
};

function toClientError(error: unknown): ClientError {
  if (isAPIError(error)) return { status: error.statusCode, code: error.body?.code };
  if (error instanceof TwoFactorError || isAuthError(error)) return { code: error.code };
  return null;
}

/** Only the kind of error: its message could hold what was being written. */
function logFailure(event: string, error: unknown): void {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : toClientError(error)?.code;
  console.error(`[two-factor] ${event} failed`, { name: error instanceof Error ? error.name : typeof error, code });
}

/**
 * The checks every change starts with, in an order that matters: the session, the limit, the
 * password, then the code. A wrong password must never spend a recovery code, and neither may be
 * guessed outside the limit. Then `perform` makes the change.
 */
async function runChange<T>(
  change: Change,
  formData: FormData,
  perform: (confirmed: ConfirmedChange) => Promise<T | TwoFactorChangeFailure>,
): Promise<T | TwoFactorChangeFailure> {
  try {
    const { user, sessionId } = await requireSession();
    if (!user.twoFactorEnabled) throw new TwoFactorError("NOT_ENABLED");
    if (change === "change_app" && user.role !== "ADMIN") throw new TwoFactorError("NOT_ADMIN");

    const method: CodeMethod = formData.get("method") === "recovery" ? "recovery" : "app";
    const proof = twoFactorProofSchemas[method].safeParse(Object.fromEntries(formData));
    if (!proof.success) return { status: "error", fieldErrors: fieldErrors(proof.error) };
    const { password, code } = proof.data;

    const decision = await rateLimit("twoFactorChange", user.id);
    if (!decision.success) throw tooManyRequests(decision.retryAfterSeconds);

    const requestHeaders = await headers();
    await auth.api.verifyPassword({ headers: requestHeaders, query: NO_REFRESH, body: { password } });

    const verify = method === "app" ? auth.api.verifyTOTP : auth.api.verifyBackupCode;
    await verify({ headers: requestHeaders, query: NO_REFRESH, body: { code } });

    const now = new Date();
    const ipHash = await getRequestIpHash();
    if (method === "recovery") await recordRecoveryCodeUsed({ userId: user.id, during: change, now, ipHash });

    return await perform({ userId: user.id, sessionId, password, requestHeaders, now, ipHash });
  } catch (error) {
    const failure = twoFactorChangeFailure(toClientError(error));
    if (failure) return failure;
    logFailure(change, error);
    return { status: "error", message: change === "new_codes" ? NEW_CODES_UNKNOWN_MESSAGE : CHANGE_UNKNOWN_MESSAGE };
  }
}

export type TurnOffResult = { status: "off" } | TwoFactorChangeFailure;

export async function turnOffAction(formData: FormData): Promise<TurnOffResult> {
  return runChange("turn_off", formData, async ({ userId, sessionId, now, ipHash }) => {
    await turnOffTwoFactor({ userId, sessionId, reason: "turned_off", now, ipHash });
    return { status: "off" } as const;
  });
}

export type NewRecoveryCodesResult = { status: "codes"; recoveryCodes: string[] } | TwoFactorChangeFailure;

export async function newRecoveryCodesAction(formData: FormData): Promise<NewRecoveryCodesResult> {
  return runChange("new_codes", formData, async ({ userId, password, requestHeaders, now, ipHash }) => {
    const { backupCodes } = await auth.api.generateBackupCodes({ headers: requestHeaders, query: NO_REFRESH, body: { password } });
    try {
      await recordRecoveryCodesRegenerated({ userId, now, ipHash });
    } catch (error) {
      logFailure("recording new recovery codes", error);
      return {
        status: "error",
        message:
          "Your old recovery codes no longer work, and we couldn't give you the new ones. Try again with a code from your authenticator app.",
      } as const;
    }
    return { status: "codes", recoveryCodes: backupCodes } as const;
  });
}

/** `removed`: the old app is gone and two-factor is off, but the setup of the new app didn't start. */
export type ChangeAppResult = { status: "app"; totpURI: string; recoveryCodes: string[] } | { status: "removed" } | TwoFactorChangeFailure;

/**
 * Turns two-factor off and starts the setup again, for the QR step. The plugin can't hold two
 * secrets, so two-factor stays off until the new app is confirmed. Once it is off, every failure is
 * reported as `removed`, never as an error that would hide it.
 */
export async function changeAppAction(formData: FormData): Promise<ChangeAppResult> {
  return runChange("change_app", formData, async ({ userId, sessionId, password, requestHeaders, now, ipHash }) => {
    await turnOffTwoFactor({ userId, sessionId, reason: "change_app", now, ipHash });
    try {
      const setup = await auth.api.enableTwoFactor({ headers: requestHeaders, query: NO_REFRESH, body: { password, method: "totp" } });
      if (setup.method === "totp") return { status: "app", totpURI: setup.totpURI, recoveryCodes: setup.backupCodes } as const;
      throw new Error("Unexpected two-factor method");
    } catch (error) {
      logFailure("starting the setup of the new app", error);
      return { status: "removed" } as const;
    }
  });
}
