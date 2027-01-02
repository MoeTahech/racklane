import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { PriceValue, StatValue } from "./stat-value";

describe("StatValue", () => {
  it("has the membership card's sizes: one for the days left, a smaller one for words", () => {
    const [days, words] = (["pass", "pass-words"] as const).map((size) => find(renderMarkup(<StatValue size={size}>61</StatValue>), byTag("span")));
    expect(textOf(days!)).toBe("61");
    expect(classesOf(days)).toEqual(expect.arrayContaining(["display-figure", "text-foreground", "text-[5.25rem]"]));
    expect(classesOf(days)).not.toContain("display-heading");
    expect(classesOf(words)).toEqual(expect.arrayContaining(["display-figure", "text-[3.25rem]"]));
  });

  it("is ice blue for a frozen membership", () => {
    const days = find(renderMarkup(<StatValue size="pass" tone="ice">48</StatValue>), byTag("span"));
    expect(classesOf(days)).toContain("text-pass-ice");
    expect(classesOf(days)).not.toContain("text-foreground");
  });

  it("is foreground-coloured by default", () => {
    expect(classesOf(find(renderMarkup(<StatValue>30</StatValue>), byTag("span")))).toContain("text-foreground");
  });

  it("has an xl size, and an inherit tone that sets no colour", () => {
    const value = find(renderMarkup(<StatValue size="xl" tone="inherit">$27</StatValue>), byTag("span"));
    expect(value?.attrs.class).toBe("display-figure text-[clamp(84px,9vw,118px)] leading-[.85] tabular-nums");
  });
});

describe("PriceValue", () => {
  const price = (cents: number, size: "xl" | "strip") =>
    find(renderMarkup(<PriceValue cents={cents} size={size} />), byTag("span"))!;

  it("reads as one price", () => {
    expect(textOf(price(2700, "xl"))).toBe("$27");
    expect(textOf(price(12750, "xl"))).toBe("$127.50");
  });

  it("has the dollar sign in the brand colour on the pass, never over the strip's photo", () => {
    const signs = (["xl", "strip"] as const).map((size) => findAll(price(2700, size), byTag("span"))[0]);
    expect(signs.map(textOf)).toEqual(["$", "$"]);
    expect(signs.map((sign) => classesOf(sign).includes("text-primary"))).toEqual([true, false]);
  });

  it.each(["xl", "strip"] as const)("has a smaller %s size for prices with cents or thousands", (size) => {
    const look = (cents: number) => price(cents, size).attrs.class;
    expect(look(12700)).toBe(look(2700));
    expect(look(12750)).not.toBe(look(2700));
    expect([2750, 120000].map(look)).toEqual([look(12750), look(12750)]);
  });

  it("keeps the final price's size while it counts", () => {
    const counting = find(renderMarkup(<PriceValue cents={12750} shownCents={3000} size="xl" />), byTag("span"))!;
    expect(textOf(counting)).toBe("$30");
    expect(counting.attrs.class).toBe(price(12750, "xl").attrs.class);
  });
});
