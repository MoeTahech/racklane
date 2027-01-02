import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { ChoiceField } from "./choice-field";

const CHOICES = [
  { value: "CASH", label: "Cash" },
  { value: "OMT", label: "OMT" },
];

const render = (error?: string) =>
  renderMarkup(<ChoiceField id="method" name="method" legend="How did they pay?" choices={CHOICES} error={error} required />);

describe("ChoiceField", () => {
  it("is a named group of native radios, each labelled by its own tile, with none chosen", () => {
    const root = render();
    const group = find(root, byTag("fieldset"))!;
    expect(group.attrs).toMatchObject({ role: "radiogroup", "aria-required": "true" });
    expect(textOf(find(group, byTag("legend"))!)).toBe("How did they pay?");
    expect(findAll(group, byTag("label")).map((label) => [textOf(label), find(label, byTag("input"))?.attrs.value])).toEqual([
      ["Cash", "CASH"],
      ["OMT", "OMT"],
    ]);
    for (const radio of findAll(root, byTag("input"))) {
      expect(radio.attrs).toMatchObject({ type: "radio", name: "method" });
      expect(radio.attrs).toHaveProperty("required");
      expect(radio.attrs).not.toHaveProperty("checked");
      expect(radio.attrs).not.toHaveProperty("aria-describedby");
    }
  });

  it("lets a tile grow with its row, but not over a whole one it has to itself", () => {
    for (const label of findAll(render(), byTag("label"))) expect(classesOf(label)).toEqual(expect.arrayContaining(["grow", "max-w-40"]));
  });

  it("reads the error out with the radio that gets the focus", () => {
    const root = render("Choose how they paid.");
    expect(find(root, byTag("fieldset"))?.attrs["aria-invalid"]).toBe("true");
    expect(textOf(find(root, byAttr("id", "method-error"))!)).toBe("Choose how they paid.");
    for (const radio of findAll(root, byTag("input"))) expect(radio.attrs["aria-describedby"]).toBe("method-error");
  });

  it("marks the radio and its tile for the forced colours rules", () => {
    const root = render();
    expect(findAll(root, byAttr("data-slot", "segment"))).toHaveLength(2);
    expect(findAll(root, byAttr("data-slot", "segment-label")).map(textOf)).toEqual(["Cash", "OMT"]);
  });
});
