import { describe, expect, it } from "vitest";
import { listHref, singleParams } from "./list-href";

describe("listHref", () => {
  it("keeps the values that are set, in the order given, and leaves out empty ones and page 1", () => {
    expect(listHref("/admin/members", {})).toBe("/admin/members");
    expect(listHref("/admin/members", { q: "", status: null, plan: undefined })).toBe("/admin/members");
    expect(listHref("/admin/members", { q: "lea", status: "frozen" }, 1)).toBe("/admin/members?q=lea&status=frozen");
    expect(listHref("/admin/members", { q: "lea" }, 3)).toBe("/admin/members?q=lea&page=3");
  });

  it("encodes what was typed", () => {
    expect(listHref("/admin/members", { q: "a&status=ended b" })).toBe("/admin/members?q=a%26status%3Dended+b");
  });
});

describe("singleParams", () => {
  it("takes the named params that have one value", () => {
    expect(singleParams({ q: "lea", status: ["a", "b"], other: "x" }, ["q", "status", "page"])).toEqual({ q: "lea" });
  });
});
