import { describe, expect, it } from "vitest";
import { APP_NAME, APP_NAME_PARTS } from "@/lib/brand";
import { byTag, classesOf, elements, find, renderMarkup, textOf } from "../../../tests/support/markup";
import { Wordmark } from "./wordmark";

describe("Wordmark", () => {
  const link = find(renderMarkup(<Wordmark />), byTag("a"));

  it("links home with the name as one word", () => {
    expect(link?.attrs.href).toBe("/");
    expect(textOf(link!)).toBe(APP_NAME);
  });

  it("renders the parts as two spans, the second in the brand colour", () => {
    const spans = elements(link!);
    expect(spans.map((span) => [span.tag, textOf(span)])).toEqual(APP_NAME_PARTS.map((part) => ["span", part]));
    expect(classesOf(spans[0])).not.toContain("text-primary");
    expect(classesOf(spans[1])).toContain("text-primary");
  });

  it("uppercases by CSS only", () => {
    expect(classesOf(link)).toContain("uppercase");
    expect(textOf(link!)).not.toBe(APP_NAME.toUpperCase());
  });
});
