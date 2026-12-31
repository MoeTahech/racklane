import { describe, expect, it } from "vitest";
import { groupsOnPage, neighbourPages, pageRange } from "./list-pages";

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

describe("groupsOnPage", () => {
  const groups = [
    { id: "a", total: 3 },
    { id: "b", total: 0 },
    { id: "c", total: 9 },
    { id: "d", total: 2 },
  ];

  it("goes on with a group where the page before stopped, and leaves out groups without a row", () => {
    expect(groupsOnPage(groups, 1, 5)).toEqual([{ id: "a", skip: 0, take: 3 }, { id: "c", skip: 0, take: 2 }]);
    expect(groupsOnPage(groups, 2, 5)).toEqual([{ id: "c", skip: 2, take: 5 }]);
    expect(groupsOnPage(groups, 3, 5)).toEqual([{ id: "c", skip: 7, take: 2 }, { id: "d", skip: 0, take: 2 }]);
    expect(groupsOnPage(groups, 4, 5)).toEqual([]);
  });

  it("starts a group on a new page when the one before fills its page exactly", () => {
    expect(groupsOnPage(groups, 1, 3)).toEqual([{ id: "a", skip: 0, take: 3 }]);
    expect(groupsOnPage(groups, 2, 3)).toEqual([{ id: "c", skip: 0, take: 3 }]);
  });

  it("shows every row of every group once, whatever the page size", () => {
    const all = groups.flatMap(({ id, total }) => Array.from({ length: total }, (_, index) => `${id}${index}`));
    for (let pageSize = 1; pageSize <= all.length + 1; pageSize++) {
      const pages = Array.from({ length: Math.ceil(all.length / pageSize) }, (_, index) => groupsOnPage(groups, index + 1, pageSize));
      const shown = pages.map((parts) => parts.flatMap(({ id, skip, take }) => Array.from({ length: take }, (_, index) => `${id}${skip + index}`)));
      expect(shown.flat()).toEqual(all);
      expect(shown.slice(0, -1).every((rows) => rows.length === pageSize)).toBe(true);
    }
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
