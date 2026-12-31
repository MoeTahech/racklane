import { describe, expect, it, vi } from "vitest";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { FilterChips } from "./filter-chips";
import { FilterSelect } from "./filter-select";
import { NoMatches } from "./no-matches";
import { OpenRowLink, PersonCell } from "./person-cell";
import { SearchForm } from "./search-form";

vi.mock("next/navigation", async (importOriginal) => (await import("../../tests/support/navigation")).withTestRouter(importOriginal));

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

  it("prints only the chosen filter, without the look of a control", () => {
    const [other, chosen] = findAll(root, byTag("li"));
    expect(classesOf(other)).toContain("print:hidden");
    expect(classesOf(chosen)).not.toContain("print:hidden");
    // Light text on a dark chip is for the screen: paper drops the fill.
    const colours = classesOf(links[1]).filter((name) => /aria-\[current=true\]:(bg|text)-/.test(name));
    expect(colours.length).toBeGreaterThan(0);
    expect(colours.filter((name) => !name.startsWith("not-print:"))).toEqual([]);
  });

  it("is 44 px tall on a coarse pointer, inside a row with room for the focus outline", () => {
    expect(classesOf(links[0])).toContain("pointer-coarse:h-11");
    expect(classesOf(find(root, byTag("ul")))).toEqual(expect.arrayContaining(["overflow-x-auto", "py-1"]));
  });
});

describe("FilterSelect", () => {
  const root = renderMarkup(
    <FilterChips
      label="Filter by days"
      chips={[{ id: "today", label: "Today", href: "/list", current: true }]}
      after={
        <FilterSelect
          label="Status"
          value="VOIDED"
          options={[
            { id: "", label: "All statuses", href: "/list" },
            { id: "VOIDED", label: "Voided", href: "/list?status=VOIDED" },
          ]}
        />
      }
    />,
  );

  it("is a named select with the chosen option, beside the chips and not in their list", () => {
    const select = find(root, byTag("select"))!;
    expect(select.attrs["aria-label"]).toBe("Status");
    expect(findAll(select, byTag("option")).map((option) => [textOf(option), "selected" in option.attrs])).toEqual([
      ["All statuses", false],
      ["Voided", true],
    ]);
    expect(find(find(root, byTag("nav"))!, byTag("select"))).toBeUndefined();
  });

  it("isn't printed, and scrolls with the chips on a phone", () => {
    expect(classesOf(find(root, byAttr("data-slot", "native-select-wrapper")))).toContain("print:hidden");
    expect(classesOf(elements(root)[0])).toEqual(expect.arrayContaining(["overflow-x-auto", "py-1"]));
    expect(classesOf(find(root, byTag("ul")))).not.toContain("overflow-x-auto");
  });
});

describe("SearchForm", () => {
  const render = (keep?: Record<string, string | undefined>) =>
    renderMarkup(<SearchForm label="Search members" path="/people" query="ann" keep={keep} found="3 people found" />);

  it("is a GET search form of its list with a named field and the last search, so Enter sends it without JavaScript", () => {
    const form = find(render(), byAttr("role", "search"))!;
    expect(form.tag).toBe("form");
    expect(form.attrs.method).toBeUndefined();
    expect(form.attrs.action).toBe("/people");
    expect(find(form, byAttr("name", "q"))?.attrs).toMatchObject({ type: "search", value: "ann", "aria-label": "Search members" });
    // Enter sends a form without a button only while it has a single field to type in.
    expect(findAll(form, (element) => element.tag === "input" && element.attrs.type !== "hidden")).toHaveLength(1);
  });

  it("prints what was searched for as text instead of the field, and nothing without a search", () => {
    const printed = (root: ReturnType<typeof renderMarkup>) => find(root, (element) => classesOf(element).includes("print:block"));
    expect(textOf(printed(render())!)).toBe("Search: ann");
    expect(classesOf(find(render(), byAttr("name", "q")))).toContain("print:hidden");
    expect(printed(renderMarkup(<SearchForm label="Search members" path="/people" />))).toBeUndefined();
  });

  it("has no clear button without JavaScript, where it could do nothing", () => {
    expect(find(render(), byTag("button"))).toBeUndefined();
  });

  it("has its live region from the start, and says nothing when the page loads", () => {
    const region = find(render(), byAttr("role", "status"))!;
    expect(textOf(region)).toBe("");
    expect(classesOf(region)).toContain("sr-only");
  });

  it("keeps the chosen filter, and sends nothing for one that isn't set", () => {
    const hidden = (keep?: Record<string, string | undefined>) =>
      findAll(render(keep), byAttr("type", "hidden")).map((input) => [input.attrs.name, input.attrs.value]);
    expect(hidden({ status: "frozen", role: undefined })).toEqual([["status", "frozen"]]);
    expect(hidden()).toEqual([]);
  });
});

describe("NoMatches", () => {
  it("repeats the search and has one way on, where the search form looks for it", () => {
    const root = renderMarkup(
      <NoMatches before="No payments by" query="maya" after=" in these dates" link={{ href: "/list?q=maya", label: "Look in all dates" }} />,
    );
    expect(textOf(root)).toBe("No payments by “maya” in these dates.Look in all dates");
    const links = findAll(find(root, byAttr("data-slot", "no-matches"))!, byTag("a"));
    expect(links.map((link) => link.attrs.href)).toEqual(["/list?q=maya"]);
  });
});

describe("PersonCell", () => {
  it("marks the search in the name and the email, and keeps the initials and the link's name whole", () => {
    const root = renderMarkup(<PersonCell name="Maya Haddad" href="/people/1" detail="maya@example.test" highlight="maya" />);
    expect(findAll(root, byTag("mark")).map(textOf)).toEqual(["Maya", "maya"]);
    expect(textOf(find(root, byTag("a"))!)).toBe("Maya Haddad");
    expect(textOf(find(root, byAttr("data-slot", "initials-avatar"))!)).toBe("MH");
  });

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

  it("says in a narrow table what its missing columns would, in place of the email", () => {
    const root = renderMarkup(
      <PersonCell name="Ann Bell" detail="ann@example.test" phoneDetail="Basic, ends 31 Mar" narrowDetail="Basic" highlight="bell" />,
    );
    const [, detail, narrow, phone] = findAll(root, byTag("p"));
    expect(classesOf(detail)).toEqual(expect.arrayContaining(["hidden", "@4xl/data-table:block"]));
    expect(classesOf(detail)).not.toContain("@2xl/data-table:block");
    expect(textOf(narrow)).toBe("Basic");
    expect(classesOf(narrow)).toEqual(expect.arrayContaining(["hidden", "@2xl/data-table:block", "@4xl/data-table:hidden"]));
    expect(classesOf(phone)).toContain("@2xl/data-table:hidden");
  });

  it("keeps the email on phones only when the search found it there and not in the name", () => {
    const hidden = (highlight: string) => {
      const root = renderMarkup(
        <PersonCell name="Maya Haddad" detail="maya.h@example.test" phoneDetail="Basic, ends 31 Mar" highlight={highlight} />,
      );
      const email = findAll(root, byTag("p")).find((line) => textOf(line) === "maya.h@example.test");
      return classesOf(email).includes("hidden");
    };
    expect([hidden("example"), hidden("maya"), hidden("")]).toEqual([false, true, true]);
  });

  it("leaves the initials out below 360 px", () => {
    const root = renderMarkup(<PersonCell name="Ann Bell" />);
    const around = findAll(root, byTag("div")).find((element) => elements(element)[0]?.attrs["data-slot"] === "initials-avatar");
    expect(classesOf(around)).toContain("max-[360px]:hidden");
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
