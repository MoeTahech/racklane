import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAuthClient } from "better-auth/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authResult, describeAuthError, GENERIC_ERROR_MESSAGE, resetPasswordFailure } from "./client-errors";

afterEach(() => vi.unstubAllGlobals());

describe("authClient on a dropped connection", () => {
  const client = () => createAuthClient({ baseURL: "http://localhost:3000" });
  const email = "member@example.com";
  const password = "a-made-up-password";

  it.each([
    ["signIn.email", () => client().signIn.email({ email, password })],
    ["signUp.email", () => client().signUp.email({ email, password, name: "Member" })],
    ["requestPasswordReset", () => client().requestPasswordReset({ email })],
    ["resetPassword", () => client().resetPassword({ newPassword: password, token: "token" })],
    ["sendVerificationEmail", () => client().sendVerificationEmail({ email })],
  ])("%s resolves through authResult to the generic message", async (_name, call) => {
    const fetchMock = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fetchMock);

    const { error } = await authResult<{ data: unknown; error: { status?: number; code?: string } | null }>(call());

    expect(fetchMock).toHaveBeenCalled();
    expect(describeAuthError(error, "fallback")).toBe(GENERIC_ERROR_MESSAGE);
    expect(resetPasswordFailure(error)).toEqual({ kind: "form", message: GENERIC_ERROR_MESSAGE });
  });
});

describe("the auth forms' calls", () => {
  it.each([
    ["(auth)/sign-in/sign-in-form.tsx", "signIn.email"],
    ["(auth)/sign-up/sign-up-form.tsx", "signUp.email"],
    ["(auth)/forgot-password/forgot-password-form.tsx", "requestPasswordReset"],
    ["(auth)/reset-password/reset-password-form.tsx", "resetPassword"],
    ["(auth)/verify-email/verify-email-view.tsx", "sendVerificationEmail"],
    ["(auth)/resend-verification.tsx", "sendVerificationEmail"],
  ])("%s wraps %s in authResult", (file, method) => {
    const source = readFileSync(resolve(__dirname, "../../app", file), "utf8");
    const calls = source.split(`authClient.${method}(`).slice(0, -1);
    expect(calls.length).toBeGreaterThan(0);
    for (const before of calls) expect(before).toMatch(/authResult\(\s*$/);
  });
});
