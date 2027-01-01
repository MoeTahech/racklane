import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup } from "../../../tests/support/markup";
import { LightLanes } from "./light-lanes";

describe("LightLanes", () => {
  it("is an empty decoration that is invisible until the script draws it", () => {
    const canvas = find(renderMarkup(<LightLanes shape="opening" />), byTag("canvas"))!;
    expect(canvas.attrs["aria-hidden"]).toBe("true");
    expect(classesOf(canvas)).toEqual(expect.arrayContaining(["opacity-0", "pointer-events-none"]));
    expect(canvas.children).toEqual([]);
  });
});
