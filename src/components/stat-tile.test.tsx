import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { PriceValue, StatTile, StatValue } from "./stat-tile";

describe("StatTile", () => {
  it("reads label, value, unit and sub in that order", () => {
    const tile = renderMarkup(<StatTile label="Freeze days left" value="30" unit="of 30" sub="per 12 months" />);
    expect(findAll(tile, byTag("p")).map(textOf)).toEqual(["Freeze days left", "30 of 30", "per 12 months"]);
  });

  it("shows the unit in the display figure style, never the uppercase heading style", () => {
    const tile = renderMarkup(<StatTile label="Freeze days left" value="30" unit="of 30" />);
    const unit = find(tile, (element) => element.tag === "span" && textOf(element) === "of 30");
    expect(classesOf(unit)).toContain("display-figure");
    expect(classesOf(unit)).not.toContain("display-heading");
  });

  it("is a card and leaves out the unit and the sub when not given", () => {
    const tile = renderMarkup(<StatTile label="Last payment" value="$40.00" />);
    expect(find(tile, byAttr("data-slot", "card"))).toBeDefined();
    expect(findAll(tile, byTag("p")).map(textOf)).toEqual(["Last payment", "$40.00"]);
  });

  it("shows the value in the display font", () => {
    const value = find(renderMarkup(<StatTile label="Last payment" value="$40.00" />), (element) =>
      classesOf(element).includes("display-figure"),
    );
    expect(value && textOf(value)).toBe("$40.00");
  });

  it("hides the icon from assistive technology and from phones", () => {
    const tile = renderMarkup(<StatTile label="Last payment" value="$40.00" icon={<svg data-testid="icon" />} />);
    const wrapper = find(tile, byAttr("aria-hidden", "true"));
    expect(wrapper && find(wrapper, byTag("svg"))).toBeDefined();
    expect(classesOf(wrapper)).toEqual(expect.arrayContaining(["hidden", "sm:inline-flex"]));
  });

  it("has no icon wrapper without an icon", () => {
    expect(find(renderMarkup(<StatTile label="Last payment" value="$40.00" />), byAttr("aria-hidden"))).toBeUndefined();
  });
});

describe("StatValue", () => {
  it("uses the link colour for the period card's big number, and a larger size on request", () => {
    const value = find(renderMarkup(<StatValue tone="link" size="lg">61</StatValue>), byTag("span"));
    expect(textOf(value!)).toBe("61");
    expect(classesOf(value)).toEqual(expect.arrayContaining(["display-figure", "text-link", "text-6xl"]));
    expect(classesOf(value)).not.toContain("display-heading");
  });

  it("is foreground-coloured by default", () => {
    expect(classesOf(find(renderMarkup(<StatValue>30</StatValue>), byTag("span")))).toContain("text-foreground");
  });

  it("keeps the exact classes of the sizes and tones the member pages use", () => {
    const classNames = [<StatValue key="a">30</StatValue>, <StatValue key="b" tone="link" size="lg">61</StatValue>].map(
      (value) => find(renderMarkup(value), byTag("span"))?.attrs.class,
    );
    expect(classNames).toEqual([
      "display-figure text-3xl sm:text-4xl text-foreground",
      "display-figure text-6xl sm:text-7xl text-link",
    ]);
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
