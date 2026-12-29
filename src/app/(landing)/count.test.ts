import { describe, expect, it } from "vitest";
import { countAt } from "./count";

const SHARES = [0, 0.1, 0.25, 0.5, 0.75, 0.9];

describe("countAt", () => {
  it("starts at the old price and ends exactly at the new one", () => {
    expect([countAt(2700, 3375, 0), countAt(2700, 3375, 1), countAt(2700, 3375, 1.2)]).toEqual([2700, 3375, 3375]);
  });

  it.each([
    [2700, 5000],
    [5000, 2700],
    [3375, 12750],
  ])("goes from %i to %i in whole dollars, never back", (from, to) => {
    const way = SHARES.map((share) => countAt(from, to, share));
    expect(way.every((cents) => cents % 100 === 0)).toBe(true);
    expect([...way].sort((a, b) => (to > from ? a - b : b - a))).toEqual(way);
  });
});
