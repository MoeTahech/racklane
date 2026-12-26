import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AUTH_HTTP_ENDPOINTS, isAuthHttpEndpoint } from "./http-endpoints";

const SRC = resolve(__dirname, "../..");
const FROM_EMAILS = ["GET /verify-email", "GET /reset-password/:token"];

/** `twoFactor.verifyTotp` calls `/two-factor/verify-totp`: Better Auth's client derives the path from the names. */
function endpointOf(call: string): string {
  const path = call.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replaceAll(".", "/");
  return `POST /${path}`;
}

function clientCalls(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .flatMap((file) => [...readFileSync(join(SRC, file), "utf8").matchAll(/\bauthClient\.([\w.]+)\(/g)])
    .map(([, call]) => call);
}

describe("AUTH_HTTP_ENDPOINTS", () => {
  it("holds exactly the endpoints our pages and emails use", () => {
    const used = new Set([...clientCalls().map(endpointOf), ...FROM_EMAILS]);
    expect([...AUTH_HTTP_ENDPOINTS].sort()).toEqual([...used].sort());
  });
});

describe("isAuthHttpEndpoint", () => {
  const listed = (method: string, path: string) => isAuthHttpEndpoint(new Request(`http://localhost:3000${path}`, { method }));

  it("ignores the query", () => {
    expect(listed("GET", "/api/auth/verify-email?token=a&callbackURL=%2F")).toBe(true);
  });

  it("takes one segment of letters, digits, - and _ as a reset token", () => {
    expect(listed("GET", "/api/auth/reset-password/aZ09-_?callbackURL=%2Freset-password")).toBe(true);
  });

  it.each([
    ["GET", "/api/auth/reset-password"],
    ["GET", "/api/auth/reset-password/"],
    ["GET", "/api/auth/reset-password/abc/"],
    ["GET", "/api/auth/reset-password/abc/def"],
    ["GET", "/api/auth/reset-password/abc%2Fdef"],
    ["GET", "/api/auth/reset-password/abc.def"],
    ["GET", "/api/auth/reset-password/:token"],
    ["HEAD", "/api/auth/reset-password/abc"],
    ["POST", "/api/auth/reset-password/abc"],
    ["GET", "/api/auth/sign-in/email"],
    ["HEAD", "/api/auth/verify-email"],
    ["POST", "/api/auth/verify-email"],
    ["POST", "/api/auth/sign-in/email/"],
    ["POST", "/api/auth//sign-in/email"],
    ["POST", "/api/auth/sign-in%2Femail"],
    ["POST", "/api/auth/Sign-In/email"],
    ["POST", "/api/auth"],
    ["POST", "/sign-in/email"],
  ])("refuses %s %s", (method, path) => {
    expect(listed(method, path)).toBe(false);
  });
});
