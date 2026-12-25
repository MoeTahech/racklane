import "server-only";
import { cacheLife, io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { ROLES, type AppRole } from "./constants";
import { AuthError, createGuards, type SessionUser } from "./guards";
import { auth } from "./server";
import { isUsableSession } from "./two-factor";

export { AuthError, isAuthError, type SessionUser } from "./guards";

function toAppRole(value: unknown): AppRole {
  if (typeof value === "string" && (ROLES as readonly string[]).includes(value)) return value as AppRole;
  throw new Error("Session user has an unknown role");
}

/** Reads the session from the database on every request (cookie cache is disabled). */
async function readSession(options: { disableRefresh: boolean }): Promise<{ user: SessionUser; sessionId: string } | null> {
  const requestHeaders = await headers();
  // Prefetch prerenders can read headers, so they are no suspension point there. Session validation
  // compares expiry with the current time; io() keeps it out of prerenders (a no-op in cached scopes).
  await io();
  const session = await auth.api.getSession({ headers: requestHeaders, query: options });
  if (!session || !isUsableSession(session)) return null;
  const { id, name, email, role, twoFactorEnabled } = session.user;
  return {
    user: { id, name, email, role: toAppRole(role), twoFactorEnabled: twoFactorEnabled === true },
    sessionId: session.session.id,
  };
}

/** Deduplicated per request. */
const readSessionUser = cache(async (): Promise<SessionUser | null> => (await readSession({ disableRefresh: false }))?.user ?? null);

/** Uncached session read that returns null when signed out; safe for authorization decisions. */
export const getSessionUser = readSessionUser;

/**
 * `requireUser`/`requireRole` for server actions, route handlers, and data access (throw
 * `AuthError`); `requirePageUser` for pages (sign-in redirect when signed out, two-factor setup for an
 * admin without it, 404 on a missing role).
 */
export const { requireUser, requireRole, requirePageUser } = createGuards(readSessionUser);

/**
 * `requireUser` for the two-factor actions, which also need the session's id. Never extends the
 * session: that writes its cookie, and a cookie written in an action makes Next render the page again.
 */
export async function requireSession(): Promise<{ user: SessionUser; sessionId: string }> {
  const session = await readSession({ disableRefresh: true });
  if (!session) throw new AuthError("UNAUTHENTICATED");
  return session;
}

/**
 * Display only (headers, navigation). Browser-cached for a few minutes, so never use it for
 * authorization; call `requireUser`/`requireRole` instead. Render behind `<Suspense>`.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  "use cache: private";
  cacheLife({ stale: 300 });
  return readSessionUser();
}
