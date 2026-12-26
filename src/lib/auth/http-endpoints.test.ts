import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AUTH_HTTP_ENDPOINTS, isAuthHttpEndpoint } from "./http-endpoints";

const SRC = resolve(__dirname, "../..");
const FROM_EMAILS = ["GET /verify-email"];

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

  it.each([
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
