import { describe, expect, it } from "vitest";
import {
  authResult,
  BREACHED_PASSWORD_MESSAGE,
  confirmSetupFailure,
  describeAuthError,
  GENERIC_ERROR_MESSAGE,
  isBreachedPasswordError,
  isInvalidTokenError,
  isRateLimited,
  RATE_LIMITED_MESSAGE,
  RESET_REQUEST_LIMITED_MESSAGE,
  resetPasswordFailure,
  resetRequestFailure,
  twoFactorChangeFailure,
  twoFactorFailure,
  twoFactorSetupFailure,
} from "./client-errors";

describe("authResult", () => {
  it("passes a result through", async () => {
    const result = { data: null, error: { status: 401, code: "INVALID_CODE" } };
    await expect(authResult(Promise.resolve(result))).resolves.toBe(result);
  });

  it("turns a dropped connection into an error with the retry message", async () => {
    const { data, error } = await authResult(Promise.reject<{ data: null; error: null }>(new TypeError("Failed to fetch")));
    expect(data).toBeNull();
    expect(error).toEqual({});
    expect(twoFactorFailure(error)).toEqual({ kind: "form", message: GENERIC_ERROR_MESSAGE });
  });
});

describe("twoFactorFailure", () => {
  it.each([
    [401, "INVALID_CODE", /isn't right/],
    [401, "INVALID_BACKUP_CODE", /already used/],
  ])("shows %i %s on the field", (status, code, message) => {
    expect(twoFactorFailure({ status, code })).toEqual({ kind: "field", message: expect.stringMatching(message) as string });
  });

  it.each([
    [401, "INVALID_TWO_FACTOR_COOKIE", /expired/],
    [400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", /Too many wrong codes/],
    [400, "TOTP_NOT_ENABLED", /couldn't check/],
    [400, "BACKUP_CODES_NOT_ENABLED", /couldn't check/],
    [409, undefined, /couldn't check/],
  ])("goes back to the password for %i %s", (status, code, message) => {
    expect(twoFactorFailure({ status, code })).toEqual({ kind: "restart", message: expect.stringMatching(message) as string });
  });

  it("tells the lock from the IP limit, which are both 429", () => {
    expect(twoFactorFailure({ status: 429, code: "ACCOUNT_TEMPORARILY_LOCKED" })).toEqual({
      kind: "restart",
      message: expect.stringMatching(/locked for up to 15 minutes/) as string,
    });
    expect(twoFactorFailure({ status: 429 })).toEqual({ kind: "form", message: RATE_LIMITED_MESSAGE });
  });

  it("carries on when this browser is already signed in", () => {
    expect(twoFactorFailure({ status: 403, code: "ALREADY_SIGNED_IN" })).toEqual({ kind: "signed-in" });
  });

  it.each([
    { status: 400, code: "OPTION_NOT_ALLOWED" },
    { status: 400, code: "VALIDATION_ERROR" },
    { status: 500 },
    { status: 500, code: "FAILED_TO_CREATE_SESSION" },
  ])("shows the generic error for %j", (error) => {
    expect(twoFactorFailure(error)).toEqual({ kind: "form", message: GENERIC_ERROR_MESSAGE });
  });
});

describe("twoFactorSetupFailure", () => {
  it.each([
    [400, "INVALID_PASSWORD", "Incorrect password."],
    [401, "INVALID_CODE", "That code isn't right. Enter the code your app shows now."],
  ])("shows %i %s on the field", (status, code, message) => {
    expect(twoFactorSetupFailure({ status, code })).toEqual({ kind: "field", message });
  });

  it.each(["TOTP_NOT_ENABLED", "SETUP_NOT_STARTED"])("starts again for %s", (code) => {
    expect(twoFactorSetupFailure({ status: 400, code }).kind).toBe("restart");
  });

  it.each([
    [400, "ALREADY_ENABLED"],
    [403, "ALREADY_SIGNED_IN"],
    [401, "INVALID_TWO_FACTOR_COOKIE"],
    [401, "UNAUTHORIZED"],
    [401, "SESSION_ENDED"],
  ])("loads the page again for %i %s", (status, code) => {
    expect(twoFactorSetupFailure({ status, code })).toEqual({ kind: "reload" });
  });

  it("shows everything else on the form", () => {
    expect(twoFactorSetupFailure({ status: 403, code: "NOT_ADMIN" })).toEqual({
      kind: "form",
      message: "Only admins can set up two-factor sign-in.",
    });
    expect(twoFactorSetupFailure({ status: 429 })).toEqual({ kind: "form", message: RATE_LIMITED_MESSAGE });
    for (const error of [{ status: 403, code: "TWO_FACTOR_SETUP_REFUSED" }, { status: 500 }, {}, null]) {
      expect(twoFactorSetupFailure(error)).toEqual({ kind: "form", message: GENERIC_ERROR_MESSAGE });
    }
  });
});

describe("confirmSetupFailure", () => {
  const dropped = {};
  const reloads = ["ALREADY_ENABLED", "ALREADY_SIGNED_IN", "INVALID_TWO_FACTOR_COOKIE", "UNAUTHORIZED", "SESSION_ENDED"];

  it.each([dropped, { status: 500 }, { status: 500, code: "FAILED_TO_CREATE_SESSION" }, { status: 504 }])(
    "can't tell whether two-factor was turned on after %j",
    (error) => {
      for (const outcomeUnknown of [false, true]) {
        expect(confirmSetupFailure(error, outcomeUnknown)).toEqual({
          kind: "unknown",
          message: "We can't tell whether two-factor sign-in was turned on. Enter the code your app shows now to try again.",
        });
      }
    },
  );

  it.each(reloads)("says two-factor may be on for %s only after an unknown outcome", (code) => {
    expect(confirmSetupFailure({ status: 400, code }, true)).toEqual({ kind: "may-be-on" });
    expect(confirmSetupFailure({ status: 400, code }, false)).toEqual({ kind: "reload" });
  });

  it.each([{ status: 401, code: "INVALID_CODE" }, { status: 400, code: "SETUP_NOT_STARTED" }, { status: 429 }, { status: 403, code: "NOT_ADMIN" }])(
    "shows the refusal %j as in any other step",
    (error) => {
      for (const outcomeUnknown of [false, true]) {
        expect(confirmSetupFailure(error, outcomeUnknown)).toEqual(twoFactorSetupFailure(error));
      }
    },
  );
});

describe("twoFactorChangeFailure", () => {
  it.each([
    [400, "INVALID_PASSWORD", { password: "Incorrect password." }],
    [400, "PASSWORD_TOO_LONG", { password: "Incorrect password." }],
    [401, "INVALID_CODE", { code: "That code isn't right. Enter the code your app shows now." }],
    [401, "INVALID_BACKUP_CODE", { code: "That code isn't right or was already used. Upper and lower case matter." }],
  ])("shows %i %s on its field", (status, code, fieldErrors) => {
    expect(twoFactorChangeFailure({ status, code })).toEqual({ status: "error", fieldErrors });
  });

  it.each([
    "NOT_ENABLED",
    "TWO_FACTOR_NOT_ENABLED",
    "TOTP_NOT_ENABLED",
    "BACKUP_CODES_NOT_ENABLED",
    "UNAUTHENTICATED",
    "UNAUTHORIZED",
    "SESSION_ENDED",
    "INVALID_TWO_FACTOR_COOKIE",
  ])("loads the page again for %s", (code) => {
    expect(twoFactorChangeFailure({ code })).toEqual({ status: "reload" });
  });

  it("explains the limit, a lost race and a missing role", () => {
    expect(twoFactorChangeFailure({ status: 429 })).toEqual({ status: "error", message: RATE_LIMITED_MESSAGE });
    expect(twoFactorChangeFailure({ status: 409 })).toEqual({
      status: "error",
      message: expect.stringMatching(/recovery codes changed/) as string,
    });
    expect(twoFactorChangeFailure({ code: "NOT_ADMIN" })).toEqual({
      status: "error",
      message: "Only admins can change the authenticator app.",
    });
  });

  it("knows no refusal in a server error", () => {
    for (const error of [{ status: 500 }, { status: 400, code: "VALIDATION_ERROR" }, {}, null]) {
      expect(twoFactorChangeFailure(error)).toBeNull();
    }
  });
});

describe("isBreachedPasswordError", () => {
  it("matches Better Auth's PASSWORD_COMPROMISED code", () => {
    expect(isBreachedPasswordError({ status: 400, code: "PASSWORD_COMPROMISED" })).toBe(true);
  });

  it("matches on the code, not the status", () => {
    expect(isBreachedPasswordError({ status: 400, code: "INVALID_TOKEN" })).toBe(false);
    expect(isBreachedPasswordError({ status: 400 })).toBe(false);
    expect(isBreachedPasswordError({ status: 500 })).toBe(false);
    expect(isBreachedPasswordError(null)).toBe(false);
    expect(isBreachedPasswordError(undefined)).toBe(false);
  });

  it("has copy that names the cause", () => {
    expect(BREACHED_PASSWORD_MESSAGE).toMatch(/leaked passwords/);
  });
});

describe("describeAuthError", () => {
  it("lets the rate limit win over the fallback", () => {
    expect(isRateLimited({ status: 429 })).toBe(true);
    expect(describeAuthError({ status: 429 }, "custom")).toBe(RATE_LIMITED_MESSAGE);
    expect(describeAuthError({ status: 429, code: "PASSWORD_COMPROMISED" }, "custom")).toBe(RATE_LIMITED_MESSAGE);
  });

  it("uses the fallback for any other error", () => {
    expect(describeAuthError({ status: 400 }, "custom")).toBe("custom");
    expect(describeAuthError({ status: 400 })).toBe(GENERIC_ERROR_MESSAGE);
  });

  it.each([500, 503])("never uses the fallback for a %i", (status) => {
    expect(describeAuthError({ status }, "custom")).toBe(GENERIC_ERROR_MESSAGE);
    expect(describeAuthError({ status, code: "INTERNAL_SERVER_ERROR" }, "custom")).toBe(GENERIC_ERROR_MESSAGE);
  });

  it("never uses the fallback for an error with no status or code", () => {
    expect(describeAuthError({}, "custom")).toBe(GENERIC_ERROR_MESSAGE);
  });
});

describe("resetRequestFailure", () => {
  it("points to the links already sent when limited, without saying whether the account exists", () => {
    const message = resetRequestFailure({ status: 429 });
    expect(message).toBe(RESET_REQUEST_LIMITED_MESSAGE);
    expect(message).toMatch(/if there is an account/i);
    expect(message).toMatch(/sent in the last hour still works/);
  });

  it.each([{ status: 500 }, { status: 400 }, {}])("shows the generic error for %j", (error) => {
    expect(resetRequestFailure(error)).toBe(GENERIC_ERROR_MESSAGE);
  });
});

describe("resetPasswordFailure", () => {
  it("ends the form with the expired-link view only for Better Auth's INVALID_TOKEN", () => {
    expect(isInvalidTokenError({ status: 400, code: "INVALID_TOKEN" })).toBe(true);
    expect(resetPasswordFailure({ status: 400, code: "INVALID_TOKEN" })).toEqual({ kind: "link-invalid" });
  });

  it("shows the expired-link view for a link whose account was deleted, since retrying can't work", () => {
    expect(resetPasswordFailure({ status: 400, code: "USER_NOT_FOUND" })).toEqual({ kind: "link-invalid" });
  });

  it("puts a breached password on the password field", () => {
    expect(resetPasswordFailure({ status: 400, code: "PASSWORD_COMPROMISED" })).toEqual({ kind: "breached" });
  });

  it("keeps the form with the rate-limit message", () => {
    expect(resetPasswordFailure({ status: 429 })).toEqual({ kind: "form", message: RATE_LIMITED_MESSAGE });
  });

  it.each([
    ["a server error", { status: 500 }],
    ["a network failure without a status", {}],
    ["a password rule refused on the server", { status: 400, code: "PASSWORD_TOO_SHORT" }],
  ])("keeps the form with the retry message for %s", (_name, error) => {
    expect(isInvalidTokenError(error)).toBe(false);
    expect(resetPasswordFailure(error)).toEqual({ kind: "form", message: GENERIC_ERROR_MESSAGE });
  });
});
