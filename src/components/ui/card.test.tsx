import { describe, expect, it } from "vitest";
import { byAttr, classesOf, find, renderMarkup } from "../../../tests/support/markup";
import { Card, CardTitle } from "./card";

const SM = "group-data-[size=sm]/card:";

describe("CardTitle", () => {
  it("uses the display style", () => {
    const title = find(renderMarkup(<CardTitle>Plan</CardTitle>), byAttr("data-slot", "card-title"));
    expect(classesOf(title)).toEqual(expect.arrayContaining(["display-heading", "text-lg"]));
  });

  it("is overridden to Geist semibold sentence case inside a size sm card", () => {
    const tree = renderMarkup(
      <Card size="sm">
        <CardTitle>EUR</CardTitle>
      </Card>,
    );
    expect(find(tree, byAttr("data-slot", "card"))?.attrs["data-size"]).toBe("sm");
    expect(classesOf(find(tree, byAttr("data-slot", "card-title")))).toEqual(
      expect.arrayContaining(
        ["font-sans", "text-base", "leading-snug", "font-semibold", "tracking-normal", "normal-case"].map(
          (name) => SM + name,
        ),
      ),
    );
  });
});
