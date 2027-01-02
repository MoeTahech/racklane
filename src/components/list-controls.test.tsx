import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { FilterChips } from "./filter-chips";
import { OpenRowLink, PersonCell } from "./person-cell";
import { SearchForm } from "./search-form";

describe("FilterChips", () => {
  const root = renderMarkup(
    <FilterChips
      label="Filter by status"
      chips={[
        { id: "all", label: "All", count: 12, href: "/list", current: false },
        { id: "frozen", label: "Frozen", count: 0, href: "/list?status=frozen", current: true },
      ]}
    />,
  );
  const links = findAll(root, byTag("a"));

  it("is a named list of links, each with its count", () => {
    expect(find(root, byTag("nav"))?.attrs["aria-label"]).toBe("Filter by status");
    expect(findAll(root, byTag("li"))).toHaveLength(2);
    expect(links.map((link) => [textOf(link), link.attrs.href])).toEqual([
      ["All 12", "/list"],
      ["Frozen 0", "/list?status=frozen"],
    ]);
  });

  it("leaves the count out where there is none", () => {
    const ranges = renderMarkup(<FilterChips label="Filter by days" chips={[{ id: "today", label: "Today", href: "/list", current: true }]} />);
    expect(textOf(find(ranges, byTag("a"))!)).toBe("Today");
  });

  it("marks only the chosen filter", () => {
    expect(links.map((link) => link.attrs["aria-current"])).toEqual([undefined, "true"]);
  });

  it("is 44 px tall on a coarse pointer, inside a row with room for the focus outline", () => {
    expect(classesOf(links[0])).toContain("pointer-coarse:h-11");
    expect(classesOf(find(root, byTag("ul")))).toEqual(expect.arrayContaining(["overflow-x-auto", "py-1"]));
  });
});

describe("SearchForm", () => {
  const render = (keep?: Record<string, string | undefined>) =>
    renderMarkup(<SearchForm label="Search members" placeholder="Search by name" query="ann" keep={keep} />);

  it("is a GET search form with a named field, the last search and a button", () => {
    const form = find(render(), byAttr("role", "search"))!;
    expect(form.tag).toBe("form");
    expect(form.attrs.method).toBeUndefined();
    expect(find(form, byAttr("name", "q"))?.attrs).toMatchObject({ type: "search", value: "ann", "aria-label": "Search members" });
    expect(find(form, byAttr("type", "submit"))).toBeDefined();
  });

  it("searches its own page, or the list it names", () => {
    expect(find(render(), byAttr("role", "search"))?.attrs).not.toHaveProperty("action");
    const elsewhere = renderMarkup(<SearchForm label="Find a member" placeholder="Name" action="/people" />);
    expect(find(elsewhere, byAttr("role", "search"))?.attrs.action).toBe("/people");
    expect(find(elsewhere, byAttr("name", "q"))?.attrs.value).toBe("");
  });

  it("keeps the chosen filter, and sends nothing for one that isn't set", () => {
    const hidden = (keep?: Record<string, string | undefined>) =>
      findAll(render(keep), byAttr("type", "hidden")).map((input) => [input.attrs.name, input.attrs.value]);
    expect(hidden({ status: "frozen", role: undefined })).toEqual([["status", "frozen"]]);
    expect(hidden()).toEqual([]);
  });
});

describe("PersonCell", () => {
  it("links the name, with the hidden context after it", () => {
    const root = renderMarkup(<PersonCell name="Ann Bell" href="/people/1" linkContext=", Basic" detail="ann@example.test" />);
    const link = find(root, byTag("a"))!;
    expect([textOf(link), link.attrs.href]).toEqual(["Ann Bell, Basic", "/people/1"]);
    expect(textOf(root)).toContain("ann@example.test");
  });

  it("swaps the second line for the phone's own one", () => {
    const root = renderMarkup(<PersonCell name="Ann Bell" detail="ann@example.test" phoneDetail="Basic, 3 days left" />);
    const [, detail, phone] = findAll(root, byTag("p"));
    expect(classesOf(detail)).toEqual(expect.arrayContaining(["hidden", "@2xl/data-table:block"]));
    expect(textOf(phone)).toBe("Basic, 3 days left");
    expect(classesOf(phone)).toContain("@2xl/data-table:hidden");
  });

  it("takes the initials from the name alone, without a link when there is none", () => {
    const root = renderMarkup(<PersonCell name="Ann Bell (you)" initialsOf="Ann Bell" />);
    expect(textOf(find(root, byAttr("data-slot", "initials-avatar"))!)).toBe("AB");
    expect(find(root, byTag("a"))).toBeUndefined();
  });
});

describe("OpenRowLink", () => {
  it("is for the mouse only: hidden from screen readers and out of the tab order", () => {
    expect(find(renderMarkup(<OpenRowLink href="/people/1" />), byTag("a"))?.attrs).toMatchObject({ "aria-hidden": "true", tabindex: "-1" });
  });
});
