export type ClientError = { status?: number; code?: string } | null | undefined;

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
  // A server failure, or no answer at all (a dropped connection): a fallback would blame what was typed.
  if ((error?.status ?? 0) >= 500 || (!error?.status && !error?.code)) return GENERIC_ERROR_MESSAGE;
  return fallback;
}

/**
 * Awaits an `authClient` call. A dropped connection rejects instead of returning an error; this
 * returns it as one without a status or code, so a form never stays pending.
 */
export async function authResult<T extends { data: unknown; error: unknown }>(
  call: Promise<T>,
): Promise<T | { data: null; error: { status?: undefined; code?: undefined } }> {
  try {
    return await call;
  } catch {
    return { data: null, error: {} };
  }
}

export type TwoFactorFailure =
  | { kind: "field"; message: string }
  /** The challenge can't be used again: the user has to enter the password again. */
  | { kind: "restart"; message: string }
  /** This browser already has a session, e.g. from another tab. */
  | { kind: "signed-in" }
  | { kind: "form"; message: string };

const WRONG_PASSWORD = "Incorrect password.";
const WRONG_APP_CODE = "That code isn't right. Enter the code your app shows now.";
const WRONG_RECOVERY_CODE = "That code isn't right or was already used. Upper and lower case matter.";
const CODE_NOT_CHECKED = "We couldn't check your code. Enter your password to try again.";

const TWO_FACTOR_FAILURES: Partial<Record<string, TwoFactorFailure>> = {
  INVALID_CODE: { kind: "field", message: WRONG_APP_CODE },
  INVALID_BACKUP_CODE: { kind: "field", message: WRONG_RECOVERY_CODE },
  INVALID_TWO_FACTOR_COOKIE: { kind: "restart", message: "Your sign-in has expired. Enter your password again." },
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: {
    kind: "restart",
    message: "Too many wrong codes. Enter your password again to get more tries.",
  },
  ACCOUNT_TEMPORARILY_LOCKED: {
    kind: "restart",
    message: "Your account is locked for up to 15 minutes after too many wrong codes. Wait, then sign in again.",
  },
  ALREADY_SIGNED_IN: { kind: "signed-in" },
  TOTP_NOT_ENABLED: { kind: "restart", message: CODE_NOT_CHECKED },
  BACKUP_CODES_NOT_ENABLED: { kind: "restart", message: CODE_NOT_CHECKED },
};

/** Where a refused code at sign-in shows. The code comes before the status: the lock and the IP limit are both 429. */
export function twoFactorFailure(error: ClientError): TwoFactorFailure {
  const known = error?.code ? TWO_FACTOR_FAILURES[error.code] : undefined;
  if (known) return known;
  if (error?.status === 409) return { kind: "restart", message: CODE_NOT_CHECKED };
  return { kind: "form", message: describeAuthError(error) };
}

export type TwoFactorSetupFailure =
  | { kind: "field"; message: string }
  /** The key on screen can't be confirmed any more: start again at the password. */
  | { kind: "restart"; message: string }
  /** Two-factor is on already, or the session is over: load the page again and let the server decide. */
  | { kind: "reload" }
  | { kind: "form"; message: string };

const SETUP_STARTS_OVER = "This setup can't be finished. Enter your password to start again.";

const TWO_FACTOR_SETUP_FAILURES: Partial<Record<string, TwoFactorSetupFailure>> = {
  INVALID_PASSWORD: { kind: "field", message: WRONG_PASSWORD },
  INVALID_CODE: { kind: "field", message: WRONG_APP_CODE },
  TOTP_NOT_ENABLED: { kind: "restart", message: SETUP_STARTS_OVER },
  SETUP_NOT_STARTED: { kind: "restart", message: SETUP_STARTS_OVER },
  ALREADY_ENABLED: { kind: "reload" },
  // The confirm endpoint's answers once two-factor is on, and once this browser's session is gone.
  ALREADY_SIGNED_IN: { kind: "reload" },
  INVALID_TWO_FACTOR_COOKIE: { kind: "reload" },
  UNAUTHORIZED: { kind: "reload" },
  SESSION_ENDED: { kind: "reload" },
  NOT_ADMIN: { kind: "form", message: "Only admins can set up two-factor sign-in." },
};

/** Where a refused step of the two-factor setup shows. */
export function twoFactorSetupFailure(error: ClientError): TwoFactorSetupFailure {
  const known = error?.code ? TWO_FACTOR_SETUP_FAILURES[error.code] : undefined;
  return known ?? { kind: "form", message: describeAuthError(error) };
}

export type ConfirmSetupFailure =
  | TwoFactorSetupFailure
  /** A dropped connection or a server error: two-factor may or may not be on now. */
  | { kind: "unknown"; message: string }
  /** The try after an unknown outcome finds two-factor on or the session over: it may have worked. */
  | { kind: "may-be-on" };

const SETUP_UNKNOWN_MESSAGE =
  "We can't tell whether two-factor sign-in was turned on. Enter the code your app shows now to try again.";

/** Where a failed confirmation of the setup shows. `outcomeUnknown`: an earlier try on this screen ended that way. */
export function confirmSetupFailure(error: ClientError, outcomeUnknown: boolean): ConfirmSetupFailure {
  const failure = twoFactorSetupFailure(error);
  if (failure.kind === "reload" && outcomeUnknown) return { kind: "may-be-on" };
  if (failure.kind === "form" && (error?.status ?? 500) >= 500) return { kind: "unknown", message: SETUP_UNKNOWN_MESSAGE };
  return failure;
}

/** Why turning two-factor off, new recovery codes or changing the app was refused. */
export type TwoFactorChangeFailure =
  | { status: "error"; fieldErrors: { password?: string; code?: string } }
  | { status: "error"; message: string }
  /** Two-factor is off already, or the session is over: load the page again and let the server decide. */
  | { status: "reload" };

/** For a dropped connection or a server error, after which the change may or may not have been saved. */
export const CHANGE_UNKNOWN_MESSAGE = "We can't tell whether this change was saved. Reload the page to check before you try again.";

/** The same for new recovery codes, where a reload would show nothing. */
export const NEW_CODES_UNKNOWN_MESSAGE =
  "We can't tell whether your recovery codes were replaced. Your old codes may no longer work, so get new ones again with a code from your authenticator app.";

const TWO_FACTOR_CHANGE_FAILURES: Partial<Record<string, TwoFactorChangeFailure>> = {
  INVALID_PASSWORD: { status: "error", fieldErrors: { password: WRONG_PASSWORD } },
  PASSWORD_TOO_LONG: { status: "error", fieldErrors: { password: WRONG_PASSWORD } },
  INVALID_CODE: { status: "error", fieldErrors: { code: WRONG_APP_CODE } },
  INVALID_BACKUP_CODE: { status: "error", fieldErrors: { code: WRONG_RECOVERY_CODE } },
  NOT_ADMIN: { status: "error", message: "Only admins can change the authenticator app." },
  NOT_ENABLED: { status: "reload" },
  TWO_FACTOR_NOT_ENABLED: { status: "reload" },
  TOTP_NOT_ENABLED: { status: "reload" },
  BACKUP_CODES_NOT_ENABLED: { status: "reload" },
  UNAUTHENTICATED: { status: "reload" },
  UNAUTHORIZED: { status: "reload" },
  SESSION_ENDED: { status: "reload" },
  // The code check's answer once this browser's session is gone.
  INVALID_TWO_FACTOR_COOKIE: { status: "reload" },
};

/** Where a refused two-factor change shows; null for an error that is no refusal. */
export function twoFactorChangeFailure(error: ClientError): TwoFactorChangeFailure | null {
  const known = error?.code ? TWO_FACTOR_CHANGE_FAILURES[error.code] : undefined;
  if (known) return known;
  if (isRateLimited(error)) return { status: "error", message: RATE_LIMITED_MESSAGE };
  if (error?.status === 409) {
    return { status: "error", message: "Your recovery codes changed while we checked this one. Nothing else was changed. Please try again." };
  }
  return null;
}

/**
 * For a refused reset request. Someone else can use up an address's reset emails, so the text points
 * to the links already sent, which last as long as the limit (1 hour). Shown for any address, with or
 * without an account.
 */
export const RESET_REQUEST_LIMITED_MESSAGE =
  "Too many reset requests for now. If there is an account for this email, a reset link sent in the last hour still works, so check your inbox and spam folder.";

export function resetRequestFailure(error: ClientError): string {
  return isRateLimited(error) ? RESET_REQUEST_LIMITED_MESSAGE : describeAuthError(error);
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
