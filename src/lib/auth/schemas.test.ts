import { describe, expect, it } from "vitest";
import { appCodeSchema, fieldErrors, recoveryCodeSchema, twoFactorProofSchemas } from "./schemas";

function errorFor(schema: typeof appCodeSchema | typeof recoveryCodeSchema, code: string): string | undefined {
  const parsed = schema.safeParse({ code });
  return parsed.success ? undefined : fieldErrors(parsed.error).code;
}

describe("appCodeSchema", () => {
  it.each(["123456", "123 456", " 123456\n", "1 2 3 4 5 6", "123\u00a0456"])("reads %j as the six digits", (code) => {
    expect(appCodeSchema.parse({ code })).toEqual({ code: "123456" });
  });

  it("keeps leading zeros", () => {
    expect(appCodeSchema.parse({ code: "000 012" })).toEqual({ code: "000012" });
  });

  it.each(["12345", "1234567", "12345a", "123-456"])("refuses %j", (code) => {
    expect(errorFor(appCodeSchema, code)).toBe("Enter the 6 digits your app shows");
  });

  it("asks for a code when there is none", () => {
    expect(errorFor(appCodeSchema, "  ")).toBe("Enter the code from your app");
  });
});

describe("twoFactorProofSchemas", () => {
  it("asks for the password as typed and the code of the chosen kind", () => {
    const password = " my password ";
    expect(twoFactorProofSchemas.app.parse({ password, code: "123 456", method: "app" })).toEqual({ password, code: "123456" });
    expect(twoFactorProofSchemas.recovery.parse({ password, code: "aB3dE-fG7hJ" })).toEqual({ password, code: "aB3dE-fG7hJ" });
    expect(twoFactorProofSchemas.app.safeParse({ password, code: "aB3dE-fG7hJ" }).success).toBe(false);
    expect(twoFactorProofSchemas.recovery.safeParse({ password, code: "123456" }).success).toBe(false);
  });

  it("names both missing fields", () => {
    const { error } = twoFactorProofSchemas.app.safeParse({ password: "", code: "" });
    expect(fieldErrors(error!)).toEqual({ password: "Enter your password", code: "Enter the code from your app" });
  });
});

describe("recoveryCodeSchema", () => {
  it.each(["aB3dE-fG7hJ", " aB3dE-fG7hJ ", "aB3dE - fG7hJ"])("reads %j without its spaces and keeps the case", (code) => {
    expect(recoveryCodeSchema.parse({ code })).toEqual({ code: "aB3dE-fG7hJ" });
  });

  it.each(["aB3dEfG7hJ", "aB3dE-fG7h", "aB3dE-fG7hJ-x", "123456"])("refuses %j", (code) => {
    expect(errorFor(recoveryCodeSchema, code)).toMatch(/^Enter the whole code/);
  });

  it("asks for a code when there is none", () => {
    expect(errorFor(recoveryCodeSchema, "")).toBe("Enter a recovery code");
  });
});
