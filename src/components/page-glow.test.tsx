import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup } from "../../tests/support/markup";
import { GlowLines } from "./glow-lines";
import { PageGlow } from "./page-glow";

describe("PageGlow", () => {
  const glow = () => find(renderMarkup(<PageGlow />), byAttr("data-slot", "page-glow"))!;

  it("is decoration behind the page, which takes no clicks and isn't on paper or in forced colours", () => {
    expect(glow().attrs["aria-hidden"]).toBe("true");
    expect(classesOf(glow())).toEqual(
      expect.arrayContaining(["pointer-events-none", "absolute", "-z-10", "print:hidden", "forced-colors:hidden"]),
    );
  });

  it("never makes a page scroll, neither sideways nor down", () => {
    expect(classesOf(glow())).toEqual(expect.arrayContaining(["overflow-hidden", "inset-x-0", "max-h-full"]));
  });
});

describe("GlowLines", () => {
  const strokes = (look: "landing" | "page") =>
    findAll(renderMarkup(<GlowLines look={look} />), byTag("path")).flatMap((path) => classesOf(path));

  it("keeps the landing page's colours to the landing page", () => {
    expect(strokes("landing")).toHaveLength(9);
    expect(strokes("page")).toHaveLength(9);
    expect(strokes("landing").every((name) => name.startsWith("stroke-landing-"))).toBe(true);
    expect(strokes("page").every((name) => name.startsWith("stroke-glow-"))).toBe(true);
  });
});
