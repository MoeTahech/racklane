type ClientError = { status?: number; code?: string } | null | undefined;

export const RATE_LIMITED_MESSAGE = "Too many attempts. Please wait a few minutes and try again.";
export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";
export const BREACHED_PASSWORD_MESSAGE =
  "This password is on a list of leaked passwords that attackers try first. Choose one you don't use anywhere else.";

export function isRateLimited(error: ClientError): boolean {
  return error?.status === 429;
}

/** The server refused the password because it appears in Have I Been Pwned (Better Auth's code). */
export function isBreachedPasswordError(error: ClientError): boolean {
  return error?.code === "PASSWORD_COMPROMISED";
}

/** The reset token is missing, unknown, expired or already used (Better Auth's code). */
export function isInvalidTokenError(error: ClientError): boolean {
  return error?.code === "INVALID_TOKEN";
}

export function describeAuthError(error: ClientError, fallback = GENERIC_ERROR_MESSAGE): string {
  if (isRateLimited(error)) return RATE_LIMITED_MESSAGE;
  return fallback;
}

export type ResetPasswordFailure =
  | { kind: "breached" }
  | { kind: "link-invalid" }
  | { kind: "form"; message: string };

/**
 * Where a failed password reset shows: only a link that can never work ends the form (an invalid
 * token, or a token whose account was deleted since: `USER_NOT_FOUND`); any other failure (rate
 * limit, network, server error) keeps it so the still-valid link can be retried.
 */
export function resetPasswordFailure(error: ClientError): ResetPasswordFailure {
  if (isBreachedPasswordError(error)) return { kind: "breached" };
  if (isInvalidTokenError(error) || error?.code === "USER_NOT_FOUND") return { kind: "link-invalid" };
  return { kind: "form", message: describeAuthError(error) };
}
