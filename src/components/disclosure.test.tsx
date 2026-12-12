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

  it("points the trigger at a panel id that exists exactly once", () => {
    const { root, trigger } = render();
    const id = trigger.attrs["aria-controls"];
    expect(id).toBeTruthy();
    expect(findAll(root, (element) => element.attrs.id === id)).toHaveLength(1);
  });
});
