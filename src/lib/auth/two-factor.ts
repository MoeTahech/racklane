import "server-only";
import type { BetterAuthOptions, GenericEndpointContext } from "better-auth";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { symmetricDecrypt } from "better-auth/crypto";
import type { TwoFactorOptions } from "better-auth/plugins/two-factor";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { keyedHash } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import {
  completeTwoFactorSetup,
  recordRecoveryCodeUsed,
  TwoFactorError,
  type TwoFactorErrorCode,
} from "@/lib/services/two-factor";
import { tooManyRequests } from "./api-errors";
import { SETUP_KEY_HASH_HEADER, setupKeyHash } from "./setup-key";

const ENABLE_PATH = "/two-factor/enable";
const VERIFY_TOTP_PATH = "/two-factor/verify-totp";
const VERIFY_BACKUP_CODE_PATH = "/two-factor/verify-backup-code";

/** The code step: the only endpoints whose new sessions count as verified. */
const VERIFY_PATHS: ReadonlySet<string> = new Set([VERIFY_TOTP_PATH, VERIFY_BACKUP_CODE_PATH]);

/**
 * Better Auth endpoints that answer 404 over HTTP, for two-factor and other reasons. Our own server
 * code still reaches them through `auth.api`.
 */
export const REFUSED_OVER_HTTP: ReadonlySet<string> = new Set([
  // With a session and the password alone they would turn two-factor off, reveal the secret or hand out new codes.
  "/two-factor/disable",
  "/two-factor/get-totp-uri",
  "/two-factor/generate-backup-codes",
  // Codes by email, which we don't offer.
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
  // Lets a session holder guess the password outside `twoFactorChange`.
  "/verify-password",
  // Changes the name without `nameSchema`, so a link could get into our emails. No page of ours uses it.
  "/update-user",
]);

/** `trustDevice` would skip the code next time; `disableSession` would spend a recovery code without signing in. */
const REFUSED_VERIFY_OPTIONS = ["trustDevice", "disableSession"] as const;

/** A trust cookie would expire at once. Attempts, challenge lifetime and account lock are the plugin's defaults. */
export const TWO_FACTOR_OPTIONS = {
  trustDeviceMaxAge: 0,
  backupCodeOptions: { amount: 10, storeBackupCodes: "encrypted" },
} satisfies TwoFactorOptions;

/** Present on requests through the route handler, absent on `auth.api` calls from our own code. */
function isHttp(ctx: GenericEndpointContext): boolean {
  return ctx.request !== undefined;
}

function readSession(ctx: GenericEndpointContext) {
  return getSessionFromCtx<{ role?: unknown; twoFactorEnabled?: unknown }>(ctx, { disableCookieCache: true });
}

async function checkVerify(ctx: GenericEndpointContext): Promise<void> {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  for (const option of REFUSED_VERIFY_OPTIONS) {
    if (body[option] !== undefined && body[option] !== false) {
      throw new APIError("BAD_REQUEST", { code: "OPTION_NOT_ALLOWED", message: `${option} is not allowed` });
    }
  }

  // With a live session the plugin counts no attempts and never locks, so codes could be guessed.
  if (!isHttp(ctx)) return;
  const session = await readSession(ctx);
  if (!session) return;
  const confirmingSetup = ctx.path === VERIFY_TOTP_PATH && !session.user.twoFactorEnabled;
  if (!confirmingSetup) {
    throw new APIError("FORBIDDEN", { code: "ALREADY_SIGNED_IN", message: "You are already signed in" });
  }
}

async function checkEnable(ctx: GenericEndpointContext): Promise<void> {
  const session = await readSession(ctx);
  if (!session) throw new APIError("UNAUTHORIZED", { code: "UNAUTHORIZED", message: "Unauthorized" });
  if (session.user.role !== "ADMIN") throw setupError("NOT_ADMIN");
  if (session.user.twoFactorEnabled) throw setupError("ALREADY_ENABLED");

  // Our own actions spend this limit themselves, before their password check.
  if (!isHttp(ctx)) return;
  const decision = await rateLimit("twoFactorChange", session.user.id);
  if (!decision.success) throw tooManyRequests(decision.retryAfterSeconds);
}

/** For `hooks.before`, which sees the endpoint's own path and runs before its body and session checks. */
export async function checkTwoFactorRequest(ctx: GenericEndpointContext): Promise<void> {
  if (isHttp(ctx) && REFUSED_OVER_HTTP.has(ctx.path)) throw new APIError("NOT_FOUND");
  if (VERIFY_PATHS.has(ctx.path)) return checkVerify(ctx);
  if (ctx.path === ENABLE_PATH) return checkEnable(ctx);
}

const SETUP_ERRORS: Record<TwoFactorErrorCode, { status: "FORBIDDEN" | "BAD_REQUEST" | "UNAUTHORIZED"; message: string }> = {
  NOT_ADMIN: { status: "FORBIDDEN", message: "Two-factor sign-in is for admins" },
  ALREADY_ENABLED: { status: "BAD_REQUEST", message: "Two-factor sign-in is already on" },
  NOT_ENABLED: { status: "BAD_REQUEST", message: "Two-factor sign-in is not on" },
  SETUP_NOT_STARTED: { status: "BAD_REQUEST", message: "Start the two-factor setup again" },
  SESSION_ENDED: { status: "UNAUTHORIZED", message: "Unauthorized" },
};

function setupError(code: TwoFactorErrorCode): APIError {
  const { status, message } = SETUP_ERRORS[code];
  return new APIError(status, { code, message });
}

/** Hooks get the request's headers from Better Auth. */
function headersOf(ctx: GenericEndpointContext): Headers {
  return new Headers(ctx.headers ?? ctx.request?.headers);
}

/** `getRequestIpHash()` for hooks. */
function ipHashOf(ctx: GenericEndpointContext): string | null {
  const ip = clientIpFromHeaders(headersOf(ctx));
  return ip ? keyedHash("ip", ip) : null;
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Unpadded, as the plugin writes the key into the `otpauth:` address. */
function base32(text: string): string {
  const bits = Array.from(Buffer.from(text, "utf8"), (byte) => byte.toString(2).padStart(8, "0")).join("");
  return (bits.match(/.{1,5}/g) ?? []).map((group) => BASE32_ALPHABET[parseInt(group.padEnd(5, "0"), 2)]).join("");
}

/** Compares a stored secret with the key on the screen that sent the request, which sends its hash. */
async function isKeyOnScreen(ctx: GenericEndpointContext, encryptedSecret: string): Promise<boolean> {
  const sent = headersOf(ctx).get(SETUP_KEY_HASH_HEADER);
  if (!sent) return false;
  const secret = await symmetricDecrypt({ key: ctx.context.secretConfig, data: encryptedSecret });
  return sent === (await setupKeyHash(base32(secret)));
}

/**
 * The hooks must throw to refuse. Returning `false` only skips the write: `/two-factor/verify-totp`
 * would carry on and create a session.
 */
export const twoFactorDatabaseHooks = {
  user: {
    update: {
      /** Gets only the changed fields, so the user comes from the session of the request. */
      async before(changes, ctx) {
        if (!changes.twoFactorEnabled) return;
        const session = ctx?.context.session;
        if (!ctx || ctx.path !== VERIFY_TOTP_PATH || !session) {
          throw new APIError("FORBIDDEN", {
            code: "TWO_FACTOR_SETUP_REFUSED",
            message: "Two-factor sign-in can only be turned on by confirming a code",
          });
        }
        try {
          await completeTwoFactorSetup({
            userId: session.user.id,
            sessionId: session.session.id,
            isKeyOnScreen: (encryptedSecret) => isKeyOnScreen(ctx, encryptedSecret),
            now: new Date(),
            ipHash: ipHashOf(ctx),
          });
        } catch (error) {
          throw error instanceof TwoFactorError ? setupError(error.code) : error;
        }
      },
    },
  },
  session: {
    create: {
      async before(session, ctx) {
        if (ctx?.path === VERIFY_BACKUP_CODE_PATH) {
          await recordRecoveryCodeUsed({ userId: session.userId, during: "sign_in", now: new Date(), ipHash: ipHashOf(ctx) });
        }
        return { data: { twoFactorVerified: ctx ? VERIFY_PATHS.has(ctx.path) : false } };
      },
    },
  },
} satisfies BetterAuthOptions["databaseHooks"];

/**
 * Whether a session may be used at all: a user with two-factor on needs one made by the code step.
 * Any other session of theirs (a sign-in that overlapped setup, a password change, one made by older
 * code during a rollback) reads as signed out.
 */
export function isUsableSession(session: {
  user: { twoFactorEnabled?: boolean | null };
  session: { twoFactorVerified?: boolean | null };
}): boolean {
  return !session.user.twoFactorEnabled || session.session.twoFactorVerified === true;
}
