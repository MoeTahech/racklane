import { describe, expect, it } from "vitest";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { RecoveryCodes } from "./recovery-codes";

const CODES = Array.from({ length: 10 }, (_, i) => `aB3d${i}-fG7hJ`);

describe("RecoveryCodes", () => {
  const root = renderMarkup(<RecoveryCodes codes={CODES} onDone={() => {}} />);

  it("lists every code as it is", () => {
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(CODES);
  });

  it("offers Copy and Download, and keeps Done off until the codes are saved", () => {
    const buttons = findAll(root, byTag("button"));
    expect(buttons.map((button) => [textOf(button), "disabled" in button.attrs])).toEqual([
      ["Copy codes", false],
      ["Download", false],
      ["Done", true],
    ]);
    const saved = find(root, byAttr("type", "checkbox"))!;
    expect(saved.attrs).not.toHaveProperty("checked");
    expect(textOf(find(root, byAttr("for", saved.attrs.id))!)).toBe("I saved these codes");
  });

  it("puts no code in an attribute", () => {
    const values = findAll(root, () => true).flatMap((el) => Object.values(el.attrs));
    expect(values.filter((value) => CODES.some((code) => value.includes(code)))).toEqual([]);
  });
});
