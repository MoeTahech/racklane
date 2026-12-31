import { describe, expect, it } from "vitest";
import { byTag, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { HighlightedText, matchesQuery } from "./highlighted-text";

describe("matchesQuery", () => {
  it.each([
    ["maya@example.test", "MAYA", true],
    ["maya@example.test", "a.b", false],
    ["maya@example.test", "", false],
    ["maya@example.test", undefined, false],
  ])("%j with %j: %j, as the marks would show", (text, query, matches) => {
    expect(matchesQuery(text, query)).toBe(matches);
  });
});

function marked(text: string, query?: string) {
  const root = renderMarkup(<HighlightedText text={text} query={query} />);
  return { text: textOf(root), marks: findAll(root, byTag("mark")).map(textOf) };
}

describe("HighlightedText", () => {
  it.each([
    ["Maya Haddad", "ma", ["Ma"]],
    ["Omar Maalouf", "MA", ["ma", "Ma"]],
    ["Maya Haddad", " maya h ", ["Maya H"]],
    ["José Núñez", "NÚÑ", ["Núñ"]],
    ["İpek Şahin", "şa", ["Şa"]],
    ["Maya Haddad", "lea", []],
    ["Maya Haddad", "", []],
    ["Maya Haddad", undefined, []],
  ])("marks in %j what %j matches, and keeps the text whole", (text, query, marks) => {
    expect(marked(text, query)).toEqual({ text, marks });
  });

  it.each(["a.b", "a+b", "(a)", "[a", "a\\b", "a|b", "^a$", "a*?", "{a}", "a/b", "a-b"])("takes %j as letters, not as a pattern", (query) => {
    expect(marked(`x ${query} y`, query).marks).toEqual([query]);
    expect(marked("ab a_b", query).marks).toEqual([]);
  });

  it("shows markup in a name or a search as text", () => {
    expect(marked("<b>Maya</b>", "<b>")).toEqual({ text: "<b>Maya</b>", marks: ["<b>"] });
  });
});
