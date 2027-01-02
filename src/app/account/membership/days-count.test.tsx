import { describe, expect, it, vi } from "vitest";
import { renderMarkup, textOf } from "../../../../tests/support/markup";
import { DaysCount, daysAt } from "./days-count";

vi.mock("next/navigation", async (importOriginal) =>
  (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal),
);

describe("daysAt", () => {
  it("starts at none, is past the middle half-way, and ends at all of them", () => {
    expect(daysAt(54, 0)).toBe(0);
    expect(daysAt(54, 0.5)).toBeGreaterThan(27);
    expect(daysAt(54, 1)).toBe(54);
    expect(daysAt(54, 1.4)).toBe(54);
  });

  it("never goes back or past the end, also for a frame before the start", () => {
    const steps = Array.from({ length: 21 }, (_, i) => daysAt(365, i / 20));
    expect(steps).toEqual(steps.toSorted((a, b) => a - b));
    expect(Math.max(...steps)).toBe(365);
    expect(daysAt(365, -0.1)).toBe(0);
  });
});

describe("DaysCount", () => {
  it("is the final number in the server's HTML", () => {
    expect(textOf(renderMarkup(<DaysCount days={54} />))).toBe("54");
  });
});
