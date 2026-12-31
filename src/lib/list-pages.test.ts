import { describe, expect, it } from "vitest";
import { neighbourPages, pageRange } from "./list-pages";

describe("pageRange", () => {
  it("counts the rows of a page from 1, and ends with the list", () => {
    expect(pageRange(1, 42, 25)).toEqual({ first: 1, last: 25 });
    expect(pageRange(2, 42, 25)).toEqual({ first: 26, last: 42 });
    expect(pageRange(2, 50, 25)).toEqual({ first: 26, last: 50 });
    expect(pageRange(3, 51, 25)).toEqual({ first: 51, last: 51 });
  });

  it("has none for a page past the end or an empty list", () => {
    expect(pageRange(3, 50, 25)).toBeNull();
    expect(pageRange(1, 0, 25)).toBeNull();
  });
});

describe("neighbourPages", () => {
  it("has none before the first page and after the last", () => {
    expect(neighbourPages(1, 3)).toEqual({ previous: null, next: 2 });
    expect(neighbourPages(2, 3)).toEqual({ previous: 1, next: 3 });
    expect(neighbourPages(3, 3)).toEqual({ previous: 2, next: null });
  });

  it("leads back to the last page from one past the end", () => {
    expect(neighbourPages(9, 3)).toEqual({ previous: 3, next: null });
  });
});
