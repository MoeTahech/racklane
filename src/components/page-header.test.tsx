import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { PageHeader, SectionHeader } from "./page-header";

describe("PageHeader", () => {
  it("has room for a page switch from md up, and none on phones and paper", () => {
    const row = renderMarkup(<PageHeader title="Members" pages={<p>1 to 25 of 42</p>} />);
    const pages = find(row, byAttr("data-slot", "header-pages"));
    expect(classesOf(pages)).toEqual(expect.arrayContaining(["hidden", "md:block", "print:hidden"]));
    expect(find(renderMarkup(<PageHeader title="Members" />), byAttr("data-slot", "header-pages"))).toBeUndefined();
  });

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
    expect(classesOf(eyebrow)).toEqual(expect.arrayContaining(["block", "text-link", "font-sans", "leading-normal"]));
    expect(textOf(comma)).toBe(", ");
    expect(classesOf(comma)).toContain("sr-only");
  });

  it("keeps the eyebrow in the source's case on a compact page only", () => {
    const eyebrow = classesOf(find(renderMarkup(<PageHeader eyebrow="Your membership" title="Basic" />), byTag("span")));
    expect(eyebrow).toContain("compact:normal-case");
    expect(eyebrow).not.toContain("normal-case");
  });

  it("has no span in the h1 without an eyebrow", () => {
    expect(find(find(renderMarkup(<PageHeader title="Members" />), byTag("h1"))!, byTag("span"))).toBeUndefined();
  });

  it("puts the actions under the title on phones", () => {
    const below = renderMarkup(<PageHeader title="Members" actions={<a href="/x">All</a>} />).children[0];
    expect(classesOf(below as never)).toEqual(expect.arrayContaining(["flex-col", "sm:flex-row"]));
    expect(classesOf(below as never)).not.toContain("flex-row");
  });

  it("moves the actions under the title when both don't fit, instead of squeezing the title", () => {
    const row = renderMarkup(<PageHeader title="Sami Khan" person actions={<a href="/x">All</a>} />).children[0];
    expect(classesOf(row as never)).toContain("sm:flex-wrap");
  });

  it("puts the way back to the list before the title, outside the heading", () => {
    const root = renderMarkup(<PageHeader title="Sami Khan" back={{ href: "/admin/members", label: "All members" }} />);
    const [link] = findAll(root, byTag("a"));
    expect([textOf(link), link.attrs.href]).toEqual(["All members", "/admin/members"]);
    expect(textOf(root)).toBe("All membersSami Khan");
    expect(textOf(find(root, byTag("h1"))!)).toBe("Sami Khan");
  });

  it("puts a note beside the title, outside the heading", () => {
    const root = renderMarkup(<PageHeader title="Today" note="Thursday 31 December" />);
    expect(textOf(find(root, byTag("h1"))!)).toBe("Today");
    expect(textOf(find(root, byTag("p"))!)).toBe("Thursday 31 December");
  });

  it("is smaller on compact pages only", () => {
    expect(classesOf(find(renderMarkup(<PageHeader title="Members" />), byTag("h1")))).toEqual(
      expect.arrayContaining(["compact:text-[2.125rem]", "compact:md:text-[2.5rem]"]),
    );
  });

  it("shows a person's initials beside their name, for the eye only", () => {
    const root = renderMarkup(<PageHeader title="Sami Khan" person />);
    const avatar = find(root, (element) => element.attrs["aria-hidden"] === "true")!;
    expect(textOf(avatar)).toBe("SK");
    expect(textOf(find(root, byTag("h1"))!)).toBe("Sami Khan");
  });
});

describe("SectionHeader", () => {
  it("renders the title as an h2 in the display style, in the source's case", () => {
    const heading = find(renderMarkup(<SectionHeader title="Recent payments" />), byTag("h2"));
    expect(heading && textOf(heading)).toBe("Recent payments");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["display-heading", "wrap-anywhere"]));
    expect(find(heading!, byTag("span"))).toBeUndefined();
  });

  it("reads the count as part of the heading, in the body's type", () => {
    const heading = find(renderMarkup(<SectionHeader title="Invites" count="2 waiting" />), byTag("h2"))!;
    expect(textOf(heading)).toBe("Invites 2 waiting");
    expect(classesOf(find(heading, byTag("span")))).toEqual(expect.arrayContaining(["font-sans", "normal-case"]));
  });

  it("has room for a page switch from md up, outside the heading, and none on phones and paper", () => {
    const root = renderMarkup(<SectionHeader title="Invites" count="2 waiting" pages={<p>1 to 10 of 12</p>} />);
    const pages = find(root, byAttr("data-slot", "header-pages"))!;
    expect(textOf(pages)).toBe("1 to 10 of 12");
    expect(classesOf(pages)).toEqual(expect.arrayContaining(["hidden", "md:block", "print:hidden"]));
    expect(textOf(find(root, byTag("h2"))!)).toBe("Invites 2 waiting");
    expect(find(renderMarkup(<SectionHeader title="Invites" />), byAttr("data-slot", "header-pages"))).toBeUndefined();
  });

  it("shows the count as a grey chip, and in orange when it waits for the admin", () => {
    const chip = (waiting?: boolean) =>
      classesOf(find(renderMarkup(<SectionHeader title="Freeze requests" count="2 waiting" waiting={waiting} />), byAttr("data-slot", "count-chip")));
    expect(chip()).toEqual(expect.arrayContaining(["bg-accent", "text-accent-foreground", "border-transparent"]));
    expect(chip(true)).toEqual(expect.arrayContaining(["bg-primary", "text-primary-foreground", "border-transparent"]));
  });
});
