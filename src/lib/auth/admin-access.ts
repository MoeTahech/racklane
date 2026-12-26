import type { AppRole } from "./constants";

/** The fields that decide admin power: the session user, or a row a service has locked. */
export type AccessFields = { role: AppRole; twoFactorEnabled: boolean };

/**
 * The one test of admin power. The role alone gives none: an admin without two-factor sign-in has a
 * member's access until it is set up. `admin-access.test.ts` fails on any other line that names the
 * admin role and isn't in its allowlist.
 */
export function hasAdminAccess(user: AccessFields): boolean {
  return user.role === "ADMIN" && user.twoFactorEnabled;
}

/** Whether the user may act in `role`, which for ADMIN takes admin access. */
export function canActAs(user: AccessFields, role: AppRole): boolean {
  return role === "ADMIN" ? hasAdminAccess(user) : user.role === role;
}

/** What an admin action answers to an admin without two-factor sign-in. */
export const TWO_FACTOR_REQUIRED_MESSAGE = "Set up two-factor sign-in on your account page to use the admin tools.";
