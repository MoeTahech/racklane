import { describe, expect, it } from "vitest";
import {
  BREACHED_PASSWORD_MESSAGE,
  describeAuthError,
  GENERIC_ERROR_MESSAGE,
  isBreachedPasswordError,
  isInvalidTokenError,
  isRateLimited,
  RATE_LIMITED_MESSAGE,
  resetPasswordFailure,
} from "./client-errors";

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
