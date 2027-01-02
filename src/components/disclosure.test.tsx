import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { Disclosure } from "./disclosure";

const form = <form data-testid="form"><input name="firstDay" /></form>;

function render(props: Partial<Parameters<typeof Disclosure>[0]> = {}) {
  const root = renderMarkup(
    <Disclosure label="Request a freeze" {...props}>
      {form}
    </Disclosure>,
  );
  const trigger = find(root, byAttr("aria-expanded"))!;
  const panel = find(root, (element) => element.attrs.id === trigger.attrs["aria-controls"]);
  return { root, trigger, panel };
}

describe("Disclosure", () => {
  it("starts collapsed: the trigger is an outline button that controls a hidden panel with nothing in it", () => {
    const { trigger, panel } = render();
    expect(trigger.tag).toBe("button");
    expect(trigger.attrs.type).toBe("button");
    expect(textOf(trigger)).toBe("Request a freeze");
    expect(trigger.attrs["aria-expanded"]).toBe("false");
    expect(classesOf(trigger)).toContain("border-border-strong");
    expect(panel).toBeDefined();
    expect(panel).toHaveProperty("attrs.hidden");
    expect(panel!.children).toHaveLength(0);
  });

  it("when open, shows the children and a Cancel button in the visible panel", () => {
    const { trigger, panel } = render({ defaultOpen: true });
    expect(trigger.attrs["aria-expanded"]).toBe("true");
    expect(panel!.attrs).not.toHaveProperty("hidden");
    expect(find(panel!, byTag("form"))).toBeDefined();
    const buttons = findAll(panel!, byTag("button"));
    expect(buttons.map(textOf)).toEqual(["Cancel"]);
    expect(buttons[0].attrs.type).toBe("button");
  });

  it("takes the cancel label, the variant and extra actions beside the trigger", () => {
    const { root, trigger } = render({
      defaultOpen: true,
      cancelLabel: "Never mind",
      variant: "default",
      actions: <a href="#payments">Payment history</a>,
    });
    expect(classesOf(trigger)).toContain("bg-primary");
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Request a freeze", "Never mind"]);
    const row = trigger.parent!;
    expect(textOf(row)).toBe("Request a freezePayment history");
  });

  it("puts the lead before the buttons and the panel after both", () => {
    const { root, trigger, panel } = render({ defaultOpen: true, lead: <h2>Need a break?</h2>, actions: <a href="#payments">Payment history</a> });
    expect(textOf(trigger.parent!)).toBe("Request a freezePayment history");
    expect(textOf(trigger.parent!.parent!)).toBe("Need a break?Request a freezePayment history");
    expect(textOf(root).indexOf("Payment history")).toBeLessThan(textOf(root).indexOf("Cancel"));
    expect(panel!.parent).toBe(trigger.parent!.parent!.parent);
  });

  it("leaves Cancel to children given as a function, which place their own", () => {
    const root = renderMarkup(
      <Disclosure label="Request a freeze" defaultOpen>
        {({ close }) => (
          <form>
            <button type="submit">Request freeze</button>
            <button type="button" onClick={close}>
              Back
            </button>
          </form>
        )}
      </Disclosure>,
    );
    const trigger = find(root, byAttr("aria-expanded"))!;
    const panel = find(root, (element) => element.attrs.id === trigger.attrs["aria-controls"])!;
    expect(findAll(panel, byTag("button")).map(textOf)).toEqual(["Request freeze", "Back"]);
  });

  it("switches the trigger to the open variant only while open", () => {
    expect(classesOf(render({ variant: "default", openVariant: "outline" }).trigger)).toContain("bg-primary");
    const open = render({ variant: "default", openVariant: "outline", defaultOpen: true }).trigger;
    expect(classesOf(open)).not.toContain("bg-primary");
    expect(classesOf(open)).toContain("border-border-strong");
    expect(classesOf(render({ variant: "default", defaultOpen: true }).trigger)).toContain("bg-primary");
  });

  it("points the trigger at a panel id that exists exactly once", () => {
    const { root, trigger } = render();
    const id = trigger.attrs["aria-controls"];
    expect(id).toBeTruthy();
    expect(findAll(root, (element) => element.attrs.id === id)).toHaveLength(1);
  });
});
