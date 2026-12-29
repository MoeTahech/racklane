import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { GymPanels } from "./gym-panels";

// The server markup: what a visitor without JavaScript keeps.
const section = renderMarkup(<GymPanels />);
const buttons = findAll(section, byTag("button"));

describe("GymPanels, before the script runs", () => {
  it("has five buttons, each with its title and its text", () => {
    expect(buttons.map(textOf)).toEqual([
      "Dumbbells Light to heavy, all in one row.",
      "Machines Guided weights when you want control.",
      "Cardio Treadmills by the window.",
      "Barbells Squat, press and pull.",
      "Classes Train in a group, led by a coach.",
    ]);
    expect(buttons.every((button) => button.attrs.type === "button")).toBe(true);
  });

  it("has the first panel open, and only that one", () => {
    expect(buttons.map((button) => button.attrs["aria-pressed"])).toEqual(["true", "false", "false", "false", "false"]);
  });

  it("hides no text and gives the five panels the same width", () => {
    const classes = findAll(section, () => true).flatMap(classesOf);
    // The entrance's class needs an attribute that only the script sets.
    const hiding = classes.filter((name) => /opacity-0$|(^|:)(hidden|invisible|sr-only)$/.test(name));
    expect(hiding.filter((name) => name !== "not-print:data-waiting:opacity-0")).toEqual([]);
    expect(findAll(section, (element) => "data-waiting" in element.attrs)).toEqual([]);
    expect(new Set(buttons.map((button) => button.attrs.class)).size).toBe(1);
  });

  it("loads the photos late, with an empty alt and their own sizes", () => {
    const photos = findAll(section, byTag("img"));
    expect(photos).toHaveLength(5);
    for (const photo of photos) {
      expect(photo.attrs).toMatchObject({ alt: "", loading: "lazy", "data-nimg": "fill" });
      expect(photo.attrs.sizes).toMatch(/600px$/);
    }
  });

  it("is a section named by its heading", () => {
    const region = find(section, byTag("section"))!;
    const heading = find(section, byAttr("id", region.attrs["aria-labelledby"]))!;
    expect(region.attrs.id).toBe("gym");
    expect(heading.tag).toBe("h2");
    expect(textOf(heading)).toBe("Pick your spot");
  });

  it("puts each title in a grid, where a span gets its own layer", () => {
    for (const button of buttons) {
      const title = find(button, (node) => classesOf(node).includes("display-heading"))!;
      expect(title.tag).toBe("span");
      expect(classesOf(title.parent!)).toContain("grid");
    }
  });
});
