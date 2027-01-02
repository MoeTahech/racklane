import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { NoteField } from "./note-field";

const render = (error?: string) =>
  renderMarkup(
    <form method="post">
      <NoteField id="note" name="note" hint="For staff only." error={error} maxLength={500} />
    </form>,
  );

describe("NoteField", () => {
  it("starts as a button that can't submit the form, with the empty field closed", () => {
    const root = render();
    const button = find(root, byTag("button"))!;
    expect(textOf(button)).toBe("Add a note (optional)");
    expect(button.attrs.type).toBe("button");
    const textarea = find(root, byAttr("name", "note"))!;
    expect(textOf(textarea)).toBe("");
    expect(find(root, (element) => "hidden" in element.attrs && find(element, byTag("textarea")) !== undefined)).toBeDefined();
  });

  it("looks like a link with a plus in front, underlined only under the mouse", () => {
    const button = find(render(), byTag("button"))!;
    const classes = classesOf(button);
    expect(classes).toEqual(expect.arrayContaining(["text-link", "font-semibold", "text-[0.9375rem]", "px-0", "hover:underline"]));
    expect(classes).not.toContain("underline");
    expect(classes.filter((name) => name.startsWith("bg-") && name !== "bg-clip-padding")).toEqual([]);
    expect(find(button, byTag("svg"))?.attrs["aria-hidden"]).toBe("true");
  });

  it("mutes (optional) in the button as in a field's label", () => {
    const root = render();
    const marks = findAll(root, byTag("span")).filter((span) => textOf(span) === "(optional)");
    expect(marks).toHaveLength(2);
    expect(marks[0].attrs.class).toBe(marks[1].attrs.class);
  });

  it("opens in the button's place when the note has an error", () => {
    const root = render("Remove the email address.");
    expect(find(root, byTag("button"))).toBeUndefined();
    expect(find(root, byAttr("hidden"))).toBeUndefined();
    expect(textOf(find(root, byTag("label"))!)).toBe("Note (optional)");
    expect(find(root, byTag("textarea"))!.attrs).toMatchObject({
      "aria-invalid": "true",
      "aria-describedby": "note-error note-hint",
    });
  });
});
