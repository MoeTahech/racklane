import { describe, expect, it } from "vitest";
import { clickedRow, rowClickAction } from "./row-click";

type Fake = Element & { name: string };

/** An element with a `closest` that knows the selectors this needs: a tag, `[attribute]` or `[attribute=value]`. */
function element(tag: string, parent: Element | null = null, attributes: Record<string, string> = {}): Fake {
  const matches = (selector: string) => {
    const attribute = /^\[([\w-]+)(?:=([\w-]+))?\]$/.exec(selector);
    if (!attribute) return selector === tag;
    const [, name, value] = attribute;
    return name in attributes && (value === undefined || attributes[name] === value);
  };
  const self = {
    name: tag,
    closest: (selectors: string): Element | null =>
      selectors.split(", ").some(matches) ? (self as unknown as Element) : (parent?.closest(selectors) ?? null),
  };
  return self as unknown as Fake;
}

const row = element("tr");
const cell = element("td", row);
const text = element("p", cell);

describe("clickedRow", () => {
  it("is the row around a text, a cell, or the row itself", () => {
    for (const place of [text, cell, row]) expect(clickedRow(place, place)).toBe(row);
  });

  it("is the row when the mouse moved a little between press and release", () => {
    expect(clickedRow(text, cell)).toBe(row);
  });

  it.each(["a", "button", "input", "select", "textarea", "label", "summary"])("is nothing on a %s, or on what is inside it", (tag) => {
    const control = element(tag, cell);
    const inside = element("span", control);
    expect(clickedRow(control, control)).toBeNull();
    expect(clickedRow(inside, inside)).toBeNull();
  });

  it.each([
    ["role", "button"],
    ["role", "menu"],
    ["role", "dialog"],
    ["role", "alertdialog"],
    ["contenteditable", ""],
  ])('is nothing inside an element with %s="%s"', (name, value) => {
    const inside = element("span", element("div", cell, { [name]: value }));
    expect(clickedRow(inside, inside)).toBeNull();
  });

  it("is nothing when the press began on a button and ended beside it, or the other way round", () => {
    const button = element("button", cell);
    expect(clickedRow(button, cell)).toBeNull();
    expect(clickedRow(cell, button)).toBeNull();
  });

  it("is nothing when the press began in another row, outside the table, or nowhere", () => {
    const other = element("td", element("tr"));
    expect(clickedRow(other, cell)).toBeNull();
    expect(clickedRow(element("div"), cell)).toBeNull();
    expect(clickedRow(null, cell)).toBeNull();
    expect(clickedRow(cell, element("div"))).toBeNull();
  });
});

describe("rowClickAction", () => {
  const plain = { button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, defaultPrevented: false };

  it("opens the page with a plain click", () => {
    expect(rowClickAction(plain, false)).toBe("open");
  });

  it("opens a new tab with Ctrl or Cmd", () => {
    expect(rowClickAction({ ...plain, ctrlKey: true }, false)).toBe("new-tab");
    expect(rowClickAction({ ...plain, metaKey: true }, false)).toBe("new-tab");
  });

  it("does nothing when the click ends a text selection, also with Ctrl", () => {
    expect(rowClickAction(plain, true)).toBeNull();
    expect(rowClickAction({ ...plain, ctrlKey: true }, true)).toBeNull();
  });

  it("does nothing with another button, Shift or Alt, or a click something else has answered", () => {
    for (const other of [{ button: 1 }, { button: 2 }, { shiftKey: true }, { altKey: true }, { defaultPrevented: true }]) {
      expect(rowClickAction({ ...plain, ...other }, false)).toBeNull();
    }
  });
});
