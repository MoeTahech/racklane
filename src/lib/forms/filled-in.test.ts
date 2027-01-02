import { describe, expect, it } from "vitest";
import { isFilledIn } from "./filled-in";

const field = (type: string, value = "", more: { checked?: boolean; badInput?: boolean } = {}) => ({
  type,
  value,
  checked: more.checked,
  validity: { badInput: more.badInput ?? false },
});

describe("isFilledIn", () => {
  it("is false for an untouched form, whose hidden fields don't count", () => {
    expect(isFilledIn([field("hidden", "0190f2a0"), field("date"), field("date"), field("select-one")])).toBe(false);
    expect(isFilledIn([])).toBe(false);
  });

  it.each([
    ["a date", field("date", "2026-12-04")],
    ["a chosen reason", field("select-one", "TRAVEL")],
    ["text", field("textarea", "x")],
    ["a date typed halfway, whose value is still empty", field("date", "", { badInput: true })],
    ["a ticked box", field("checkbox", "on", { checked: true })],
  ])("is true with %s", (_name, control) => {
    expect(isFilledIn([field("date"), control])).toBe(true);
  });

  it("goes by the tick of a box, not by its value", () => {
    expect(isFilledIn([field("checkbox", "on", { checked: false })])).toBe(false);
  });
});
