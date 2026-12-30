import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { PageHeader, SectionHeader } from "./page-header";

describe("PageHeader", () => {
  it("renders the title as an h1 in the display style, in the source's case", () => {
    const heading = find(renderMarkup(<PageHeader title="3-Month Plan" />), byTag("h1"));
    expect(heading && textOf(heading)).toBe("3-Month Plan");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["display-heading", "wrap-anywhere", "text-4xl", "sm:text-[2.75rem]"]));
  });

  it("renders the eyebrow inside the h1, with a screen-reader-only comma before the title", () => {
    const root = renderMarkup(<PageHeader eyebrow="Your membership" title="3-Month Plan" />);
    const heading = find(root, byTag("h1"))!;
    expect(textOf(heading)).toBe("Your membership, 3-Month Plan");
    expect(heading.attrs).not.toHaveProperty("aria-label");
    const [eyebrow, comma] = findAll(heading, byTag("span"));
    expect(textOf(eyebrow)).toBe("Your membership");
    expect(classesOf(eyebrow)).toEqual(expect.arrayContaining(["block", "text-link", "font-sans"]));
    expect(textOf(comma)).toBe(", ");
    expect(classesOf(comma)).toContain("sr-only");
  });

  it("has no span in the h1 without an eyebrow", () => {
    expect(find(find(renderMarkup(<PageHeader title="Members" />), byTag("h1"))!, byTag("span"))).toBeUndefined();
  });

  it("puts the actions under the title on phones by default, and beside it on request", () => {
    const below = renderMarkup(<PageHeader title="Members" actions={<a href="/x">All</a>} />).children[0];
    expect(classesOf(below as never)).toEqual(expect.arrayContaining(["flex-col", "sm:flex-row"]));
    expect(classesOf(below as never)).not.toContain("flex-row");

    const beside = renderMarkup(<PageHeader title="Members" actions={<a href="/x">All</a>} actionsOnPhone="beside" />).children[0];
    expect(classesOf(beside as never)).toEqual(expect.arrayContaining(["flex-row", "items-start", "justify-between"]));
    expect(classesOf(beside as never)).not.toContain("flex-col");
    expect(classesOf(beside as never)).not.toContain("items-end");
  });
});

describe("SectionHeader", () => {
  it("renders the title as an h2 in the display style, in the source's case", () => {
    const heading = find(renderMarkup(<SectionHeader title="Recent payments" />), byTag("h2"));
    expect(heading && textOf(heading)).toBe("Recent payments");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["display-heading", "wrap-anywhere"]));
  });
});
