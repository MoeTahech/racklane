import { describe, expect, it } from "vitest";
import { APP_NAME, APP_NAME_PARTS } from "@/lib/brand";
import { byAttr, byTag, classesOf, elements, find, renderMarkup, textOf } from "../../../tests/support/markup";
import { Wordmark } from "./wordmark";

describe("Wordmark", () => {
  const link = find(renderMarkup(<Wordmark />), byTag("a"))!;
  const [name, visible] = elements(link);

  it("links home and gives screen readers the whole name once", () => {
    expect(link.attrs.href).toBe("/");
    expect(link.attrs).not.toHaveProperty("aria-label");
    expect(elements(link)).toHaveLength(2);
    expect(classesOf(name)).toContain("sr-only");
    expect(name.attrs).not.toHaveProperty("aria-hidden");
    expect(textOf(name)).toBe(APP_NAME);
    expect(visible.attrs["aria-hidden"]).toBe("true");
  });

  it("draws the mark in place of the first letter, then the rest of the name", () => {
    const [mark, ...letters] = elements(visible);
    expect(mark).toBe(find(visible, byAttr("data-slot", "logo-mark")));
    expect(letters.map((part) => part.tag)).toEqual(["span", "span"]);
    expect(letters.map(textOf)).toEqual([APP_NAME_PARTS[0].slice(1), APP_NAME_PARTS[1]]);
    expect(classesOf(letters[0])).not.toContain("text-primary");
    expect(classesOf(letters[1])).toContain("text-primary");
  });

  // The mark is a drawn R: a name with another first letter needs another mark.
  it("belongs to a name that starts with R", () => {
    expect(APP_NAME.startsWith("R")).toBe(true);
  });

  it("uppercases the visible letters by CSS only", () => {
    expect(classesOf(visible)).toContain("uppercase");
    expect(textOf(visible)).not.toBe(textOf(visible).toUpperCase());
  });
});
