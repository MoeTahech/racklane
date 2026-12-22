import { describe, expect, it } from "vitest";
import { isCronAuthorized } from "./cron-auth";

const SECRET = "c".repeat(40);

describe("isCronAuthorized", () => {
  it("accepts the Bearer secret", () => {
    expect(isCronAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it("refuses a wrong secret of the same length", () => {
    expect(isCronAuthorized(`Bearer ${"d".repeat(40)}`, SECRET)).toBe(false);
  });

  it("refuses a secret of a different length", () => {
    expect(isCronAuthorized(`Bearer ${SECRET}c`, SECRET)).toBe(false);
    expect(isCronAuthorized(`Bearer ${SECRET.slice(1)}`, SECRET)).toBe(false);
  });

  it("refuses another scheme or a missing Bearer prefix", () => {
    expect(isCronAuthorized(`Basic ${SECRET}`, SECRET)).toBe(false);
    expect(isCronAuthorized(SECRET, SECRET)).toBe(false);
    expect(isCronAuthorized(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isCronAuthorized(`Bearer  ${SECRET}`, SECRET)).toBe(false);
  });

  it("refuses an empty or missing header", () => {
    expect(isCronAuthorized("", SECRET)).toBe(false);
    expect(isCronAuthorized(null, SECRET)).toBe(false);
    expect(isCronAuthorized(undefined, SECRET)).toBe(false);
  });

  it("authorizes nothing while the secret is unset", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer undefined", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer ", "")).toBe(false);
  });
});
