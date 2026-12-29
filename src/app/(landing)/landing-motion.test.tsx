import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup, textOf } from "../../../tests/support/markup";
import { DriftLayers, Entrance, OpeningLayers, Tilt } from "./landing-motion";

describe.each([
  ["Entrance", Entrance],
  ["OpeningLayers", OpeningLayers],
  ["DriftLayers", DriftLayers],
  ["Tilt", Tilt],
])("%s", (_name, Box) => {
  const box = () => find(renderMarkup(<Box className="own">Words</Box>), byTag("div"))!;

  it("leaves the server's HTML in its final place, so nothing depends on the script", () => {
    expect(textOf(box())).toBe("Words");
    expect(box().attrs).not.toHaveProperty("style");
    expect(box().attrs).not.toHaveProperty("data-waiting");
    expect(classesOf(box())).toContain("own");
  });
});

describe("Entrance", () => {
  it("only hides with the attribute the script sets, and never in print", () => {
    const classes = classesOf(find(renderMarkup(<Entrance>Words</Entrance>), byTag("div")));
    const hiding = classes.filter((name) => /opacity-0|translate-y/.test(name));
    expect(hiding).toHaveLength(2);
    expect(hiding.every((name) => name.startsWith("not-print:data-waiting:"))).toBe(true);
  });
});
