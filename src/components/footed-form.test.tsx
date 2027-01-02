import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { byAttr, byTag, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { FootedForm } from "./footed-form";

function render(props: Partial<ComponentProps<typeof FootedForm>> = {}) {
  const root = renderMarkup(
    <FootedForm button={<button type="submit">Record $81</button>} {...props}>
      <input name="reference" />
    </FootedForm>,
  );
  const form = find(root, byTag("form"))!;
  const [fields, footer] = elements(form);
  return { form, fields, footer };
}

describe("FootedForm", () => {
  it("posts, with its fields above the footer that holds the button", () => {
    const { form, fields, footer } = render();
    expect(form.attrs.method).toBe("post");
    expect([fields.attrs["data-slot"], footer.attrs["data-slot"]]).toEqual(["form-fields", "form-footer"]);
    expect(find(fields, byAttr("name", "reference"))).toBeDefined();
    expect(find(fields, byTag("button"))).toBeUndefined();
    expect(findAll(footer, byTag("button")).map(textOf)).toEqual(["Record $81"]);
  });

  it("shows the server's error in the footer, above the button", () => {
    const { footer } = render({ error: "The end date changed." });
    const [error, button] = elements(footer);
    expect(textOf(find(error, byAttr("role", "alert"))!)).toBe("The end date changed.");
    expect(error.attrs.tabindex).toBe("-1");
    expect(button.tag).toBe("button");
  });

  it("keeps the live regions in place while there is no error", () => {
    const { footer } = render();
    expect(textOf(find(footer, byAttr("role", "alert"))!)).toBe("");
    expect(find(footer, byAttr("role", "status"))).toBeDefined();
  });

  it("says the note under the button, centered, and nothing without one", () => {
    const withNote = elements(render({ note: <p>Sami gets a receipt by email.</p> }).footer);
    expect(withNote.map((element) => element.tag)).toEqual(["div", "button", "div"]);
    expect(textOf(withNote[2])).toBe("Sami gets a receipt by email.");
    expect(withNote[2].attrs.class).toContain("text-center");
    expect(elements(render().footer).map((element) => element.tag)).toEqual(["div", "button"]);
  });
});
