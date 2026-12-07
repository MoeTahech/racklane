import { describe, expect, it } from "vitest";
import { APP_NAME, APP_NAME_PARTS } from "./brand";

describe("APP_NAME_PARTS", () => {
  it("joins to APP_NAME", () => {
    expect(APP_NAME_PARTS.join("")).toBe(APP_NAME);
  });

  it("has two non-empty parts without surrounding spaces", () => {
    expect(APP_NAME_PARTS).toHaveLength(2);
    for (const part of APP_NAME_PARTS) {
      expect(part.trim()).toBe(part);
      expect(part.length).toBeGreaterThan(0);
    }
  });
});
