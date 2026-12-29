import { describe, expect, it } from "vitest";
import { classesOf, elements, renderMarkup, textOf } from "../../tests/support/markup";
import { DisplayTitle } from "./display-title";

const LEVELS = ["h1", "h2", "h3", "span"] as const;
const SIZES = ["hero", "ending", "section", "item", "panel", "panel-open", "step", "strip", "pass", "seat"] as const;

const COMBINATIONS = LEVELS.flatMap((as) => SIZES.map((size) => [as, size] as const));

describe("DisplayTitle", () => {
  it.each(COMBINATIONS)("renders <%s> at size %s", (as, size) => {
    const [title] = elements(renderMarkup(<DisplayTitle as={as} size={size}>Pick your spot</DisplayTitle>));
    expect(title.tag).toBe(as);
    expect(textOf(title)).toBe("Pick your spot");
    expect(classesOf(title)).toEqual(expect.arrayContaining(["display-heading", "will-change-transform"]));
  });

  it.each(SIZES)("size %s looks the same on every element", (size) => {
    const looks = LEVELS.map((as) => {
      const [title] = elements(renderMarkup(<DisplayTitle as={as} size={size}>Plans</DisplayTitle>));
      return title.attrs.class;
    });
    expect(new Set(looks).size).toBe(1);
  });

  it("has a different look for each size", () => {
    const looks = SIZES.map((size) => {
      const [title] = elements(renderMarkup(<DisplayTitle as="h2" size={size}>Plans</DisplayTitle>));
      return title.attrs.class;
    });
    expect(new Set(looks).size).toBe(SIZES.length);
  });

  it("takes an id, so a section can be labelled by it, and lets className override the size", () => {
    const [title] = elements(
      renderMarkup(
        <DisplayTitle as="h2" size="item" id="plans-title" className="text-[34px]/[.93]">
          Plans
        </DisplayTitle>,
      ),
    );
    expect(title.attrs.id).toBe("plans-title");
    expect(classesOf(title)).toEqual([
      "display-heading",
      "tracking-[.005em]",
      "will-change-transform",
      "forced-colors:leading-[1.2]",
      "text-[34px]/[.93]",
    ]);
  });

  it.each(SIZES)("size %s gets taller lines in forced colours, so no line's background covers the next text", (size) => {
    const [title] = elements(renderMarkup(<DisplayTitle as="h2" size={size}>Plans</DisplayTitle>));
    expect(classesOf(title)).toContain("forced-colors:leading-[1.2]");
  });
});
