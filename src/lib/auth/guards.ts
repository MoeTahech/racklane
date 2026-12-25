import { notFound, redirect } from "next/navigation";
import { canActAs } from "./admin-access";
import type { AppRole } from "./constants";
import { safeRedirectPath, twoFactorPath } from "./redirect";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  twoFactorEnabled: boolean;
};

export type SessionSource = () => Promise<SessionUser | null>;

/** `TWO_FACTOR_REQUIRED`: the user has the role, but it gives no power until two-factor is set up. */
export type AuthErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "TWO_FACTOR_REQUIRED";

const ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  UNAUTHENTICATED: "Authentication required",
  FORBIDDEN: "Insufficient permissions",
  TWO_FACTOR_REQUIRED: "Two-factor sign-in required",
};

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = "AuthError";
    this.code = code;
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}

export function createGuards(getSessionUser: SessionSource) {
  async function requireUser(): Promise<SessionUser> {
    const user = await getSessionUser();
    if (!user) throw new AuthError("UNAUTHENTICATED");
    return user;
  }

  async function requireRole(...roles: [AppRole, ...AppRole[]]): Promise<SessionUser> {
    const user = await requireUser();
    if (roles.some((role) => canActAs(user, role))) return user;
    throw new AuthError(roles.includes(user.role) ? "TWO_FACTOR_REQUIRED" : "FORBIDDEN");
  }

  /**
   * For pages: redirects to sign-in when signed out and to the two-factor setup when an admin still
   * needs it, 404s on a missing role. Both redirects come back to `returnTo`.
   */
  async function requirePageUser(returnTo: string, ...roles: AppRole[]): Promise<SessionUser> {
    try {
      return roles.length > 0 ? await requireRole(...(roles as [AppRole, ...AppRole[]])) : await requireUser();
    } catch (error) {
      if (error instanceof AuthError) {
        if (error.code === "UNAUTHENTICATED") {
          redirect(`/sign-in?next=${encodeURIComponent(safeRedirectPath(returnTo))}`);
        }
        if (error.code === "TWO_FACTOR_REQUIRED") redirect(twoFactorPath(safeRedirectPath(returnTo)));
        notFound();
      }
      throw error;
    }
  }

  return { requireUser, requireRole, requirePageUser };
}
