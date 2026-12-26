import { describe, expect, it } from "vitest";
import { patternsTestedOn } from "../../../tests/support/tested-patterns";
import { appCodeSchema, fieldErrors, nameSchema, recoveryCodeSchema, signUpSchema, twoFactorProofSchemas } from "./schemas";

function errorFor(schema: typeof appCodeSchema | typeof recoveryCodeSchema, code: string): string | undefined {
  const parsed = schema.safeParse({ code });
  return parsed.success ? undefined : fieldErrors(parsed.error).code;
}

describe("nameSchema", () => {
  function nameError(name: string): string | undefined {
    const parsed = signUpSchema.safeParse({ name, email: "sam@example.test", password: "correct horse battery" });
    return parsed.success ? undefined : fieldErrors(parsed.error).name;
  }

  it.each([
    "Sam",
    "José Núñez",
    "Zoë Müller-Lüdenscheidt",
    "محمد طه",
    "عبد الرحمن الحاج",
    "Siobhán O'Connor",
    "Siobhán O’Connor",
    "Anne-Marie El-Khoury",
    "J. R. Haddad",
    "J.R. Haddad",
    "J.R.Haddad",
    "J.-P. Haddad",
    "J.-P.Haddad",
    "Dr. Haddad",
    "Mary-Ann O'Neil",
    "Élodie Haddad",
    // The accent as a separate mark: still one letter before the dot.
    "E\u0301.Haddad",
    "St. John Smith Jr.",
    "李小龍",
  ])("accepts %j", (name) => {
    expect(nameError(name)).toBeUndefined();
    expect(nameSchema.parse(name)).toBe(name);
  });

  it("trims spaces around the name", () => {
    expect(nameSchema.parse("  Sam Lee ")).toBe("Sam Lee");
  });

  it.each([
    "https://evil.example/win",
    "Sam http://evil.example",
    "Visit www.evil.example",
    "Free prize at evil.com/claim",
    "bit.ly/abc",
    "sam@example.com",
    "Write to sam@example.test now",
  ])("refuses the link or email address in %j", (name) => {
    expect(nameError(name)).toBe("Enter your name without links or email addresses");
  });

  it.each([
    "evil.xyz",
    "evil.xyz/win",
    "Claim at evil.xyz now",
    "xn--abc.example",
    "evil.xn--p1ai",
    "42.example",
    "win-a.xyz",
    "free-gift-4.shop",
    "пример.рф",
    "موقع.شبكة",
    "Sam/Lee",
    "Sam\\Lee",
    "Dr.Haddad",
  ])("refuses the domain, slash or missing space in %j and says what to do", (name) => {
    expect(nameError(name)).toBe("Enter your name without links. Put a space after a dot.");
  });

  it.each(["Sam\nLee", "Sam\r\nBcc: x", "Sam\tLee", "Sam\u0000", "Sam\u007f", "\nSam", "Sam\n"])("refuses the control character in %j", (name) => {
    expect(nameError(name)).toBe("Enter your name on one line, without tabs or other control characters");
  });

  it("asks for a name when there is none, and caps it at 100 characters", () => {
    expect(nameError("   ")).toBe("Enter your name");
    expect(nameError("x".repeat(100))).toBeUndefined();
    expect(nameError("x".repeat(101))).toBe("Use at most 100 characters");
  });

  it("stops at the length, so the link checks never run on a name that is too long", () => {
    const link = " evil.com/win";
    const longest = "x".repeat(100 - link.length) + link;
    const tooLong = `x${longest}`;
    // `hasNoContactData` starts with its email pattern, and `LINK_IN_NAME` with a slash or backslash.
    const linkChecks = (name: string) =>
      patternsTestedOn(name, () => nameSchema.safeParse(name)).filter((source) => source.includes("@") || source.startsWith("[/\\\\]"));

    expect(nameSchema.safeParse(tooLong).error?.issues.map((issue) => issue.message)).toEqual(["Use at most 100 characters"]);
    expect(linkChecks(tooLong)).toEqual([]);
    // One character less and both run, so the line above would notice them.
    expect(linkChecks(longest)).toHaveLength(2);
  });
});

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
