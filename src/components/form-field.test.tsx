import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { CheckboxField, InputField, SelectField, TextareaField } from "./form-field";

const FOCUS_OUTLINE = [
  "outline-none",
  "focus-visible:outline-2",
  "focus-visible:outline-solid",
  "focus-visible:outline-offset-2",
  "focus-visible:outline-ring",
];

describe("focus indicator", () => {
  const controls: [string, ReactElement, string][] = [
    ["input", <InputField key="input" id="f" label="Name" />, "input"],
    ["select", <SelectField key="select" id="f" label="Plan" />, "select"],
    ["textarea", <TextareaField key="textarea" id="f" label="Note" />, "textarea"],
    ["checkbox", <CheckboxField key="checkbox" id="f" label="Ending soon" />, "input"],
  ];

  it.each(controls)("%s shows the buttons' offset outline, which forced colours keep, not a box-shadow ring", (_name, element, tag) => {
    const classes = classesOf(find(renderMarkup(element), byTag(tag)));
    expect(classes).toEqual(expect.arrayContaining(FOCUS_OUTLINE));
    expect(classes.filter((name) => /^focus-visible:(ring|border-ring)/.test(name))).toEqual([]);
  });
});

describe("an optional field", () => {
  it.each([
    ["input", <InputField key="input" id="f" label="Reference" optional />],
    ["select", <SelectField key="select" id="f" label="Reference" optional />],
    ["textarea", <TextareaField key="textarea" id="f" label="Reference" optional />],
  ])("%s says so in its label", (tag, element) => {
    const root = renderMarkup(element);
    const label = find(root, byTag("label"))!;
    expect(textOf(label)).toBe("Reference (optional)");
    expect(label.attrs.for).toBe("f");
    expect(find(root, byTag(tag))?.attrs).not.toHaveProperty("optional");
  });
});

describe("CheckboxField", () => {
  it("renders a native checkbox labelled by its label element, submitting its value under its name", () => {
    const root = renderMarkup(<CheckboxField id="expiring" name="expiring" value="true" label="Ending soon" defaultChecked />);
    const label = find(root, byTag("label"));
    const inputs = findAll(root, byTag("input"));
    expect(inputs).toHaveLength(1);
    const [checkbox] = inputs;
    expect(checkbox.attrs).toMatchObject({ id: "expiring", type: "checkbox", name: "expiring", value: "true" });
    expect(checkbox.attrs).toHaveProperty("checked");
    expect(textOf(label!)).toBe("Ending soon");
    expect(label?.attrs.for).toBe("expiring");
    expect(checkbox.attrs).not.toHaveProperty("aria-labelledby");
    expect(checkbox.attrs).not.toHaveProperty("role");
    expect(find(root, byAttr("role", "checkbox"))).toBeUndefined();
  });

  it("starts unchecked by default and uses the brand token for its color", () => {
    const checkbox = find(renderMarkup(<CheckboxField id="expiring" name="expiring" label="Ending soon" />), byTag("input"));
    expect(checkbox?.attrs).not.toHaveProperty("checked");
    expect(classesOf(checkbox)).toEqual(expect.arrayContaining(["accent-primary", ...FOCUS_OUTLINE]));
  });
});

describe("InputField", () => {
  it("is described by a text elsewhere too, after its own error and hint", () => {
    const describedBy = (field: ReactElement) => find(renderMarkup(field), byTag("input"))?.attrs["aria-describedby"];
    expect(describedBy(<InputField id="day" label="Day" describedBy="both-days" />)).toBe("both-days");
    expect(describedBy(<InputField id="day" label="Day" hint="Soon" error="Enter a date" describedBy="both-days" />)).toBe(
      "day-error day-hint both-days",
    );
  });
});

describe("TextareaField", () => {
  it("labels the textarea and passes its props through", () => {
    const root = renderMarkup(<TextareaField id="note" name="note" label="Note" rows={4} maxLength={500} defaultValue="Paid in cash" />);
    const label = find(root, byTag("label"));
    const textarea = find(root, byTag("textarea"));
    expect(textOf(label!)).toBe("Note");
    expect(label?.attrs.for).toBe("note");
    expect(textarea?.attrs.id).toBe("note");
    expect(textarea?.attrs.name).toBe("note");
    expect(textarea?.attrs.rows).toBe("4");
    expect(textarea?.attrs.maxLength).toBe("500");
    expect(textOf(textarea!)).toBe("Paid in cash");
    expect(textarea?.attrs["aria-invalid"]).toBeUndefined();
    expect(textarea?.attrs["aria-describedby"]).toBeUndefined();
  });

  it("describes the textarea by its hint", () => {
    const root = renderMarkup(<TextareaField id="note" name="note" label="Note" hint="No personal data" />);
    const textarea = find(root, byTag("textarea"));
    expect(textarea?.attrs["aria-describedby"]).toBe("note-hint");
    expect(textOf(find(root, (el) => el.attrs.id === "note-hint")!)).toBe("No personal data");
  });

  it("marks the textarea invalid and keeps the hint beside the error, described by the error first", () => {
    const root = renderMarkup(<TextareaField id="note" name="note" label="Note" hint="No personal data" error="Remove the email address" />);
    const textarea = find(root, byTag("textarea"));
    expect(textarea?.attrs["aria-invalid"]).toBe("true");
    expect(textarea?.attrs["aria-describedby"]).toBe("note-error note-hint");
    expect(textOf(find(root, (el) => el.attrs.id === "note-error")!)).toBe("Remove the email address");
    expect(textOf(find(root, (el) => el.attrs.id === "note-hint")!)).toBe("No personal data");
  });

  it("describes the textarea by the error alone when there is no hint", () => {
    const root = renderMarkup(<TextareaField id="note" name="note" label="Note" error="Remove the email address" />);
    expect(find(root, byTag("textarea"))?.attrs["aria-describedby"]).toBe("note-error");
  });

  it("uses the shared textarea styling", () => {
    const textarea = find(renderMarkup(<TextareaField id="note" label="Note" />), byTag("textarea"));
    expect(textarea?.attrs["data-slot"]).toBe("textarea");
    expect(classesOf(textarea)).toContain("w-full");
  });
});
