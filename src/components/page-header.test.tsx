import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup, textOf } from "../../tests/support/markup";
import { PageHeader, SectionHeader } from "./page-header";

describe("PageHeader", () => {
  it("renders the title as an h1 in the display style, in the source's case", () => {
    const heading = find(renderMarkup(<PageHeader title="3-Month Plan" />), byTag("h1"));
    expect(heading && textOf(heading)).toBe("3-Month Plan");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["display-heading", "wrap-anywhere"]));
  });
});

describe("SectionHeader", () => {
  it("renders the title as an h2 in the display style, in the source's case", () => {
    const heading = find(renderMarkup(<SectionHeader title="Recent payments" />), byTag("h2"));
    expect(heading && textOf(heading)).toBe("Recent payments");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["display-heading", "wrap-anywhere"]));
  });
});
