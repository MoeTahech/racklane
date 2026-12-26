import "server-only";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getIP } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { after } from "next/server";
import { APP_NAME } from "@/lib/brand";
import { CLIENT_IP_HEADER } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { alreadyRegisteredEmail, EmailDeliveryError, passwordResetEmail, sendEmail, verificationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { AUTH_IP_RULES, betterAuthRateLimitStorage, rateLimit, type RateLimitPolicy } from "@/lib/rate-limit";
import { tooManyRequests } from "./api-errors";
import { breachedPasswordCheck } from "./breached-password";
import {
  AUTH_COOKIE_PREFIX,
  PASSWORD_RESET_TOKEN_TTL_SECONDS,
  ROLES,
  VERIFICATION_TOKEN_TTL_SECONDS,
} from "./constants";
import { AUTH_BASE_PATH } from "./http-endpoints";
import { logBetterAuth } from "./logger";
import { verificationLink } from "./redirect";
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, signUpRequestSchema } from "./schemas";
import { checkTwoFactorRequest, TWO_FACTOR_OPTIONS, twoFactorDatabaseHooks } from "./two-factor";

const DAY_SECONDS = 24 * 60 * 60;

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length > 0 && email.length <= EMAIL_MAX_LENGTH ? email : null;
}

/** Per-email limits on top of Better Auth's per-IP limiter (`AUTH_IP_RULES`). */
const PER_EMAIL_LIMITS: Record<string, { policy: RateLimitPolicy; identifier: (ip: string | null, email: string) => string }> = {
  "/sign-in/email": { policy: "signIn", identifier: (ip, email) => `${ip ?? "no-ip"}|${email}` },
  "/request-password-reset": { policy: "passwordResetRequest", identifier: (_ip, email) => email },
};

/** Sign-up related emails share one per-recipient budget so an address can't be flooded. */
async function withinRecipientBudget(email: string): Promise<boolean> {
  return (await rateLimit("verificationEmail", email.toLowerCase())).success;
}

/** Lets the response go out without waiting for `task`, so neither its time nor its failure shows in it. */
function runInBackground(task: Promise<unknown>): void {
  try {
    after(task);
  } catch {
    // Outside a request scope (scripts, tests) the task still runs.
  }
}

/** Never rejects: a failure would show in the answer, or as an unhandled rejection. */
async function sendVerificationLink(user: { name: string; email: string }, url: string): Promise<void> {
  try {
    if (!(await withinRecipientBudget(user.email))) return;
    await sendEmail({
      to: user.email,
      ...verificationEmail({
        name: user.name,
        url: verificationLink(url),
        expiresInMinutes: VERIFICATION_TOKEN_TTL_SECONDS / 60,
      }),
    });
  } catch (error) {
    // `sendEmail` has already logged a failed delivery.
    if (error instanceof EmailDeliveryError) return;
    console.error("[auth] verification email not sent", { name: error instanceof Error ? error.name : typeof error });
  }
}

const breachCheck = breachedPasswordCheck();

export const auth = betterAuth({
  appName: APP_NAME,
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql", transaction: true }),

  user: {
    additionalFields: {
      role: { type: [...ROLES], input: false, required: false, defaultValue: "MEMBER" },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    resetPasswordTokenExpiresIn: PASSWORD_RESET_TOKEN_TTL_SECONDS,
    revokeSessionsOnPasswordReset: true,
    /**
     * Links to Better Auth's check of the token, so an expired link shows as expired at once. Built
     * from the token: Better Auth's own `url` would go on to the `redirectTo` of the request.
     */
    async sendResetPassword({ user, token }) {
      const callbackURL = encodeURIComponent("/reset-password");
      const url = `${env.BETTER_AUTH_URL}${AUTH_BASE_PATH}/reset-password/${encodeURIComponent(token)}?callbackURL=${callbackURL}`;
      await sendEmail({
        to: user.email,
        ...passwordResetEmail({ name: user.name, url, expiresInMinutes: PASSWORD_RESET_TOKEN_TTL_SECONDS / 60 }),
      });
    },
    async onExistingUserSignUp({ user }) {
      if (!(await withinRecipientBudget(user.email))) return;
      await sendEmail({
        to: user.email,
        ...alreadyRegisteredEmail({ name: user.name, resetUrl: `${env.BETTER_AUTH_URL}/forgot-password` }),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    // Whoever signed up first may not own the address, so the link confirms it and the password still has to match.
    autoSignInAfterVerification: false,
    expiresIn: VERIFICATION_TOKEN_TTL_SECONDS,
    /** `/send-verification-email` awaits this, unlike our other auth emails, so it only starts the work. */
    async sendVerificationEmail({ user, url }) {
      runInBackground(sendVerificationLink(user, url));
    },
  },

  verification: {
    storeIdentifier: "hashed",
  },

  session: {
    expiresIn: 7 * DAY_SECONDS,
    updateAge: DAY_SECONDS,
    freshAge: DAY_SECONDS,
    cookieCache: { enabled: false },
    additionalFields: {
      /** Set only by `twoFactorDatabaseHooks`, on sessions made by the code step. */
      twoFactorVerified: { type: "boolean", input: false, required: false, defaultValue: false },
    },
  },

  rateLimit: {
    enabled: true,
    customStorage: betterAuthRateLimitStorage,
    customRules: AUTH_IP_RULES,
  },

  databaseHooks: twoFactorDatabaseHooks,

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      await checkTwoFactorRequest(ctx);

      if (ctx.path === "/sign-up/email" && !signUpRequestSchema.safeParse(ctx.body).success) {
        throw new APIError("BAD_REQUEST", { message: "Invalid sign-up details" });
      }

      const limit = PER_EMAIL_LIMITS[ctx.path];
      if (!limit || !ctx.request) return;
      const email = normalizeEmail((ctx.body as { email?: unknown } | undefined)?.email);
      if (!email) return;

      const ip = getIP(ctx.request, ctx.context.options);
      const decision = await rateLimit(limit.policy, limit.identifier(ip, email));
      if (!decision.success) throw tooManyRequests(decision.retryAfterSeconds);
    }),
  },

  advanced: {
    useSecureCookies: env.BETTER_AUTH_URL.startsWith("https://"),
    cookiePrefix: AUTH_COOKIE_PREFIX,
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    // Better Auth logs the failure of a task it hands over.
    backgroundTasks: { handler: runInBackground },
  },

  // No `level`: the default is `warn`, and setting even that makes Better Auth log every refused request too.
  logger: { log: logBetterAuth },

  plugins: [breachCheck.plugin, twoFactor(TWO_FACTOR_OPTIONS), nextCookies()],
});

export type Auth = typeof auth;

/**
 * Better Auth's configured password hasher, without the breach check, for code that hashes outside
 * a request (`bootstrapAdmin`, which checks the password with `isBreachedPassword` itself).
 */
export async function hashPasswordWithoutBreachCheck(password: string): Promise<string> {
  await auth.$context;
  return breachCheck.hashWithoutCheck(password);
}
